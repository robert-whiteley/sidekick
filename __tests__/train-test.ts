// scripts/train-plan.mjs (the planning behind `ship.mjs --train`): the merges into one train,
// bisecting a red train, the squash text, and the lighter per-pull-request checks in the
// workflows. Run for real: node, real git in scratch repositories, no GitHub.
declare const __dirname: string;
const cp = jest.requireActual<{
  spawnSync: (
    c: string,
    a: string[],
    o: object,
  ) => { status: number; stdout: string; stderr: string };
}>('child_process');
const fs = jest.requireActual<{
  mkdtempSync: (p: string) => string;
  writeFileSync: (p: string, s: string) => void;
  readFileSync: (p: string, e: string) => string;
}>('fs');
const os = jest.requireActual<{ tmpdir: () => string }>('os');
const root = `${__dirname}/..`;

function call(fn: string, args: object) {
  const r = cp.spawnSync(
    process.execPath,
    [`${root}/scripts/train-plan.mjs`, 'call', fn, JSON.stringify(args)],
    { encoding: 'utf8' },
  );
  if (r.status !== 0) throw new Error(r.stderr);
  return JSON.parse(r.stdout);
}
const plan = (branches: string[], extra: object = {}) => call('plan', { branches, ...extra });
const names = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'];

describe('planTrain', () => {
  it('a green train is one run of the checks, nothing dropped', () => {
    const r = plan(names);
    expect(r).toMatchObject({ ship: names, dropped: [], runs: 1 });
    expect(r.asked).toEqual([names]);
  });

  it.each([...names.keys()])('finds the one red branch at index %i in about log2(n) runs', (i) => {
    const r = plan(names, { bad: [names[i]] });
    expect(r.dropped).toEqual([names[i]]);
    expect(r.ship).toEqual(names.filter((n) => n !== names[i]));
    // The whole train, three halvings, and the rest once more (not when it was the last one).
    expect(r.runs).toBeLessThanOrEqual(5);
  });

  it('the last branch red needs no run of the rest: that prefix was already green', () => {
    const r = plan(names, { bad: ['h'] });
    expect(r.runs).toBe(4);
  });

  it('several red branches are all found, the order of the others kept', () => {
    const r = plan(names, { bad: ['b', 'g'] });
    expect(r.dropped.sort()).toEqual(['b', 'g']);
    expect(r.ship).toEqual(['a', 'c', 'd', 'e', 'f', 'h']);
  });

  it('two branches that only fail together drop the later one', () => {
    const r = plan(names, { badPairs: [['c', 'f']] });
    expect(r.dropped).toEqual(['f']);
    expect(r.ship).toEqual(['a', 'b', 'c', 'd', 'e', 'g', 'h']);
  });

  it('one branch that is red ships nothing; none is invented', () => {
    expect(plan(['a'], { bad: ['a'] })).toMatchObject({ ship: [], dropped: ['a'] });
    expect(plan([])).toMatchObject({ ship: [], dropped: [] });
  });

  it('a check that could not be decided ends the plan: nothing is dropped on a guess', () => {
    expect(plan(names, { undecided: ['d'], bad: ['d'] }).error).toBe('undecided');
  });
});

describe('the text of a train', () => {
  it('the squash commit lists every pull request, title and number', () => {
    const m = call('message', {
      number: 41,
      prs: [
        { title: 'Fix the camera', number: 12 },
        { title: 'Notes in context', number: 15 },
      ],
      trailer: 'Co-Authored-By: X <x@example.com>',
    });
    expect(m.title).toBe('Train #41: 2 pull requests');
    expect(m.body).toBe(
      '- Fix the camera (#12)\n- Notes in context (#15)\n\nCo-Authored-By: X <x@example.com>',
    );
    expect(call('message', { number: 1, prs: [{ title: 't', number: 2 }] }).title).toBe(
      'Train #1: 1 pull request',
    );
  });

  it('takes branch names and leaves flags and their values', () => {
    expect(
      call('branches', {
        argv: ['x/one', '--dry-run', 'y', '--timeout', '30', 'x/one', '--no-merge'],
      }),
    ).toEqual(['x/one', 'y']);
  });
});

// ---------- merging into one train, real git ----------

// Under a git hook GIT_DIR points at the repository being committed to: never use it here.
const cleanEnv = () =>
  Object.fromEntries(
    Object.entries(process.env).filter(([k]) => !/^GIT_(DIR|INDEX_FILE|WORK_TREE|PREFIX)$/.test(k)),
  ) as Record<string, string>;

function repo() {
  const dir = fs.mkdtempSync(`${os.tmpdir()}/train-git-`);
  const git = (...args: string[]) => {
    const r = cp.spawnSync(
      'git',
      ['-c', 'user.email=t@example.com', '-c', 'user.name=t', '-C', dir, ...args],
      { encoding: 'utf8', env: cleanEnv() },
    );
    if (r.status !== 0) throw new Error(`git ${args.join(' ')}: ${r.stderr}`);
    return r.stdout;
  };
  const write = (f: string, s: string) => fs.writeFileSync(`${dir}/${f}`, s);
  git('init', '-q', '-b', 'main');
  write('ARCHITECTURE.md', 'one\n\ntwo\n\nthree\n');
  write('code.ts', 'const a = 1;\n');
  git('add', '.');
  git('commit', '-q', '-m', 'base');
  const branch = (name: string, files: Record<string, string>) => {
    git('checkout', '-q', '-b', name, 'main');
    for (const [f, s] of Object.entries(files)) write(f, s);
    git('add', '.');
    git('commit', '-q', '-m', name);
    git('checkout', '-q', 'main');
  };
  return { dir, git, branch };
}

describe('mergeInto', () => {
  it('merges clean branches, keeps both sides of a doc conflict, skips a code conflict', () => {
    const { dir, git, branch } = repo();
    branch('one', { 'ARCHITECTURE.md': 'one\n\nfrom one\n\nthree\n', 'new-one.ts': 'x\n' });
    branch('two', { 'ARCHITECTURE.md': 'one\n\nfrom two\n\nthree\n', 'new-two.ts': 'y\n' });
    branch('three', { 'code.ts': 'const a = 2;\n' });
    branch('four', { 'code.ts': 'const a = 3;\n' });
    branch('five', { 'new-five.ts': 'z\n' });
    git('checkout', '-q', '--detach', 'main');

    const r = call('merge', {
      dir,
      entries: ['one', 'two', 'three', 'four', 'five'].map((n) => ({ name: n, ref: n })),
    });
    expect(r.merged.map((e: { name: string }) => e.name)).toEqual(['one', 'two', 'three', 'five']);
    expect(r.skipped).toEqual([{ name: 'four', why: 'conflicts in code.ts', files: ['code.ts'] }]);
    expect(r.docs).toEqual([{ name: 'two', files: ['ARCHITECTURE.md'] }]);
    const doc = fs.readFileSync(`${dir}/ARCHITECTURE.md`, 'utf8');
    expect(doc).toContain('from one');
    expect(doc).toContain('from two');
    expect(doc).not.toContain('<<<<<<<');
    // The skipped branch left nothing behind; the train is clean and has the other three's files.
    expect(git('status', '--porcelain')).toBe('');
    expect(fs.readFileSync(`${dir}/code.ts`, 'utf8')).toBe('const a = 2;\n');
    expect(fs.readFileSync(`${dir}/new-five.ts`, 'utf8')).toBe('z\n');
  });
});

// ---------- lighter checks on a pull request ----------

describe('workflows', () => {
  const read = (f: string) => fs.readFileSync(`${root}/.github/workflows/${f}`, 'utf8');

  it('CodeQL on a pull request: changed JavaScript/TypeScript only, and only a train; always elsewhere', () => {
    const y = read('codeql.yml');
    const listed = [
      ...y
        .slice(y.indexOf('paths:'), y.indexOf('push:') > 0 ? undefined : 0)
        .matchAll(/- '([^']+)'/g),
    ].map((m) => m[1]);
    const src = fs.readFileSync(`${root}/scripts/train-plan.mjs`, 'utf8');
    const exported = [
      ...src.slice(src.indexOf('CODEQL_PATHS = ['), src.indexOf('];')).matchAll(/'([^']+)'/g),
    ].map((m) => m[1]);
    expect(listed).toEqual(exported);
    expect(y).toMatch(/branches: \[main\]/);
    expect(y).toContain('cron:');
    expect(y).toContain("startsWith(github.head_ref, 'train/')");
  });

  it('knows which changes start CodeQL', () => {
    expect(call('codeql', { paths: ['README.md', 'ios/x.swift'] })).toBe(false);
    expect(call('codeql', { paths: ['README.md', 'src/a.tsx'] })).toBe(true);
    expect(call('codeql', { paths: ['scripts/ship.mjs'] })).toBe(true);
    expect(call('codeql', { paths: null })).toBe(true);
  });

  it('CI builds both apps on every push to main and only for native changes on a pull request', () => {
    const y = read('ci.yml');
    expect(y).toContain('if [ "$EVENT" = push ]');
    expect(y).toContain("if: needs.changes.outputs.ios == 'true'");
    expect(y).toContain("if: needs.changes.outputs.android == 'true'");
  });
});
