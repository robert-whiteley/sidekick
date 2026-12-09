// scripts/requirements-check.mjs: the product requirements ledger (docs/requirements.yml) is
// well formed, `done` items carry evidence that exists, `needs-device` items point at a [DEVICE]
// row, and an open app or release item fails the check (release.yml's gate refuses then).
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
  mkdirSync: (p: string, o?: object) => void;
  writeFileSync: (p: string, s: string) => void;
  readFileSync: (p: string, e: string) => string;
}>('fs');
const os = jest.requireActual<{ tmpdir: () => string }>('os');

const root = `${__dirname}/..`;
const script = `${root}/scripts/requirements-check.mjs`;

function check(args: string[]) {
  return cp.spawnSync(process.execPath, [script, ...args], { encoding: 'utf8' });
}

/** A repo with one ledger and the files its evidence names. */
function repo(ledger: string): string {
  const dir = fs.mkdtempSync(`${os.tmpdir()}/reqs-`);
  fs.mkdirSync(`${dir}/docs/retest`, { recursive: true });
  fs.mkdirSync(`${dir}/__tests__`, { recursive: true });
  fs.writeFileSync(`${dir}/__tests__/a-test.ts`, '');
  fs.writeFileSync(`${dir}/docs/retest/dev.md`, '1. **[DEVICE: the phone]** Try it.\n');
  fs.writeFileSync(`${dir}/docs/retest/emu.md`, '1. **[EMU]** Try it.\n');
  fs.writeFileSync(`${dir}/docs/requirements.yml`, ledger);
  return dir;
}

const item = (fields: string) => `  - id: x-one
    req: 'A thing'
    source: '2026-12-01T10:00:00Z'
${fields}`;
const ledger = (...items: string[]) => `version: 1\nrequirements:\n${items.join('\n')}\n`;

describe('requirements-check', () => {
  it('passes a done item with a PR and an existing test as evidence', () => {
    const r = check([
      '--root',
      repo(
        ledger(
          item(`    kind: app
    status: done
    evidence:
      - 'PR #12'
      - 'test: __tests__/a-test.ts'
    note: 'it''s fine'`),
        ),
      ),
    ]);
    expect(r.stderr).toBe('');
    expect(r.status).toBe(0);
    expect(r.stdout).toContain(
      'requirements: 1 (1 done, 0 open, 0 needs-device, 0 needs-hardware, 0 owner-step, 0 declined-by-owner)',
    );
  });

  it('fails an open app or release item, but not an open process or device-test item', () => {
    for (const kind of ['app', 'release']) {
      const r = check(['--root', repo(ledger(item(`    kind: ${kind}\n    status: open`)))]);
      expect(r.status).toBe(1);
      expect(r.stderr).toContain(`x-one: open ${kind} requirement: A thing`);
    }
    for (const kind of ['process', 'device-test']) {
      const r = check(['--root', repo(ledger(item(`    kind: ${kind}\n    status: open`)))]);
      expect(r.status).toBe(0);
    }
  });

  it('fails done without evidence, or with evidence that names a missing file', () => {
    let r = check(['--root', repo(ledger(item('    kind: app\n    status: done')))]);
    expect(r.status).toBe(1);
    expect(r.stderr).toContain('done without evidence');
    r = check([
      '--root',
      repo(
        ledger(
          item("    kind: app\n    status: done\n    evidence:\n      - 'test: __tests__/gone.ts'"),
        ),
      ),
    ]);
    expect(r.status).toBe(1);
    expect(r.stderr).toContain('__tests__/gone.ts, which does not exist');
    r = check([
      '--root',
      repo(ledger(item("    kind: app\n    status: done\n    evidence:\n      - 'trust me'"))),
    ]);
    expect(r.status).toBe(1);
    expect(r.stderr).toContain('is not "PR #N"');
  });

  it('fails done that has only a PR number or a branch as evidence', () => {
    let r = check([
      '--root',
      repo(ledger(item("    kind: app\n    status: done\n    evidence:\n      - 'PR #12'"))),
    ]);
    expect(r.status).toBe(1);
    expect(r.stderr).toContain('done needs at least one evidence path');
    r = check([
      '--root',
      repo(
        ledger(
          item(
            "    kind: app\n    status: done\n    evidence:\n      - 'test: __tests__/a-test.ts'\n      - 'branch: claude/x'",
          ),
        ),
      ),
    ]);
    expect(r.status).toBe(1);
    expect(r.stderr).toContain('done cannot rest on a branch');
    r = check([
      '--root',
      repo(
        ledger(
          item("    kind: process\n    status: open\n    evidence:\n      - 'branch: claude/x'"),
        ),
      ),
    ]);
    expect(r.status).toBe(0);
  });

  it('needs-device must point at a retest file with a [DEVICE] row', () => {
    const ok = check([
      '--root',
      repo(
        ledger(
          item("    kind: app\n    status: needs-device\n    device: 'docs/retest/dev.md: step 1'"),
        ),
      ),
    ]);
    expect(ok.status).toBe(0);
    const emu = check([
      '--root',
      repo(
        ledger(
          item("    kind: app\n    status: needs-device\n    device: 'docs/retest/emu.md: step 1'"),
        ),
      ),
    ]);
    expect(emu.status).toBe(1);
    expect(emu.stderr).toContain('has no [DEVICE] row');
    const none = check(['--root', repo(ledger(item('    kind: app\n    status: needs-device')))]);
    expect(none.status).toBe(1);
    expect(none.stderr).toContain('needs-device must name its row');
  });

  it('declined-by-owner needs a quote', () => {
    expect(
      check(['--root', repo(ledger(item('    kind: app\n    status: declined-by-owner')))]).status,
    ).toBe(1);
    expect(
      check([
        '--root',
        repo(ledger(item("    kind: app\n    status: declined-by-owner\n    quote: 'no'"))),
      ]).status,
    ).toBe(0);
  });

  it('owner-step and needs-hardware never fail the check, but each must say what it waits for', () => {
    for (const kind of ['app', 'release']) {
      const owner = check([
        '--root',
        repo(
          ledger(
            item(
              `    kind: ${kind}\n    status: owner-step\n    owner_action: 'Fill the form in Play Console'`,
            ),
          ),
        ),
      ]);
      expect(owner.stderr).toBe('');
      expect(owner.status).toBe(0);
      const hw = check([
        '--root',
        repo(
          ledger(
            item(`    kind: ${kind}\n    status: needs-hardware\n    hardware: 'a newer phone'`),
          ),
        ),
      ]);
      expect(hw.status).toBe(0);
    }
    let r = check(['--root', repo(ledger(item('    kind: app\n    status: owner-step')))]);
    expect(r.status).toBe(1);
    expect(r.stderr).toContain('owner-step needs owner_action');
    r = check(['--root', repo(ledger(item('    kind: app\n    status: needs-hardware')))]);
    expect(r.status).toBe(1);
    expect(r.stderr).toContain('needs-hardware needs hardware');
    r = check([
      '--root',
      repo(
        ledger(item("    kind: app\n    status: open\n    owner_action: 'x'\n    hardware: 'y'")),
      ),
    ]);
    expect(r.stderr).toContain('owner_action is only for owner-step');
    expect(r.stderr).toContain('hardware is only for needs-hardware');
  });

  it('rejects malformed entries: duplicate ids, bad kind, status, source or key', () => {
    const r = check([
      '--root',
      repo(
        ledger(
          item("    kind: app\n    status: declined-by-owner\n    quote: 'no'"),
          item("    kind: app\n    status: declined-by-owner\n    quote: 'no'"),
          `  - id: x-two\n    req: 'B'\n    source: 'yesterday'\n    kind: feature\n    status: open`,
          `  - id: x-three\n    req: 'C'\n    source: '2026-12-01'\n    kind: app\n    status: maybe`,
        ),
      ),
    ]);
    expect(r.status).toBe(1);
    expect(r.stderr).toContain('x-one: id used twice');
    expect(r.stderr).toContain('x-two: source must start with the date');
    expect(r.stderr).toContain('x-two: kind must be one of');
    expect(r.stderr).toContain('x-three: status must be one of');
    const unknown = check([
      '--root',
      repo(
        ledger(
          item("    kind: app\n    status: declined-by-owner\n    quote: 'no'\n    owner: 'x'"),
        ),
      ),
    ]);
    expect(unknown.status).toBe(1);
    expect(unknown.stderr).toContain('unknown key "owner"');
  });

  it('--list prints the open, needs-device, needs-hardware and owner-step items', () => {
    const r = check([
      '--list',
      '--root',
      repo(
        ledger(
          item("    kind: process\n    status: open\n    note: 'later'"),
          `  - id: x-two\n    req: 'B'\n    source: '2026-12-01'\n    kind: release\n    status: owner-step\n    owner_action: 'Apply for production in Play Console'`,
          `  - id: x-three\n    req: 'C'\n    source: '2026-12-01'\n    kind: app\n    status: needs-hardware\n    hardware: 'two microphones at once'`,
          `  - id: x-four\n    req: 'D'\n    source: '2026-12-01'\n    kind: app\n    status: done\n    evidence:\n      - 'test: __tests__/a-test.ts'`,
        ),
      ),
    ]);
    expect(r.status).toBe(0);
    expect(r.stdout).toContain('open           process     x-one: A thing');
    expect(r.stdout).toContain('owner-step     release     x-two: B');
    expect(r.stdout).toContain('owner: Apply for production in Play Console');
    expect(r.stdout).toContain('needs-hardware app         x-three: C');
    expect(r.stdout).toContain('waits for: two microphones at once');
    expect(r.stdout).not.toContain('x-four');
  });

  // The real ledger: everything but open app/release items must pass, so a deleted test file, a
  // retest row that lost its tag or a malformed entry fails CI; the open items fail the release.
  it('docs/requirements.yml is well formed and its evidence exists', () => {
    const r = check([]);
    const problems = r.stderr
      .split('\n')
      .filter((l) => l && !l.startsWith('requirements check failed'));
    const other = problems.filter((l) => !/: open (app|release) requirement: /.test(l));
    expect(other).toEqual([]);
    expect(r.stdout).toMatch(/^requirements: \d+ /);
  });

  it('release.yml refuses to release while the requirements check fails', () => {
    const wf = fs.readFileSync(`${root}/.github/workflows/release.yml`, 'utf8');
    const gate = wf.slice(wf.indexOf('\n  gate:'), wf.indexOf('\n  plan:'));
    expect(gate).toContain('node scripts/requirements-check.mjs');
    expect(gate).toContain('node scripts/heavy.mjs gate');
  });
});
