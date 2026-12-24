/**
 * The app's code uses only what the phone's JavaScript engine has. The tests run on Node, which has
 * more: words that only Node's Intl knows were read in every test and by no phone (emulator, 23 Dec
 * 2026). jest/phone-engine.js takes them away from the tests; here the code itself is read, and its
 * regular expressions go through the compiler that builds the app.
 */
import { execFileSync } from 'child_process';
import { mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'fs';
import { tmpdir } from 'os';
import { join } from 'path';

import ts from 'typescript';

import { INTL, VERSION } from '../jest/phone-engine-features';

const root = join(__dirname, '..');
const files = (readdirSync(join(root, 'src'), { recursive: true }) as string[])
  .filter((f) => /\.tsx?$/.test(f) && !f.endsWith('.d.ts'))
  .map((f) => join('src', f));

/** Built-ins of newer JavaScript that the engine's library has no name for. */
const MISSING = new Set([
  'structuredClone',
  'toSorted',
  'toReversed',
  'toSpliced',
  'isWellFormed',
  'toWellFormed',
  'supportedValuesOf',
  'withResolvers',
]);

const used: string[] = [];
const regexes = new Map<string, string>();
for (const f of files) {
  const source = ts.createSourceFile(
    f,
    readFileSync(join(root, f), 'utf8'),
    ts.ScriptTarget.Latest,
    true,
    f.endsWith('x') ? ts.ScriptKind.TSX : ts.ScriptKind.TS,
  );
  const visit = (n: ts.Node): void => {
    if (ts.isPropertyAccessExpression(n)) {
      const name = n.name.text;
      if (n.expression.getText() === 'Intl' && !INTL.includes(name))
        used.push(`${f}: Intl.${name}`);
      if (MISSING.has(name)) used.push(`${f}: ${name}`);
    }
    if (ts.isCallExpression(n) && MISSING.has(n.expression.getText()))
      used.push(`${f}: ${n.expression.getText()}`);
    // The engine has no words for these, whatever it is asked.
    if (ts.isPropertyAssignment(n) && n.name.getText() === 'dayPeriod')
      used.push(`${f}: dayPeriod`);
    if (ts.isRegularExpressionLiteral(n) && !regexes.has(n.text)) regexes.set(n.text, f);
    ts.forEachChild(n, visit);
  };
  visit(source);
}

it('the list of features is of the engine this app is built with', () => {
  const at = join(root, 'node_modules/hermes-compiler/package.json');
  expect(JSON.parse(readFileSync(at, 'utf8')).version).toBe(VERSION);
});

it('no code asks the engine for what it does not have', () => {
  expect(files.length).toBeGreaterThan(300);
  expect(used).toEqual([]);
});

it('the tests have no more Intl than the phone', () => {
  expect(Object.getOwnPropertyNames(Intl).sort()).toEqual([...INTL].sort());
});

it('every regular expression is one the engine can read', () => {
  const dir = { linux: 'linux64-bin', darwin: 'osx-bin', win32: 'win64-bin' }[process.platform as 'linux']; // prettier-ignore
  const hermesc = join(root, 'node_modules/hermes-compiler/hermesc', dir, 'hermesc');
  const tmp = mkdtempSync(join(tmpdir(), 'regex-'));
  try {
    const js = join(tmp, 'all.js');
    // One regular expression a line, so an error's line says which.
    writeFileSync(js, [...regexes.keys()].map((r) => `(${r});`).join('\n'));
    let errors = '';
    try {
      execFileSync(hermesc, ['-O0', '-emit-binary', '-out', join(tmp, 'all.hbc'), js], {
        stdio: ['ignore', 'ignore', 'pipe'],
      });
    } catch (e) {
      errors = String((e as { stderr?: Buffer }).stderr ?? e);
    }
    const lines = [...errors.matchAll(/all\.js:(\d+):\d+: error: (.*)/g)].map((m) => {
      const r = [...regexes.keys()][+m[1] - 1];
      return `${regexes.get(r)}: ${r} ${m[2]}`;
    });
    expect(regexes.size).toBeGreaterThan(500);
    expect(lines).toEqual([]);
    expect(errors).toBe('');
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
});
