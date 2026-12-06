// The heavy checks after a merge, one after the other (.github/workflows/main-heavy.yml):
//
//   plan      which of them the changes since the last green run need (scripts/what-to-check.mjs)
//   emulator  starts android-emu.yml on main, waits for it, runs its failed jobs once more
//   benches   the same for model-benches.yml
//   issue     a red one opens a GitHub issue naming the failing run (or adds to the open one)
//
// Runs on a GitHub runner with GH_TOKEN; node only.
import { execFileSync } from 'node:child_process';
import { appendFileSync } from 'node:fs';

import { BENCHES, checksFor } from './what-to-check.mjs';

const REPO = process.env.GITHUB_REPOSITORY;
const SHA = process.env.GITHUB_SHA;
const RUN = process.env.GITHUB_RUN_ID;
const sh = (args, input) =>
  execFileSync('gh', args, { encoding: 'utf8', input, maxBuffer: 1 << 28 });
const get = (path) => JSON.parse(sh(['api', `repos/${REPO}/${path}`]));
const send = (method, path, body) => {
  const out = sh(
    ['api', '-X', method, `repos/${REPO}/${path}`, '--input', '-'],
    JSON.stringify(body ?? {}),
  );
  return out.trim() ? JSON.parse(out) : {};
};
const sleep = (s) => Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, s * 1000);
const out = (k, v) => {
  console.log(`${k}=${v}`);
  if (process.env.GITHUB_OUTPUT) appendFileSync(process.env.GITHUB_OUTPUT, `${k}=${v}\n`);
};

function plan() {
  // Everything since the newest green run of this workflow; with none, everything.
  const { workflow_runs: runs = [] } = get(
    'actions/workflows/main-heavy.yml/runs?branch=main&event=push&status=success&per_page=20',
  );
  const base = runs.find((r) => String(r.id) !== RUN)?.head_sha;
  let paths = null;
  if (base) {
    try {
      const files = get(`compare/${base}...${SHA}`).files ?? [];
      if (files.length < 300)
        paths = files.flatMap((f) => [
          f.filename,
          ...(f.previous_filename ? [f.previous_filename] : []),
        ]);
    } catch {
      paths = null;
    }
  }
  const p = paths ? checksFor(paths) : { emulator: true, benches: BENCHES };
  out('emulator', p.emulator ? 'true' : 'false');
  out('benches', p.benches.join(','));
}

function runAndWait(file, inputs) {
  const before = new Set(
    (get(`actions/workflows/${file}/runs?per_page=20`).workflow_runs ?? []).map((r) => r.id),
  );
  send('POST', `actions/workflows/${file}/dispatches`, { ref: 'main', inputs });
  let run;
  for (let i = 0; i < 40 && !run; i++) {
    sleep(5);
    run = (get(`actions/workflows/${file}/runs?per_page=20`).workflow_runs ?? []).find(
      (r) => !before.has(r.id) && r.event === 'workflow_dispatch',
    );
  }
  if (!run) throw new Error(`${file} was started but its run did not show up`);
  console.log(`${file}: ${run.html_url}`);
  let retried = false;
  for (;;) {
    sleep(30);
    const r = get(`actions/runs/${run.id}`);
    if (r.status !== 'completed') continue;
    if (r.conclusion === 'success') return console.log(`${file}: green`);
    const jobs = get(`actions/runs/${run.id}/jobs?per_page=100&filter=latest`).jobs ?? [];
    const bad = jobs.filter((j) => j.conclusion === 'failure').map((j) => j.name);
    console.log(
      `${file}: ${r.conclusion}${bad.length ? ` (${bad.join(', ')})` : ''} ${r.html_url}`,
    );
    if (retried || r.conclusion !== 'failure') {
      console.log(`::error::${file} is red on main: ${r.html_url}`);
      process.exit(1);
    }
    retried = true;
    send('POST', `actions/runs/${run.id}/rerun-failed-jobs`);
    console.log(`${file}: its failed jobs are running once more`);
  }
}

function issue() {
  const title = 'Heavy checks are red on main';
  const run = `https://github.com/${REPO}/actions/runs/${RUN}`;
  const jobs = (get(`actions/runs/${RUN}/jobs?per_page=100&filter=latest`).jobs ?? [])
    .filter((j) => j.conclusion === 'failure')
    .map((j) => `- ${j.name}: ${j.html_url}`);
  const body = `Commit ${SHA}\n\n${run}\n\n${jobs.join('\n') || '(see the run)'}\n\nFix forward: no store release or EAS update starts while this is red (scripts/heavy.mjs).`;
  const open = get('issues?state=open&per_page=100').find(
    (i) => i.title === title && !i.pull_request,
  );
  if (open) send('POST', `issues/${open.number}/comments`, { body });
  else send('POST', 'issues', { title, body });
  console.log(open ? `added to issue ${open.number}` : 'issue opened');
}

const cmd = process.argv[2];
if (cmd === 'plan') plan();
else if (cmd === 'emulator') runAndWait('android-emu.yml', {});
else if (cmd === 'benches') runAndWait('model-benches.yml', { bench: process.env.BENCHES });
else if (cmd === 'issue') issue();
else {
  console.error('usage: main-heavy.mjs plan|emulator|benches|issue');
  process.exit(2);
}
