// The heavy checks (emulator flows, model benches, CodeQL) run on main after a merge, not before
// it (.github/workflows/main-heavy.yml, scripts/main-heavy.mjs). This is what lets a release
// find out whether they are green for a commit:
//
//   node scripts/heavy.mjs gate [<sha>] [--wait <min>]   exit 0 green, 1 red or never run, 3 still running
//
// Used by release.yml (before anything is built or uploaded) and by `ship.mjs --release`.
import { execFileSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';

export const HEAVY = [
  { name: 'Main checks (emulator, benches)', file: 'main-heavy.yml' },
  { name: 'CodeQL', file: 'codeql.yml' },
];

const gh = (repo) => (path) => {
  for (let i = 0; ; i++) {
    try {
      return JSON.parse(
        execFileSync('gh', ['api', `repos/${repo}/${path}`], {
          encoding: 'utf8',
          maxBuffer: 1 << 28,
        }),
      );
    } catch (e) {
      if (i >= 2) throw e;
    }
  }
};

/**
 * Whether every heavy check is green for `sha`: the newest run of each (on main, not cancelled)
 * at `sha` or after it decides. { ok, pending, reasons: [string] }; a red one names the failing job.
 */
export function heavyGate(get, sha) {
  const reasons = [];
  let pending = false;
  for (const { name, file } of HEAVY) {
    const { workflow_runs: runs = [] } = get(
      `actions/workflows/${file}/runs?branch=main&event=push&per_page=30`,
    );
    const cover = runs.find((r) => {
      if (r.conclusion === 'cancelled') return false;
      if (r.head_sha === sha) return true;
      try {
        return ['identical', 'ahead'].includes(get(`compare/${sha}...${r.head_sha}`).status);
      } catch {
        return false;
      }
    });
    if (!cover) {
      pending = true;
      reasons.push(`${name}: no run on main for ${sha.slice(0, 7)} yet`);
    } else if (cover.status !== 'completed') {
      pending = true;
      reasons.push(`${name}: still running ${cover.html_url}`);
    } else if (cover.conclusion !== 'success') {
      const jobs = get(`actions/runs/${cover.id}/jobs?per_page=100&filter=latest`).jobs ?? [];
      const bad = jobs.filter((j) => j.conclusion === 'failure').map((j) => j.name);
      reasons.push(
        `${name} is red${bad.length ? ` (${bad.join(', ')})` : ` (${cover.conclusion})`} ${cover.html_url}`,
      );
      pending = false;
      return { ok: false, pending: false, reasons };
    }
  }
  return { ok: !reasons.length, pending, reasons };
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href && process.argv[2] === 'gate') {
  const argv = process.argv.slice(3);
  const repo = process.env.GITHUB_REPOSITORY;
  const get = gh(repo);
  const sha = argv.find((a) => /^[0-9a-f]{7,40}$/.test(a)) ?? process.env.GITHUB_SHA;
  const wait = Number(argv.includes('--wait') ? argv[argv.indexOf('--wait') + 1] : 0) * 60_000;
  const t0 = Date.now();
  for (;;) {
    const g = heavyGate(get, sha);
    if (g.ok) {
      console.log(`the heavy checks are green for ${sha.slice(0, 7)}`);
      process.exit(0);
    }
    for (const r of g.reasons) console.log(r);
    if (!g.pending) {
      console.log('refused: a heavy check is red on main; fix it forward first');
      process.exit(1);
    }
    if (Date.now() - t0 >= wait) {
      console.log('refused: the heavy checks have not finished on main');
      process.exit(3);
    }
    Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 30_000);
  }
}
