import { Directory, File, Paths } from 'expo-file-system';
import { Platform } from 'react-native';

import SidekickNative from '../../modules/sidekick-native';
import { notices } from './notices';
import { dataDir, modelsDir } from './paths';
import { currentTuning } from './device-profile';
import { getSettings, updateSettings } from './settings';
import {
  addFilmed,
  addSample,
  currentRates,
  dailyRate,
  EMPTY_USAGE,
  FOREVER_DAYS,
  type FilmLog,
  fitChoices,
  type KeepChoices,
  type KeepKind,
  type KeepSpace,
  keepRoom,
  keepTotalBytes,
  retentionEstimate,
  type Rates,
  type Forecast,
  forecast,
  formatBytes,
  type KeepPeriods,
  type MediaFile,
  planCleanup,
  recommendedKeep,
  type Sample,
  type Usage,
  type Counts,
} from './storage';
import { pruneMissingMedia } from '@/memory/media-files';
import { applySmallPictureRetention, pruneMissingThumbs } from '@/memory/retention';
import { consolidateWhenCharging } from '@/memory/scenes';
import { liveCameraOn, onLiveCamera } from './live-camera';
import { forgetSpaceLevel, spaceLevel, spaceStateMessage } from './storage-guard';
import { errorLabel } from './log';

/**
 * Measures the phone's storage, keeps a daily history, applies keep periods, frees space when
 * the reserve is threatened, and posts notices (info when it cleaned up by itself; a decision
 * card only when a limit will be exceeded). See storage.ts for the rules.
 *
 * Media folders are all inside the app's private storage (removed on uninstall); see mediaDirs().
 * The live camera deletes its own video and stills (keep period, free-space reserve) natively;
 * here it is only told the keep periods and reserve, and its usage is shown and forecast.
 */

export type MediaKind = 'video' | 'stills' | 'frames' | 'audio';

/** Where each kind of media lives: the camera recorder's folders, and saved speech audio. */
export function mediaDirs(): Record<MediaKind, string> {
  const files = SidekickNative.getDeviceInfo().filesDir;
  return {
    video: `${files}/camera/video`,
    stills: `${files}/camera/stills`,
    frames: `${files}/camera/frames`,
    audio: `${dataDir()}/audio`,
  };
}

const SAMPLES_KEY = 'storage.samples.v1';
const STILLS_KEY = 'storage.stillsKeepDays.v1';
const THUMBS_KEY = 'storage.thumbsKeepDays.v1';
const FILM_KEY = 'storage.filmed.v1';

function dirSize(path: string): number {
  try {
    const d = new Directory(`file://${path}`);
    return d.exists ? (d.size ?? 0) : 0;
  } catch {
    return 0;
  }
}

function databasesDir(): string {
  return `${SidekickNative.getDeviceInfo().filesDir.replace(/\/files\/?$/, '')}/databases`;
}

function fileCount(path: string): number {
  try {
    const d = new Directory(`file://${path}`);
    return d.exists ? d.list().filter((x) => x instanceof File).length : 0;
  } catch {
    return 0;
  }
}

/** Files per kind: video clips, camera timeline frames (stills and keyframes), photos, audio. */
export function measureCounts(): Counts {
  const dirs = mediaDirs();
  return {
    video: fileCount(dirs.video),
    stills: fileCount(dirs.stills) + fileCount(dirs.frames),
    photos: fileCount(`${dataDir()}/photos`),
    audio: fileCount(dirs.audio),
  };
}

/** Bytes used per kind, from folder sizes (stills include the camera's keyframes). */
export function measureUsage(): Usage {
  const dirs = mediaDirs();
  return {
    ...EMPTY_USAGE,
    video: dirSize(dirs.video),
    stills: dirSize(dirs.stills) + dirSize(dirs.frames),
    audio: dirSize(dirs.audio),
    photos: dirSize(`${dataDir()}/photos`),
    text: dirSize(databasesDir()),
    // With the model's saved prompt states (Android: up to 1.25 GB beside the model, kept where
    // the system does not back up; LlmEngine kv-state), so the figure shown is what the models take.
    models: dirSize(modelsDir()) + savedStatesBytes(),
  };
}

function savedStatesBytes(): number {
  try {
    return SidekickNative.llmSavedStatesBytes?.() ?? 0;
  } catch {
    return 0;
  }
}

/** As measureUsage, with the camera recorder's own numbers (includes files still being written). */
export async function measureUsageNow(): Promise<Usage> {
  const u = measureUsage();
  if (Platform.OS !== 'android') return u;
  try {
    const c = await SidekickNative.cameraStorageUsage();
    u.video = c.videoBytes;
    u.stills = c.stillsBytes + c.framesBytes + c.pendingBytes;
  } catch {
    // Camera module not available: folder sizes are fine.
  }
  return u;
}

export function diskSpace(): { free: number; total: number } {
  try {
    return { free: Paths.availableDiskSpace, total: Paths.totalDiskSpace };
  } catch {
    return { free: 0, total: 0 };
  }
}

/** Space always left free: the user's choice, else the Recommended value shown in Settings. */
export function reserveBytes(): number {
  return currentTuning().storageReserveGB * 1e9;
}

export function stillsKeepDays(): number | null {
  const v = SidekickNative.kvGet(STILLS_KEY);
  return v ? Number(v) : null;
}

export function setStillsKeepDays(days: number | null) {
  SidekickNative.kvSet(STILLS_KEY, days == null ? null : String(days));
}

/** How long the small (320 px) pictures are kept: the user's own, else null (forever). */
export function thumbsKeepDays(): number | null {
  const v = SidekickNative.kvGet(THUMBS_KEY);
  return v ? Number(v) : null;
}

export function setThumbsKeepDays(days: number | null) {
  SidekickNative.kvSet(THUMBS_KEY, days == null ? null : String(days));
}

/** The small-picture period in force: the user's own, else forever. */
export function smallPicturesKeepDays(): number {
  return thumbsKeepDays() ?? FOREVER_DAYS;
}

/** Keep periods in force: the user's own, else Recommended for this phone (as Settings shows). */
export function keepPeriods(total = diskSpace().total): KeepPeriods {
  const t = currentTuning();
  return {
    videoKeepHours: t.videoKeepHours,
    audioKeepDays: t.audioKeepDays,
    stillsKeepDays: stillsKeepDays() ?? recommendedKeep(total).stillsKeepDays,
  };
}

function filmLog(): FilmLog {
  try {
    return JSON.parse(SidekickNative.kvGet(FILM_KEY) ?? '{}') as FilmLog;
  } catch {
    return {};
  }
}

/** This phone's rates: the defaults, with the hours it really films once a day or more is known. */
export function keepRates(now = Date.now()): Rates {
  return currentRates(filmLog(), now, getSettings().cameraLowPower ? '480p' : '720p');
}

/**
 * Counts the hours the live camera films, per day, so the estimates beside the keep periods use
 * this phone's own use. Returns the part that closes the running stretch (each storage check, and
 * at the end) and a stop function.
 */
function trackFilming(): { tick: (now?: number) => void; stop: () => void } {
  let since: number | null = liveCameraOn() ? Date.now() : null;
  const tick = (now = Date.now()) => {
    if (since == null) return;
    if (now > since)
      SidekickNative.kvSet(FILM_KEY, JSON.stringify(addFilmed(filmLog(), since, now)));
    since = liveCameraOn() ? now : null;
  };
  const off = onLiveCamera((live) => {
    if (live && since == null) since = Date.now();
    else if (!live) {
      tick();
      since = null;
    }
  });
  return {
    tick,
    stop: () => {
      tick();
      off();
    },
  };
}

function samples(): Sample[] {
  try {
    return JSON.parse(SidekickNative.kvGet(SAMPLES_KEY) ?? '[]') as Sample[];
  } catch {
    return [];
  }
}

function listMedia(): MediaFile[] {
  const out: MediaFile[] = [];
  const walk = (d: Directory, kind: MediaFile['kind']) => {
    for (const e of d.list()) {
      if (e instanceof Directory) walk(e, kind);
      else if (e instanceof File)
        out.push({
          path: decodeURIComponent(e.uri.replace(/^file:\/\//, '')),
          kind,
          at: e.modificationTime ?? Date.now(),
          bytes: e.size ?? 0,
        });
    }
  };
  // Video and stills are cleaned natively by the camera recorder; only audio is cleaned here.
  for (const kind of ['audio'] as const) {
    try {
      const d = new Directory(`file://${mediaDirs()[kind]}`);
      if (d.exists) walk(d, kind);
    } catch {
      // Folder not there yet.
    }
  }
  return out;
}

let lastReport: StorageReport | null = null;

export type StorageReport = {
  usage: Usage;
  free: number;
  total: number;
  reserve: number;
  keep: KeepPeriods;
  forecast: Forecast;
  cleaned: number;
};

/** Tells the camera recorder the keep periods and reserve in force (it deletes by itself). */
export function applyCameraRetention(total = diskSpace().total) {
  // iPhone: only the stills' keep period applies (LiveCamera.swift keeps no video).
  if (Platform.OS === 'web') return;
  const keep = keepPeriods(total);
  try {
    SidekickNative.cameraConfigure({
      keepVideoHours: keep.videoKeepHours,
      keepStillsDays: keep.stillsKeepDays,
      reserveMb: Math.round(reserveBytes() / 1e6),
    });
  } catch (e) {
    console.log(`[storage] camera retention not set: ${errorLabel(e)}`);
  }
}

/** Measure, record, clean up as the rules say, and post notices. */
export function checkStorage(now = Date.now()): StorageReport {
  const { free, total } = diskSpace();
  const reserve = reserveBytes();
  const keep = keepPeriods(total);
  applyCameraRetention(total);
  const plan = planCleanup(listMedia(), Math.max(0, reserve - free), now, keep);
  let cleaned = 0;
  for (const f of [...plan.expired, ...plan.forSpace]) {
    if (SidekickNative.deleteFile(f.path)) cleaned += f.bytes;
  }
  const usage = measureUsage();
  const hist = addSample(samples(), { at: now, usage });
  SidekickNative.kvSet(SAMPLES_KEY, JSON.stringify(hist));
  const after = diskSpace().free || free + cleaned;
  const fc = forecast(after, reserve, dailyRate(hist));
  // What pauses while space is short (storage-guard.ts); re-read at once after a clean-up.
  forgetSpaceLevel();
  const short = total > 0 ? spaceStateMessage(spaceLevel(after, total, reserve), after) : null;
  if (short)
    notices.post({ app: true, key: 'storage-short', kind: 'info', text: short, href: '/storage' });
  if (plan.forSpace.length > 0) {
    notices.post({
      key: 'storage-cleanup',
      app: true,
      kind: 'info',
      text: `Freed ${formatBytes(plan.forSpace.reduce((n, f) => n + f.bytes, 0))} by clearing old recordings, to keep space free for your phone.`,
      href: '/storage',
    });
  }
  if (fc.status === 'tight' || fc.status === 'soon') {
    notices.post(
      {
        key: 'storage-full',
        app: true,
        kind: 'decision',
        severity: fc.status === 'tight' ? 2 : 1,
        text:
          fc.status === 'tight'
            ? `Your phone is almost full, even after clearing old video. Free ${formatBytes(fc.shortBy)} or keep less?`
            : `At your current use the phone's space runs out in about ${Math.max(1, Math.floor(fc.daysLeft))} days. Keep less video and audio?`,
        href: '/storage',
        actions: [
          { label: 'Keep less', id: 'keep-less' },
          { label: 'Open storage', id: 'open' },
        ],
      },
      (id) => {
        if (id === 'keep-less') keepLess(total);
      },
    );
  }
  lastReport = { usage, free: after, total, reserve, keep, forecast: fc, cleaned };
  return lastReport;
}

/** The space the keep choices can use now: free past the reserve, and what each kind holds. */
export function keepSpaces(): { free: number; own: Record<KeepKind, number> } {
  const r = lastReport;
  const { free } = r ?? { free: diskSpace().free };
  const reserve = r?.reserve ?? reserveBytes();
  const u = r?.usage ?? EMPTY_USAGE;
  return {
    free: free - reserve,
    own: { video: u.video, stills: u.stills, thumbs: 0, audio: u.audio },
  };
}

/**
 * The line to show beside each option of a keep period: what it would use and whether it fits
 * ("≈ 28 GB · does not fit (13 GB free)"). Keyed by option.
 */
export function keepEstimates(kind: KeepKind, options: number[]): Record<number, string> {
  const { free, own } = keepSpaces();
  const space: KeepSpace = { freeAfterReserve: free, ownUsage: own[kind] };
  const rates = keepRates();
  const stills = keepPeriods().stillsKeepDays;
  return Object.fromEntries(
    options.map((o) => [o, retentionEstimate(kind, o, rates, space, stills).text]),
  );
}

/** What the keep periods in force use together, and a choice that fits when they do not. */
export function keepFit(options: Record<KeepKind, number[]>): {
  choices: KeepChoices;
  /** What the choices use together, and the room they have. */
  total: number;
  room: number;
  fix: KeepChoices | null;
} {
  const k = keepPeriods();
  const choices: KeepChoices = {
    video: k.videoKeepHours,
    stills: k.stillsKeepDays,
    thumbs: smallPicturesKeepDays(),
    audio: k.audioKeepDays,
  };
  const { free, own } = keepSpaces();
  const rates = keepRates();
  return {
    choices,
    total: keepTotalBytes(choices, rates),
    room: keepRoom(free, own),
    fix: fitChoices(choices, options, rates, free, own),
  };
}

/** Halves the video and audio keep periods (down to 2 hours / 7 days) and cleans up. */
function keepLess(total: number) {
  const k = keepPeriods(total);
  updateSettings({
    videoKeepHours: Math.max(2, Math.floor(k.videoKeepHours / 2)),
    audioKeepDays: Math.max(7, Math.floor((k.audioKeepDays || 60) / 2)),
  });
  checkStorage();
}

/** The camera recorder's own storage events, in plain words. */
function onCameraStorage(e: {
  reason: 'reserve' | 'full' | 'ok';
  shortBytes: number;
  video: boolean;
}) {
  if (e.reason === 'ok') return;
  notices.post({
    key: 'camera-storage',
    app: true,
    kind: 'info',
    text:
      e.reason === 'full'
        ? 'Phone storage is full: the camera still sees, but no frames are saved until space is free.'
        : e.video
          ? 'Phone storage is low: video recording paused; the camera still remembers what it sees.'
          : `Phone storage is low: cleared the oldest camera stills (${formatBytes(e.shortBytes)} more needed).`,
    href: '/storage',
  });
}

/** Checks now and every hour; returns a stop function. Call once the app is set up. */
export function startStorageMonitor(): () => void {
  const run = () => {
    try {
      checkStorage();
    } catch (e) {
      console.log(`[storage] check failed: ${errorLabel(e)}`);
    }
    // Memories whose photo or audio was cleaned up stop pointing at the missing file.
    pruneMissingMedia().catch((e) => console.log(`[storage] prune failed: ${errorLabel(e)}`));
  };
  const film = trackFilming();
  const run2 = () => {
    film.tick();
    run();
    // The small pictures: thinned once their keyframe is gone, deleted after their own period.
    applySmallPictureRetention(keepPeriods().stillsKeepDays, smallPicturesKeepDays())
      .then(() => pruneMissingThumbs())
      .catch((e) => console.log(`[retention] small pictures failed: ${errorLabel(e)}`));
    // Scenes of the frames seen so far (on the charger; no model, so no wait for a question).
    consolidateWhenCharging().catch((e) => console.log(`[scenes] failed: ${errorLabel(e)}`));
  };
  run2();
  const t = setInterval(run2, 60 * 60_000);
  const sub =
    Platform.OS === 'android'
      ? SidekickNative.addListener('onCamera', (e) => {
          if (e.kind === 'storage') onCameraStorage(e);
        })
      : null;
  return () => {
    clearInterval(t);
    sub?.remove();
    film.stop();
  };
}
