// The release check that a blind run exists (scripts/blind-presence.mjs). Never reads what a run found.
// The script is an ES module: it is run by node, as release.yml runs it.
declare const __dirname: string;
const cp = jest.requireActual<{
  spawnSync: (c: string, a: string[], o: object) => { status: number; stdout: string };
}>('child_process');
const script = `${__dirname}/../scripts/blind-presence.mjs`;

const lib = `${__dirname}/../scripts/blind-lib.mjs`;
const call = (expr: string): unknown => {
  const r = cp.spawnSync(
    'node',
    [
      '--input-type=module',
      '-e',
      `import * as m from ${JSON.stringify(`file://${script}`)}; import * as l from ${JSON.stringify(`file://${lib}`)}; console.log(JSON.stringify(${expr}))`,
    ],
    { encoding: 'utf8' },
  );
  expect(r.status).toBe(0);
  return JSON.parse(r.stdout);
};

const files = JSON.stringify([
  'blind/runs/2026-12-14-3f9a1c2d.json',
  'blind/runs/sample-aaaaaaaa.json',
  'blind/runs/README.txt',
]);

describe('blind presence check', () => {
  it('reads the commit from a run file and ignores the sample round', () => {
    expect(
      call(
        `[m.runSha('blind/runs/2026-12-14-3f9a1c2d.json'), m.runSha('blind/runs/sample-aaaaaaaa.json'), m.runSha('x.txt')]`,
      ),
    ).toEqual(['3f9a1c2d', null, null]);
  });

  it('accepts a run for this very commit', () => {
    expect(call(`m.covering(${files}, '3f9a1c2d${'0'.repeat(32)}', () => false)`)).toEqual({
      sha: '3f9a1c2d',
      exact: true,
      round: '2026-12-14',
    });
  });

  it('accepts an older run only when nothing of the app changed since', () => {
    const rel = 'b'.repeat(40);
    expect(call(`m.covering(${files}, '${rel}', () => true)`)).toEqual({
      sha: '3f9a1c2d',
      exact: false,
      round: '2026-12-14',
    });
    expect(call(`m.covering(${files}, '${rel}', () => false)`)).toBeNull();
  });

  it('does not count the sample round, and says what to do when there is none', () => {
    expect(
      call(`m.covering(['blind/runs/sample-aaaaaaaa.json'], '${'a'.repeat(40)}', () => true)`),
    ).toBeNull();
    expect(call('m.MISSING')).toBe(
      'No blind run for this build: run the blind round first (docs/BLIND-TESTING.md)',
    );
  });

  describe('findings that block', () => {
    const f = (o: object) => JSON.stringify([{ id: 'x', summary: 's', ...o }]);
    const blocks = (list: string) => call(`l.blocking(l.classify(${list}))`) as number;

    it('an open finding blocks; an empty list does not', () => {
      expect(blocks('[]')).toBe(0);
      expect(blocks(f({ status: 'open', needs_owner: null }))).toBe(1);
    });

    it('fixed needs the judge re-run, owner-decided a date, model-limit evidence and the owner', () => {
      expect(blocks(f({ status: 'fixed' }))).toBe(1);
      expect(blocks(f({ status: 'fixed', confirmed_run: '123456' }))).toBe(0);
      expect(blocks(f({ status: 'owner-decided' }))).toBe(1);
      expect(blocks(f({ status: 'owner-decided', owner_decided: '2026-12-14' }))).toBe(0);
      expect(blocks(f({ status: 'model-limit' }))).toBe(1);
      expect(blocks(f({ status: 'model-limit', evidence: ['bench-1'] }))).toBe(1);
      expect(
        blocks(f({ status: 'model-limit', evidence: ['bench-1'], owner_decided: '2026-12-14' })),
      ).toBe(0);
    });

    it('an unanswered needs_owner blocks whatever the status, an answered one does not', () => {
      expect(blocks(f({ status: 'fixed', confirmed_run: '1', needs_owner: 'feature' }))).toBe(1);
      expect(
        blocks(
          f({
            status: 'fixed',
            confirmed_run: '1',
            needs_owner: 'feature',
            owner_decided: '2026-12-14',
          }),
        ),
      ).toBe(0);
      expect(blocks(f({ status: 'open', needs_owner: 'maybe' }))).toBe(1);
    });

    it('groups them: fix now, tradeoff, feature, model limit', () => {
      const list = JSON.stringify([
        { id: 'a', status: 'open', needs_owner: null },
        { id: 'b', status: 'open', needs_owner: 'tradeoff' },
        { id: 'c', status: 'open', needs_owner: 'feature' },
        { id: 'd', status: 'model-limit', evidence: ['r'] },
      ]);
      expect(call(`Object.values(l.classify(${list})).map((x) => x.length)`)).toEqual([
        1, 1, 1, 1, 0, 0, 0,
      ]);
    });

    it('a theme tally never blocks; a raised feature candidate waits for the owner; counts add up across rounds', () => {
      const list = JSON.stringify([
        { round: 'r1', kind: 'theme-tally', theme: 'labels', count: 1 },
        { round: 'r2', kind: 'theme-tally', theme: 'labels', count: 2 },
        {
          round: 'r2',
          id: 'c',
          kind: 'feature-candidate',
          theme: 'labels',
          count: 2,
          status: 'open',
          needs_owner: 'feature',
        },
      ]);
      expect(call(`l.blocking(l.classify(${list}))`)).toBe(1);
      expect(call(`l.themes(${list})`)).toEqual([
        { theme: 'labels', count: 3, rounds: 2, raised: true, owner: false },
      ]);
      expect(
        call(`l.blocking(l.classify(${JSON.stringify([{ kind: 'theme-tally', theme: 't' }])}))`),
      ).toBe(0);
    });
  });
});
