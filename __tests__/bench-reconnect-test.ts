// bench/limits/lib.sh: when adb over Wi-Fi drops in the middle of a run, the step reconnects
// through scripts/phone.sh and is done again (phone check, 29 Nov: "send not found").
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
}>('fs');
const os = jest.requireActual<{ tmpdir: () => string }>('os');

const root = `${__dirname}/..`;
const tmp = fs.mkdtempSync(`${os.tmpdir()}/bench-`);
const lock = `${tmp}/lock`;
fs.mkdirSync(lock);
const state = `${tmp}/state`; // "device" or "offline"
const field = `${tmp}/field`; // what the composer holds
const log = `${tmp}/log`;
const drop = `${tmp}/drop`; // characters typed before the connection drops ('' = never)

// A fake adb: answers only while the state is "device"; typing can drop part-way.
const adb = `${tmp}/adb`;
fs.writeFileSync(
  adb,
  `#!/usr/bin/env bash
st=$(cat "${state}")
if [ "$1" = get-state ]; then
  [ "$st" = device ] && { echo device; exit 0; }
  echo "error: device offline" >&2; exit 1
fi
[ "$st" = device ] || { echo "error: device offline" >&2; exit 1; }
case "$*" in
  "shell dumpsys window") echo "  mCurrentFocus=Window{1 u0 app.ondevice.sidekick/.MainActivity}" ;;
  "shell dumpsys battery") printf '  level: 80\\n  temperature: 300\\n' ;;
  "exec-out cat "*)
    t=$(cat "${field}"); [ -z "$t" ] && t="Ask Sidekick"
    echo "<hierarchy><node class=\\"android.widget.EditText\\" text=\\"$t\\" content-desc=\\"\\" bounds=\\"[0,1000][800,1100]\\" /><node class=\\"android.view.View\\" text=\\"\\" content-desc=\\"Send\\" bounds=\\"[900,1000][1000,1100]\\" /></hierarchy>" ;;
  "shell input text "*)
    t=\${4//%s/ }
    n=$(cat "${drop}")
    if [ -n "$n" ]; then
      printf '%s' "\${t:0:n}" >>"${field}"; : >"${drop}"; echo offline >"${state}"
      echo "error: device offline" >&2; exit 1
    fi
    printf '%s' "$t" >>"${field}" ;;
  "shell input "*) echo "$*" >>"${log}" ;;
esac
`,
  { mode: 0o755 },
);
// A fake scripts/phone.sh: the phone is back.
const phone = `${tmp}/phone.sh`;
fs.writeFileSync(phone, `echo device >"${state}"; echo reconnect >>"${log}"; echo phone-serial\n`);

function run(script: string, start: { state?: string; field?: string; drop?: string } = {}) {
  fs.writeFileSync(state, start.state ?? 'device');
  fs.writeFileSync(field, start.field ?? '');
  fs.writeFileSync(drop, start.drop ?? '');
  fs.writeFileSync(log, '');
  const r = cp.spawnSync('bash', ['-c', `. "${root}/bench/limits/lib.sh"; ${script}`], {
    encoding: 'utf8',
    env: {
      ...process.env,
      ADB: adb,
      OUT: tmp,
      PHONE_SH: phone,
      RECONNECT_WAIT: '0',
      FOCUS_WAIT: '0',
      SIDEKICK_PHONE_LOCK: lock,
    },
  });
  return {
    status: r.status,
    out: r.stdout.trim(),
    field: fs.readFileSync(field, 'utf8'),
    log: fs.readFileSync(log, 'utf8').trim().split('\n').filter(Boolean),
  };
}

describe('bench/limits/lib.sh over a dropped adb connection', () => {
  it('finds the Send button after reconnecting', () => {
    const r = run('need "| Send |"', { state: 'offline' });
    expect(r).toMatchObject({ status: 0, out: '950 1050', log: ['reconnect'] });
    expect(run('need "| Send |"')).toMatchObject({ status: 0, out: '950 1050', log: [] });
  });

  it('a node that is not there is still not found', () => {
    const r = run('need "| Nothing |" || echo missing');
    expect(r.out).toBe('missing');
  });

  it('taps again when the connection had dropped', () => {
    const r = run(`echo offline >"${state}"; tap 950 1050`);
    expect(r.status).toBe(0);
    expect(r.log).toEqual(['reconnect', 'shell input tap 950 1050']);
  });

  it('types only what is missing after a drop part-way', () => {
    const r = run('typetext "what is the capital of France"', { drop: '11' });
    expect(r.status).toBe(0);
    expect(r.field).toBe('what is the capital of France');
    expect(r.log).toEqual(['reconnect']);
    // A later piece of a long text (long-input.sh): the field is checked against all of it so far.
    const piece = run('typetext " second piece" "first piece second piece"', {
      field: 'first piece',
      drop: '4',
    });
    expect(piece.field).toBe('first piece second piece');
  });

  it('stops when the composer holds something else after reconnecting', () => {
    const r = run('typetext "hello there"', { field: 'other text ', drop: '2' });
    expect(r.status).toBe(3);
  });

  it('gives up when the phone stays away', () => {
    fs.writeFileSync(phone, 'exit 1\n');
    const r = run('RECONNECT_TRIES=2; ensure || echo gone', { state: 'offline' });
    expect(r.out).toBe('gone');
  });
});
