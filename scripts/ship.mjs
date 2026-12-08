#!/usr/bin/env node
// One command from a pushed branch to merged (and, when asked, released): starts every check
// the change needs at once, waits for all of them in one loop, and merges when they are green.
// Through `gh api` (REST) only, like scripts/checks.mjs: cloud sessions can't use GraphQL.
//
//   node scripts/ship.mjs <branch or PR number> [options]
//
//   1. Opens a pull request for the branch if it has none (that starts CI).
//   2. Waits for the quick checks: CI (check, gitleaks, the native builds when native files change).
//      The heavy ones (emulator flows, model benches, CodeQL) run on main after the merge
//      (.github/workflows/main-heavy.yml); --heavy runs them on the branch first. They are
//      chosen from the changed paths (scripts/what-to-check.mjs). A run already there for
//      this commit is used again, so the command can be run again after a session was cut off.
//   3. Waits, printing only what changes: a run starting or ending, a job ending. A failed job
//      prints its failing lines (a bench's `miss:` lines, a failed flow's log and screen).
//   4. Green: prints the benches' score lines and squash-merges the pull request.
//
//   --no-merge       stop when the checks are done (to read the scores first)
//   --retry-failed   run a failed run's failed jobs once more before giving up
//   --heavy          also run the heavy checks on the branch before merging. Refused unless
//                    SHIP_ALLOW_BRANCH_HEAVY=1: branch runs of them jammed the runners; they run on main
//   --all            every heavy check, whatever the paths say (implies --heavy)
//   --dry-run        say what would be started, start nothing
//   --release        after the merge: wait for CI on main, start release.yml there, wait for it
//                    and print the stores' state (store-status.yml). Never started without this
//                    flag; with it the session hook asks the owner first (scripts/claude-guard.py).
//   --track <name>   release.yml's track (store, alpha, internal, beta); default: the workflow's
//   --timeout <min>  give up waiting after this long (default 150)
//
//   --train <branch>...  many branches, one run of the checks, one squash merge (scripts/train.mjs)
//
// Exit: 0 everything green (and merged unless --no-merge), 1 a check failed, 2 wrong usage,
// 3 undecided (gave up waiting, or a run never showed up: nothing failed).
// SHIP_POLL_SECONDS sets the time between looks (default 30).
import { execFileSync } from 'node:child_process';

import { heavyGate } from './heavy.mjs';
import { BENCHES, checksFor, describe } from './what-to-check.mjs';

const argv = process.argv.slice(2);
if (argv.includes('--train')) {
  const { main } = await import('./train.mjs');
  process.exit(main(argv));
}
const has = (f) => argv.includes(f);
const value = (f) => (argv.includes(f) ? argv[argv.indexOf(f) + 1] : undefined);
const target = argv.find(
  (a, i) => !a.startsWith('--') && !['--track', '--timeout'].includes(argv[i - 1]),
);
const usage = (msg) => {
  console.error(
    `${msg}\nusage: node scripts/ship.mjs <branch or PR number> [--no-merge] [--retry-failed] [--heavy] [--all] [--dry-run] [--release [--track <name>]] [--timeout <min>]`,
  );
  process.exit(2);
};
if (!target) usage('which branch or pull request?');
if (has('--release') && has('--no-merge')) usage('--release needs the merge');
const track = value('--track');
if (track && !['store', 'alpha', 'internal', 'beta'].includes(track))
  usage(`unknown track ${track}`);
if (track && !has('--release')) usage('--track goes with --release');

if ((has('--heavy') || has('--all')) && !process.env.SHIP_ALLOW_BRANCH_HEAVY)
  usage(
    'the emulator checks and benches run on main after the merge, not on branches (set SHIP_ALLOW_BRANCH_HEAVY=1 to start them on this branch anyway)',
  );
const POLL = Number(process.env.SHIP_POLL_SECONDS ?? 30);
const TIMEOUT = Number(value('--timeout') ?? 150) * 60_000;
const started = Date.now();

const sh = (cmd, args, input) =>
  execFileSync(cmd, args, {
    encoding: 'utf8',
    input,
    stdio: ['pipe', 'pipe', 'pipe'],
    maxBuffer: 1 << 28,
  });
function repo() {
  if (process.env.GITHUB_REPOSITORY) return process.env.GITHUB_REPOSITORY;
  const m = /([^/:]+)\/([^/]+?)(?:\.git)?\/?$/.exec(
    sh('git', ['remote', 'get-url', 'origin']).trim(),
  );
  if (!m) throw new Error("can't tell the repository from the origin remote");
  return `${m[1]}/${m[2]}`;
}
const REPO = repo();
const OWNER = REPO.split('/')[0];
/** GET, tried again once (a dropped connection must not end a two-hour wait). */
function get(path, raw = false) {
  for (let i = 0; ; i++) {
    try {
      const out = sh('gh', ['api', `repos/${REPO}/${path}`]);
      return raw ? out : JSON.parse(out);
    } catch (e) {
      if (i >= 1) throw e;
      sleep(Math.min(POLL, 5));
    }
  }
}
const send = (method, path, body) => {
  const out = sh(
    'gh',
    ['api', '-X', method, `repos/${REPO}/${path}`, '--input', '-'],
    JSON.stringify(body ?? {}),
  );
  return out.trim() ? JSON.parse(out) : {};
};
function sleep(seconds) {
  if (seconds > 0) Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, seconds * 1000);
}
const clock = () => new Date().toISOString().slice(11, 16);
const say = (line) => console.log(`[${clock()}] ${line}`);
const minutes = (from, to) => Math.max(0, Math.round((new Date(to) - new Date(from)) / 60000));

// ---------- the pull request and what it changes ----------

function resolve() {
  if (/^\d+$/.test(target)) {
    const pr = get(`pulls/${target}`);
    return { pr, branch: pr.head.ref, sha: pr.head.sha, base: pr.base.ref };
  }
  const prs = get(`pulls?state=open&head=${OWNER}:${encodeURIComponent(target)}&per_page=5`);
  const sha = prs[0]?.head.sha ?? get(`branches/${encodeURIComponent(target)}`).commit.sha;
  return { pr: prs[0], branch: target, sha, base: prs[0]?.base.ref ?? 'main' };
}

function changedPaths(t) {
  if (t.pr) {
    const out = [];
    for (let page = 1; page <= 10; page++) {
      const files = get(`pulls/${t.pr.number}/files?per_page=100&page=${page}`);
      for (const f of files)
        out.push(f.filename, ...(f.previous_filename ? [f.previous_filename] : []));
      if (files.length < 100) return out;
    }
    return null; // too many to list: everything
  }
  const cmp = get(`compare/${encodeURIComponent(t.base)}...${t.sha}`);
  const files = cmp.files ?? [];
  if (files.length >= 300) return null;
  return files.flatMap((f) => [f.filename, ...(f.previous_filename ? [f.previous_filename] : [])]);
}

// ---------- runs ----------

const FILES = {
  CI: 'ci.yml',
  'emulator checks': 'android-emu.yml',
  benches: 'model-benches.yml',
};
const pathOf = (file) => `.github/workflows/${file}`;
const jobsOf = (id) => get(`actions/runs/${id}/jobs?per_page=100&filter=latest`).jobs ?? [];
const bad = (r) => r.status === 'completed' && r.conclusion !== 'success';

/** The newest run of each workflow on a commit. */
function runsOn(sha) {
  const { workflow_runs: runs = [] } = get(`actions/runs?head_sha=${sha}&per_page=100`);
  const newest = {};
  for (const r of runs) if (!newest[r.path] || r.id > newest[r.path].id) newest[r.path] = r;
  return newest;
}

function dispatch(file, ref, sha, inputs = {}) {
  const before = new Set(
    (get(`actions/workflows/${file}/runs?per_page=20`).workflow_runs ?? []).map((r) => r.id),
  );
  send('POST', `actions/workflows/${file}/dispatches`, { ref, inputs });
  for (let i = 0; i < 20; i++) {
    sleep(Math.min(POLL, 3));
    // Not filtered by event: GitHub's filtered list can lag minutes behind the plain one.
    const { workflow_runs: runs = [] } = get(`actions/workflows/${file}/runs?per_page=20`);
    const r = runs.find(
      (x) => !before.has(x.id) && x.event === 'workflow_dispatch' && (!sha || x.head_sha === sha),
    );
    if (r) return r;
  }
  throw new Error(`${file} was started but its run did not show up`);
}

/** The lines of a failed job's log worth reading; its last lines when none stand out. */
function failingLines(jobId) {
  let log;
  try {
    log = get(`actions/jobs/${jobId}/logs`, true);
  } catch {
    return ['(its log could not be read)'];
  }
  const lines = log.split('\n').map((l) =>
    l
      .replace(/^\S+Z /, '')
      .replace(/\x1b\[[0-9;]*m/g, '')
      .trimEnd(),
  );
  const hit = lines.filter((l) =>
    /\bmiss: |^FAIL |^\s+\S+ (log|native|screen): |##\[error\]|^\s*● |✗|still pending|have no reply|the app crashed|timed out waiting|Error: /.test(
      l,
    ),
  );
  const pick = hit.length ? hit.slice(0, 40) : lines.filter((l) => l).slice(-25);
  return pick.map((l) => (l.length > 300 ? `${l.slice(0, 300)}…` : l));
}

/**
 * Waits for the runs in `tracked` ({ name, id }, or { name, find } for one that has yet to show
 * up), printing changes. A run that had already failed when first seen is started again; one
 * that fails while waiting is started again once when `retry` is set. Returns whether all
 * ended green.
 */
function wait(tracked, retry) {
  const again = (t, r, why) => {
    try {
      send(
        'POST',
        `actions/runs/${t.id}/${r.conclusion === 'failure' ? 'rerun-failed-jobs' : 'rerun'}`,
      );
    } catch {
      say(`${t.name}: ${r.conclusion}, and GitHub would not start it again ${r.html_url}`);
      t.done = 'failed';
      return;
    }
    t.attempt = (r.run_attempt ?? 1) + 1; // until GitHub has queued it, the run still reads as failed
    t.state = '';
    say(`${t.name}: ${why} ${r.html_url}`);
  };
  for (;;) {
    for (const t of tracked) {
      if (t.done) continue;
      if (!t.id) {
        t.id = t.find()?.id;
        if (!t.id) {
          t.misses = (t.misses ?? 0) + 1;
          if (t.misses === 1) say(`${t.name}: waiting for its run to show up`);
          if (t.misses > Math.max(12, 180 / Math.max(POLL, 1))) {
            say(
              `${t.name}: no run showed up for this commit (a conflict with the base branch stops CI)`,
            );
            t.done = 'failed';
            t.undecided = true;
          }
          continue;
        }
      }
      const r = get(`actions/runs/${t.id}`);
      if ((r.run_attempt ?? 1) < (t.attempt ?? 1)) continue;
      const first = !t.seen;
      t.seen = true;
      if (first && bad(r)) {
        again(t, r, `${r.conclusion} earlier on this commit; started again`);
        continue;
      }
      const state = r.conclusion || r.status;
      if (state !== t.state || r.status !== 'completed') {
        t.jobs ??= new Map();
        for (const j of jobsOf(t.id)) {
          const js = j.conclusion || j.status;
          if (t.jobs.get(j.name) === js) continue;
          t.jobs.set(j.name, js);
          if (j.status !== 'completed' || js === 'skipped') continue;
          say(`  ${t.name} › ${j.name}: ${js} (${minutes(j.started_at, j.completed_at)} min)`);
          if (js === 'failure') for (const l of failingLines(j.id)) console.log(`      ${l}`);
        }
      }
      if (state !== t.state) {
        t.state = state;
        const took =
          r.status === 'completed'
            ? ` (${minutes(r.run_started_at ?? r.created_at, r.updated_at)} min)`
            : '';
        say(`${t.name}: ${state}${took} ${r.html_url}`);
      }
      if (r.status !== 'completed') continue;
      if (r.conclusion === 'success') t.done = 'ok';
      else if (retry && !t.retried && r.conclusion === 'failure') {
        t.retried = true;
        again(t, r, 'its failed jobs are running once more');
      } else t.done = 'failed';
    }
    if (tracked.every((t) => t.done)) return tracked.every((t) => t.done === 'ok');
    if (Date.now() - started > TIMEOUT) {
      const left = tracked.filter((t) => !t.done).map((t) => t.name);
      say(`gave up after ${Math.round(TIMEOUT / 60000)} min; still running: ${left.join(', ')}`);
      for (const x of tracked) if (!x.done) x.undecided = true;
      return false;
    }
    sleep(POLL);
  }
}

/** The one-line scores a bench run printed (its score jobs, and benches run in one job). */
function scores(runId) {
  const out = [];
  for (const j of jobsOf(runId)) {
    if (j.conclusion !== 'success' || !/^score \(|^bench \([a-z]+\)$/.test(j.name)) continue;
    const log = get(`actions/jobs/${j.id}/logs`, true);
    for (const l of log.split('\n')) {
      const m = /^\S+Z ((?:decide|fill|context|sheet|webno): .*)$/.exec(l.trimEnd());
      if (m && !out.includes(m[1])) out.push(m[1]);
    }
  }
  return out;
}

/**
 * Turns on GitHub's auto-merge (squash) for the pull request, so it lands the moment the
 * required checks (the repository's rule on main) are green, whether or not this command is
 * still running. Best effort: refused when the repository has not allowed auto-merge.
 */
function autoMerge(number) {
  try {
    send('PUT', `pulls/${number}/ccr/auto_merge`, { merge_method: 'squash' });
    say(`auto-merge on for pull request ${number}`);
  } catch (e) {
    const why = String(e.stderr || e.message)
      .trim()
      .split('\n')[0]
      .slice(0, 160);
    say(`auto-merge not on for pull request ${number}: ${why}`);
  }
}

// ---------- the path ----------

const t = resolve();
if (t.pr && t.pr.state !== 'open' && !t.pr.merged_at)
  usage(`pull request ${t.pr.number} is closed`);
let merged = t.pr?.merged_at ? t.pr.merge_commit_sha : null;

if (!merged) {
  const heavy = has('--heavy') || has('--all');
  const paths = has('--all') ? null : changedPaths(t);
  const full = paths ? checksFor(paths) : { emulator: true, benches: BENCHES, why: [] };
  const plan = heavy ? full : { emulator: false, benches: [], why: [] };
  say(
    `${t.branch} ${t.sha.slice(0, 7)}${t.pr ? ` (PR ${t.pr.number} into ${t.base})` : ''}: ${paths ? `${paths.length} changed paths` : 'every check'}: ${heavy ? describe(full) : `CI; the heavy checks (${describe(full)}) run on main after the merge`}`,
  );
  if (has('--dry-run')) process.exit(0);

  if (!t.pr && !has('--no-merge')) {
    const title = get(`commits/${t.sha}`).commit.message.split('\n')[0];
    t.pr = send('POST', 'pulls', {
      title,
      head: t.branch,
      base: t.base,
      body: `Opened by scripts/ship.mjs for \`${t.branch}\`.`,
    });
    say(`opened pull request ${t.pr.number} ${t.pr.html_url}`);
  }
  // GitHub merges it as soon as its required checks pass, even when this session has stopped.
  if (t.pr && !t.pr.draft && !has('--no-merge')) autoMerge(t.pr.number);

  const now = runsOn(t.sha);
  const tracked = [];
  // CI starts by itself on a pull request; without one there is nothing to wait for. CodeQL runs
  // on main, not here.
  if (t.pr) tracked.push({ name: 'CI', find: () => runsOn(t.sha)[pathOf(FILES.CI)] });
  if (plan.emulator) {
    const r = now[pathOf(FILES['emulator checks'])];
    // A run of chosen flows only is not the whole check, nor a finished run that ran no flows (a
    // push run that stood aside for an earlier run of the commit, android-emu.yml's plan).
    const jobs = r && !bad(r) ? jobsOf(r.id) : [];
    const whole =
      r &&
      !bad(r) &&
      !jobs.some((j) => j.name === 'flows (chosen)') &&
      (r.status !== 'completed' || jobs.some((j) => /^(video-)?flows \(/.test(j.name)));
    const run = whole ? r : dispatch(FILES['emulator checks'], t.branch, t.sha);
    say(`emulator checks: ${whole ? 'already there' : 'started'} ${run.html_url}`);
    tracked.push({ name: 'emulator checks', id: run.id });
  }
  if (plan.benches.length) {
    const r = now[pathOf(FILES.benches)];
    const covered =
      r && !bad(r)
        ? new Set(jobsOf(r.id).map((j) => /^bench \(([a-z]+)/.exec(j.name)?.[1]))
        : new Set();
    const whole = plan.benches.every((b) => covered.has(b));
    const run = whole
      ? r
      : dispatch(FILES.benches, t.branch, t.sha, { bench: plan.benches.join(',') });
    say(
      `benches ${plan.benches.join(', ')}: ${whole ? 'already there' : 'started'} ${run.html_url}`,
    );
    tracked.push({ name: 'benches', id: run.id });
  }
  if (!tracked.length)
    say('nothing to wait for (no pull request, and the paths need no emulator or bench)');

  const green = wait(tracked, has('--retry-failed'));
  const benchRun = tracked.find((x) => x.name === 'benches' && x.done === 'ok');
  if (benchRun) for (const l of scores(benchRun.id)) say(`score ${l}`);
  if (!green) {
    say(
      `not merged: ${tracked
        .filter((x) => x.done !== 'ok')
        .map((x) => x.name)
        .join(
          ', ',
        )} failed${has('--retry-failed') ? '' : ' (--retry-failed runs the failed jobs once more)'}`,
    );
    // Only a wait that ended undecided (nothing failed): 3, so a train does not bisect on it.
    const failed = tracked.some((x) => x.done === 'failed' && !x.undecided);
    process.exit(failed ? 1 : 3);
  }
  say(`all green after ${Math.round((Date.now() - started) / 60000)} min`);
  if (has('--no-merge') || !t.pr) process.exit(0);

  const pr = get(`pulls/${t.pr.number}`);
  if (pr.head.sha !== t.sha) {
    say(
      `not merged: ${t.branch} moved to ${pr.head.sha.slice(0, 7)} while the checks ran; run this again`,
    );
    process.exit(1);
  }
  if (pr.merged_at) {
    merged = pr.merge_commit_sha;
    say(
      `merged pull request ${t.pr.number} into ${t.base} as ${merged.slice(0, 7)} (by auto-merge)`,
    );
  } else {
    if (pr.draft) {
      say('not merged: the pull request is a draft');
      process.exit(1);
    }
    const m = send('PUT', `pulls/${t.pr.number}/merge`, { merge_method: 'squash', sha: t.sha });
    if (!m.merged) {
      say(`not merged: ${m.message ?? 'GitHub refused'}`);
      process.exit(1);
    }
    merged = m.sha;
    say(`merged pull request ${t.pr.number} into ${t.base} as ${merged.slice(0, 7)}`);
  }
} else say(`pull request ${t.pr.number} is already merged (${merged.slice(0, 7)})`);

if (!has('--release')) process.exit(0);
// ---------- the release (only ever with --release) ----------
if (t.base !== 'main') {
  say(`not released: the pull request went into ${t.base}, and releases are made from main`);
  process.exit(1);
}
if (
  !wait(
    [{ name: 'CI on main', find: () => runsOn(merged)[pathOf(FILES.CI)] }],
    has('--retry-failed'),
  )
) {
  say('not released: CI on main failed');
  process.exit(1);
}
// The heavy checks run on main after the merge; a release waits for them (release.yml checks too).
for (;;) {
  const g = heavyGate(get, merged);
  for (const r of g.reasons) say(r);
  if (g.ok) break;
  if (!g.pending) {
    say('not released: a heavy check is red on main; fix it forward first');
    process.exit(1);
  }
  if (Date.now() - started > TIMEOUT) {
    say('not released: the heavy checks have not finished on main');
    process.exit(3);
  }
  sleep(POLL);
}
const release = dispatch('release.yml', 'main', null, track ? { track } : {});
say(`release${track ? ` (${track})` : ''}: started ${release.html_url}`);
const released = wait([{ name: 'release', id: release.id }], false);
const status = dispatch('store-status.yml', 'main', null);
wait([{ name: 'store status', id: status.id }], false);
for (const j of jobsOf(status.id)) {
  const log = get(`actions/jobs/${j.id}/logs`, true);
  for (const l of log.split('\n')) {
    const m = /^\S+Z ((?:App Store|Google Play|Newest release run|No store)\b.*)$/.exec(
      l.trimEnd(),
    );
    if (m) say(m[1]);
  }
}
process.exit(released ? 0 : 1);
