// `node scripts/ship.mjs --train <branch>...`: many branches, one run of the checks, one merge.
// Started by scripts/ship.mjs; the planning (merging, bisecting, the squash text) is in
// scripts/train-plan.mjs. Through `gh api` (REST) like ship.mjs.
//
//   1. Branches with no open, non-draft pull request, or whose own ship is running, are left out.
//      train/<time> is made from origin/main and each branch is merged in, in order; one that
//      conflicts (other than in markdown, which keeps both sides) is skipped and reported.
//   2. The train is pushed with a pull request, and `ship.mjs train/<time> --no-merge` waits for the
//      quick checks (CI) once; the heavy ones run on main after the merge (or here with --heavy).
//   3. Green: the train pull request is squash-merged as one commit that lists every included
//      pull request, and each of those is closed with "Merged in train #N".
//   4. Red: trains of the first half, quarter, ... of the branches find the one that turns it red;
//      it is dropped and reported, and the rest ship (checked again as they are, unless a train
//      that was green already was exactly them).
//
//   --dry-run   merge in a scratch checkout and say what would run; push and start nothing
//   --heavy     run the heavy checks on the train before merging (default: they run on main after)
//   --no-merge  stop when the train is green, merge nothing
//   --timeout <min>  per wait for the checks (default 150; a wait that ends undecided is resumed)
//
// Environment: TRAIN_FOOTER (text under the comments and the pull request, e.g. the Claude Code
// footer) and TRAIN_COMMIT_TRAILER (lines at the end of the squash commit).
// Exit: 0 landed, 1 nothing landed or a check could not be decided, 2 wrong usage.
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  mergedComment,
  mergeInto,
  planTrain,
  squashMessage,
  trainBranches,
} from './train-plan.mjs';
import { checksFor, describe } from './what-to-check.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const MAX_UNDECIDED = 4;

const sh = (cmd, args, opts = {}) =>
  execFileSync(cmd, args, {
    encoding: 'utf8',
    stdio: ['pipe', 'pipe', 'pipe'],
    maxBuffer: 1 << 28,
    ...opts,
  });
const clock = () => new Date().toISOString().slice(11, 16);
const say = (line) => console.log(`[${clock()}] ${line}`);

export function main(argv) {
  const started = Date.now();
  const flag = (f) => argv.includes(f);
  const branches = trainBranches(argv.filter((a) => a !== '--train'));
  if (!branches.length) {
    console.error(
      'usage: node scripts/ship.mjs --train <branch> <branch>... [--dry-run] [--no-merge] [--timeout <min>]',
    );
    return 2;
  }
  const timeout = argv.includes('--timeout') ? argv[argv.indexOf('--timeout') + 1] : '150';
  const footer = process.env.TRAIN_FOOTER ?? '';
  const trailer = process.env.TRAIN_COMMIT_TRAILER ?? '';

  const root = sh('git', ['rev-parse', '--show-toplevel']).trim();
  const git = (...args) => sh('git', ['-C', root, ...args]);
  const repo =
    process.env.GITHUB_REPOSITORY ??
    (() => {
      const m = /([^/:]+)\/([^/]+?)(?:\.git)?\/?$/.exec(git('remote', 'get-url', 'origin').trim());
      if (!m) throw new Error("can't tell the repository from the origin remote");
      return `${m[1]}/${m[2]}`;
    })();
  const owner = repo.split('/')[0];
  const get = (path) => {
    for (let i = 0; ; i++) {
      try {
        return JSON.parse(sh('gh', ['api', `repos/${repo}/${path}`]));
      } catch (e) {
        if (i >= 2) throw e;
      }
    }
  };
  const send = (method, path, body) => {
    const out = sh('gh', ['api', '-X', method, `repos/${repo}/${path}`, '--input', '-'], {
      input: JSON.stringify(body ?? {}),
    });
    return out.trim() ? JSON.parse(out) : {};
  };
  const stamp = new Date().toISOString().replace(/[-:]/g, '').slice(0, 13).replace('T', '-');
  const identity = {
    email: process.env.TRAIN_GIT_EMAIL,
    name: process.env.TRAIN_GIT_NAME,
  };

  // ---------- who is in ----------
  const running = (() => {
    try {
      return sh('pgrep', ['-af', 'ship\\.mjs']).split('\n');
    } catch {
      return [];
    }
  })();
  const report = { skipped: [], docs: [] };
  const entries = [];
  for (const branch of branches) {
    const prs = get(`pulls?state=open&head=${owner}:${encodeURIComponent(branch)}&per_page=5`);
    const pr = prs[0];
    const own = new RegExp(`ship\\.mjs ${branch.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&')}( |$)`);
    if (!pr) report.skipped.push({ name: branch, why: 'no open pull request' });
    else if (pr.draft) report.skipped.push({ name: branch, why: 'draft' });
    else if (running.some((l) => own.test(l) && !l.includes(` ${process.pid} `)))
      report.skipped.push({ name: branch, why: 'its own ship.mjs is running' });
    else entries.push({ branch, number: pr.number, title: pr.title, sha: pr.head.sha });
  }
  for (const s of report.skipped) say(`left out ${s.name}: ${s.why}`);
  if (!entries.length) {
    say('nothing to put on a train');
    return 1;
  }

  git('fetch', '-q', 'origin', 'main', ...entries.map((e) => e.branch));

  // ---------- one train: merge, push, pull request, checks ----------
  let counter = 0;
  const trains = new Map(); // "a\nb" -> { name, number, sha, green }
  const asEntry = (e) => ({
    name: e.branch,
    ref: `origin/${e.branch}`,
    title: `${e.title} (#${e.number})`,
  });
  function assemble(list, name) {
    const dir = mkdtempSync(join(tmpdir(), 'train-'));
    git('worktree', 'add', '-q', '-b', name, dir, 'origin/main');
    return { dir, result: mergeInto(dir, list.map(asEntry), identity) };
  }
  const drop = (dir) => {
    try {
      git('worktree', 'remove', '--force', dir);
    } catch {
      // a leftover scratch checkout is harmless
    }
  };
  const cancelRuns = (sha) => {
    try {
      for (const status of ['queued', 'in_progress']) {
        const { workflow_runs: runs = [] } = get(
          `actions/runs?head_sha=${sha}&status=${status}&per_page=100`,
        );
        for (const r of runs) {
          try {
            send('POST', `actions/runs/${r.id}/cancel`);
          } catch {
            // already over
          }
        }
      }
    } catch {
      // best effort: it only frees runners
    }
  };

  /** Builds and checks a train of exactly `list` (branch names), once per distinct list. */
  function check(names) {
    const key = names.join('\n');
    if (trains.has(key)) return trains.get(key).green;
    const list = names.map((n) => entries.find((e) => e.branch === n));
    const name = `train/${stamp}${counter++ ? `-${counter - 1}` : ''}`;
    const { dir, result } = assemble(list, name);
    if (result.skipped.length) {
      drop(dir);
      throw new Error(
        `${result.skipped.map((s) => `${s.name} (${s.why})`).join('; ')} no longer merges into a train of its own parts`,
      );
    }
    git('push', '-q', 'origin', `${name}:${name}`);
    const sha = git('rev-parse', name).trim();
    const msg = squashMessage(
      '?',
      list.map((e) => ({ title: e.title, number: e.number })),
    );
    const pr = send('POST', 'pulls', {
      title: `Train (${name}): ${list.length} pull request${list.length === 1 ? '' : 's'}`,
      head: name,
      base: 'main',
      body: `${msg.body}\n\nOpened by \`node scripts/ship.mjs --train\`.${footer ? `\n\n${footer}` : ''}`,
    });
    say(
      `${name}: ${list.map((e) => `#${e.number}`).join(' ')} on pull request ${pr.number} ${pr.html_url}`,
    );
    const rec = { name, number: pr.number, sha, green: false, list };
    trains.set(key, rec);
    let status = 3;
    for (let tries = 0; status === 3 && tries < MAX_UNDECIDED; tries++) {
      status = spawnSync(
        process.execPath,
        [
          join(here, 'ship.mjs'),
          name,
          '--no-merge',
          '--retry-failed',
          '--timeout',
          timeout,
          ...(flag('--heavy') ? ['--heavy'] : []),
        ],
        { cwd: dir, stdio: 'inherit', env: process.env },
      ).status;
    }
    drop(dir);
    if (status === 3) throw new Error(`${name}: the checks never finished`);
    rec.green = status === 0;
    say(`${name}: ${rec.green ? 'green' : 'red'}`);
    if (!rec.green) cancelRuns(sha);
    return rec.green;
  }

  /** Closes a train that is not the one that merges (its checks, its pull request, its branch). */
  function retire(rec) {
    cancelRuns(rec.sha);
    try {
      send('PATCH', `pulls/${rec.number}`, { state: 'closed' });
      sh('git', ['-C', root, 'push', '-q', 'origin', '--delete', rec.name]);
    } catch {
      // the weekly prune takes what is left
    }
  }

  if (flag('--dry-run')) {
    const { dir, result } = assemble(entries, `train/${stamp}-dry`);
    const paths = sh('git', ['-C', dir, 'diff', '--name-only', 'origin/main', 'HEAD'])
      .split('\n')
      .filter(Boolean);
    say(
      `would merge: ${result.merged.map((e) => `#${entries.find((x) => x.branch === e.name).number} ${e.name}`).join(', ') || 'nothing'}`,
    );
    for (const s of result.skipped) say(`would skip ${s.name}: ${s.why}`);
    for (const d of result.docs) say(`docs kept both sides (${d.name}): ${d.files.join(', ')}`);
    say(`${paths.length} changed paths: ${describe(checksFor(paths))}`);
    drop(dir);
    try {
      git('branch', '-D', `train/${stamp}-dry`);
    } catch {
      // never made
    }
    return 0;
  }

  // The first train decides who is skipped for a conflict; every later one is a subset.
  const first = assemble(entries, `train/${stamp}`);
  counter = 1;
  drop(first.dir);
  git('branch', '-D', `train/${stamp}`);
  counter = 0;
  report.skipped.push(...first.result.skipped);
  report.docs = first.result.docs;
  for (const s of first.result.skipped) say(`skipped ${s.name}: ${s.why}`);
  for (const d of first.result.docs) say(`docs kept both sides (${d.name}): ${d.files.join(', ')}`);
  const mergeable = first.result.merged.map((m) => m.name);
  if (!mergeable.length) {
    say('nothing merged into a train');
    return 1;
  }

  let plan;
  try {
    plan = planTrain(mergeable, check);
  } catch (e) {
    say(`stopped: ${e.message}`);
    for (const rec of trains.values()) retire(rec);
    return 1;
  }
  const dropped = plan.dropped.map((n) => entries.find((e) => e.branch === n));
  for (const d of dropped)
    say(`dropped #${d.number} ${d.branch}: the checks go red with it (found by bisecting)`);
  const rec = plan.ship.length ? trains.get(plan.ship.join('\n')) : null;
  for (const r of trains.values()) if (r !== rec) retire(r);

  let landed = false;
  if (!rec) say('nothing is green: no branch can be shipped');
  else if (flag('--no-merge'))
    say(`green: train pull request ${rec.number} is left unmerged (--no-merge)`);
  else {
    const prs = rec.list.map((e) => ({ title: e.title, number: e.number }));
    const text = squashMessage(rec.number, prs, trailer);
    send('PATCH', `pulls/${rec.number}`, {
      title: text.title,
      body: `${text.body}${footer ? `\n\n${footer}` : ''}`,
    });
    const now = get(`pulls/${rec.number}`);
    if (now.head.sha !== rec.sha) say(`not merged: ${rec.name} moved while the checks ran`);
    else {
      let m = {};
      try {
        m = send('PUT', `pulls/${rec.number}/merge`, {
          merge_method: 'squash',
          sha: rec.sha,
          commit_title: text.title,
          commit_message: text.body,
        });
      } catch (e) {
        m = {
          message: String(e.stderr || e.message)
            .trim()
            .split('\n')[0],
        };
      }
      if (!m.merged) say(`not merged: ${m.message ?? 'GitHub refused'}`);
      else {
        landed = true;
        say(`merged train pull request ${rec.number} into main as ${m.sha.slice(0, 7)}`);
        for (const e of rec.list) {
          try {
            send('POST', `issues/${e.number}/comments`, {
              body: mergedComment(rec.number, footer),
            });
            send('PATCH', `pulls/${e.number}`, { state: 'closed' });
            say(`closed #${e.number} ${e.branch}: merged in train #${rec.number}`);
          } catch (err) {
            say(`#${e.number}: could not be closed (${String(err.message).split('\n')[0]})`);
          }
        }
      }
    }
  }

  // ---------- the report ----------
  console.log('');
  say(
    `train #${rec?.number ?? '-'}: ${landed ? 'landed' : 'NOT landed'} in ${Math.round((Date.now() - started) / 60000)} min, ${plan.runs} train${plan.runs === 1 ? '' : 's'} checked`,
  );
  for (const e of rec?.list ?? [])
    console.log(`  ${landed ? 'merged' : 'green '} #${e.number} ${e.title}`);
  for (const d of dropped) console.log(`  dropped (red) #${d.number} ${d.title}`);
  for (const s of report.skipped) console.log(`  skipped ${s.name}: ${s.why}`);
  return landed || (rec && flag('--no-merge')) ? 0 : 1;
}
