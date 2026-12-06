#!/usr/bin/env node
// The planning half of `node scripts/ship.mjs --train <branch>...` (the driver is scripts/train.mjs).
// Everything here needs no GitHub, so __tests__/train-test.ts runs it for real:
//
//   - mergeInto: merges branches one by one into a worktree; a branch that conflicts is skipped
//     and reported, except that markdown (docs, ARCHITECTURE.md, retest notes) keeps both sides
//   - planTrain: finds the branch that turns a train red by bisecting, drops it, ships the rest
//   - squashMessage / trainTitle: the text of the one squash commit and of the train's pull request
//   - CODEQL_PATHS: the files CodeQL looks at on a pull request (kept equal to codeql.yml's paths)
//
// By hand, for the tests: node scripts/train-plan.mjs call <plan|merge|message> '<json>'
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

/** What `.github/workflows/codeql.yml` lists under pull_request.paths (a test keeps them equal). */
export const CODEQL_PATHS = [
  '**.js',
  '**.jsx',
  '**.ts',
  '**.tsx',
  '**.mjs',
  '**.cjs',
  '.github/workflows/codeql.yml',
];
const CODEQL_RE = /(\.(jsx?|tsx?|mjs|cjs)$)|^\.github\/workflows\/codeql\.yml$/;
/** Whether CodeQL starts on a pull request that changes these paths (null = unknown: yes). */
export const codeqlRuns = (paths) => !paths || paths.some((p) => CODEQL_RE.test(p));

/** Two different people's words in one markdown file are both kept: nothing is lost or decided. */
const isDoc = (file) => /\.md$/i.test(file);

// Not the repository a git hook is running in (GIT_DIR and friends), but the one at `dir`.
const cleanEnv = () =>
  Object.fromEntries(
    Object.entries(process.env).filter(([k]) => !/^GIT_(DIR|INDEX_FILE|WORK_TREE|PREFIX)$/.test(k)),
  );
const git = (dir, args, opts = {}) =>
  execFileSync('git', ['-C', dir, ...args], {
    env: cleanEnv(),
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe'],
    maxBuffer: 1 << 28,
    ...opts,
  });
const lines = (s) => s.split('\n').filter(Boolean);

/**
 * Merges each of `entries` ({ name, ref, title? }) into the checkout at `dir`, in order, one merge
 * commit per branch. A branch whose merge conflicts anywhere but in markdown is undone and skipped
 * (never resolved for the author). Markdown merges with git's `union` driver: both sides stay.
 * Returns { merged: [entry], skipped: [{ name, why, files }], docs: [{ name, files }] }.
 */
export function mergeInto(dir, entries, identity = {}) {
  const attrs = join(mkdtempSync(join(tmpdir(), 'train-attrs-')), 'attributes');
  writeFileSync(attrs, '*.md merge=union\n*.MD merge=union\n');
  const cfg = [
    '-c',
    `core.attributesFile=${attrs}`,
    ...(identity.email ? ['-c', `user.email=${identity.email}`] : []),
    ...(identity.name ? ['-c', `user.name=${identity.name}`] : []),
  ];
  const out = { merged: [], skipped: [], docs: [] };
  for (const e of entries) {
    // Markdown both the train so far and this branch changed: the union merge keeps both sides.
    let overlap = [];
    try {
      const base = git(dir, ['merge-base', 'HEAD', e.ref]).trim();
      const mine = new Set(lines(git(dir, ['diff', '--name-only', base, 'HEAD'])));
      overlap = lines(git(dir, ['diff', '--name-only', base, e.ref])).filter(
        (f) => isDoc(f) && mine.has(f),
      );
    } catch {
      // no common history: the merge below says so
    }
    try {
      git(dir, [
        ...cfg,
        'merge',
        '--no-ff',
        '--no-edit',
        '-m',
        `Merge ${e.name}${e.title ? `: ${e.title}` : ''}`,
        e.ref,
      ]);
    } catch (err) {
      let files = [];
      try {
        files = lines(git(dir, ['diff', '--name-only', '--diff-filter=U']));
      } catch {
        // not in a merge
      }
      try {
        git(dir, ['merge', '--abort']);
      } catch {
        // already clean
      }
      const why = files.length
        ? `conflicts in ${files.join(', ')}`
        : String(err.stderr || err.message)
            .trim()
            .split('\n')[0];
      out.skipped.push({ name: e.name, why, files });
      continue;
    }
    out.merged.push(e);
    if (overlap.length) out.docs.push({ name: e.name, files: overlap });
  }
  return out;
}

/**
 * Which branches ship, given `isGreen(list)` (builds a train of exactly these branches, in this
 * order, runs every check once, true when all green; it may throw when a check could not be
 * decided, which ends the plan). A red train is bisected by prefix, in halves: the smallest prefix
 * that is red ends with the culprit. That one is dropped and the rest are tried again, so each
 * culprit costs about log2(n) trains and a green train costs one. Returns { ship, dropped, runs }.
 */
export function planTrain(branches, isGreen) {
  const memo = new Map();
  let runs = 0;
  const green = (list) => {
    const key = list.join('\n');
    if (!memo.has(key)) {
      runs++;
      memo.set(key, list.length === 0 ? true : isGreen(list));
    }
    return memo.get(key);
  };
  const dropped = [];
  let cur = [...branches];
  while (cur.length) {
    if (green(cur)) return { ship: cur, dropped, runs };
    // cur is red and the empty train (main) is green: find the first red prefix.
    let lo = 0;
    let hi = cur.length;
    while (hi - lo > 1) {
      const mid = Math.floor((lo + hi) / 2);
      if (green(cur.slice(0, mid))) lo = mid;
      else hi = mid;
    }
    dropped.push(cur[hi - 1]);
    cur = cur.filter((_, i) => i !== hi - 1);
  }
  return { ship: [], dropped, runs };
}

/** The squash commit's title and body: every included pull request, title and number. */
export function squashMessage(trainNumber, prs, trailer = '') {
  const title = `Train #${trainNumber}: ${prs.length} pull request${prs.length === 1 ? '' : 's'}`;
  const body = [
    ...prs.map((p) => `- ${p.title} (#${p.number})`),
    ...(trailer ? ['', trailer.trim()] : []),
  ].join('\n');
  return { title, body };
}

/** The comment left on each included pull request when the train lands. */
export const mergedComment = (trainNumber, footer = '') =>
  `Merged in train #${trainNumber}${footer ? `\n\n${footer.trim()}` : ''}`;

/** Branch names after `--train`: every argument that is not a flag or a flag's value. */
export function trainBranches(argv) {
  const out = [];
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (['--timeout', '--limit'].includes(a)) i++;
    else if (!a.startsWith('--')) out.push(a);
  }
  return [...new Set(out)];
}

// ---------- by hand, for the tests ----------
if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href && process.argv[2] === 'call') {
  const [, , , fn, json] = process.argv;
  const a = JSON.parse(json ?? readFileSync(0, 'utf8'));
  let result;
  try {
    if (fn === 'plan') {
      // A made-up oracle: red when a bad branch is in the train, or both of a bad pair.
      const bad = new Set(a.bad ?? []);
      const pairs = a.badPairs ?? [];
      const asked = [];
      result = planTrain(a.branches, (list) => {
        asked.push(list);
        if (a.undecided && list.some((b) => a.undecided.includes(b))) throw new Error('undecided');
        return (
          !list.some((b) => bad.has(b)) && !pairs.some((p) => p.every((b) => list.includes(b)))
        );
      });
      result.asked = asked;
    } else if (fn === 'merge') result = mergeInto(a.dir, a.entries, a.identity);
    else if (fn === 'message') result = squashMessage(a.number, a.prs, a.trailer);
    else if (fn === 'branches') result = trainBranches(a.argv);
    else if (fn === 'codeql') result = codeqlRuns(a.paths);
    else throw new Error(`unknown function ${fn}`);
  } catch (e) {
    result = { error: e.message };
  }
  process.stdout.write(JSON.stringify(result));
}
