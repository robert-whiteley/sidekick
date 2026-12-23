/**
 * The phone's state as lines for the model (the phone_info tool): native code reads
 * (PhoneStatus.kt, PhoneStatus.swift), this writes one line per reading, and the model words the
 * answer. A reading the phone did not give is said to be unreadable, never guessed. Pure; tested
 * in __tests__/phone-status-test.ts. Run by phone-status.ts.
 */
export const STATUS_KINDS = [
  'battery',
  'memory',
  'connections',
  'sound',
  'display',
  'device',
  'apps',
] as const;
export type StatusKind = (typeof STATUS_KINDS)[number];

export type Os = 'android' | 'ios';
type Raw = Record<string, unknown>;

const GB = 1e9;
const size = (n: number) =>
  n >= GB ? `${(n / GB).toFixed(1)} GB` : `${Math.max(1, Math.round(n / 1e6))} MB`;

export function span(ms: number): string {
  const min = Math.max(1, Math.round(ms / 60_000));
  if (min < 60) return `${min} minute${min === 1 ? '' : 's'}`;
  const h = Math.floor(min / 60);
  if (h < 48) return `${h} hour${h === 1 ? '' : 's'}${min % 60 ? ` ${min % 60} min` : ''}`;
  const d = Math.floor(h / 24);
  return `${d} days${h % 24 ? ` ${h % 24} hour${h % 24 === 1 ? '' : 's'}` : ''}`;
}

const num = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) ? v : null);
const text = (v: unknown): string => (typeof v === 'string' ? v.trim() : '');
const flag = (v: unknown): boolean | null => (typeof v === 'boolean' ? v : null);
const list = (v: unknown): string[] =>
  Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string' && !!x.trim()) : [];
const onOff = (v: boolean) => (v ? 'on' : 'off');

/** What each platform keeps from apps, said in place of the reading. */
const APPS_CANNOT = (os: Os) =>
  os === 'ios' ? 'iPhone does not let apps read this' : 'Android does not let apps read this';

/** Android's thermal status (0 none … 6 shutdown) in words. */
const THERMAL = [
  'normal',
  'slightly warm',
  'warm',
  'hot',
  'very hot',
  'dangerously hot',
  'shutting down',
];

function batteryLines(r: Raw, os: Os): string[] {
  const out: string[] = [];
  const level = num(r.level);
  out.push(level === null ? 'Battery level: could not be read' : `Battery level: ${level}%`);
  const charging = flag(r.charging);
  if (charging !== null) {
    const via = text(r.plugged);
    const left = num(r.chargeMsLeft);
    out.push(
      r.full === true
        ? 'Charging: plugged in and full'
        : charging
          ? `Charging: yes${via ? `, from ${via}` : ''}${left ? `, full in about ${span(left)}` : ''}`
          : 'Charging: no, running on battery',
    );
    if (!charging) {
      const run = num(r.dischargeMsLeft);
      out.push(
        run
          ? `Time left on battery: about ${span(run)} at the drain of the last minutes (an estimate)`
          : `Time left on battery: ${os === 'ios' ? APPS_CANNOT(os) : 'the phone gave no estimate'}`,
      );
    }
  }
  // Health, temperature and cycles are one line: asked how healthy the battery is, the answer
  // reads all three together (Pixel 5, 7 Dec: the temperature was left out when on a line of its own).
  const health = text(r.health);
  const temp = num(r.tempC);
  const cycles = num(r.cycles);
  out.push(
    `Battery health: ${health || (os === 'ios' ? `${APPS_CANNOT(os)}; it is in Settings → Battery → Battery Health` : 'the phone did not say')}` +
      `${temp !== null ? `; temperature ${temp.toFixed(1)} °C` : ''}${cycles ? `; ${cycles} charge cycles so far` : ''}`,
  );
  const thermal = num(r.thermal);
  if (thermal !== null && THERMAL[thermal])
    out.push(`Phone temperature state: ${THERMAL[thermal]}`);
  const saver = flag(r.saver);
  if (saver !== null)
    out.push(`${os === 'ios' ? 'Low Power Mode' : 'Battery saver'}: ${onOff(saver)}`);
  return out;
}

function memoryLines(r: Raw, os: Os): string[] {
  const out: string[] = [];
  const total = num(r.ramTotal);
  const free = num(r.ramFree);
  out.push(
    total ? `Phone memory (RAM): ${size(total)} in total` : 'Phone memory (RAM): could not be read',
  );
  if (free !== null && total)
    out.push(`Free memory now: ${size(free)} (${Math.round((free / total) * 100)}% of the total)`);
  const forApp = num(r.ramFreeForApp);
  if (forApp !== null)
    out.push(
      `Free memory now: iPhone gives no figure for the whole phone; Sidekick may still take ${size(forApp)}`,
    );
  const low = flag(r.lowMemory);
  if (low !== null) out.push(`Low on memory: ${low ? 'yes, the phone says memory is low' : 'no'}`);
  if (os === 'android')
    out.push(
      'Highest use over time: the phone keeps no record apps can read; Sidekick records its own (ask how much memory Sidekick uses)',
    );
  return out;
}

const BARS = ['very weak', 'weak', 'fair', 'good', 'excellent'];

function connectionLines(r: Raw, os: Os): string[] {
  if (os === 'ios') {
    const out = [
      `Bluetooth, Wi-Fi, mobile data, airplane mode, hotspot, NFC and location switches: ${APPS_CANNOT(os)}; they are in Control Centre and the Settings app`,
    ];
    const net = text(r.network);
    if (net)
      out.push(
        `Internet: ${net === 'none' ? 'not connected' : `connected over ${net === 'wifi' ? 'Wi-Fi' : net === 'mobile' ? 'mobile data' : 'another network'}`}`,
      );
    const saver = flag(r.saver);
    if (saver !== null) out.push(`Low Power Mode: ${onOff(saver)}`);
    return out;
  }
  const out: string[] = [];
  const line = (name: string, v: unknown, more = '') => {
    const b = flag(v);
    out.push(`${name}: ${b === null ? 'could not be read' : onOff(b)}${b ? more : ''}`);
  };
  line('Airplane mode', r.airplane);
  const audio = list(r.bluetoothAudio);
  const devices = list(r.bluetoothDevices);
  const all = [...new Set([...audio, ...devices])];
  line(
    'Bluetooth',
    r.bluetooth,
    all.length
      ? `; connected: ${all.join(', ')}`
      : r.bluetoothDevices === undefined
        ? '; no audio device connected (other kinds of device need the Nearby devices permission to be listed)'
        : '; nothing connected',
  );
  const net = text(r.network);
  const name = text(r.wifiName);
  const bars = num(r.wifiBars);
  line(
    'Wi-Fi',
    r.wifi,
    net === 'wifi'
      ? `, connected${name ? ` to ${name}` : ' (the network’s name needs the location permission and location on)'}${bars !== null && BARS[bars] ? `, signal ${BARS[bars]}` : ''}`
      : ', not connected to a network',
  );
  const type = text(r.mobileType);
  const carrier = text(r.carrier) || text(r.simCarrier);
  line(
    'Mobile data',
    r.mobileData,
    `${type ? `, ${type}` : ''}${net === 'mobile' ? ', in use now' : ''}`,
  );
  if (flag(r.sim) === false) out.push('SIM: none ready');
  else if (carrier) out.push(`Carrier: ${carrier}${r.roaming === true ? ' (roaming)' : ''}`);
  if (net)
    out.push(
      `Internet: ${net === 'none' ? 'not connected' : `connected over ${net === 'wifi' ? 'Wi-Fi' : net === 'mobile' ? 'mobile data' : net}${r.internet === false ? ', but it does not reach the internet' : ''}${r.vpn === true ? ', through a VPN' : ''}`}`,
    );
  out.push(`Hotspot: ${APPS_CANNOT(os)}`);
  const nfc = text(r.nfc);
  out.push(`NFC: ${nfc === 'none' ? 'this phone has none' : nfc || 'could not be read'}`);
  line('Location', r.location);
  line('Data saver', r.dataSaver);
  line('Battery saver', r.saver);
  const dnd = text(r.dnd);
  if (dnd) out.push(`Do Not Disturb: ${dnd}`);
  return out;
}

const STREAMS: [string, string][] = [
  ['media', 'media'],
  ['ring', 'ringtone'],
  ['notification', 'notifications'],
  ['alarm', 'alarms'],
  ['call', 'calls'],
];

function soundLines(r: Raw, os: Os, now: number): string[] {
  const out: string[] = [];
  const v = (r.volumes ?? {}) as Raw;
  const levels = STREAMS.filter(([k]) => num(v[k]) !== null).map(
    ([k, name]) => `${name} ${num(v[k])}%`,
  );
  out.push(levels.length ? `Volume: ${levels.join(', ')}` : 'Volume: could not be read');
  const ringer = text(r.ringer);
  out.push(
    `Ringer mode: ${ringer || (os === 'ios' ? `${APPS_CANNOT(os)} (the switch on the side of the phone)` : 'could not be read')}`,
  );
  const dnd = text(r.dnd);
  out.push(
    `Do Not Disturb: ${dnd || (os === 'ios' ? `${APPS_CANNOT(os)} (Focus is in Control Centre)` : 'could not be read')}`,
  );
  const outputs = list(r.outputs);
  out.push(
    `Headphones or speakers connected: ${outputs.length ? outputs.join(', ') : 'none, sound comes from the phone'}`,
  );
  const playing = flag(r.playing);
  if (playing !== null) out.push(`Sound playing now: ${playing ? 'yes' : 'no'}`);
  const alarm = num(r.nextAlarmAt);
  if (os === 'ios') out.push(`Next alarm: ${APPS_CANNOT(os)}`);
  else
    out.push(
      alarm && alarm > now
        ? `Next alarm: ${new Date(alarm).toLocaleString('en-GB', { weekday: 'long', hour: '2-digit', minute: '2-digit' })} (in ${span(alarm - now)})`
        : alarm === null
          ? 'Next alarm: could not be read'
          : 'Alarms: no alarm is set on this phone',
    );
  return out;
}

function displayLines(r: Raw, os: Os): string[] {
  const out: string[] = [];
  const b = num(r.brightness);
  const auto = flag(r.autoBrightness);
  out.push(
    `Brightness: ${b === null ? 'could not be read' : `${b}%`}${auto === null ? '' : auto ? ', automatic brightness on' : ', automatic brightness off'}`,
  );
  const dark = flag(r.dark);
  out.push(`Dark mode: ${dark === null ? 'could not be read' : onOff(dark)}`);
  const rotate = flag(r.autoRotate);
  out.push(
    `Rotation: ${rotate === null ? (os === 'ios' ? APPS_CANNOT(os) : 'could not be read') : rotate ? 'auto-rotate on (not locked)' : 'locked (auto-rotate off)'}`,
  );
  const timeout = num(r.timeoutMs);
  out.push(
    `Screen turns off after: ${timeout ? (timeout < 60_000 ? `${Math.round(timeout / 1000)} seconds` : span(timeout)) : os === 'ios' ? APPS_CANNOT(os) : 'could not be read'}`,
  );
  const font = num(r.fontScale);
  if (font && Math.abs(font - 1) > 0.01)
    out.push(`Text size: ${Math.round(font * 100)}% of normal`);
  return out;
}

function deviceLines(r: Raw, os: Os): string[] {
  const out: string[] = [];
  const maker = text(r.maker);
  const model = text(r.model);
  out.push(`Phone: ${[maker, model].filter(Boolean).join(' ') || 'could not be read'}`);
  out.push(`System version: ${text(r.os) || 'could not be read'}`);
  const patch = text(r.securityPatch);
  out.push(
    `Security patch: ${patch || (os === 'ios' ? 'part of the iOS version' : 'could not be read')}`,
  );
  const up = num(r.uptimeMs);
  if (up) out.push(`Time since the phone was last restarted: ${span(up)}`);
  const d = (r.defaults ?? {}) as Raw;
  const defaults = Object.keys(d)
    .map((k) => [k, text(d[k])])
    .filter(([, v]) => v)
    .map(([k, v]) => `${k}: ${v}`);
  out.push(
    `Default apps: ${defaults.length ? defaults.join('; ') : os === 'ios' ? APPS_CANNOT(os) : 'could not be read'}`,
  );
  return out;
}

export type AppRow = { label: string; version: string };
const norm = (s: string) => s.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '');
/** Most app names put in one answer's prompt. */
export const APPS_SHOWN = 150;

/** The apps on the phone; [app] given: the ones with that name, with their versions. */
function appLines(r: Raw, os: Os, app: string): string[] {
  if (os === 'ios') return [`Installed apps: ${APPS_CANNOT(os)}`];
  const apps = (Array.isArray(r.apps) ? r.apps : []).filter(
    (a): a is AppRow => !!a && typeof (a as AppRow).label === 'string',
  );
  if (!apps.length) return ['Installed apps: could not be read'];
  const want = norm(app);
  if (want) {
    const hit = apps.filter((a) => norm(a.label).includes(want) || want.includes(norm(a.label)));
    return hit.length
      ? hit
          .slice(0, 10)
          .map((a) => `Installed: ${a.label}${a.version ? `, version ${a.version}` : ''}`)
      : [
          `No installed app with a home-screen icon is called ${app} (${apps.length} apps looked at)`,
        ];
  }
  const names = apps.slice(0, APPS_SHOWN).map((a) => a.label);
  return [
    `Installed apps with a home-screen icon: ${apps.length}`,
    `Their names${apps.length > APPS_SHOWN ? ` (the first ${APPS_SHOWN})` : ''}: ${names.join(', ')}`,
    'Versions: ask about one app by name',
  ];
}

const HEAD: Record<StatusKind, string> = {
  battery: 'The phone’s battery',
  memory: 'The phone’s memory',
  connections: 'The phone’s connections and switches',
  sound: 'The phone’s sound',
  display: 'The phone’s screen',
  device: 'This phone',
  apps: 'Apps on this phone',
};

export function statusLines(
  kind: StatusKind,
  raw: Raw,
  os: Os,
  o: { now?: number; app?: string } = {},
): string[] {
  switch (kind) {
    case 'battery':
      return batteryLines(raw, os);
    case 'memory':
      return memoryLines(raw, os);
    case 'connections':
      return connectionLines(raw, os);
    case 'sound':
      return soundLines(raw, os, o.now ?? Date.now());
    case 'display':
      return displayLines(raw, os);
    case 'device':
      return deviceLines(raw, os);
    case 'apps':
      return appLines(raw, os, o.app ?? '');
  }
}

/** The answer prompt's part: the readings, and how to answer from them. */
export function phoneStatusPart(kind: StatusKind, lines: string[]): string {
  return `${HEAD[kind]}, read from the phone just now:\n${lines.map((l) => `- ${l}`).join('\n')}\nAnswer the question from these lines only, in a sentence or two, with the reading asked for. If a line says something could not be read or that apps may not read it, say that.\n`;
}

export function parseStatus(json: string | null | undefined): Raw {
  try {
    const v = JSON.parse(json ?? '{}') as unknown;
    return v && typeof v === 'object' && !Array.isArray(v) ? (v as Raw) : {};
  } catch {
    return {};
  }
}

/**
 * A battery-health question answered in code, so every figure is said (Pixel 5, 7-8 Dec: the
 * model worded "good, 1863 cycles" and left the temperature out). Null when the phone gave none
 * of the three.
 */
export function batteryHealthReply(r: Raw, os: Os): string | null {
  const health = text(r.health);
  const temp = num(r.tempC);
  const cycles = num(r.cycles);
  const parts = [
    health ? `health ${health}` : '',
    temp !== null ? `temperature ${temp.toFixed(1)} °C` : '',
    cycles ? `${cycles} charge cycles so far` : '',
  ].filter(Boolean);
  if (!parts.length)
    return os === 'ios'
      ? `${APPS_CANNOT(os)}; battery health is in Settings → Battery → Battery Health.`
      : 'The phone did not give its battery health.';
  return `Your battery: ${parts.join(', ')}.`;
}
