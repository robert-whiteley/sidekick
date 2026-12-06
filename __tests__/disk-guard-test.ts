// scripts/dedupe-node-modules.py (hardlinks identical files), scripts/disk-guard.sh (the silent
// backstop for a full disk) and scripts/new-worktree.sh (a worktree with linked node_modules),
// run for real in temporary git repositories.
declare const __dirname: string;
declare const process: { env: Record<string, string | undefined> };
type Run = { status: number | null; stdout: string; stderr: string };
const cp = jest.requireActual<{
  spawnSync: (c: string, a: string[], o: object) => Run;
}>('child_process');
const fs = jest.requireActual<{
  mkdtempSync: (p: string) => string;
  mkdirSync: (p: string, o?: object) => void;
  writeFileSync: (p: string, d: string, o?: object) => void;
  readFileSync: (p: string, e: string) => string;
  existsSync: (p: string) => boolean;
  statSync: (p: string) => { ino: number; nlink: number };
  copyFileSync: (a: string, b: string) => void;
  symlinkSync: (t: string, p: string) => void;
  chmodSync: (p: string, m: number) => void;
  utimesSync: (p: string, a: number, m: number) => void;
  readdirSync: (p: string) => string[];
}>('fs');
const os = jest.requireActual<{ tmpdir: () => string }>('os');

const scripts = `${__dirname}/../scripts`;
const tmp = () => fs.mkdtempSync(`${os.tmpdir()}/dg-`);
const run = (cmd: string, args: string[], opts: object = {}) =>
  cp.spawnSync(cmd, args, { encoding: 'utf8', ...opts });
const git = (dir: string, ...args: string[]) => {
  const r = run('git', ['-C', dir, ...args], {
    env: {
      ...process.env,
      GIT_DIR: undefined,
      GIT_WORK_TREE: undefined,
      GIT_INDEX_FILE: undefined,
    },
  });
  if (r.status !== 0) throw new Error(`git ${args.join(' ')}: ${r.stderr}`);
  return r.stdout.trim();
};
const BIG = 'x'.repeat(4000);
const put = (p: string, body: string, mode = 0o644) => {
  fs.mkdirSync(p.replace(/\/[^/]*$/, ''), { recursive: true });
  fs.writeFileSync(p, body, { mode });
  fs.chmodSync(p, mode);
};
const ino = (p: string) => fs.statSync(p).ino;
const dedupe = (...args: string[]) =>
  run('python3', ['-I', `${scripts}/dedupe-node-modules.py`, ...args]);

describe('dedupe-node-modules.py', () => {
  it('links identical files, and only those', () => {
    const a = tmp();
    const b = tmp();
    put(`${a}/p/index.js`, BIG);
    put(`${b}/p/index.js`, BIG);
    put(`${a}/p/other.js`, BIG);
    put(`${b}/p/other.js`, BIG.replace('x', 'y')); // same size, other bytes
    put(`${a}/p/small.js`, 'tiny');
    put(`${b}/p/small.js`, 'tiny'); // under the size floor
    put(`${a}/p/bin.sh`, BIG, 0o755);
    put(`${b}/p/bin.sh`, BIG, 0o644); // other permissions
    fs.symlinkSync(`${a}/p/index.js`, `${b}/p/link.js`);
    const r = dedupe(a, b);
    expect(r.status).toBe(0);
    expect(r.stdout).toBe('linked 1 files, saved 4000 bytes\n');
    expect(ino(`${a}/p/index.js`)).toBe(ino(`${b}/p/index.js`));
    expect(ino(`${a}/p/other.js`)).not.toBe(ino(`${b}/p/other.js`));
    expect(ino(`${a}/p/small.js`)).not.toBe(ino(`${b}/p/small.js`));
    expect(ino(`${a}/p/bin.sh`)).not.toBe(ino(`${b}/p/bin.sh`));
    expect(fs.readdirSync(`${b}/p`).some((f) => f.endsWith('.dedupe-tmp'))).toBe(false);
    // Run again: nothing left to do.
    expect(dedupe(a, b).stdout).toBe('linked 0 files, saved 0 bytes\n');
  });

  it('--dry-run changes nothing; a missing folder is ignored', () => {
    const a = tmp();
    const b = tmp();
    put(`${a}/f.js`, BIG);
    put(`${b}/f.js`, BIG);
    const r = dedupe('--dry-run', a, b, `${a}/nope`);
    expect(r.stdout).toBe('would link 1 files, saved 4000 bytes\n');
    expect(ino(`${a}/f.js`)).not.toBe(ino(`${b}/f.js`));
  });

  it('three folders end as one set of files', () => {
    const d = [tmp(), tmp(), tmp()];
    for (const x of d) put(`${x}/m/a.js`, BIG);
    dedupe(...d);
    expect(new Set(d.map((x) => ino(`${x}/m/a.js`))).size).toBe(1);
    expect(fs.statSync(`${d[0]}/m/a.js`).nlink).toBe(3);
  });
});

/** A repository with the scripts committed, and a linked worktree; returns both paths. */
function repo() {
  const main = tmp();
  git(main, 'init', '-q', '-b', 'main');
  fs.mkdirSync(`${main}/scripts`);
  for (const f of ['disk-guard.sh', 'dedupe-node-modules.py'])
    fs.copyFileSync(`${scripts}/${f}`, `${main}/scripts/${f}`);
  fs.chmodSync(`${main}/scripts/disk-guard.sh`, 0o755);
  git(main, '-c', 'user.email=a@b', '-c', 'user.name=t', 'add', '.');
  git(main, '-c', 'user.email=a@b', '-c', 'user.name=t', 'commit', '-qm', 'x');
  const wt = `${tmp()}/wt`;
  git(main, 'worktree', 'add', '-q', wt, '-b', 'w');
  return { main, wt };
}
const guard = (root: string, env: object = {}) =>
  run('bash', [`${root}/scripts/disk-guard.sh`], {
    env: { ...process.env, HOME: root, npm_config_cache: '', TMPDIR: `${root}/tmpdir`, ...env },
  });
const until = (f: () => boolean) => {
  for (let i = 0; i < 100 && !f(); i++) run('sleep', ['0.1']);
  return f();
};

describe('disk-guard.sh', () => {
  it('repairs core.bare from the main checkout and from a worktree, printing nothing', () => {
    const { main, wt } = repo();
    git(main, 'config', 'core.bare', 'true');
    const r = guard(wt);
    expect(r.stdout + r.stderr).toBe('');
    expect(git(main, 'config', '--get', 'core.bare')).toBe('false');
    git(main, 'config', 'core.bare', 'true');
    expect(guard(main).stdout).toBe('');
    expect(git(main, 'config', '--get', 'core.bare')).toBe('false');
  });

  it('has nothing to do in under 100 ms and prints nothing', () => {
    const { main } = repo();
    const times: number[] = [];
    for (let i = 0; i < 7; i++) {
      const t = Date.now();
      const r = guard(main);
      times.push(Date.now() - t);
      expect(r.stdout + r.stderr).toBe('');
      expect(r.status).toBe(0);
    }
    expect(Math.min(...times)).toBeLessThan(100);
  });

  it('with the disk low: links node_modules across worktrees, clears old caches, keeps new ones', () => {
    const { main, wt } = repo();
    put(`${main}/node_modules/p/a.js`, BIG);
    put(`${wt}/node_modules/p/a.js`, BIG);
    const old = `${main}/.npm/_cacache/content/old`;
    const fresh = `${main}/.npm/_cacache/content/fresh`;
    put(old, 'old');
    put(fresh, 'fresh');
    fs.utimesSync(old, 1, 1);
    put(`${main}/tmpdir/jest_abc/cache`, 'c');
    fs.utimesSync(`${main}/tmpdir/jest_abc`, 1, 1);
    const r = guard(main, { DISK_GUARD_MIN_GB: '100000000', DISK_GUARD_FOREGROUND: '1' });
    expect(r.stdout + r.stderr).toBe('');
    expect(ino(`${main}/node_modules/p/a.js`)).toBe(ino(`${wt}/node_modules/p/a.js`));
    expect(fs.existsSync(old)).toBe(false);
    expect(fs.existsSync(fresh)).toBe(true);
    expect(fs.existsSync(`${main}/tmpdir/jest_abc`)).toBe(false);
  });

  it('detached: returns at once and the work still happens; a second run within 10 minutes does not repeat it', () => {
    const { main, wt } = repo();
    put(`${main}/node_modules/p/a.js`, BIG);
    put(`${wt}/node_modules/p/a.js`, BIG);
    const t = Date.now();
    const r = guard(main, { DISK_GUARD_MIN_GB: '100000000' });
    expect(Date.now() - t).toBeLessThan(2000);
    expect(r.stdout + r.stderr).toBe('');
    expect(
      until(() => ino(`${main}/node_modules/p/a.js`) === ino(`${wt}/node_modules/p/a.js`)),
    ).toBe(true);
    put(`${wt}/node_modules/p/b.js`, BIG);
    put(`${main}/node_modules/p/b.js`, BIG);
    guard(main, { DISK_GUARD_MIN_GB: '100000000', DISK_GUARD_FOREGROUND: '1' });
    expect(ino(`${main}/node_modules/p/b.js`)).not.toBe(ino(`${wt}/node_modules/p/b.js`));
  });

  it('only one runs at a time', () => {
    const { main, wt } = repo();
    put(`${main}/node_modules/p/a.js`, BIG);
    put(`${wt}/node_modules/p/a.js`, BIG);
    const r = run(
      'bash',
      [
        '-c',
        `exec 9>"${main}/.git/disk-guard.lock"; flock -n 9; DISK_GUARD_MIN_GB=100000000 DISK_GUARD_FOREGROUND=1 bash "${main}/scripts/disk-guard.sh" 9>&-; true`,
      ],
      { env: { ...process.env, HOME: main, TMPDIR: `${main}/tmpdir` } },
    );
    // The lock was held by the shell above, so the guard did nothing.
    expect(r.stdout).toBe('');
    expect(ino(`${main}/node_modules/p/a.js`)).not.toBe(ino(`${wt}/node_modules/p/a.js`));
  });
});

describe('new-worktree.sh', () => {
  /** A main checkout with an origin, an installed node_modules, and a fake npm that logs. */
  function world(lockAtInstall: string, lockNow: string) {
    const origin = tmp();
    git(origin, 'init', '-q', '--bare', '-b', 'main');
    const main = tmp();
    git(main, 'init', '-q', '-b', 'main');
    git(main, 'remote', 'add', 'origin', origin);
    fs.mkdirSync(`${main}/scripts`);
    fs.copyFileSync(`${scripts}/new-worktree.sh`, `${main}/scripts/new-worktree.sh`);
    fs.chmodSync(`${main}/scripts/new-worktree.sh`, 0o755);
    fs.writeFileSync(`${main}/package-lock.json`, lockNow);
    git(main, '-c', 'user.email=a@b', '-c', 'user.name=t', 'add', '.');
    git(main, '-c', 'user.email=a@b', '-c', 'user.name=t', 'commit', '-qm', 'x');
    git(main, 'push', '-q', 'origin', 'main');
    put(`${main}/node_modules/p/a.js`, BIG);
    fs.writeFileSync(`${main}/node_modules/.package-lock.json`, lockAtInstall);
    const bin = tmp();
    fs.writeFileSync(
      `${bin}/npm`,
      `#!/bin/sh\necho "$@" >> "${bin}/npm-calls"\nmkdir -p node_modules/p\necho fresh > node_modules/p/a.js\n`,
      { mode: 0o755 },
    );
    return { main, bin };
  }
  const make = (w: { main: string; bin: string }) => {
    const dest = `${tmp()}/wt`;
    const r = run('bash', [`${w.main}/scripts/new-worktree.sh`, dest, 'feature'], {
      env: { ...process.env, PATH: `${w.bin}:${process.env.PATH}` },
    });
    return { dest, r };
  };

  it('links node_modules when the lock file is the installed one: no npm, same files', () => {
    const w = world('{}', '{}');
    const { dest, r } = make(w);
    expect(r.status).toBe(0);
    expect(git(dest, 'branch', '--show-current')).toBe('feature');
    expect(ino(`${dest}/node_modules/p/a.js`)).toBe(ino(`${w.main}/node_modules/p/a.js`));
    expect(fs.existsSync(`${w.bin}/npm-calls`)).toBe(false);
    expect(fs.existsSync(`${dest}/node_modules/.sidekick-lock-sha`)).toBe(true);
  });

  it('runs npm ci when the lock file moved on, and leaves the main checkout alone', () => {
    const w = world('{"old":1}', '{}');
    fs.utimesSync(`${w.main}/node_modules/.package-lock.json`, 1, 1);
    fs.utimesSync(`${w.main}/package-lock.json`, 5, 5);
    const { dest, r } = make(w);
    expect(r.status).toBe(0);
    expect(fs.readFileSync(`${w.bin}/npm-calls`, 'utf8')).toContain('ci');
    expect(ino(`${dest}/node_modules/p/a.js`)).not.toBe(ino(`${w.main}/node_modules/p/a.js`));
    expect(fs.readFileSync(`${w.main}/node_modules/p/a.js`, 'utf8')).toBe(BIG);
  });
});
