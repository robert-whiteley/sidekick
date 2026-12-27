// bench/llm/timing.py: more passes for the same cases or slower passes fail a bench; new cases,
// another processor or a missing baseline never do.
declare const __dirname: string;
const cp = jest.requireActual<{
  spawnSync: (c: string, a: string[], o: object) => { status: number; stdout: string };
}>('child_process');
const fs = jest.requireActual<{
  mkdtempSync: (p: string) => string;
  writeFileSync: (p: string, s: string) => void;
  readFileSync: (p: string, e: string) => string;
}>('fs');
const os = jest.requireActual<{ tmpdir: () => string }>('os');

const dir = fs.mkdtempSync(`${os.tmpdir()}/timing-`);
type Run = {
  cpu?: string;
  secs?: number;
  /** Passes of case number i. */
  passes?: (i: number) => number;
  cases?: number;
};

const timing = (args: string[], baseline = 'baseline.json') =>
  cp.spawnSync('python3', ['-I', `${__dirname}/../bench/llm/timing.py`, ...args], {
    encoding: 'utf8',
    env: { ...process.env, TIMING_BASELINE: `${dir}/${baseline}`, TIMING_LOG: `${dir}/job.log` },
  });

function run(r: Run, baseline?: string) {
  const { cpu = 'A', secs = 1, passes = (i) => 2 + (i % 2), cases = 40 } = r;
  const times: Record<string, object> = {};
  for (let i = 0; i < cases; i++)
    for (let n = 0; n < passes(i); n++) times[`c${i}#${n}`] = { secs, cpu };
  fs.writeFileSync(`${dir}/times.json`, JSON.stringify(times));
  return timing(['decide', dir], baseline);
}

/** Stores a run as the baseline, from the lines it prints in its job's log. */
function refresh(r: Run, id: string, pr: string) {
  const printed = run(r).stdout.split('\n').join('\n2026-12-27T00:00:00Z ');
  fs.writeFileSync(`${dir}/job.log`, printed);
  return timing(['--refresh', id, '--pr', pr, '--reason', 'meant to cost more']);
}

beforeAll(() => {
  expect(refresh({}, '1', '708').status).toBe(0);
});

test('the same work passes', () => {
  expect(run({}).status).toBe(0);
});

test('only the cases both runs have are compared', () => {
  const more = run({ cases: 140, passes: (i) => (i < 40 ? 2 + (i % 2) : 9) });
  expect(more.stdout).toContain('over the 40 cases in both runs');
  expect(more.status).toBe(0);
});

test('over 25% more passes for the same cases fails, with both numbers', () => {
  const r = run({ passes: (i) => 4 + (i % 2) });
  expect(r.stdout).toContain('FAIL, 4.50 model passes a case against 2.50 stored (+80%');
  expect(r.status).toBe(1);
});

test('over 25% more seconds a pass fails, with both numbers', () => {
  const r = run({ secs: 1.3 });
  expect(r.stdout).toContain('FAIL, 1.300 s a pass against 1.000 stored (+30%');
  expect(r.status).toBe(1);
  expect(run({ secs: 1.2 }).status).toBe(0);
});

test('an unknown processor is checked on passes only, and says so', () => {
  const r = run({ cpu: 'B', secs: 3 });
  expect(r.stdout).toContain('no stored figure for B (3.0 s a pass), checked on passes only');
  expect(r.status).toBe(0);
  expect(run({ cpu: 'B', passes: () => 5 }).status).toBe(1);
});

test('with no baseline a bench is only reported', () => {
  const r = run({ secs: 9, passes: () => 9 }, 'none.json');
  expect(r.stdout).toContain('no baseline yet (reported only)');
  expect(r.status).toBe(0);
});

test('a refresh shows old and new, records why and keeps other processors', () => {
  const r = refresh({ cpu: 'B', secs: 2, passes: () => 5 }, '2', '672');
  expect(r.stdout).toMatch(/passes a case \(all\) +2\.50 +5\.00/);
  expect(r.stdout).toMatch(/s a pass, A +1\.000 +-/);
  expect(JSON.parse(fs.readFileSync(`${dir}/baseline.json`, 'utf8')).decide).toMatchObject({
    run: 2,
    pr: 672,
    reason: 'meant to cost more',
    secs: { A: 1, B: 2 },
  });
  expect(timing(['--refresh', '2']).status).toBe(1);
});
