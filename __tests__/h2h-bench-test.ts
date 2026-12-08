// The head-to-head assistant benchmark (bench/h2h): the rubric's self test, the task file's checks
// (fields, reusable licences, setup steps the runners know), and that the emulator flow, its runner
// and the workflow agree. The tasks themselves run on an emulator or a phone, not here.
declare const __dirname: string;
const cp = jest.requireActual<{
  spawnSync: (
    c: string,
    a: string[],
    o: object,
  ) => { status: number; stdout: string; stderr: string };
}>('child_process');
const fs = jest.requireActual<{ readFileSync: (p: string, e: string) => string }>('fs');

const root = `${__dirname}/..`;
const score = `${root}/bench/h2h/score.py`;
const py = (...args: string[]) =>
  cp.spawnSync('python3', ['-I', score, ...args], { encoding: 'utf8' });

type Task = { id: string; setup_steps: string[]; source: { licence: string } };
const tasks: Task[] = JSON.parse(fs.readFileSync(`${root}/bench/h2h/tasks.json`, 'utf8')).tasks;

describe('head-to-head benchmark', () => {
  test('the rubric passes its own self test and the task file validates', () => {
    const r = py('selftest');
    expect(r.stderr).toBe('');
    expect(r.stdout.trim()).toBe('selftest ok');
    expect(py('validate').stdout.trim()).toBe('tasks ok');
  });

  test('every part plans, and every setup step has a handler in the emulator runner', () => {
    const run = fs.readFileSync(`${root}/bench/h2h/emu-run.sh`, 'utf8');
    for (const p of py('parts').stdout.trim().split('\n')) {
      // "speed" times the app itself (h2h_speed), not tasks.
      if (p === 'speed') expect(run).toContain('h2h_speed()');
      else expect(py('plan', p).stdout.trim().length).toBeGreaterThan(0);
    }
    for (const t of tasks)
      for (const s of t.setup_steps) {
        const kind = s.includes(':') && !s.startsWith('after:') ? `${s.split(':')[0]}:*)` : s;
        expect(run).toContain(kind === 'offline' || kind === 'cold_start' ? `${kind})` : kind);
      }
  });

  test('only commercially reusable task text', () => {
    for (const t of tasks)
      expect(t.source.licence).toMatch(/^(MIT|Apache-2\.0|CC-BY-4\.0|own \(Apache-2\.0|method)/);
  });

  test('the flow, the runner and the workflow agree, and the tasks never rebuild the APK', () => {
    const sh = fs.readFileSync(`${root}/scripts/android-emu.sh`, 'utf8');
    expect(sh).toContain('flow_h2h() {');
    expect(sh).toContain('bench/h2h/emu-run.sh');
    const yml = fs.readFileSync(`${root}/.github/workflows/android-emu.yml`, 'utf8');
    const named = /h2h_parts = \[([^\]]*)\]/
      .exec(yml)?.[1]
      .match(/'([a-z-]+)'/g)
      ?.map((x) => x.slice(1, -1));
    expect(named).toEqual(py('parts').stdout.trim().split('\n'));
    expect(yml).toContain('H2H_PART');
    const keys = yml.match(/hashFiles\('src\/\*\*'[^)]*\)/g) ?? [];
    expect(keys.length).toBeGreaterThan(0);
    for (const k of keys) expect(k).toContain("'!bench/h2h/**'");
  });
});
