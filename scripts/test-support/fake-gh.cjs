#!/usr/bin/env node
// A stand-in for `gh api` in ship-test.ts: a small made-up GitHub held in two files.
//   FAKE_GH_SCENARIO  JSON: { pr?, branch, sha, files, runs: [...] } (see ship-test.ts)
//   FAKE_GH_STATE     JSON written here: every call made, and how far each run has got
// A run's `script` is the states it goes through, one per look at it ("queued", "in_progress",
// then "success", "failure" or "cancelled"); `scripts` holds one list per attempt. A run shows
// from the start, or after `after`: { dispatch: '<workflow file>' }, 'merge' or 'pr'.
const fs = require('fs');

const scenario = JSON.parse(fs.readFileSync(process.env.FAKE_GH_SCENARIO, 'utf8'));
const statePath = process.env.FAKE_GH_STATE;
const state = fs.existsSync(statePath)
  ? JSON.parse(fs.readFileSync(statePath, 'utf8'))
  : { calls: [], step: {}, attempt: {}, dispatched: {}, merged: false, opened: false };

const args = process.argv.slice(2);
if (args[0] !== 'api') fail(`fake gh: only "gh api" is known, not ${args.join(' ')}`);
const method = args.includes('-X') ? args[args.indexOf('-X') + 1] : 'GET';
const full = args.find((a) => a.startsWith('repos/'));
const path = full.replace(/^repos\/[^/]+\/[^/]+\//, '');
const body = args.includes('--input') ? JSON.parse(fs.readFileSync(0, 'utf8') || '{}') : undefined;
state.calls.push({ method, path, ...(body ? { body } : {}) });

function fail(message) {
  process.stderr.write(`${message}\n`);
  process.exit(1);
}
function done(value) {
  fs.writeFileSync(statePath, JSON.stringify(state));
  process.stdout.write(typeof value === 'string' ? value : JSON.stringify(value));
  process.exit(0);
}

const MERGE_SHA = 'm'.repeat(40);
const fileOf = (run) => run.path.split('/').pop();
const scriptOf = (run) =>
  (run.scripts ?? [run.script])[(state.attempt[run.id] ?? 1) - 1] ?? ['success'];
const stateOf = (run) => {
  const script = scriptOf(run);
  return script[Math.min(state.step[run.id] ?? 0, script.length - 1)];
};
const shown = (run) => {
  if (!run.after) return true;
  if (run.after === 'merge') return state.merged;
  if (run.after === 'pr') return state.opened;
  return (state.dispatched[run.after.dispatch] ?? 0) > 0;
};
const view = (run) => {
  const s = stateOf(run);
  const over = !['queued', 'in_progress'].includes(s);
  return {
    id: run.id,
    path: run.path,
    event: run.event ?? 'pull_request',
    head_sha: run.head_sha ?? (run.after === 'merge' ? MERGE_SHA : scenario.sha),
    status: over ? 'completed' : s,
    conclusion: over ? s : null,
    run_attempt: state.attempt[run.id] ?? 1,
    html_url: `https://example.test/runs/${run.id}`,
    created_at: '2026-01-01T10:00:00Z',
    run_started_at: '2026-01-01T10:00:00Z',
    updated_at: '2026-01-01T10:07:00Z',
  };
};
const pr = () => ({
  ...scenario.pr,
  state: state.merged ? 'closed' : 'open',
  merged_at: state.merged || scenario.pr.merged_at ? '2026-01-01T11:00:00Z' : null,
  merge_commit_sha: state.merged || scenario.pr.merged_at ? MERGE_SHA : null,
  html_url: `https://example.test/pull/${scenario.pr.number}`,
});
const runs = scenario.runs ?? [];
let m;

if (method === 'GET') {
  if (/^pulls\?/.test(path)) done(scenario.pr && (!scenario.noPrYet || state.opened) ? [pr()] : []);
  if ((m = /^pulls\/(\d+)\/files\?.*page=(\d+)/.exec(path)))
    done(m[2] === '1' ? scenario.files.map((filename) => ({ filename })) : []);
  if (/^pulls\/\d+$/.test(path)) done(pr());
  if (/^branches\//.test(path)) done({ commit: { sha: scenario.sha } });
  if (/^commits\//.test(path)) done({ commit: { message: 'A change\n\nMore.' } });
  if (/^compare\//.test(path)) done({ files: scenario.files.map((filename) => ({ filename })) });
  if ((m = /^actions\/runs\?head_sha=(\w+)/.exec(path)))
    done({
      workflow_runs: runs
        .filter(shown)
        .map(view)
        .filter((r) => r.head_sha === m[1]),
    });
  if ((m = /^actions\/workflows\/([^/]+)\/runs/.exec(path)))
    done({ workflow_runs: runs.filter((r) => shown(r) && fileOf(r) === m[1]).map(view) });
  if ((m = /^actions\/runs\/(\d+)\/jobs/.exec(path))) {
    const run = runs.find((r) => r.id === Number(m[1]));
    const v = view(run);
    const attempt = v.run_attempt - 1;
    done({
      jobs: (run.jobs ?? []).map((j) => {
        const result = (j.results ?? ['success'])[
          Math.min(attempt, (j.results ?? ['success']).length - 1)
        ];
        return {
          id: j.id,
          name: j.name,
          status: v.status === 'completed' ? 'completed' : 'in_progress',
          conclusion: v.status === 'completed' ? result : null,
          started_at: '2026-01-01T10:00:00Z',
          completed_at: '2026-01-01T10:05:00Z',
        };
      }),
    });
  }
  if ((m = /^actions\/runs\/(\d+)$/.exec(path))) {
    const run = runs.find((r) => r.id === Number(m[1]));
    const v = view(run);
    state.step[run.id] = (state.step[run.id] ?? 0) + 1; // each look moves the run on
    done(v);
  }
  if ((m = /^actions\/jobs\/(\d+)\/logs$/.exec(path))) {
    const job = runs.flatMap((r) => r.jobs ?? []).find((j) => j.id === Number(m[1]));
    done((job.log ?? []).map((l) => `2026-01-01T10:05:00.0000000Z ${l}`).join('\n'));
  }
}
if (method === 'POST' && path === 'pulls') {
  state.opened = true;
  done(pr());
}
if (method === 'POST' && (m = /^actions\/workflows\/([^/]+)\/dispatches$/.exec(path))) {
  state.dispatched[m[1]] = (state.dispatched[m[1]] ?? 0) + 1;
  done('');
}
if (method === 'POST' && (m = /^actions\/runs\/(\d+)\/(rerun|rerun-failed-jobs)$/.exec(path))) {
  state.attempt[m[1]] = (state.attempt[m[1]] ?? 1) + 1;
  state.step[m[1]] = 0;
  done('');
}
if (method === 'PUT' && /^pulls\/\d+\/ccr\/auto_merge$/.test(path)) {
  if (scenario.noAutoMerge) fail('Auto merge is not allowed for this repository (HTTP 422)');
  done({});
}
if (method === 'PUT' && /^pulls\/\d+\/merge$/.test(path)) {
  state.merged = true;
  done({ merged: true, sha: MERGE_SHA });
}
fs.writeFileSync(statePath, JSON.stringify(state));
fail(`fake gh: no answer for ${method} ${path}`);
