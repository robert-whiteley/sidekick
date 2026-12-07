// scripts/what-to-check.mjs (changed paths → the checks they need) and scripts/ship.mjs (start
// them, wait, merge, release only when asked), run for real against a made-up GitHub
// (scripts/test-support/fake-gh.cjs in place of `gh`).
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
  mkdirSync: (p: string) => void;
  writeFileSync: (p: string, s: string, o?: object) => void;
  readFileSync: (p: string, e: string) => string;
  existsSync: (p: string) => boolean;
}>('fs');
const os = jest.requireActual<{ tmpdir: () => string }>('os');

const root = `${__dirname}/..`;

// ---------- changed paths → checks ----------

function checks(...paths: string[]): { emulator: boolean; benches: string[] } {
  const r = cp.spawnSync(
    process.execPath,
    [`${root}/scripts/what-to-check.mjs`, '--json', '--paths', ...paths],
    { encoding: 'utf8' },
  );
  if (r.status !== 0) throw new Error(r.stderr);
  const { emulator, benches } = JSON.parse(r.stdout);
  return { emulator, benches };
}
const ALL = ['decide', 'fill', 'context', 'sheet', 'webno', 'multi'];
const PROMPTS = ['decide', 'fill', 'context', 'multi'];

describe('what-to-check', () => {
  it.each([
    // Words and housekeeping: CI alone.
    [['README.md', 'docs/RELEASE.md', 'bench/README.md', 'src/notes.md'], false, []],
    [['__tests__/ship-test.ts', 'scripts/checks.mjs', '.github/workflows/ci.yml'], false, []],
    [['fastlane/metadata/android/en-GB/full_description.txt', 'eas.json'], false, []],
    [[], false, []],
    // The sorter, the tools and the prompts: their three benches, and the app on the emulator.
    [['src/engine/decide.ts'], true, PROMPTS],
    [['src/engine/decide-logic.ts'], true, PROMPTS],
    [['src/engine/tools-logic.ts'], true, PROMPTS],
    [['src/engine/prompts.ts'], true, PROMPTS],
    [['src/engine/assistant.ts'], true, PROMPTS],
    [['src/engine/conversation.ts'], true, PROMPTS],
    [['src/engine/app-guide.ts'], true, PROMPTS],
    [['src/engine/settings-registry.ts'], true, PROMPTS],
    [['bench/voice/run.py'], true, PROMPTS],
    // Tables and the web have a bench of their own.
    [['src/files/xlsx-write.ts'], true, ['sheet']],
    [['src/engine/sheet-query.ts'], true, ['sheet']],
    [['src/web/lookup-logic.ts'], true, ['webno']],
    [['src/engine/decide.ts', 'src/web/page.ts', 'src/files/zip.ts'], true, ALL],
    // The rest of the app: the emulator, no bench.
    [['src/ui/Button.tsx'], true, []],
    [['src/engine/conversation-notes.ts'], true, []],
    [['modules/sidekick-native/android/src/main/java/X.kt'], true, []],
    [['plugins/with-thing.js'], true, []],
    [['app.json'], true, []],
    [['scripts/android-emu.sh'], true, []],
    [['.github/workflows/android-emu.yml'], true, []],
    // The benches' own code and workflow: every bench; their cases are in the app too.
    [['bench/llm/replay.ts'], false, ALL],
    [['.github/workflows/model-benches.yml'], false, ALL],
    [['bench/answers/cases.ts'], true, ALL],
    // Packages, and anything no rule knows: everything.
    [['package-lock.json'], true, ALL],
    [['something-new.bin'], true, ALL],
    [['README.md', 'newdir/file.ts'], true, ALL],
  ] as [string[], boolean, string[]][])('%j', (paths, emulator, benches) => {
    expect(checks(...paths)).toEqual({ emulator, benches });
  });
});

// ---------- ship.mjs against a made-up GitHub ----------

type Job = { id: number; name: string; results?: string[]; log?: string[] };
type Run = {
  id: number;
  path: string;
  event?: string;
  script?: string[];
  scripts?: string[][];
  after?: 'merge' | 'pr' | { dispatch: string };
  jobs?: Job[];
};
type Scenario = {
  sha: string;
  pr?: { number: number; head: { ref: string; sha: string }; base: { ref: string } };
  noPrYet?: boolean;
  noAutoMerge?: boolean;
  files: string[];
  runs: Run[];
};
type Call = { method: string; path: string; body?: { ref?: string; inputs?: object } & object };

const SHA = 'a'.repeat(40);
const wf = (f: string) => `.github/workflows/${f}`;
const prOf = (base = 'main') => ({
  number: 7,
  head: { ref: 'my-change', sha: SHA },
  base: { ref: base },
});
const ci = (script = ['in_progress', 'success']): Run => ({ id: 1, path: wf('ci.yml'), script });
const codeql = (): Run => ({ id: 2, path: wf('codeql.yml'), script: ['success'] });
const emu = (script = ['queued', 'in_progress', 'success']): Run => ({
  id: 3,
  path: wf('android-emu.yml'),
  event: 'workflow_dispatch',
  script,
  after: { dispatch: 'android-emu.yml' },
  jobs: [{ id: 31, name: 'flows (chat)' }],
});
const benchRun = (scripts = [['in_progress', 'success']], results = ['success']): Run => ({
  id: 4,
  path: wf('model-benches.yml'),
  event: 'workflow_dispatch',
  scripts,
  after: { dispatch: 'model-benches.yml' },
  jobs: [
    { id: 41, name: 'bench (decide 1/4)' },
    {
      id: 42,
      name: 'bench (fill)',
      log: ['fill: 180/190 right after the retry, 170 on the first try'],
    },
    {
      id: 43,
      name: 'score (decide)',
      results,
      log: ['decide: 190/202 (tune 150/160, held out 40/42)', 'miss: {"id": "k-boil"}', 'noise'],
    },
  ],
});

// The heavy checks that run on main after the merge (main-heavy.yml, codeql.yml).
const mainHeavy = (script = ['success'], id = 8): Run => ({
  id,
  path: wf('main-heavy.yml'),
  event: 'push',
  script,
  after: 'merge',
  jobs: [{ id: id * 10, name: 'benches', results: script.slice(-1) }],
});
const mainCodeql = (script = ['success']): Run => ({
  id: 9,
  path: wf('codeql.yml'),
  event: 'push',
  script,
  after: 'merge',
});

let n = 0;
// These tests are about the heavy checks too, so they run with --heavy unless --light is given
// (the default: CI only, the heavy checks wait for main) and, with --release, main's heavy runs
// are made to exist unless the scenario has its own.
function ship(scenario: Scenario, ...given: string[]) {
  const args = given.includes('--light')
    ? given.filter((a) => a !== '--light')
    : ['--heavy', ...given];
  if (args.includes('--release') && !scenario.runs.some((r) => r.path === wf('main-heavy.yml')))
    scenario = { ...scenario, runs: [...scenario.runs, mainHeavy(), mainCodeql()] };
  const dir = fs.mkdtempSync(`${os.tmpdir()}/ship-`);
  fs.mkdirSync(`${dir}/bin`);
  fs.writeFileSync(
    `${dir}/bin/gh`,
    `#!/bin/sh\nexec "${process.execPath}" "${root}/scripts/test-support/fake-gh.cjs" "$@"\n`,
    { mode: 0o755 },
  );
  fs.writeFileSync(`${dir}/scenario.json`, JSON.stringify(scenario));
  const state = `${dir}/state-${n++}.json`;
  const r = cp.spawnSync(process.execPath, [`${root}/scripts/ship.mjs`, ...args], {
    encoding: 'utf8',
    env: {
      ...process.env,
      PATH: `${dir}/bin:${process.env.PATH}`,
      SHIP_ALLOW_BRANCH_HEAVY: '1',
      GITHUB_REPOSITORY: 'someone/app',
      SHIP_POLL_SECONDS: '0',
      FAKE_GH_SCENARIO: `${dir}/scenario.json`,
      FAKE_GH_STATE: state,
    },
  });
  const calls: Call[] = fs.existsSync(state)
    ? JSON.parse(fs.readFileSync(state, 'utf8')).calls
    : [];
  const changes = calls.filter((c) => c.method !== 'GET');
  return {
    status: r.status,
    out: r.stdout + r.stderr,
    changes,
    started: changes
      .map((c) => /^actions\/workflows\/([^/]+)\/dispatches$/.exec(c.path)?.[1])
      .filter(Boolean),
    merges: changes.filter((c) => /^pulls\/\d+\/merge$/.test(c.path)),
    reruns: changes.filter((c) => /\/rerun(-failed-jobs)?$/.test(c.path)),
  };
}

describe('ship, the default: CI only before the merge', () => {
  it('refuses --heavy on a branch unless it is allowed explicitly', () => {
    const r = cp.spawnSync(process.execPath, [`${root}/scripts/ship.mjs`, 'x', '--heavy'], {
      encoding: 'utf8',
      env: { ...process.env, SHIP_ALLOW_BRANCH_HEAVY: '' },
    });
    expect(r.status).toBe(2);
    expect(r.stderr).toContain('run on main after the merge');
  });

  it('starts no emulator or bench, waits for CI alone, merges', () => {
    const r = ship(
      {
        sha: SHA,
        pr: prOf(),
        files: ['src/engine/decide.ts', 'src/web/page.ts'],
        runs: [ci(), codeql(), emu(), benchRun()],
      },
      'my-change',
      '--light',
    );
    expect(r.status).toBe(0);
    expect(r.started).toEqual([]);
    expect(r.out).toContain('run on main after the merge');
    expect(r.out).not.toContain('CodeQL');
    expect(r.merges).toHaveLength(1);
  });
});

describe('ship', () => {
  it('a change to the docs waits for CI alone and squash-merges', () => {
    const r = ship(
      { sha: SHA, pr: prOf(), files: ['README.md'], runs: [ci(), codeql()] },
      'my-change',
    );
    expect(r.out).toContain('1 changed paths: CI');
    expect(r.out).not.toContain('emulator');
    expect(r.status).toBe(0);
    expect(r.started).toEqual([]);
    expect(r.merges).toEqual([
      { method: 'PUT', path: 'pulls/7/merge', body: { merge_method: 'squash', sha: SHA } },
    ]);
    expect(r.out).toContain('merged pull request 7 into main');
    // GitHub's auto-merge is on first, so the pull request lands even if this command is cut off.
    expect(r.changes[0]).toEqual({
      method: 'PUT',
      path: 'pulls/7/ccr/auto_merge',
      body: { merge_method: 'squash' },
    });
    expect(r.out).toContain('auto-merge on for pull request 7');
  });

  it('a repository that has not allowed auto-merge is said once, and the merge goes on', () => {
    const r = ship(
      { sha: SHA, pr: prOf(), files: ['README.md'], runs: [ci(), codeql()], noAutoMerge: true },
      'my-change',
    );
    expect(r.out).toContain('auto-merge not on for pull request 7: Auto merge is not allowed');
    expect(r.status).toBe(0);
    expect(r.merges).toHaveLength(1);
  });

  it('a change to the sorter and the web starts the emulator and those benches at once', () => {
    const scenario = {
      sha: SHA,
      pr: prOf(),
      files: ['src/engine/decide.ts', 'src/web/page.ts'],
      runs: [ci(), codeql(), emu(), benchRun()],
    };
    const r = ship(scenario, '7');
    expect(r.status).toBe(0);
    expect(r.started).toEqual(['android-emu.yml', 'model-benches.yml']);
    const bench = r.changes.find((c) => c.path.includes('model-benches.yml'));
    expect(bench?.body).toEqual({
      ref: 'my-change',
      inputs: { bench: 'decide,fill,context,webno,multi' },
    });
    // Both were started before anything was waited for.
    expect(r.out.indexOf('benches decide, fill, context, webno: started')).toBeLessThan(
      r.out.indexOf('CI: '),
    );
    expect(r.out).toContain('score decide: 190/202');
    expect(r.out).toContain('score fill: 180/190');
    expect(r.merges).toHaveLength(1);
  });

  it('a failed bench prints its failing lines and nothing is merged', () => {
    const scenario = {
      sha: SHA,
      pr: prOf(),
      files: ['src/engine/prompts.ts'],
      runs: [ci(), codeql(), emu(), benchRun([['in_progress', 'failure']], ['failure'])],
    };
    const r = ship(scenario, 'my-change');
    expect(r.status).toBe(1);
    expect(r.out).toContain('benches › score (decide): failure');
    expect(r.out).toContain('miss: {"id": "k-boil"}');
    expect(r.out).not.toContain('noise');
    expect(r.out).toContain('not merged: benches failed');
    expect(r.reruns).toEqual([]);
    expect(r.merges).toEqual([]);
  });

  it('--retry-failed runs the failed jobs once more, once, then merges', () => {
    const files = ['src/engine/prompts.ts'];
    const twice = benchRun(
      [
        ['in_progress', 'failure'],
        ['in_progress', 'success'],
      ],
      ['failure', 'success'],
    );
    const r = ship(
      { sha: SHA, pr: prOf(), files, runs: [ci(), codeql(), emu(), twice] },
      'my-change',
      '--retry-failed',
    );
    expect(r.status).toBe(0);
    expect(r.reruns.map((c) => c.path)).toEqual(['actions/runs/4/rerun-failed-jobs']);
    expect(r.merges).toHaveLength(1);

    // A bench run that had already failed on this commit before ship was run.
    const old: Run = {
      id: 4,
      path: wf('model-benches.yml'),
      event: 'workflow_dispatch',
      script: ['failure'],
    };
    const never = {
      ...benchRun(
        [['in_progress', 'failure'], ['in_progress', 'failure'], ['success']],
        ['failure'],
      ),
      id: 14,
    };
    const again = ship(
      { sha: SHA, pr: prOf(), files, runs: [ci(), codeql(), emu(), old, never] },
      'my-change',
      '--retry-failed',
    );
    // A fresh run replaces the one that had failed; that one fails too and is retried once only.
    expect(again.started).toContain('model-benches.yml');
    expect(again.reruns.map((c) => c.path)).toEqual(['actions/runs/14/rerun-failed-jobs']);
    expect(again.status).toBe(1);
    expect(again.merges).toEqual([]);
  });

  it('uses a run that is already there for the commit', () => {
    const there = emu(['in_progress', 'success']);
    there.after = undefined;
    const r = ship(
      { sha: SHA, pr: prOf(), files: ['src/ui/Button.tsx'], runs: [ci(), codeql(), there] },
      'my-change',
    );
    expect(r.out).toContain('emulator checks: already there');
    expect(r.started).toEqual([]);
    expect(r.status).toBe(0);
    // A run of chosen flows only is not the whole check: a full one is started.
    const partial: Run = { ...there, id: 5, jobs: [{ id: 51, name: 'flows (chosen)' }] };
    const r2 = ship(
      {
        sha: SHA,
        pr: prOf(),
        files: ['src/ui/Button.tsx'],
        runs: [ci(), codeql(), partial, emu()],
      },
      'my-change',
    );
    expect(r2.started).toEqual(['android-emu.yml']);
    // Nor is a finished run that ran no flows (a push run that stood aside for an earlier one).
    const aside: Run = { ...there, id: 6, script: ['success'], jobs: [{ id: 61, name: 'plan' }] };
    const r3 = ship(
      {
        sha: SHA,
        pr: prOf(),
        files: ['src/ui/Button.tsx'],
        runs: [ci(), codeql(), aside, emu()],
      },
      'my-change',
    );
    expect(r3.started).toEqual(['android-emu.yml']);
  });

  it('CI that had failed earlier on the commit is started again; a failure while waiting is not', () => {
    const failed = {
      id: 1,
      path: wf('ci.yml'),
      scripts: [['failure'], ['in_progress', 'success']],
    };
    const r = ship(
      { sha: SHA, pr: prOf(), files: ['README.md'], runs: [failed, codeql()] },
      'my-change',
    );
    expect(r.reruns.map((c) => c.path)).toEqual(['actions/runs/1/rerun-failed-jobs']);
    expect(r.status).toBe(0);
    const fails = ship(
      {
        sha: SHA,
        pr: prOf(),
        files: ['README.md'],
        runs: [ci(['in_progress', 'failure']), codeql()],
      },
      'my-change',
    );
    expect(fails.status).toBe(1);
    expect(fails.reruns).toEqual([]);
    expect(fails.merges).toEqual([]);
  });

  it('--no-merge and --dry-run change nothing they should not', () => {
    const scenario = {
      sha: SHA,
      pr: prOf(),
      files: ['src/ui/Button.tsx'],
      runs: [ci(), codeql(), emu()],
    };
    const r = ship(scenario, 'my-change', '--no-merge');
    expect(r.status).toBe(0);
    expect(r.started).toEqual(['android-emu.yml']);
    expect(r.merges).toEqual([]);
    const dry = ship(scenario, 'my-change', '--dry-run');
    expect(dry.status).toBe(0);
    expect(dry.out).toContain('CI + emulator checks');
    expect(dry.changes).toEqual([]);
  });

  it('opens the pull request a branch lacks, which starts CI', () => {
    const scenario = {
      sha: SHA,
      pr: prOf(),
      noPrYet: true,
      files: ['docs/x.md'],
      runs: [
        { ...ci(), after: 'pr' as const },
        { ...codeql(), after: 'pr' as const },
      ],
    };
    const r = ship(scenario, 'my-change');
    expect(r.changes[0]).toMatchObject({
      method: 'POST',
      path: 'pulls',
      body: { head: 'my-change', base: 'main' },
    });
    expect(r.status).toBe(0);
    expect(r.merges).toHaveLength(1);
    // With --no-merge a branch is only checked: no pull request is opened for it.
    const only = ship(
      { ...scenario, files: ['src/ui/Button.tsx'], runs: [emu()] },
      'my-change',
      '--no-merge',
    );
    expect(only.changes.map((c) => c.path)).toEqual([
      'actions/workflows/android-emu.yml/dispatches',
    ]);
    expect(only.status).toBe(0);
  });

  const release: Run = {
    id: 8,
    path: wf('release.yml'),
    event: 'workflow_dispatch',
    script: ['in_progress', 'success'],
    after: { dispatch: 'release.yml' },
  };
  const stores: Run = {
    id: 9,
    path: wf('store-status.yml'),
    event: 'workflow_dispatch',
    script: ['success'],
    after: { dispatch: 'store-status.yml' },
    jobs: [
      { id: 91, name: 'status', log: ['Google Play alpha: 1.0.2 (12) completed', 'unrelated'] },
    ],
  };
  const mainCi = (script = ['in_progress', 'success']): Run => ({
    id: 6,
    path: wf('ci.yml'),
    event: 'push',
    script,
    after: 'merge',
  });

  it('--release refuses while a heavy check is red on main, naming it, and goes ahead when they are green', () => {
    const red = ship(
      {
        sha: SHA,
        pr: prOf(),
        files: ['README.md'],
        runs: [ci(), mainCi(), mainHeavy(['failure']), mainCodeql(), release, stores],
      },
      'my-change',
      '--light',
      '--release',
    );
    expect(red.merges).toHaveLength(1);
    expect(red.started).toEqual([]);
    expect(red.status).toBe(1);
    expect(red.out).toContain('is red (benches)');
    expect(red.out).toContain('a heavy check is red on main');
    const ok = ship(
      {
        sha: SHA,
        pr: prOf(),
        files: ['README.md'],
        runs: [ci(), mainCi(), mainHeavy(['success']), mainCodeql(), release, stores],
      },
      'my-change',
      '--light',
      '--release',
    );
    expect(ok.status).toBe(0);
    expect(ok.started).toContain('release.yml');
  });

  it('never starts a release without --release', () => {
    const runs = [ci(), codeql(), emu(), benchRun(), mainCi(), release, stores];
    for (const args of [[], ['--retry-failed'], ['--no-merge'], ['--all'], ['--dry-run']]) {
      const r = ship(
        { sha: SHA, pr: prOf(), files: ['src/engine/decide.ts'], runs },
        'my-change',
        ...args,
      );
      expect(r.started).not.toContain('release.yml');
      expect(r.changes.filter((c) => c.path.includes('release'))).toEqual([]);
    }
  });

  it('--release: after the merge and a green main, starts release.yml on main and prints the stores', () => {
    const runs = [ci(), codeql(), mainCi(), release, stores];
    const r = ship(
      { sha: SHA, pr: prOf(), files: ['README.md'], runs },
      'my-change',
      '--release',
      '--track',
      'alpha',
    );
    expect(r.status).toBe(0);
    const order = r.changes.map((c) => c.path);
    expect(order).toEqual([
      'pulls/7/ccr/auto_merge',
      'pulls/7/merge',
      'actions/workflows/release.yml/dispatches',
      'actions/workflows/store-status.yml/dispatches',
    ]);
    expect(r.changes[2].body).toEqual({ ref: 'main', inputs: { track: 'alpha' } });
    expect(r.out).toContain('Google Play alpha: 1.0.2 (12) completed');
    expect(r.out).not.toContain('unrelated');
  });

  it('--release does not release when a check fails, main is red, or the base is not main', () => {
    const failing = {
      id: 1,
      path: wf('ci.yml'),
      scripts: [['failure'], ['in_progress', 'failure']],
    };
    const red = ship(
      {
        sha: SHA,
        pr: prOf(),
        files: ['README.md'],
        runs: [failing, codeql(), mainCi(), release, stores],
      },
      'my-change',
      '--release',
    );
    expect(red.status).toBe(1);
    expect(red.started).toEqual([]);
    expect(red.merges).toEqual([]);
    const mainRed = ship(
      {
        sha: SHA,
        pr: prOf(),
        files: ['README.md'],
        runs: [ci(), codeql(), mainCi(['in_progress', 'failure']), release, stores],
      },
      'my-change',
      '--release',
    );
    expect(mainRed.merges).toHaveLength(1);
    expect(mainRed.started).toEqual([]);
    expect(mainRed.status).toBe(1);
    const other = ship(
      {
        sha: SHA,
        pr: prOf('merge-final'),
        files: ['README.md'],
        runs: [ci(), codeql(), mainCi(), release, stores],
      },
      'my-change',
      '--release',
    );
    expect(other.merges).toHaveLength(1);
    expect(other.started).toEqual([]);
    expect(other.status).toBe(1);
    // And the flags that make no sense together are refused before anything is asked.
    expect(
      ship({ sha: SHA, pr: prOf(), files: [], runs: [] }, 'my-change', '--release', '--no-merge')
        .status,
    ).toBe(2);
    expect(
      ship({ sha: SHA, pr: prOf(), files: [], runs: [] }, 'my-change', '--track', 'alpha').status,
    ).toBe(2);
    expect(ship({ sha: SHA, pr: prOf(), files: [], runs: [] }).status).toBe(2);
  });
});
