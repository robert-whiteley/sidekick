// scripts/app-version-check.mjs: release.yml's plan job picks the version a store build uses:
// app.json's when it is higher than every App Store version Apple has approved or put live, else
// the next patch after the highest approved one (never a failed release over a version bump).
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
const pick = (version: string, store: unknown[]) => run('pickAppVersion', [version, store]);

describe('pickAppVersion', () => {
  it("keeps app.json's version when it is higher than every approved one", () => {
    expect(pick('1.0.5', [v('1.0.4', 'READY_FOR_SALE'), v('1.0.3', 'READY_FOR_SALE')]).r).toEqual({
      version: '1.0.5',
      top: '1.0.4',
    });
  });

  it('builds the next patch when Apple has already approved the version', () => {
    expect(pick('1.0.4', [v('1.0.4', 'PENDING_DEVELOPER_RELEASE')]).r).toEqual({
      version: '1.0.5',
      top: '1.0.4',
    });
    expect(pick('1.1.0', [v('1.1', 'READY_FOR_SALE')]).r).toEqual({ version: '1.1.1', top: '1.1' });
  });

  it("builds the next patch after the live version when app.json's is lower", () => {
    expect(pick('1.0.3', [v('1.0.4', 'READY_FOR_SALE')]).r).toEqual({
      version: '1.0.5',
      top: '1.0.4',
    });
  });

  it.each([
    'READY_FOR_SALE',
    'PENDING_DEVELOPER_RELEASE',
    'PROCESSING_FOR_DISTRIBUTION',
    'PENDING_APPLE_RELEASE',
    'READY_FOR_DISTRIBUTION',
  ])('treats %s as approved', (state) => {
    expect(pick('2.0.0', [v('2.0.0', state)]).r).toEqual({ version: '2.0.1', top: '2.0.0' });
  });

  it('keeps a version only waiting for review or in preparation', () => {
    for (const state of ['WAITING_FOR_REVIEW', 'PREPARE_FOR_SUBMISSION', 'IN_REVIEW', 'REJECTED'])
      expect(pick('1.0.5', [v('1.0.5', state), v('1.0.4', 'READY_FOR_SALE')]).r).toEqual({
        version: '1.0.5',
        top: '1.0.4',
      });
  });

  it('compares numerically, not as text', () => {
    expect(pick('1.0.10', [v('1.0.9', 'READY_FOR_SALE')]).r).toEqual({
      version: '1.0.10',
      top: '1.0.9',
    });
    expect(pick('1.0.9', [v('1.0.10', 'READY_FOR_SALE')]).r).toEqual({
      version: '1.0.11',
      top: '1.0.10',
    });
  });

  it("keeps app.json's version when nothing is approved yet", () => {
    expect(pick('1.0.0', []).r).toEqual({ version: '1.0.0', top: null });
  });

  it('fails an app.json version that is not a version', () => {
    expect(pick('', []).error).toMatch(/not a version/);
  });
});

// app.config.js applies the picked version (SIDEKICK_APP_VERSION) to expo.version.
describe('app.config.js SIDEKICK_APP_VERSION', () => {
  const appConfig =
    jest.requireActual<(a: { config: object }) => { version?: string }>('../app.config.js');
  const base = { name: 'Sidekick', slug: 'sidekick', version: '1.1.0' };
  const saved = process.env.SIDEKICK_APP_VERSION;
  afterEach(() => {
    if (saved === undefined) delete process.env.SIDEKICK_APP_VERSION;
    else process.env.SIDEKICK_APP_VERSION = saved;
  });

  it('sets expo.version when given, and leaves it alone when not', () => {
    process.env.SIDEKICK_APP_VERSION = '1.1.1';
    expect(appConfig({ config: base }).version).toBe('1.1.1');
    process.env.SIDEKICK_APP_VERSION = '';
    expect(appConfig({ config: base }).version).toBe('1.1.0');
  });

  it('refuses something that is not a version', () => {
    process.env.SIDEKICK_APP_VERSION = '1.1.1; rm';
    expect(() => appConfig({ config: base })).toThrow(/SIDEKICK_APP_VERSION/);
  });
});
