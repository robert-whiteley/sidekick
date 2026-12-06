// scripts/precommit-slow-suites.txt: suites the commit hook skips (CI runs them). Keeps the list true.
declare const __dirname: string;
const fs = jest.requireActual<{
  readFileSync: (p: string, e: string) => string;
  existsSync: (p: string) => boolean;
}>('fs');

const root = `${__dirname}/..`;
const entries = fs
  .readFileSync(`${root}/scripts/precommit-slow-suites.txt`, 'utf8')
  .split('\n')
  .map((l) => l.trim().split(/\s+/)[0])
  .filter((l) => l && !l.startsWith('#'));

describe('pre-commit slow suites', () => {
  it('lists only test files that exist, once each, sorted', () => {
    expect(entries.length).toBeGreaterThan(0);
    for (const e of entries) expect(fs.existsSync(`${root}/${e}`)).toBe(true);
    expect(new Set(entries).size).toBe(entries.length);
    expect([...entries].sort()).toEqual(entries);
  });

  it('is read by the hook, which skips them only there', () => {
    const hook = fs.readFileSync(`${root}/.githooks/pre-commit`, 'utf8');
    expect(hook).toContain('scripts/precommit-slow-suites.txt');
    expect(hook).toContain('--testPathIgnorePatterns');
    const ci = fs.readFileSync(`${root}/.github/workflows/ci.yml`, 'utf8');
    expect(ci).not.toContain('precommit-slow-suites');
  });

  it('puts the .nvmrc Node first in the hook and in release.sh', () => {
    for (const f of ['.githooks/pre-commit', 'scripts/release.sh'])
      expect(fs.readFileSync(`${root}/${f}`, 'utf8')).toContain('scripts/use-nvmrc-node.sh');
  });
});
