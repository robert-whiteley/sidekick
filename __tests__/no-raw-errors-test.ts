/**
 * A static check: UI code never prints an error's own text. Anything an owner can read about a
 * failure comes from friendly-error.ts; technical causes go to the local log (errorLabel) only.
 * Fails on `err.message`, `err.stack` and `String(err)` in the screens, components and the
 * engine/feature code that puts text on screen. The few files that read an error's text only to
 * classify it (never to show it) are listed with their reason.
 */
import fs from 'fs';
import path from 'path';

const ROOT = path.join(__dirname, '..', 'src');

/** Files that inspect an error's text to decide something; the text itself is never shown. */
const CLASSIFIERS: Record<string, string> = {
  'engine/friendly-error.ts': 'the mapper itself',
  'engine/log.ts': 'the local log label',
  'engine/llm.ts': 'matches "not loaded" to reload',
  'engine/conversation.ts': 'isContextFull matches the runtime text',
  'engine/sheet-query.ts': 'formula errors go back to the model, not the owner',
  'files/formula.ts': 'formula errors are classified',
  'files/read.ts': 'picks a plain sentence by the error type',
  'integrations/google.ts': 'googleProblem picks a plain sentence by status',
  'integrations/home-assistant.ts': 'reads a reply field, not an error',
  'memory/search-logic.ts': 'matches the "too long" error',
  'memory/db.ts': 'matches "not a database"',
  'engine/picture.ts': 'matches "cancel" to tell a stop from a failure',
  'engine/photo-edit.ts': 'upscaleRefusal picks a plain sentence',
};

const BENCH = /bench/; // developer speed tests print their own raw output; not owner screens

const PATTERNS: RegExp[] = [
  /\b(?:e|err|error|cause|ex|exception|reason|throwable)\.(?:message|stack)\b/,
  /\bString\(\s*(?:e|err|error|cause|ex|exception|reason|throwable)\s*\)/,
  /\.(?:cause|error)\??\.(?:message|stack)\b/,
];

function files(dir: string): string[] {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((d) => {
    const p = path.join(dir, d.name);
    if (d.isDirectory()) return files(p);
    return /\.(ts|tsx)$/.test(d.name) ? [p] : [];
  });
}

test('no screen or message prints an error message, stack or String(error)', () => {
  const bad: string[] = [];
  for (const file of files(ROOT)) {
    const rel = path.relative(ROOT, file).replace(/\\/g, '/');
    if (CLASSIFIERS[rel] || BENCH.test(rel) || rel.startsWith('__')) continue;
    fs.readFileSync(file, 'utf8')
      .split('\n')
      .forEach((line, i) => {
        if (/^\s*(\/\/|\*|\/\*)/.test(line)) return;
        if (PATTERNS.some((p) => p.test(line))) bad.push(`${rel}:${i + 1}: ${line.trim()}`);
      });
  }
  expect(bad).toEqual([]);
});

test('the error-details screen is gone', () => {
  expect(fs.existsSync(path.join(ROOT, 'ui', 'ErrorDetailsButton.tsx'))).toBe(false);
  expect(fs.existsSync(path.join(ROOT, 'engine', 'error-details.ts'))).toBe(false);
});
