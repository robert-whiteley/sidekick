// The video flows of the emulator checks (scripts/android-emu.sh flows video_*, workflow
// android-emu.yml): the questions and their scoring (scripts/video-fixtures/emu-score.py), and that the
// three places that name the flow groups agree. The flows themselves run on an emulator, in CI.
declare const __dirname: string;
const cp = jest.requireActual<{
  spawnSync: (
    c: string,
    a: string[],
    o: object,
  ) => { status: number; stdout: string; stderr: string };
}>('child_process');
const fs = jest.requireActual<{
  readFileSync: (p: string, e: string) => string;
  readdirSync: (p: string) => string[];
  existsSync: (p: string) => boolean;
}>('fs');

const root = `${__dirname}/..`;
const score = `${root}/scripts/video-fixtures/emu-score.py`;
const py = (...args: string[]) =>
  cp.spawnSync('python3', ['-I', score, ...args], { encoding: 'utf8' });

describe('video emulator flows', () => {
  test('the scoring passes its own self test', () => {
    const r = py('selftest');
    expect(r.stderr).toBe('');
    expect(r.stdout.trim()).toBe('selftest ok');
    expect(r.status).toBe(0);
  });

  test('the groups of the scorer, the script and the workflow are the same', () => {
    const all = py('groups').stdout.trim().split('\n');
    const groups = all.filter((g) => g.startsWith('video_'));
    const chats = all.filter((g) => g.startsWith('chat_'));
    expect(groups.length).toBeGreaterThan(0);
    expect(groups.length + chats.length).toBe(all.length);
    const sh = fs.readFileSync(`${root}/scripts/android-emu.sh`, 'utf8');
    const listed = /^VIDEO_FLOWS=\(([^)]*)\)/m.exec(sh)?.[1].trim().split(/\s+/);
    expect(listed).toEqual(groups);
    const yml0 = fs.readFileSync(`${root}/.github/workflows/android-emu.yml`, 'utf8');
    for (const g of chats) {
      expect(sh).toContain(`flow_${g}() {`);
      expect(yml0).toContain(g);
    }
    for (const g of groups) expect(sh).toContain(`flow_${g}() {`);
    const yml = fs.readFileSync(`${root}/.github/workflows/android-emu.yml`, 'utf8');
    const named = /video = \[([^\]]*)\]/
      .exec(yml)?.[1]
      .match(/'([a-z_]+)'/g)
      ?.map((x) => x.slice(1, -1));
    expect(named).toEqual(groups);
  });

  test('every step names a video and a mode the script handles, and its question', () => {
    const sh = fs.readFileSync(`${root}/scripts/android-emu.sh`, 'utf8');
    for (const g of py('groups').stdout.trim().split('\n')) {
      const lines = py('plan', g).stdout.trim().split('\n');
      expect(lines.length).toBeGreaterThan(0);
      for (const l of lines) {
        const [id, mode, video, , ask] = l.split('\t');
        expect(id).toMatch(/^[A-Z]+[0-9]+[a-z]?$/);
        expect(['live', 'recall', 'typed', 'file', 'chat', 'lock', 'airplane']).toContain(mode);
        expect(sh).toContain(`${mode})`);
        expect(video).toMatch(/^(SK-[A-Z]+-01|-)$/);
        expect(ask.length).toBeGreaterThan(2);
      }
    }
  });

  test('answers are scored against the truth files, with no answer a miss', () => {
    const r = cp.spawnSync(
      'python3',
      ['-I', score, 'score', 'video_keys', '/nonexistent-sk-a', '/nonexistent-sk-b', '/dev/null'],
      {
        encoding: 'utf8',
      },
    );
    expect(r.stdout).toContain('video_keys: 0/4 right, 0 answered');
    expect(r.status).toBe(1);
  });

  test('text outside ASCII is shared in, not typed (adb input text throws on it), and a group stops after two silent steps', () => {
    const sh = fs.readFileSync(`${root}/scripts/android-emu.sh`, 'utf8');
    const typeText = sh.slice(sh.indexOf('type_text() {'), sh.indexOf('keyboard_down() {'));
    expect(typeText).toContain("grep -q '[^ -~]'");
    expect(typeText).toContain('android.intent.action.SEND');
    expect(typeText).toContain('sk-typed.txt');
    // The Japanese chart labels of chat_files stay in the plan.
    const plan = fs.readFileSync(`${root}/scripts/video-fixtures/emu-score.py`, 'utf8');
    expect(plan).toContain('東京 14');
    expect(sh).toContain('questions in a row got no answer');
  });

  test('every CLOUD tag in the retest files names a flow or a workflow that exists', () => {
    const sh = fs.readFileSync(`${root}/scripts/android-emu.sh`, 'utf8');
    let seen = 0;
    for (const f of fs.readdirSync(`${root}/docs/retest`).filter((x) => x.endsWith('.md'))) {
      const text = fs.readFileSync(`${root}/docs/retest/${f}`, 'utf8');
      for (const m of text.matchAll(/\*\*\[CLOUD: ([^\]]*)\]\*\*/g)) {
        const name = m[1].split(/[\s(:,]/)[0];
        const known =
          name === 'video-fixtures' ||
          sh.includes(`flow_${name}() {`) ||
          fs.existsSync(`${root}/.github/workflows/${name}`);
        if (!known)
          throw new Error(`${f}: CLOUD tag names "${name}", which is no flow or workflow`);
        seen++;
      }
    }
    expect(seen).toBeGreaterThan(0);
  });

  test('the list of what needs the phone is made from the tags', () => {
    const r = cp.spawnSync('python3', ['-I', `${root}/scripts/next-local-session.py`], {
      encoding: 'utf8',
    });
    expect(r.status).toBe(0);
    expect(r.stdout).toContain('# The next local session');
    expect(r.stdout).not.toMatch(/\bCLOUD: /);
  });
});
