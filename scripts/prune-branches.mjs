#!/usr/bin/env node
// Deletes branches whose work is done, so the repository doesn't fill with merged branches.
// Run by .github/workflows/prune-branches.yml; through `gh api` (REST) only.
//
//   node scripts/prune-branches.mjs [--dry-run]            every branch
//   node scripts/prune-branches.mjs --branch <name> [...]  only this one (a pull request closed)
//   node scripts/prune-branches.mjs --decide < state.json  the decisions for a made-up state, as
//                                                          JSON (__tests__/prune-branches-test.ts)
//
// A branch is deleted when it has no open pull request and either
//   - it is the head of a closed or merged pull request and has no commit newer than that pull
//     request saw (squash merges leave the branch "unmerged" by ancestry, so the pull request's
//     state is the judge), or
//   - every commit on it is in the default branch already.
// Never deleted: the default branch, a protected branch, the head or base of an open pull
// request, a branch pushed to after its pull request closed, and a branch with no pull request
// that was created or pushed to in the last MIN_AGE_DAYS days (or whose age can't be read).
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

export const MIN_AGE_DAYS = 3;
const DAY = 86_400_000;

/**
 * What to do with one branch. `pulls`: every pull request whose head or base is this branch
 * ({ number, open, merged, headRef, headSha, baseRef }); `look.merged()`: all its commits are in
 * the default branch; `look.lastActivity()`: when it was created or last pushed to (ms), or null
 * when that can't be read. The two looks cost a request each, so they are asked only when needed.
 */
export function decide(branch, pulls, look, o) {
  const keep = (why) => ({ name: branch.name, delete: false, why });
  const del = (why) => ({ name: branch.name, delete: true, why });
  if (branch.name === o.main) return keep('the default branch');
  if (branch.protected) return keep('protected');
  const heads = pulls.filter((p) => p.headRef === branch.name);
  const open = heads.find((p) => p.open);
  if (open) return keep(`open pull request #${open.number}`);
  const based = pulls.find((p) => p.open && p.baseRef === branch.name);
  if (based) return keep(`the base of open pull request #${based.number}`);
  const done = heads.find((p) => p.headSha === branch.sha);
  if (done) return del(`${done.merged ? 'merged' : 'closed'} pull request #${done.number}`);
  if (!look.merged())
    return keep(heads.length ? 'pushed to after its pull request closed' : 'not merged');
  if (heads.length) return del(`in ${o.main}`);
  const at = look.lastActivity();
  if (at == null) return keep('no pull request, age unknown');
  if (o.now - at < MIN_AGE_DAYS * DAY)
    return keep(`no pull request, under ${MIN_AGE_DAYS} days old`);
  return del(`in ${o.main}, no pull request`);
}

const argv = process.argv.slice(2);
const has = (f) => argv.includes(f);
const value = (f) => (has(f) ? argv[argv.indexOf(f) + 1] : undefined);

function decideFromInput() {
  const s = JSON.parse(readFileSync(0, 'utf8'));
  const out = s.branches.map((b) =>
    decide(
      b,
      s.pulls.filter((p) => p.headRef === b.name || p.baseRef === b.name),
      { merged: () => b.merged === true, lastActivity: () => b.lastActivity ?? null },
      { main: s.main, now: s.now },
    ),
  );
  console.log(JSON.stringify(out));
}

function run() {
  const REPO = process.env.GITHUB_REPOSITORY;
  if (!REPO) throw new Error('GITHUB_REPOSITORY is not set');
  const dry = has('--dry-run');
  const only = value('--branch');
  const gh = (...args) =>
    execFileSync('gh', ['api', ...args], {
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'pipe'],
      maxBuffer: 1 << 28,
    });
  const lines = (path, jq) =>
    gh('--paginate', `repos/${REPO}/${path}`, '--jq', jq)
      .split('\n')
      .filter(Boolean)
      .map((l) => JSON.parse(l));
  const ref = (name) => name.split('/').map(encodeURIComponent).join('/');

  const main = JSON.parse(gh(`repos/${REPO}`)).default_branch;
  const branches = lines(
    'branches?per_page=100',
    '.[] | {name, sha: .commit.sha, protected} | tojson',
  ).filter((b) => !only || b.name === only);
  // Heads in this repository only: a fork's branch of the same name is not this branch.
  const pulls = lines(
    'pulls?state=all&per_page=100',
    `.[] | {number, open: (.state == "open"), merged: (.merged_at != null), headSha: .head.sha, baseRef: .base.ref, headRef: (if .head.repo.full_name == "${REPO}" then .head.ref else null end)} | tojson`,
  );
  const now = Date.now();
  const look = (b) => ({
    merged: () => {
      try {
        const c = JSON.parse(gh(`repos/${REPO}/compare/${ref(main)}...${ref(b.name)}`));
        return c.ahead_by === 0;
      } catch {
        return false;
      }
    },
    lastActivity: () => {
      try {
        const q = `ref=${encodeURIComponent(`refs/heads/${b.name}`)}&per_page=1`;
        const a = JSON.parse(gh(`repos/${REPO}/activity?${q}`));
        const at = Date.parse(a[0]?.timestamp ?? '');
        return Number.isNaN(at) ? null : at;
      } catch {
        return null;
      }
    },
  });

  let deleted = 0;
  let kept = 0;
  let failed = 0;
  for (const b of branches) {
    const d = decide(
      b,
      pulls.filter((p) => p.headRef === b.name || p.baseRef === b.name),
      look(b),
      { main, now },
    );
    if (!d.delete) {
      kept++;
      console.log(`keep    ${b.name} (${d.why})`);
      continue;
    }
    if (dry) {
      deleted++;
      console.log(`would delete ${b.name} (${d.why})`);
      continue;
    }
    try {
      gh('-X', 'DELETE', `repos/${REPO}/git/refs/heads/${ref(b.name)}`);
      deleted++;
      console.log(`deleted ${b.name} at ${b.sha} (${d.why})`);
    } catch (e) {
      failed++;
      const msg = String(e.stderr || e.message)
        .trim()
        .split('\n')[0];
      console.log(`could not delete ${b.name}: ${msg}`);
    }
  }
  if (only && !branches.length) console.log(`${only} is not a branch here (already deleted?)`);
  console.log(
    `${dry ? 'Would delete' : 'Deleted'} ${deleted}, kept ${kept}${failed ? `, ${failed} could not be deleted` : ''}.`,
  );
  // One branch after its pull request closed: a token that may not delete (Dependabot's pull
  // requests get a read-only one) is not a failure; the weekly run takes the branch.
  if (failed && !only) process.exit(1);
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  if (has('--decide')) decideFromInput();
  else run();
}
