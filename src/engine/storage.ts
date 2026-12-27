/**
 * Storage: what uses space, how fast this user fills it, when it will run out, and what to
 * delete first (docs/PLAN-v2.md "Storage"). Pure logic, tested; storage-monitor.ts measures the
 * phone and acts on it.
 *
 * Rules: always leave a reserve free for the phone (Recommended 5% of the phone, between 2 and 4 GB); when space is
 * tight the oldest video goes first, then camera stills older than their keep period; text,
 * vectors and photos the user asked about are never deleted without asking.
 */
import { isArchive } from './models';

export type StorageKind = 'video' | 'stills' | 'photos' | 'audio' | 'text' | 'models';

export const KIND_LABELS: Record<StorageKind, string> = {
  // Three different things, kept apart: real video recordings, the camera timeline's frames
  // (what Context › Seeing keeps to answer "what did you see?") and photos taken or sent.
  video: 'Video recordings',
  stills: 'Camera timeline frames',
  photos: 'Photos taken or sent',
  audio: 'Conversation audio',
  text: 'Text and memory index',
  models: 'AI models',
};

export type Usage = Record<StorageKind, number>;

/** How many files each kind holds (video clips, timeline frames, photos, audio clips). */
export type Counts = Partial<Record<StorageKind, number>>;

/** The unit a count is in, by kind ("3 recordings", "1,204 frames", "12 photos"). */
const UNITS: Partial<Record<StorageKind, [string, string]>> = {
  video: ['recording', 'recordings'],
  stills: ['frame', 'frames'],
  photos: ['photo', 'photos'],
  audio: ['clip', 'clips'],
};

/** "1,204 frames" for a kind that counts files; null for the rest (text, models). */
export function countLabel(kind: StorageKind, n: number | undefined): string | null {
  const u = UNITS[kind];
  if (!u || n === undefined) return null;
  return `${n.toLocaleString('en')} ${n === 1 ? u[0] : u[1]}`;
}

/** One line of the Storage list: the kind's name, how many, and the size. */
export function storageLine(kind: StorageKind, usage: Usage, counts: Counts): string {
  const n = countLabel(kind, counts[kind]);
  return `${KIND_LABELS[kind]}${n ? ` · ${n}` : ''} · ${formatBytes(usage[kind])}`;
}

export const EMPTY_USAGE: Usage = { video: 0, stills: 0, photos: 0, audio: 0, text: 0, models: 0 };

const GB = 1e9;
const DAY = 86_400_000;

/** Space always left free for the phone itself. */
export function recommendedReserve(totalBytes: number): number {
  return Math.min(4 * GB, Math.max(2 * GB, 0.05 * totalBytes));
}

export type KeepPeriods = { videoKeepHours: number; audioKeepDays: number; stillsKeepDays: number };

/**
 * Recommended keep periods by phone storage size. Video is ~0.5 GB per hour of live camera,
 * speech audio ~20 MB a day, stills small; text and vectors are kept for good.
 */
export function recommendedKeep(totalBytes: number): KeepPeriods {
  if (totalBytes >= 400 * GB)
    return { videoKeepHours: 72, audioKeepDays: 365, stillsKeepDays: 365 };
  if (totalBytes >= 200 * GB)
    return { videoKeepHours: 48, audioKeepDays: 180, stillsKeepDays: 180 };
  if (totalBytes >= 100 * GB) return { videoKeepHours: 24, audioKeepDays: 90, stillsKeepDays: 90 };
  return { videoKeepHours: 8, audioKeepDays: 30, stillsKeepDays: 30 };
}

/** One measurement a day (the day's last), so the use rate comes from real use. */
export type Sample = { at: number; usage: Usage };

function dayOf(at: number): string {
  const d = new Date(at);
  return `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
}

/** Keeps one sample per day (the newest) for the last [keepDays] days. */
export function addSample(samples: Sample[], s: Sample, keepDays = 60): Sample[] {
  const out = samples.filter((x) => dayOf(x.at) !== dayOf(s.at) && s.at - x.at < keepDays * DAY);
  return [...out, s].sort((a, b) => a.at - b.at);
}

/**
 * Bytes added per day by this user's use, or null before a day of history. Only growth counts:
 * a drop (cleanup, deleting memories) says nothing about how fast new things arrive.
 */
export function dailyRate(samples: Sample[]): number | null {
  if (samples.length < 2) return null;
  const span = samples[samples.length - 1].at - samples[0].at;
  if (span < 0.8 * DAY) return null;
  let added = 0;
  for (let i = 1; i < samples.length; i++) {
    const kinds = Object.keys(EMPTY_USAGE) as StorageKind[];
    for (const k of kinds) {
      if (k === 'models') continue;
      added += Math.max(0, samples[i].usage[k] - samples[i - 1].usage[k]);
    }
  }
  return (added / span) * DAY;
}

/** Forecasts plan with this much headroom on the measured rate. */
export const SAFETY_MARGIN = 1.5;
/** Warn when the space left lasts less than this. */
export const WARN_DAYS = 7;

export type Forecast =
  | { status: 'unknown'; text: string }
  | { status: 'ok' | 'soon'; daysLeft: number; text: string }
  | { status: 'tight'; shortBy: number; text: string };

export function forecast(freeBytes: number, reserveBytes: number, rate: number | null): Forecast {
  const usable = freeBytes - reserveBytes;
  if (usable <= 0)
    return {
      status: 'tight',
      shortBy: -usable,
      text: 'Less space free than the phone needs; older video is being cleared.',
    };
  if (rate == null) return { status: 'unknown', text: 'Forecast available after 1 day of use' };
  if (rate <= 0)
    return { status: 'ok', daysLeft: Infinity, text: 'Plenty of space at your current use' };
  const daysLeft = usable / (rate * SAFETY_MARGIN);
  const when =
    daysLeft > 730
      ? 'more than 2 years'
      : daysLeft > 60
        ? `about ${Math.round(daysLeft / 30)} months`
        : `about ${Math.max(1, Math.floor(daysLeft))} day${Math.floor(daysLeft) === 1 ? '' : 's'}`;
  return {
    status: daysLeft < WARN_DAYS ? 'soon' : 'ok',
    daysLeft,
    text: `At your current use (${formatBytes(rate)} a day), space lasts ${when}.`,
  };
}

export type MediaFile = {
  path: string;
  kind: 'video' | 'stills' | 'audio';
  at: number;
  bytes: number;
};

/**
 * What to delete. Always: video and audio past their keep period (0 = keep audio forever).
 * Then, only while [needBytes] more must be freed: the oldest video, then stills older than
 * their keep period, oldest first. Never text, vectors or asked-about photos.
 */
export function planCleanup(
  files: MediaFile[],
  needBytes: number,
  now: number,
  keep: KeepPeriods,
): { expired: MediaFile[]; forSpace: MediaFile[] } {
  const isExpired = (f: MediaFile) =>
    (f.kind === 'video' && now - f.at > keep.videoKeepHours * 3_600_000) ||
    (f.kind === 'audio' && keep.audioKeepDays > 0 && now - f.at > keep.audioKeepDays * DAY);
  const expired = files.filter(isExpired);
  let need = needBytes - expired.reduce((n, f) => n + f.bytes, 0);
  const forSpace: MediaFile[] = [];
  const rest = files.filter((f) => !isExpired(f)).sort((a, b) => a.at - b.at);
  const order = [
    ...rest.filter((f) => f.kind === 'video'),
    ...rest.filter((f) => f.kind === 'stills' && now - f.at > keep.stillsKeepDays * DAY),
  ];
  for (const f of order) {
    if (need <= 0) break;
    forSpace.push(f);
    need -= f.bytes;
  }
  return { expired, forSpace };
}

export function formatBytes(n: number): string {
  if (n >= GB) return `${(n / GB).toFixed(1)} GB`;
  if (n >= 1e6) return `${Math.round(n / 1e6)} MB`;
  if (n >= 1e3) return `${Math.round(n / 1e3)} KB`;
  return `${Math.round(n)} B`;
}

/** Space a set of downloads needs, incl. unpacking archives (about twice their size briefly). */
export function spaceNeeded(
  files: { bytes: number; unpackedCheck?: string; parts?: unknown[] }[],
): number {
  return files.reduce((n, f) => n + (isArchive(f) ? f.bytes * 2.5 : f.bytes), 0);
}

// --- What a keep period costs (docs: live-video plan 5.2, 5.3) ---

/** Recording profiles: what an hour of filming takes. HEVC and 480p need the camera's profile (Area A). */
export type VideoProfile = '720p' | 'hevc' | '480p';
export const VIDEO_BYTES_PER_HOUR: Record<VideoProfile, number> = {
  '720p': 0.5 * GB,
  hevc: 0.25 * GB,
  '480p': 0.27 * GB,
};

/** What the keep periods are about: video in hours, the rest in days (0 or 36500 = forever). */
export type KeepKind = 'video' | 'stills' | 'thumbs' | 'audio';
export const FOREVER_DAYS = 36_500;
const isForever = (days: number) => days <= 0 || days >= FOREVER_DAYS;

/** Bytes the phone writes per hour of filming and per day, until this phone's own are measured. */
export type Rates = {
  /** Hours the camera films on a day, averaged over the last week (default 8 until measured). */
  filmHoursPerDay: number;
  /** Whether filmHoursPerDay is this phone's own. */
  measured: boolean;
  videoBytesPerHour: number;
  /** 640 px keyframes and full-size stills (about 2,000 kept frames in 12 h at 45 KB). */
  stillBytesPerFilmHour: number;
  /** 320 px thumbnails (about 12 KB each). */
  thumbBytesPerFilmHour: number;
  audioBytesPerDay: number;
};

export const DEFAULT_RATES: Rates = {
  filmHoursPerDay: 8,
  measured: false,
  videoBytesPerHour: VIDEO_BYTES_PER_HOUR['720p'],
  stillBytesPerFilmHour: (2000 / 12) * 45_000,
  thumbBytesPerFilmHour: (2000 / 12) * 12_000,
  audioBytesPerDay: 20e6,
};

/** Thumbnails thinned to about 1 per 30 s keep this share of the bytes (see memory/retention.ts). */
const THINNED_SHARE = 0.7;

export type KeepEstimate = {
  bytes: number;
  /** "forever": the bytes are for a year, and keep growing. */
  perYear: boolean;
};

/**
 * Bytes a keep period holds in the long run. Video: hours (a day or more: the days filmed;
 * under a day: all of what is filmed in those hours, up to a day's filming). Others: days of
 * filming; forever is counted for a year. Thumbnails after the stills are gone are thinned.
 */
export function retentionBytes(
  kind: KeepKind,
  window: number,
  rates: Rates = DEFAULT_RATES,
  stillsDays = FOREVER_DAYS,
): KeepEstimate {
  const f = rates.filmHoursPerDay;
  if (kind === 'video') {
    const filmed = window >= 24 ? (window / 24) * f : Math.min(window, f);
    return { bytes: filmed * rates.videoBytesPerHour, perYear: false };
  }
  const forever = isForever(window);
  const days = forever ? 365 : window;
  if (kind === 'audio') return { bytes: days * rates.audioBytesPerDay, perYear: forever };
  if (kind === 'stills') return { bytes: days * f * rates.stillBytesPerFilmHour, perYear: forever };
  // Thumbnails: full while the still is kept, thinned after.
  const full = Math.min(days, isForever(stillsDays) ? days : stillsDays);
  const thin = days - full;
  return {
    bytes: f * rates.thumbBytesPerFilmHour * (full + thin * THINNED_SHARE),
    perYear: forever,
  };
}

/** Space a keep choice can use: what is free past the reserve, plus what that kind holds now. */
export type KeepSpace = { freeAfterReserve: number; ownUsage: number };

export type RetentionEstimate = KeepEstimate & {
  fits: boolean;
  /** The line shown next to the option: "≈ 28 GB · does not fit (13 GB free)". */
  text: string;
};

const approx = (n: number) => (n < 1e6 ? '< 1 MB' : formatBytes(n));

export function retentionEstimate(
  kind: KeepKind,
  window: number,
  rates: Rates,
  space: KeepSpace,
  stillsDays = FOREVER_DAYS,
): RetentionEstimate {
  const est = retentionBytes(kind, window, rates, stillsDays);
  const room = Math.max(0, space.freeAfterReserve) + space.ownUsage;
  const fits = est.bytes <= room;
  const size = `≈ ${approx(est.bytes)}${est.perYear ? ' a year' : ''}`;
  const free = formatBytes(Math.max(0, space.freeAfterReserve));
  return {
    ...est,
    fits,
    text: fits ? `${size} · fits` : `${size} · does not fit (${free} free)`,
  };
}

/** The largest of [options] (ascending, "forever" last) that fits; the smallest when none does. */
export function largestFitting(
  kind: KeepKind,
  options: number[],
  rates: Rates,
  space: KeepSpace,
  stillsDays = FOREVER_DAYS,
): number {
  const sorted = [...options].sort((a, b) => keepOrder(a) - keepOrder(b));
  let best = sorted[0];
  for (const o of sorted) if (retentionEstimate(kind, o, rates, space, stillsDays).fits) best = o;
  return best;
}

/** Longest last: "forever" (0 or 36500) sorts after every number of days. */
const keepOrder = (v: number) => (isForever(v) ? Infinity : v);

export type KeepChoices = Record<KeepKind, number>;

const KEEP_KINDS: KeepKind[] = ['video', 'stills', 'thumbs', 'audio'];

/** What the keep choices use together in the long run (a year, for the ones kept forever). */
export function keepTotalBytes(choices: KeepChoices, rates: Rates): number {
  return KEEP_KINDS.reduce(
    (n, k) => n + retentionBytes(k, choices[k], rates, choices.stills).bytes,
    0,
  );
}

/** What the keep choices can use together: free space past the reserve plus what they hold now. */
export function keepRoom(freeAfterReserve: number, ownUsage: Record<KeepKind, number>): number {
  return Math.max(0, freeAfterReserve) + KEEP_KINDS.reduce((n, k) => n + ownUsage[k], 0);
}

/**
 * The choices together: what they use, and what to pick instead when they do not fit the space.
 * The kind using the most steps down one option at a time until they fit (or nothing can step
 * down). Returns null when the choices already fit.
 */
export function fitChoices(
  choices: KeepChoices,
  options: Record<KeepKind, number[]>,
  rates: Rates,
  freeAfterReserve: number,
  ownUsage: Record<KeepKind, number>,
): KeepChoices | null {
  const kinds = KEEP_KINDS;
  const room = keepRoom(freeAfterReserve, ownUsage);
  const cur: KeepChoices = { ...choices };
  const bytes = (k: KeepKind) => retentionBytes(k, cur[k], rates, cur.stills).bytes;
  const total = () => keepTotalBytes(cur, rates);
  if (total() <= room) return null;
  for (;;) {
    if (total() <= room) return cur;
    const down = kinds
      .map((k) => {
        const sorted = [...options[k]].sort((a, b) => keepOrder(a) - keepOrder(b));
        const i = sorted.findIndex((o) => keepOrder(o) === keepOrder(cur[k]));
        return { k, next: i > 0 ? sorted[i - 1] : null };
      })
      .filter((x) => x.next !== null)
      .sort((a, b) => bytes(b.k) - bytes(a.k))[0];
    if (!down) return cur;
    cur[down.k] = down.next!;
  }
}

// --- Hours of filming per day, from this phone's own use ---

/** Milliseconds filmed per day, keyed by the day (local), for the last two weeks. */
export type FilmLog = Record<string, number>;

const LOG_DAYS = 14;

/** Adds a stretch of filming [from, to] to the log, split at midnight. */
export function addFilmed(log: FilmLog, from: number, to: number): FilmLog {
  const out: FilmLog = { ...log };
  let t = from;
  while (t < to) {
    const d = new Date(t);
    const next = new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1).getTime();
    const end = Math.min(to, next);
    out[dayOf(t)] = (out[dayOf(t)] ?? 0) + (end - t);
    t = end;
  }
  const keys = Object.keys(out).sort(
    (a, b) => new Date(dayKeyTime(a)).getTime() - new Date(dayKeyTime(b)).getTime(),
  );
  for (const k of keys.slice(0, Math.max(0, keys.length - LOG_DAYS))) delete out[k];
  return out;
}

function dayKeyTime(k: string): number {
  const [y, m, d] = k.split('-').map(Number);
  return new Date(y, m, d).getTime();
}

/**
 * Hours filmed per day: the average over the days since the first one logged (at most 7, today
 * counting by what has passed of it only when it is the only day), or null before a full day's
 * worth of history. A day with no filming counts as 0 once an earlier day has some.
 */
export function filmHoursPerDay(log: FilmLog, now: number): number | null {
  const keys = Object.keys(log).map(dayKeyTime);
  if (!keys.length) return null;
  const first = Math.min(...keys);
  const today = dayKeyTime(dayOf(now));
  const spanDays = Math.round((today - first) / DAY);
  // Whole days behind us: today is partial and left out unless it is all there is.
  if (spanDays < 1) return null;
  const days = Math.min(7, spanDays);
  let ms = 0;
  for (let i = 1; i <= days; i++) {
    const d = new Date(today - i * DAY);
    ms += log[dayOf(new Date(d.getFullYear(), d.getMonth(), d.getDate(), 12).getTime())] ?? 0;
  }
  return ms / days / 3_600_000;
}

/** The rates in force: the defaults, with this phone's own filming hours once they are known. */
export function currentRates(log: FilmLog, now: number, profile: VideoProfile = '720p'): Rates {
  const h = filmHoursPerDay(log, now);
  return {
    ...DEFAULT_RATES,
    videoBytesPerHour: VIDEO_BYTES_PER_HOUR[profile],
    filmHoursPerDay:
      h != null && h > 0 ? Math.min(24, Math.max(0.5, h)) : DEFAULT_RATES.filmHoursPerDay,
    measured: h != null && h > 0,
  };
}
