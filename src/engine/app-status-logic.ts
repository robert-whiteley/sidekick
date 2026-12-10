/**
 * Sidekick's own status as lines for the model (the help tool's version, resources and
 * permissions parts): the code reads, the model words the answer. Pure; tested in
 * __tests__/app-status-test.ts. The readings come from app-status.ts.
 */
import type { ChangelogEntry } from '@/content/changelog';

export const STATUS_PARTS = [
  'version',
  'resources',
  'permissions',
  'recent',
  'screen',
  'sources',
] as const;
export type StatusPart = (typeof STATUS_PARTS)[number];

/** What the store said about a newer version (store-update.ts). */
export type StoreState =
  | { state: 'newer'; version?: string }
  | { state: 'current' }
  /** why: offline, not installed from the store, the store gave no answer. */
  | { state: 'unknown'; why: string };

export type QuickFixState = {
  /** The build can take quick fixes at all (not a development build). */
  enabled: boolean;
  /** The "Get quick fixes" setting. */
  wanted: boolean;
  /** Running the app as installed (no fix applied). */
  embedded: boolean;
  /** When the fix now running was published. */
  fixAt: number | null;
  /** A fix was downloaded and applies at the next start. */
  waiting: boolean;
  lastCheckAt: number | null;
};

export type ModelRow = { label: string; bytes: number; installed: boolean; loaded?: boolean };

/** One day's highest memory use, in bytes (the sampler's record, on the phone only). */
export type MemoryDay = { day: string; peak: number };

export const MEMORY_DAYS_KEPT = 30;

const pad = (n: number) => String(n).padStart(2, '0');
export const dayKey = (at: number) => {
  const d = new Date(at);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
};

/**
 * The record with a new reading: one row per day, its highest value, the last [keep] days.
 * Returns the same array when nothing changed (so nothing is written).
 */
export function addMemorySample(
  days: MemoryDay[],
  at: number,
  bytes: number,
  keep = MEMORY_DAYS_KEPT,
): MemoryDay[] {
  if (!(bytes > 0)) return days;
  const day = dayKey(at);
  const last = days[days.length - 1];
  if (last?.day === day) {
    // A rise of under 1% is not worth a write.
    if (bytes <= last.peak * 1.01) return days;
    return [...days.slice(0, -1), { day, peak: Math.round(bytes) }];
  }
  return [...days.filter((d) => d.day < day), { day, peak: Math.round(bytes) }].slice(-keep);
}

export function parseMemoryDays(raw: string | null | undefined): MemoryDay[] {
  try {
    const v = JSON.parse(raw ?? '[]') as unknown;
    if (!Array.isArray(v)) return [];
    return v.filter(
      (d): d is MemoryDay =>
        !!d && typeof d.day === 'string' && typeof d.peak === 'number' && d.peak > 0,
    );
  } catch {
    return [];
  }
}

const GB = 1e9;
export function bytesText(n: number): string {
  if (n >= GB) return `${(n / GB).toFixed(1)} GB`;
  if (n >= 1e6) return `${Math.round(n / 1e6)} MB`;
  return `${Math.max(1, Math.round(n / 1e3))} KB`;
}

const dateText = (at: number) =>
  new Date(at).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });

export function spanText(ms: number): string {
  if (ms < 60_000) return 'under a minute';
  const min = Math.round(ms / 60_000);
  if (min < 60) return `${min} minute${min === 1 ? '' : 's'}`;
  const h = Math.floor(min / 60);
  if (h < 48) return `${h} hour${h === 1 ? '' : 's'}${min % 60 ? ` ${min % 60} min` : ''}`;
  return `${Math.floor(h / 24)} days`;
}

export type VersionReadings = {
  os: 'android' | 'ios';
  version: string | null;
  build: string | null;
  store: StoreState;
  fixes: QuickFixState;
  changelog: ChangelogEntry | null;
  /** The newest entry written, said when this version has none. */
  latest?: ChangelogEntry | null;
};

const storeName = (os: 'android' | 'ios') => (os === 'ios' ? 'the App Store' : 'Google Play');

export function versionLines(r: VersionReadings, now: number): string[] {
  const out: string[] = [];
  out.push(
    r.version
      ? `Version: Sidekick ${r.version}${r.build ? ` (build ${r.build})` : ''} on ${r.os === 'ios' ? 'iPhone' : 'Android'}`
      : 'Version: could not be read',
  );
  const store = storeName(r.os);
  out.push(
    r.store.state === 'newer'
      ? `Up to date: no. A newer version${r.store.version ? ` (${r.store.version})` : ''} is in ${store}; update there`
      : r.store.state === 'current'
        ? `Up to date: yes, checked with ${store} just now: this is the newest version there`
        : `Up to date: unknown. ${store} could not be asked (${r.store.why})`,
  );
  const f = r.fixes;
  if (!f.enabled) out.push('Quick fixes (small updates between store versions): not in this build');
  else {
    const bits = [
      f.wanted ? 'on' : 'off in Settings → Advanced → Get quick fixes',
      f.embedded || !f.fixAt
        ? 'no fix applied, running the version as installed'
        : `running a fix published ${dateText(f.fixAt)}`,
    ];
    if (f.waiting) bits.push('a downloaded fix applies the next time Sidekick starts');
    bits.push(
      f.lastCheckAt
        ? `last checked ${spanText(now - f.lastCheckAt)} ago`
        : 'not checked since Sidekick started (checks on Wi-Fi)',
    );
    out.push(`Quick fixes (small updates between store versions): ${bits.join('; ')}`);
  }
  const note = (c: ChangelogEntry) =>
    `New in ${c.version} (${c.date}): ${c.items.map((i) => i.replace(/\.$/, '')).join('; ')}`;
  if (r.changelog) out.push(note(r.changelog));
  else if (r.latest)
    out.push(
      `No notes are written for this version; the newest notes are for ${r.latest.version}. ${note(r.latest)}`,
    );
  return out;
}

export type ResourceReadings = {
  models: ModelRow[];
  /** Bytes per kind of data, by its name ("Models", "Photos"). */
  storage: { label: string; bytes: number }[];
  disk: { free: number; total: number };
  /** Bytes; null when the phone would not say. */
  memoryNow: number | null;
  memoryPeak: number | null;
  memoryDays: MemoryDay[];
  phoneRam: number | null;
  /** Processor time used, and how long Sidekick has been running. */
  cpuMs: number | null;
  upMs: number | null;
  /** A model download or switch in progress, or waiting, as one plain line (model-updates.ts). */
  update?: string | null;
  /**
   * What is downloaded, what could be, the free space and what can be freed (inventory-logic.ts
   * inventoryLines): given, it says all that in place of the model and storage lines above.
   */
  inventory?: string[];
};

/** The older readings: models installed or not, storage by kind, the phone's free space. */
function modelAndStorageLines(r: ResourceReadings): string[] {
  const out: string[] = [];
  const inst = r.models.filter((m) => m.installed);
  const model = (m: ModelRow) =>
    `${m.label} ${bytesText(m.bytes)}${m.loaded ? ' (loaded in memory now)' : ''}`;
  out.push(
    inst.length
      ? `Models installed (${bytesText(inst.reduce((n, m) => n + m.bytes, 0))} together): ${inst.map(model).join('; ')}`
      : 'Models installed: none yet',
  );
  const missing = r.models.filter((m) => !m.installed);
  if (missing.length)
    out.push(
      `Models not installed: ${missing.map((m) => `${m.label} ${bytesText(m.bytes)}`).join('; ')}`,
    );
  const used = r.storage.filter((s) => s.bytes > 0).sort((a, b) => b.bytes - a.bytes);
  const total = used.reduce((n, s) => n + s.bytes, 0);
  out.push(
    `Storage used by Sidekick: ${bytesText(total)}${used.length ? `: ${used.map((s) => `${s.label} ${bytesText(s.bytes)}`).join(', ')}` : ''}`,
  );
  if (r.disk.total > 0)
    out.push(`Phone storage: ${bytesText(r.disk.free)} free of ${bytesText(r.disk.total)}`);
  return out;
}

export function resourceLines(r: ResourceReadings): string[] {
  const out: string[] = [];
  if (r.inventory?.length) out.push(...r.inventory);
  else out.push(...modelAndStorageLines(r));
  if (r.memoryNow && r.memoryNow > 0) {
    const bits = [`${bytesText(r.memoryNow)} now`];
    if (r.memoryPeak && r.memoryPeak > 0)
      bits.push(`highest since Sidekick started ${bytesText(r.memoryPeak)}`);
    const top = [...r.memoryDays].sort((a, b) => b.peak - a.peak)[0];
    if (top && r.memoryDays.length > 1)
      bits.push(
        `highest in the last ${r.memoryDays.length} days recorded ${bytesText(top.peak)} (on ${top.day})`,
      );
    if (r.phoneRam) bits.push(`the phone has ${bytesText(r.phoneRam)} of memory`);
    out.push(`Memory (RAM) used by Sidekick: ${bits.join('; ')}`);
  } else out.push('Memory (RAM) used by Sidekick: could not be read on this phone');
  if (r.cpuMs !== null && r.upMs && r.upMs > 0)
    out.push(
      `Processor: Sidekick has run for ${spanText(r.upMs)} and used ${spanText(r.cpuMs)} of processor time, ${Math.round((r.cpuMs / r.upMs) * 100)}% of one core on average`,
    );
  if (r.update) out.push(`Model update: ${r.update}`);
  out.push(
    'Battery used by Sidekick: phones do not tell an app its own share; the phone’s Settings → Battery shows it per app',
  );
  return out;
}

export type PermissionReadings = {
  /** Each permission by its plain name, and whether it is allowed. */
  permissions: { name: string; allowed: boolean }[];
  /** Features by plain name, and whether each is switched on. */
  features: { name: string; on: boolean }[];
};

export function permissionLines(r: PermissionReadings): string[] {
  const names = (list: { name: string }[]) => list.map((p) => p.name).join(', ') || 'none';
  return [
    `Permissions allowed: ${names(r.permissions.filter((p) => p.allowed))}`,
    `Permissions not allowed: ${names(r.permissions.filter((p) => !p.allowed))}`,
    `Switched on: ${names(r.features.filter((f) => f.on))}`,
    `Switched off: ${names(r.features.filter((f) => !f.on))}`,
  ];
}

const HEAD: Record<StatusPart, string> = {
  version: 'Sidekick’s version and updates',
  resources: 'What Sidekick uses on this phone',
  permissions: 'What Sidekick is allowed and what is switched on',
  recent: 'What the app itself showed in the chat lately',
  screen: 'What is on the user’s screen right now',
  sources: 'How the last researched or looked-up answer was made',
};

export type ScreenReadings = {
  /** "The user is on the Settings › Camera & audio screen." or empty (the chat). */
  where: string;
  /** The open settings page's settings with their values. */
  values: string[];
  /** Status line, banners, error text, open sheets and dialogs (ui/on-screen.ts). */
  pieces: string[];
  /** Cards and notes still showing in the chat. */
  notes: string[];
};

export const SCREEN_VALUES_MAX = 30;

/** The screen part's lines: where the user is, what is open, what is showing. */
export function screenLines(r: ScreenReadings): string[] {
  const lines: string[] = [];
  lines.push(r.where || 'The user is on the chat screen.');
  if (r.values.length)
    lines.push(
      `Settings on this page, as shown: ${r.values.slice(0, SCREEN_VALUES_MAX).join('; ')}${r.values.length > SCREEN_VALUES_MAX ? '; …' : ''}`,
    );
  lines.push(...r.pieces, ...r.notes);
  if (!r.pieces.length && !r.notes.length)
    lines.push('No banner, status line, error, sheet or dialog is showing.');
  return lines;
}

/** The part of the answer prompt: the lines read just now, and how to answer from them. */
export function statusPart(part: StatusPart, lines: string[]): string {
  return `${HEAD[part]}, read from the app just now:\n${lines.map((l) => `- ${l}`).join('\n')}\nAnswer the question from these lines only, in a sentence or two; give the numbers asked for. If a line says something is unknown or could not be read, say so.\n`;
}

/** Android's permission names in plain words; others are left out (normal, never asked). */
export const ANDROID_PERMISSION_NAMES: Record<string, string> = {
  'android.permission.RECORD_AUDIO': 'microphone',
  'android.permission.CAMERA': 'camera',
  'android.permission.ACCESS_FINE_LOCATION': 'precise location',
  'android.permission.ACCESS_COARSE_LOCATION': 'approximate location',
  'android.permission.ACCESS_BACKGROUND_LOCATION': 'location in the background',
  'android.permission.POST_NOTIFICATIONS': 'showing notifications',
  'android.permission.READ_CONTACTS': 'reading contacts',
  'android.permission.WRITE_CONTACTS': 'changing contacts',
  'android.permission.READ_CALENDAR': 'reading the calendar',
  'android.permission.WRITE_CALENDAR': 'changing the calendar',
  'android.permission.READ_SMS': 'reading texts',
  'android.permission.SEND_SMS': 'sending texts',
  'android.permission.READ_CALL_LOG': 'call history',
  'android.permission.CALL_PHONE': 'starting phone calls',
  'android.permission.ANSWER_PHONE_CALLS': 'answering calls',
  'android.permission.ACTIVITY_RECOGNITION': 'physical activity (steps)',
  'android.permission.BLUETOOTH_CONNECT': 'nearby devices (Bluetooth)',
};

/** The runtime permissions from Android's list ([{name, granted}]), by plain name. */
export function androidPermissions(
  list: { name: string; granted: boolean }[],
): { name: string; allowed: boolean }[] {
  const out = new Map<string, boolean>();
  for (const p of list) {
    const name = ANDROID_PERMISSION_NAMES[p.name];
    if (name) out.set(name, (out.get(name) ?? false) || p.granted);
  }
  return [...out].map(([name, allowed]) => ({ name, allowed }));
}
