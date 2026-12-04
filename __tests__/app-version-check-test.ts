// scripts/app-version-check.mjs: release.yml's plan job fails before an iOS build when app.json's
// version is not higher than every App Store version Apple has approved or put live.
declare const __dirname: string;
const cp = jest.requireActual<{
  spawnSync: (
    c: string,
    a: string[],
    o: object,
  ) => { status: number; stdout: string; stderr: string };
}>('child_process');

const script = `${__dirname}/../scripts/app-version-check.mjs`;

// The pure functions, run in node (the script is an ES module).
function run(fn: string, args: unknown[]): { r?: unknown; error?: string } {
  const p = cp.spawnSync(
    process.execPath,
    [
      '--input-type=module',
      '-e',
      `const m = await import(${JSON.stringify(script)});
       try { console.log(JSON.stringify({ r: m.${fn}(...JSON.parse(process.argv[1])) ?? null })); }
       catch (e) { console.log(JSON.stringify({ error: e.message })); }`,
      JSON.stringify(args),
    ],
    { encoding: 'utf8' },
  );
  if (p.status !== 0) throw new Error(p.stderr);
  return JSON.parse(p.stdout);
}
const v = (versionString: string, appStoreState: string) => ({ versionString, appStoreState });
const check = (version: string, store: unknown[]) => run('checkAppVersion', [version, store]);

describe('checkAppVersion', () => {
  it('passes a version higher than every approved one', () => {
    expect(check('1.0.5', [v('1.0.4', 'READY_FOR_SALE'), v('1.0.3', 'READY_FOR_SALE')]).r).toBe(
      '1.0.4',
    );
  });

  it('fails a version Apple has already approved, naming the next patch', () => {
    const { error } = check('1.0.4', [v('1.0.4', 'PENDING_DEVELOPER_RELEASE')]);
    expect(error).toContain('1.0.4');
    expect(error).toContain('node scripts/changelog.mjs add 1.0.5 notes.txt');
  });

  it('fails a version lower than the live one', () => {
    expect(check('1.0.3', [v('1.0.4', 'READY_FOR_SALE')]).error).toContain(
      'changelog.mjs add 1.0.5 notes.txt',
    );
  });

  it.each([
    'READY_FOR_SALE',
    'PENDING_DEVELOPER_RELEASE',
    'PROCESSING_FOR_DISTRIBUTION',
    'PENDING_APPLE_RELEASE',
    'READY_FOR_DISTRIBUTION',
  ])('treats %s as approved', (state) => {
    expect(check('2.0.0', [v('2.0.0', state)]).error).toBeDefined();
  });

  it('passes a version only waiting for review or in preparation', () => {
    for (const state of ['WAITING_FOR_REVIEW', 'PREPARE_FOR_SUBMISSION', 'IN_REVIEW', 'REJECTED'])
      expect(check('1.0.5', [v('1.0.5', state), v('1.0.4', 'READY_FOR_SALE')]).r).toBe('1.0.4');
  });

  it('compares numerically, not as text', () => {
    expect(check('1.0.10', [v('1.0.9', 'READY_FOR_SALE')]).r).toBe('1.0.9');
    expect(check('1.0.9', [v('1.0.10', 'READY_FOR_SALE')]).error).toContain('add 1.0.11 notes.txt');
  });

  it('passes when nothing is approved yet', () => {
    expect(check('1.0.0', []).r).toBeNull();
  });

  it('fails an app.json version that is not a version', () => {
    expect(check('', []).error).toMatch(/not a version/);
  });
});
