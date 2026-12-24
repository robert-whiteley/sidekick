// The phone retest rows asked on the Android emulator (scripts/emu-rows, docs/PHONE-ROWS.md): the
// scorer's self test, every group plans, every set-up step has a handler, and the script, the
// workflow and the list agree. The rows themselves run on an emulator, in CI.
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
const py = (...args: string[]) =>
  cp.spawnSync('python3', ['-I', `${root}/scripts/emu-rows/rows.py`, ...args], {
    encoding: 'utf8',
  });
const text = (p: string) => fs.readFileSync(`${root}/${p}`, 'utf8');
const groups = () => py('groups').stdout.trim().split('\n');

describe('phone rows on the emulator', () => {
  test('the scorer passes its own self test', () => {
    const r = py('selftest');
    expect(r.stderr).toBe('');
    expect(r.stdout).toContain('selftest ok');
  });

  test('every group plans, and every step has a handler', () => {
    const run = text('scripts/emu-rows/run.sh');
    const shared = text('bench/h2h/emu-run.sh');
    for (const g of groups()) {
      const lines = [py('plan', g).stdout, py('plan', g, 'last').stdout]
        .flatMap((x) => x.trim().split('\n'))
        .filter(Boolean);
      for (const line of lines) {
        const cells = line.split('\t');
        expect(cells).toHaveLength(7);
        for (const s of cells[2] === '-' ? [] : cells[2].split(';')) {
          const kind = s.includes(':') ? `${s.split(':')[0]}:*)` : `${s})`;
          expect([kind, run.includes(kind) || shared.includes(kind)]).toEqual([kind, true]);
        }
        for (const r of cells[5] === '-' ? [] : cells[5].split(','))
          expect([r, run.includes(`    ${r})`) || shared.includes(`    ${r})`)]).toEqual([r, true]);
      }
    }
  });

  test('the flow, the runner and the workflow name the same groups', () => {
    expect(text('scripts/android-emu.sh')).toContain('emu-rows/run.sh');
    const yml = text('.github/workflows/android-emu.yml');
    const named = /rows_groups = \[([^\]]*)\]/
      .exec(yml)?.[1]
      .match(/'([a-z]+)'/g)
      ?.map((x) => x.slice(1, -1));
    expect(named).toEqual(groups());
    expect(yml).toContain('ROWS_GROUP');
  });
});
