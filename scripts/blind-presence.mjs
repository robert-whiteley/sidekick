// Release check (docs/BLIND-TESTING.md): was a blind round run for the commit being released, and
// are its findings all resolved?
//
//   node scripts/blind-presence.mjs <release sha>        exit 0 ready, 1 not
//
// A run is a file blind/runs/<round>-<sha>.json on the branch blind-runs (written by blind.yml). It
// counts when its sha is the release sha, or an older commit with no app change since:
//   git diff --quiet <sha> <release sha> -- src modules android ios app.json package.json
// The run's round must also have blind/findings/<round>.json (the judge ran; [] is fine) with no
// open finding, no malformed one, and no one waiting for the owner (tradeoff, feature, model limit):
// scripts/blind-lib.mjs. There is no pass-rate threshold. The "sample" round does not count.
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

import { blocking, classify, render } from './blind-lib.mjs';

export const APP_PATHS = ['src', 'modules', 'android', 'ios', 'app.json', 'package.json'];
export const MISSING =
  'No blind run for this build: run the blind round first (docs/BLIND-TESTING.md)';

/** The commit prefix in a run file's name ("2026-12-14-3f9a1c2d.json"), or null; the sample round is not a run. */
export function runSha(file) {
  const m = /^(?!sample-)(.+)-([0-9a-f]{7,40})\.json$/.exec(file.split('/').pop());
  return m ? m[2] : null;
}

/** The round in a run file's name ("2026-12-14-3f9a1c2d.json" is round 2026-12-14). */
export const runRound = (file) =>
  /^(?!sample-)(.+)-[0-9a-f]{7,40}\.json$/.exec(file.split('/').pop())?.[1] ?? null;

/**
 * Which run covers the release: the run for this commit, else the first run for a commit with no
 * app change since (`unchanged(sha)` says so). Returns {sha, exact} or null.
 */
export function covering(files, release, unchanged) {
  const shas = [...new Set(files.map(runSha).filter(Boolean))];
  const same = shas.find((s) => release.startsWith(s) || s.startsWith(release));
  const hit = (sha, exact) => ({
    sha,
    exact,
    round: runRound(files.find((f) => runSha(f) === sha)),
  });
  if (same) return hit(same, true);
  const older = shas.find((s) => unchanged(s));
  return older ? hit(older, false) : null;
}

const git = (...args) =>
  execFileSync('git', args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });

function main() {
  const release = process.argv[2] ?? git('rev-parse', 'HEAD').trim();
  try {
    git('fetch', '-q', 'origin', 'blind-runs:refs/remotes/origin/blind-runs');
  } catch {
    /* no such branch yet: no runs */
  }
  let files = [];
  try {
    files = git('ls-tree', '--name-only', 'origin/blind-runs', 'blind/runs/')
      .split('\n')
      .filter(Boolean);
  } catch {
    /* none */
  }
  const unchanged = (sha) => {
    try {
      git('cat-file', '-e', `${sha}^{commit}`);
      git('diff', '--quiet', sha, release, '--', ...APP_PATHS);
      return true;
    } catch {
      return false;
    }
  };
  const hit = covering(files, release, unchanged);
  if (!hit) {
    console.error(`::error::${MISSING}`);
    console.log(MISSING);
    process.exit(1);
  }
  console.log(
    hit.exact
      ? `Blind run found for this commit (${hit.sha}), round ${hit.round}.`
      : `Blind run found for ${hit.sha} (round ${hit.round}); no app change since (${APP_PATHS.join(', ')}).`,
  );
  const file = `blind/findings/${hit.round}.json`;
  if (!existsSync(file)) {
    const m = `Blind round ${hit.round} has no findings file (${file}): the judge has not written its findings (an empty list is a finding of none).`;
    console.error(`::error::${m}`);
    console.log(m);
    process.exit(1);
  }
  const g = classify(JSON.parse(readFileSync(file, 'utf8')));
  const n = blocking(g);
  if (n) {
    const m = `Blind round ${hit.round}: ${n} finding(s) not resolved. Fix them (the judge confirms by re-running the round), or get the owner's answer, then release (docs/BLIND-TESTING.md):\n${render(g).join('\n')}`;
    console.error(`::error::${m.split('\n')[0]}`);
    console.log(m);
    process.exit(1);
  }
  console.log(`Blind round ${hit.round}: every finding resolved (${g.resolved.length}).`);
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) main();
