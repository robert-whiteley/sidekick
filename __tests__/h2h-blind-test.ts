// The blind second grading's anonymiser (bench/h2h/blind-pixel.py): app names, branding and
// self-references must be gone before a grader sees an answer.
declare const __dirname: string;
const cp = jest.requireActual<{
  spawnSync: (
    c: string,
    a: string[],
    o: object,
  ) => { status: number; stdout: string; stderr: string };
}>('child_process');

describe('blind grading anonymiser', () => {
  test('strips names and self-references and drops interface text', () => {
    const r = cp.spawnSync(
      'python3',
      ['-I', `${__dirname}/../bench/h2h/blind-pixel.py`, 'selftest'],
      {
        encoding: 'utf8',
      },
    );
    expect(r.stderr).toBe('');
    expect(r.stdout.trim()).toBe('selftest ok');
  });
});
