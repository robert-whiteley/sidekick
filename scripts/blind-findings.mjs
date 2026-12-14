// Prints the open blind findings (blind/findings/*.json, written by the judge), grouped as:
// fix now, waiting for owner (tradeoff), waiting for owner (feature), feature candidates (out of scope
// today, with how often each theme came up), model limit awaiting owner.
// Findings are paraphrases: no case text, so any session may read them.
//
//   node scripts/blind-findings.mjs               every round's open findings
//   node scripts/blind-findings.mjs --round R     one round
//   node scripts/blind-findings.mjs --brief       one line (for scripts/next-local-session.py)
//
// Always exits 0: this only prints. The release check that blocks on them is scripts/blind-presence.mjs.
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

import { blocking, classify, render, themes } from './blind-lib.mjs';

export function load(dir, round) {
  const all = [];
  if (!existsSync(dir)) return all;
  for (const f of readdirSync(dir).sort()) {
    if (!f.endsWith('.json') || (round && f !== `${round}.json`)) continue;
    try {
      for (const x of JSON.parse(readFileSync(join(dir, f), 'utf8')))
        all.push({ round: f.slice(0, -5), ...x });
    } catch (e) {
      all.push({ round: f.slice(0, -5), id: f, status: 'bad', why: `unreadable: ${e.message}` });
    }
  }
  return all;
}

function main() {
  const root = join(dirname(fileURLToPath(import.meta.url)), '..');
  const args = process.argv.slice(2);
  const round = args.includes('--round') ? args[args.indexOf('--round') + 1] : undefined;
  const all = load(join(root, 'blind', 'findings'), round);
  const g = classify(all);
  const n = blocking(g);
  if (args.includes('--brief')) {
    if (n)
      console.log(
        `Blind findings: ${n} unresolved (fix now ${g.fixNow.length}, owner tradeoff ${g.tradeoff.length}, owner feature ${g.feature.length}, model limit ${g.modelLimit.length}); they block the release: node scripts/blind-findings.mjs`,
      );
    return;
  }
  const seen = themes(all).filter((x) => !x.raised);
  if (!n && !seen.length) return console.log('No open blind findings.');
  if (!n) console.log('No open blind findings.');
  console.log(render(g, all).join('\n'));
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  try {
    main();
  } catch (e) {
    console.log(`(blind findings unreadable: ${e.message})`); // informational: never fails
  }
}
