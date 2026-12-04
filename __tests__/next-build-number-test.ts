// scripts/next-build-number.mjs: the next release's build number (Android versionCode and iOS
// CFBundleVersion alike) is one more than the highest either store has seen.
declare const __dirname: string;
const cp = jest.requireActual<{
  spawnSync: (
    c: string,
    a: string[],
    o: object,
  ) => { status: number; stdout: string; stderr: string };
}>('child_process');

const script = `${__dirname}/../scripts/next-build-number.mjs`;

// The pure functions, run in node (the script is an ES module).
function run(fn: string, args: unknown[]): { n?: number; error?: string } {
  const r = cp.spawnSync(
    process.execPath,
    [
      '--input-type=module',
      '-e',
      `const m = await import(${JSON.stringify(script)});
       try { console.log(JSON.stringify({ n: m.${fn}(...JSON.parse(process.argv[1])) })); }
       catch (e) { console.log(JSON.stringify({ error: e.message })); }`,
      JSON.stringify(args),
    ],
    { encoding: 'utf8' },
  );
  if (r.status !== 0) throw new Error(r.stderr);
  return JSON.parse(r.stdout);
}
const next = (sources: Record<string, unknown>) => run('nextBuildNumber', [sources]);
const check = (given: unknown, sources: Record<string, unknown>) =>
  run('checkBuildNumber', [given, sources]);

describe('nextBuildNumber', () => {
  it('is one more than the highest number either store has seen', () => {
    // Play at 20 (alpha); App Store builds 17 (live) and 18 (refused upload): 21 on both.
    expect(
      next({
        'Play tracks': [20, 19, '16'],
        'Play uploads': [20, 18, 12],
        'App Store builds': ['17', '16'],
        'App Store build uploads': ['18', '17'],
      }).n,
    ).toBe(21);
  });

  it('counts a refused App Store upload that never became a build', () => {
    expect(
      next({ play: [20], 'App Store builds': ['17'], 'App Store build uploads': ['25'] }).n,
    ).toBe(26);
  });

  it('takes whichever store is ahead', () => {
    expect(next({ play: [30], ios: ['7'] }).n).toBe(31);
    expect(next({ play: [3], ios: ['40'] }).n).toBe(41);
  });

  it('leaves out numbers that are not whole', () => {
    expect(next({ play: [5], ios: ['1.0.3', '', null, 'x', '6'] }).n).toBe(7);
  });

  it('starts at 1 when nothing has been uploaded', () => {
    expect(next({ play: [], ios: [] }).n).toBe(1);
  });

  it('fails when a store could not be read', () => {
    expect(next({ play: [20], ios: null }).error).toMatch(/ios: not read/);
  });
});

// release.yml's build_number input: re-running one platform keeps the first run's number.
describe('checkBuildNumber', () => {
  const stores = { 'Play uploads': [20, 21], 'App Store build uploads': ['20'] };

  it('takes a number neither store has, as given or as text', () => {
    expect(check(22, stores).n).toBe(22);
    expect(check('22', stores).n).toBe(22);
    // Android uploaded 21 and iOS failed before uploading: the iOS re-run is checked against
    // App Store Connect only (scripts/next-build-number.mjs --platform ios), so 21 passes.
    expect(check('21', { 'App Store build uploads': ['20'] }).n).toBe(21);
  });

  it('fails when either store already has it', () => {
    expect(check('21', stores).error).toMatch(/Play uploads already has build number 21/);
    expect(check(20, { play: [], 'App Store build uploads': ['20'] }).error).toMatch(
      /App Store build uploads already has build number 20/,
    );
  });

  it('fails on anything but a positive whole number', () => {
    for (const bad of ['0', '-3', '1.5', 'abc', '', null, '07'])
      expect(check(bad, stores).error).toMatch(/not a positive whole number/);
  });

  it('fails when a store could not be read', () => {
    expect(check('22', { play: [20], ios: null }).error).toMatch(/ios: not read/);
  });
});
