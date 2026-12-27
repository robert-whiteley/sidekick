// bench/llm/timing.py: a slow runner or new cases never fail a bench; slower code does.
declare const __dirname: string;
const cp = jest.requireActual<{
  spawnSync: (c: string, a: string[], o: object) => { status: number; stdout: string };
}>('child_process');
const fs = jest.requireActual<{
  mkdtempSync: (p: string) => string;
  writeFileSync: (p: string, s: string) => void;
}>('fs');
const os = jest.requireActual<{ tmpdir: () => string }>('os');

const dir = fs.mkdtempSync(`${os.tmpdir()}/timing-`);
type Run = {
  /** Seconds the probe takes on this runner. */
  probe?: number;
  cpu?: string;
  /** Passes of case number i, and what one costs in probes. */
  passes?: (i: number) => number;
  cost?: number;
  cases?: number;
};

const timing = (args: string[]) =>
  cp.spawnSync('python3', ['-I', `${__dirname}/../bench/llm/timing.py`, 'decide', ...args], {
    encoding: 'utf8',
    env: { ...process.env, TIMING_BASELINE: `${dir}/baseline.json` },
  });

function run(r: Run, ...args: string[]) {
  const { probe = 0.4, cpu = 'A', passes = (i) => 2 + (i % 2), cost = 2, cases = 40 } = r;
  const times: Record<string, object> = {};
  for (let i = 0; i < cases; i++)
    for (let n = 0; n < passes(i); n++)
      times[`c${i}#${n}`] = { secs: probe * cost, ttft: probe * cost * 0.9, cpu, probe };
  fs.writeFileSync(`${dir}/times.json`, JSON.stringify(times));
  return timing([dir, ...args]);
}

beforeAll(() => {
  // Stored as a cloud session does it: from the line a run prints in its log.
  const printed = run({}).stdout;
  fs.writeFileSync(`${dir}/job.log`, `2026-12-27T00:00:00Z ${printed.split('\n').join('\n2026 ')}`);
  expect(timing(['--from-log', `${dir}/job.log`]).status).toBe(0);
});

test('the same work passes, on a runner three times slower and never seen before too', () => {
  expect(run({}).status).toBe(0);
  const slow = run({ probe: 1.2, cpu: 'B' });
  expect(slow.stdout).toContain('none stored for this processor');
  expect(slow.stdout).toContain('+0%');
  expect(slow.status).toBe(0);
});

test('cases added since, however many passes they take, change nothing', () => {
  expect(run({ cases: 140, passes: (i) => (i < 40 ? 2 + (i % 2) : 6) }).status).toBe(0);
});

test('slower passes fail, on a fast runner too', () => {
  expect(run({ cost: 2.7 }).stdout).toContain('FAIL');
  expect(run({ cost: 2.7 }).status).toBe(1);
  expect(run({ cost: 2.7, probe: 0.2 }).status).toBe(1);
  expect(run({ cost: 2.2 }).status).toBe(0);
});

test('one more pass for the same cases fails', () => {
  expect(run({ passes: (i) => 3 + (i % 2) }).status).toBe(1);
});
