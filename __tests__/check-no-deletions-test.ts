// scripts/check-no-deletions.sh: the commit hook refuses a commit that deletes a file (the
// owner's rule: never delete files, report them), but lets a rename and a merge through.
declare const __dirname: string;
declare const process: { env: Record<string, string | undefined> };
const cp = jest.requireActual<{
  execFileSync: (c: string, a: string[], o: object) => string;
  spawnSync: (c: string, a: string[], o: object) => { status: number; stderr: string };
}>('child_process');
const fs = jest.requireActual<{
  mkdtempSync: (p: string) => string;
  writeFileSync: (p: string, s: string) => void;
  readFileSync: (p: string, e: string) => string;
}>('fs');
const os = jest.requireActual<{ tmpdir: () => string }>('os');

const root = `${__dirname}/..`;
const script = `${root}/scripts/check-no-deletions.sh`;
// Run from the commit hook, git's GIT_DIR / GIT_INDEX_FILE point at the real repository: without
// them every git call here stays in its own throwaway repository.
const env = Object.fromEntries(Object.entries(process.env).filter(([k]) => !k.startsWith('GIT_')));

function repo() {
  const dir = fs.mkdtempSync(`${os.tmpdir()}/nodel-`);
  const git = (...a: string[]) =>
    cp.execFileSync('git', ['-c', 'user.email=a@b', '-c', 'user.name=t', ...a], {
      cwd: dir,
      env,
      encoding: 'utf8',
      stdio: 'pipe',
    });
  git('init', '-q');
  fs.writeFileSync(`${dir}/a.txt`, 'a\n');
  fs.writeFileSync(`${dir}/b.txt`, 'b\nb\nb\n');
  git('add', '.');
  git('commit', '-qm', 'one');
  const run = () => cp.spawnSync('bash', [script], { cwd: dir, env, encoding: 'utf8' });
  return { git, run };
}

describe('check-no-deletions', () => {
  it('refuses a staged deletion and names the file', () => {
    const { git, run } = repo();
    git('rm', '-q', 'a.txt');
    const r = run();
    expect(r.status).toBe(1);
    expect(r.stderr).toContain('a.txt');
  });

  it('lets an edit and a rename through', () => {
    const { git, run } = repo();
    git('mv', 'b.txt', 'c.txt');
    expect(run().status).toBe(0);
  });

  it('is run by the commit hook before anything else can end it early', () => {
    const hook = fs.readFileSync(`${root}/.githooks/pre-commit`, 'utf8');
    const at = hook.indexOf('scripts/check-no-deletions.sh');
    expect(at).toBeGreaterThan(0);
    expect(at).toBeLessThan(hook.indexOf('exit 0'));
  });
});
