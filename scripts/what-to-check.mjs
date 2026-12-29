#!/usr/bin/env node
// Which of the slow checks a change needs, from the paths it touches: CI runs on every pull
// request anyway; the emulator checks (android-emu.yml) and the model benches
// (model-benches.yml) are started only when the change can affect them. Used by
// scripts/ship.mjs; by hand:
//
//   node scripts/what-to-check.mjs                  this branch against its merge base with main
//   node scripts/what-to-check.mjs <base>           against another base (a branch or commit)
//   node scripts/what-to-check.mjs --paths a b ...  for these paths
//   ... --json                                      as JSON: { emulator, benches, why }
//
// Conservative: a path no rule knows runs everything.
import { execFileSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';

export const BENCHES = ['decide', 'fill', 'context', 'sheet', 'webno', 'multi'];
// The sorter, the argument step and the chat's context are one path through the same prompts.
// Several requests in one (multi) reads the sorter's words too.
const PROMPT_BENCHES = ['decide', 'fill', 'context', 'multi'];

// First match wins. `benches` and `emulator` say what the path can affect.
const RULES = [
  // Words: CI alone, wherever they are.
  { re: /\.md$/, why: 'text' },
  // The benches themselves, their cases and their workflow: every bench.
  { re: /^bench\/llm\//, benches: BENCHES, why: 'bench code' },
  {
    re: /^bench\/answers\//,
    benches: BENCHES,
    emulator: true,
    why: 'bench cases (the app carries them)',
  },
  { re: /^\.github\/workflows\/model-benches\.yml$/, benches: BENCHES, why: 'the bench workflow' },
  // The rest of bench/ goes into the app too (it carries the cases), so the emulator as well.
  { re: /^bench\//, benches: PROMPT_BENCHES, emulator: true, why: 'bench/' },
  // The sorter, the tools and their prompts.
  {
    re: /^src\/engine\/(decide[^/]*|tools[^/]*|prompts|assistant|conversation|app-guide|settings-registry)\.tsx?$/,
    benches: PROMPT_BENCHES,
    emulator: true,
    why: 'the sorter, the tools or the prompts',
  },
  // A pasted table and its questions.
  { re: /^src\/files\//, benches: ['sheet'], emulator: true, why: 'file reading' },
  {
    re: /^src\/engine\/sheet-query[^/]*$/,
    benches: ['sheet'],
    emulator: true,
    why: 'sheet questions',
  },
  // The browser-link check and lookups.
  { re: /^src\/web\//, benches: ['webno'], emulator: true, why: 'the web' },
  // Anything else in the app: the emulator checks.
  { re: /^(src|modules|plugins|assets)\//, emulator: true, why: 'app code' },
  { re: /^(app\.json|app\.config\.js|index\.js)$/, emulator: true, why: 'app config' },
  {
    re: /^scripts\/(android-emu\.sh|android-ui\.py|android-test-files\.py|android-repack\.sh|ios-sim\.sh)$/,
    emulator: true,
    why: 'the emulator scripts',
  },
  { re: /^\.github\/workflows\/android-emu\.yml$/, emulator: true, why: 'the emulator workflow' },
  // Packages can change anything the app or a bench runs.
  {
    re: /^(package\.json|package-lock\.json|\.nvmrc|tsconfig\.json|babel\.config\.js|metro\.config\.js)$/,
    benches: BENCHES,
    emulator: true,
    why: 'packages or build config',
  },
  // CI alone: words, tests, store text, the other scripts and workflows, repo housekeeping.
  { re: /\.txt$/, why: 'text' },
  { re: /^(docs|fastlane|__tests__|__mocks__|app-intents|\.claude|\.githooks)\//, why: 'CI only' },
  { re: /^(scripts|\.github)\//, why: 'CI only' },
  // The judge's findings are a record: nothing in the app or a bench reads them.
  { re: /^blind\/findings\//, why: 'CI only' },
  {
    re: /^(LICENSE|NOTICE|Gemfile(\.lock)?|eas\.json|store\.config\.json|eslint\.config\.js|\.[a-z-]+(ignore|rc)|\.privacy-allow-[a-z]+|\.gitleaksignore)$/,
    why: 'CI only',
  },
];

/** The checks a set of changed paths needs: { emulator, benches, why: [path, reason][] }. */
export function checksFor(paths) {
  let emulator = false;
  const benches = new Set();
  const why = [];
  for (const p of paths) {
    const rule = RULES.find((r) => r.re.test(p));
    if (!rule) {
      // No rule knows this path: run everything.
      emulator = true;
      BENCHES.forEach((b) => benches.add(b));
      why.push([p, 'unknown path: everything']);
      continue;
    }
    if (rule.emulator) emulator = true;
    for (const b of rule.benches ?? []) benches.add(b);
    if (rule.emulator || rule.benches) why.push([p, rule.why]);
  }
  return { emulator, benches: BENCHES.filter((b) => benches.has(b)), why };
}

/** One line for a person. */
export function describe(c) {
  const parts = ['CI'];
  if (c.emulator) parts.push('emulator checks');
  if (c.benches.length) parts.push(`benches ${c.benches.join(', ')}`);
  return parts.join(' + ');
}

function changedPaths(base) {
  const git = (...a) => execFileSync('git', a, { encoding: 'utf8' }).trim();
  let from;
  for (const b of base ? [base] : ['origin/main', 'main']) {
    try {
      from = git('merge-base', b, 'HEAD');
      break;
    } catch {
      // try the next name
    }
  }
  if (!from) throw new Error(`no merge base with ${base ?? 'main'}`);
  const out = git('diff', '--name-only', from, 'HEAD');
  return out ? out.split('\n') : [];
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const args = process.argv.slice(2);
  const json = args.includes('--json');
  const rest = args.filter((a) => a !== '--json');
  const paths = rest[0] === '--paths' ? rest.slice(1) : changedPaths(rest[0]);
  const c = checksFor(paths);
  if (json) console.log(JSON.stringify(c));
  else {
    console.log(`${paths.length} changed paths: ${describe(c)}`);
    for (const [p, reason] of c.why.slice(0, 40)) console.log(`  ${p}: ${reason}`);
    if (c.why.length > 40) console.log(`  … and ${c.why.length - 40} more`);
  }
}
