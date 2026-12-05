// scripts/prune-branches.mjs: which branches it deletes, for a made-up repository, and that its
// workflow pins its actions and can only do what it needs.
declare const __dirname: string;
const cp = jest.requireActual<{
  spawnSync: (c: string, a: string[], o: object) => { status: number; stdout: string };
}>('child_process');
const fs = jest.requireActual<{ readFileSync: (p: string, e: string) => string }>('fs');

const root = `${__dirname}/..`;
const DAY = 86_400_000;
const NOW = Date.UTC(2026, 11, 5);

type Branch = {
  name: string;
  sha: string;
  protected?: boolean;
  merged?: boolean;
  lastActivity?: number | null;
};
type Pull = {
  number: number;
  open: boolean;
  merged: boolean;
  headRef: string | null;
  headSha: string;
  baseRef: string;
};

function decide(branches: Branch[], pulls: Pull[]): Record<string, string> {
  const r = cp.spawnSync('node', [`${root}/scripts/prune-branches.mjs`, '--decide'], {
    input: JSON.stringify({ main: 'main', now: NOW, branches, pulls }),
    encoding: 'utf8',
  });
  expect(r.status).toBe(0);
  const out = JSON.parse(r.stdout) as { name: string; delete: boolean; why: string }[];
  return Object.fromEntries(out.map((d) => [d.name, `${d.delete ? 'delete' : 'keep'}: ${d.why}`]));
}
const pull = (number: number, headRef: string, headSha: string, o: Partial<Pull> = {}): Pull => ({
  number,
  open: false,
  merged: true,
  headRef,
  headSha,
  baseRef: 'main',
  ...o,
});

test('a squash-merged or closed pull request decides, not ancestry', () => {
  const d = decide(
    [
      { name: 'squashed', sha: 'a1', merged: false },
      { name: 'closed', sha: 'b1', merged: false },
      { name: 'pushed-after', sha: 'c2', merged: false },
      { name: 'reused-and-in-main', sha: 'd2', merged: true },
    ],
    [
      pull(1, 'squashed', 'a1'),
      pull(2, 'closed', 'b1', { merged: false }),
      pull(3, 'pushed-after', 'c1'),
      pull(4, 'reused-and-in-main', 'd1'),
    ],
  );
  expect(d.squashed).toBe('delete: merged pull request #1');
  expect(d.closed).toBe('delete: closed pull request #2');
  expect(d['pushed-after']).toBe('keep: pushed to after its pull request closed');
  expect(d['reused-and-in-main']).toBe('delete: in main');
});

test('never main, a protected branch, or the head or base of an open pull request', () => {
  const d = decide(
    [
      { name: 'main', sha: 'm', merged: true, lastActivity: 0 },
      { name: 'release', sha: 'm', protected: true, merged: true, lastActivity: 0 },
      { name: 'open', sha: 'o1', merged: true, lastActivity: 0 },
      { name: 'reopened', sha: 'r1', merged: false },
      { name: 'stack-base', sha: 's1', merged: false },
    ],
    [
      pull(5, 'open', 'o1', { open: true, merged: false }),
      pull(6, 'reopened', 'r1'),
      pull(7, 'reopened', 'r1', { open: true, merged: false }),
      pull(8, 'stack-base', 's1'),
      pull(9, 'stack-top', 't1', { open: true, merged: false, baseRef: 'stack-base' }),
      // A fork's pull request from a branch of the same name is no reason either way.
      pull(10, null as unknown as string, 'm'),
    ],
  );
  expect(d.main).toBe('keep: the default branch');
  expect(d.release).toBe('keep: protected');
  expect(d.open).toBe('keep: open pull request #5');
  expect(d.reopened).toBe('keep: open pull request #7');
  expect(d['stack-base']).toBe('keep: the base of open pull request #9');
});

test('a branch with no pull request goes only when it is in main and not young', () => {
  const d = decide(
    [
      { name: 'work', sha: 'w', merged: false, lastActivity: NOW - 90 * DAY },
      { name: 'new', sha: 'm', merged: true, lastActivity: NOW - DAY },
      { name: 'unknown-age', sha: 'm', merged: true, lastActivity: null },
      { name: 'old', sha: 'm', merged: true, lastActivity: NOW - 4 * DAY },
    ],
    [],
  );
  expect(d.work).toBe('keep: not merged');
  expect(d.new).toBe('keep: no pull request, under 3 days old');
  expect(d['unknown-age']).toBe('keep: no pull request, age unknown');
  expect(d.old).toBe('delete: in main, no pull request');
});

test('the workflow pins its actions, runs main’s script and has a dry run', () => {
  const yml = fs.readFileSync(`${root}/.github/workflows/prune-branches.yml`, 'utf8');
  const uses = [...yml.matchAll(/uses:\s*(\S+)/g)].map((m) => m[1]);
  expect(uses.length).toBeGreaterThan(0);
  for (const u of uses) expect(u).toMatch(/@[0-9a-f]{40}$/);
  expect(yml).toMatch(/permissions:\n {2}contents: write\n/);
  // GitHub's own setting deletes a merged pull request's branch; this is only the sweep.
  expect(yml).not.toMatch(/pull_request:/);
  expect(yml).toMatch(/workflow_dispatch:/);
  expect(yml).toMatch(/dry_run:/);
  expect(yml).toMatch(/schedule:/);
  expect(yml).toContain('ref: ${{ github.event.repository.default_branch }}');
  // The branch name reaches the shell as a variable, never pasted into the script.
  expect(yml).not.toMatch(/run:.*\$\{\{/);
});
