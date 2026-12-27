import { beginOnlineWork } from './online-work';
import { Directory, File } from 'expo-file-system';
import { getNetworkStateAsync, NetworkStateType } from 'expo-network';
import { Platform } from 'react-native';

import SidekickNative from '../../modules/sidekick-native';
import { batteryState } from './battery';
import { formatProgress, type ModelFile } from './models';
import { modelsDir } from './paths';
import { getSettings } from './settings';
import { spaceNeeded } from './storage';
import { currentSpace, guardDownload, spaceMessage, StorageFullError } from './storage-guard';
import { errorLabel } from './log';
import { USER_AGENT } from '@/web/lookup-logic';
import { t } from '@/i18n';

/** Wi-Fi (or cable) vs mobile data, online at all, and charging. Safe defaults on error. */
export async function connection(): Promise<{ wifi: boolean; online: boolean; charging: boolean }> {
  const [net, bat] = await Promise.all([getNetworkStateAsync().catch(() => null), batteryState()]);
  const wifi = net?.type === NetworkStateType.WIFI || net?.type === NetworkStateType.ETHERNET;
  return { wifi, online: !!net?.isConnected, charging: bat.charging };
}

let mobileDataOk = false;

/** The user said "Download now" on mobile data (this app session only). */
export function allowMobileDataOnce() {
  mobileDataOk = true;
}

/** Big downloads wait for Wi-Fi unless the user allowed mobile data (setting or just now). */
export function wifiOnlyDownloads(): boolean {
  if (mobileDataOk) return false;
  return (getSettings().mobileDataDownloads ?? 'ask') !== 'auto';
}

/** Thrown when a download was stopped on purpose (e.g. to restart it on mobile data). */
export class DownloadCancelled extends Error {
  constructor() {
    super('cancelled');
  }
}

/** A file arrived whole but is not the one Sidekick was made for (damaged, or changed at its source). */
export class WrongFileError extends Error {
  constructor(file: string) {
    super(`${file} failed its checksum and has been deleted`);
    this.name = 'WrongFileError';
  }
}

/**
 * Files that failed their checksum, by the checksum wanted, kept across restarts. Nothing fetches
 * them again by itself: a file changed at its source fails every time, and some are half a
 * gigabyte. Only the person's own "Try again" does (or an app update that wants another file).
 */
const WRONG_KEY = 'downloads.wrongFiles';
function wrongFiles(): string[] {
  try {
    const v = JSON.parse(SidekickNative.kvGet(WRONG_KEY) ?? '[]');
    return Array.isArray(v) ? v.filter((x) => typeof x === 'string') : [];
  } catch {
    return [];
  }
}
function noteWrong(sha256: string, wrong: boolean) {
  const others = wrongFiles().filter((x) => x !== sha256);
  if (!wrong && others.length === wrongFiles().length) return;
  SidekickNative.kvSet(WRONG_KEY, JSON.stringify(wrong ? [...others, sha256] : others));
}

/** Whether [f] arrived wrong before: don't fetch it again unless the person asks. */
export function arrivedWrong(f: ModelFile): boolean {
  if (isDownloaded(f)) return false;
  const wrong = wrongFiles();
  return (f.parts ?? [f]).some((p) => wrong.includes(p.sha256));
}

export function modelPath(f: ModelFile): string {
  return `${modelsDir()}/${f.name}`;
}

export function isDownloaded(f: ModelFile): boolean {
  if (f.unpackedCheck) return SidekickNative.fileExists(`${modelsDir()}/${f.unpackedCheck}`);
  return SidekickNative.fileExists(modelPath(f));
}

/**
 * The system download waits for a network it may use (DownloadManager PAUSED_WAITING_FOR_NETWORK
 * 2, PAUSED_QUEUED_FOR_WIFI 3). Not "pending" (queued behind the other files, which the system
 * runs a few at a time) or a retry: those showed "Waiting for Wi-Fi…" while on Wi-Fi.
 */
export function waitsForNetwork(status: string, reason: number): boolean {
  return status === 'paused' && (reason === 2 || reason === 3);
}

/** What to do after the system download stops: resume it ourselves a few times, then give up. */
export function afterSystemDownload(
  status: 'done' | 'failed',
  resumeAttempts: number,
  maxAttempts = 3,
): 'verify' | 'resume' | 'fail' {
  if (status === 'done') return 'verify';
  return resumeAttempts < maxAttempts ? 'resume' : 'fail';
}

/**
 * Downloads [f] with the system download manager (survives the app closing; reopening the app
 * picks the same job back up). If it gives up, the partial file is continued with HTTP Range
 * requests. The SHA-256 is always checked before the file is used.
 */
export async function downloadFile(
  f: ModelFile,
  onProgress: (text: string, fraction: number, waiting?: boolean) => void,
  wifiOnly = false,
  cancelled: () => boolean = () => false,
): Promise<void> {
  if (isDownloaded(f)) return;
  // Going offline asks first while this runs, and stops it if the person agrees.
  let stoppedOffline = false;
  const end = beginOnlineWork('download', () => (stoppedOffline = true));
  try {
    const stop = () => stoppedOffline || cancelled();
    if (f.parts) await downloadParts(f, f.parts, onProgress, wifiOnly, stop);
    else await downloadChecked(f, onProgress, wifiOnly, stop);
  } finally {
    end();
  }
}

type OnProgress = (text: string, fraction: number, waiting?: boolean) => void;

/** Fetches [f]; a wrong file is fetched once more, on Wi-Fi only, and then not again. */
async function downloadChecked(
  f: ModelFile,
  onProgress: OnProgress,
  wifiOnly: boolean,
  cancelled: () => boolean,
): Promise<void> {
  try {
    await downloadFileRun(f, onProgress, wifiOnly, cancelled);
  } catch (e) {
    if (!(e instanceof WrongFileError)) throw e;
    const again = !arrivedWrong(f) && (await connection()).wifi;
    console.log(`[download] ${f.name}: wrong checksum${again ? ', one more try' : ', stopped'}`);
    noteWrong(f.sha256, true);
    if (!again) throw e;
    await downloadFileRun(f, onProgress, true, cancelled);
  }
  noteWrong(f.sha256, false);
}

/** Fetches a model folder's files one after another; the last one proves it is complete. */
async function downloadParts(
  f: ModelFile,
  parts: ModelFile[],
  onProgress: OnProgress,
  wifiOnly: boolean,
  cancelled: () => boolean,
): Promise<void> {
  let before = 0;
  for (const p of parts) {
    // Its full size: it came through its checksum here. Anything else is what an archive whose
    // unpacking was cut short left behind.
    if (new File(fileUri(modelPath(p))).size !== p.bytes)
      await downloadChecked(
        p,
        (text, fraction, waiting) => {
          const got = before + fraction * p.bytes;
          const checking = text === 'Checking file…';
          onProgress(checking ? text : formatProgress(got, f.bytes), got / f.bytes, waiting);
        },
        wifiOnly,
        cancelled,
      );
    before += p.bytes;
  }
}

async function downloadFileRun(
  f: ModelFile,
  onProgress: (text: string, fraction: number, waiting?: boolean) => void,
  wifiOnly: boolean,
  cancelled: () => boolean,
): Promise<void> {
  // Never takes the phone under its free-space reserve (what is already fetched counts).
  const part = Platform.OS === 'android' ? SidekickNative.downloadPartBytes(modelPath(f)) : 0;
  guardDownload(Math.max(0, spaceNeeded([f]) - part));
  if (Platform.OS === 'ios') return downloadFileIos(f, onProgress, wifiOnly, cancelled);
  const dest = modelPath(f);
  const id = SidekickNative.downloadStart(f.url, dest, `Sidekick: ${f.name}`, wifiOnly);
  let status: 'done' | 'failed';
  for (;;) {
    await new Promise((r) => setTimeout(r, 1000));
    if (cancelled()) {
      SidekickNative.downloadCancel(id);
      throw new DownloadCancelled();
    }
    if (currentSpace().level === 'full') {
      // Something else filled the phone meanwhile: stop before it is completely full.
      SidekickNative.downloadCancel(id);
      throw new StorageFullError(spaceMessage('download', currentSpace().free, f.bytes));
    }
    const st = SidekickNative.downloadStatus(id);
    const total = st.total > 0 ? st.total : f.bytes;
    const waiting = waitsForNetwork(st.status, st.reason);
    onProgress(formatProgress(st.bytes, total), Math.min(1, st.bytes / total), waiting);
    if (st.status === 'failed' || st.status === 'done') {
      status = st.status;
      if (st.status === 'failed')
        console.log(`[download] ${f.name}: system download failed (${st.reason})`);
      break;
    }
  }
  for (let attempt = 0; ; attempt++) {
    const step = afterSystemDownload(status, attempt);
    if (step === 'verify') break;
    if (step === 'fail') throw new Error(`${f.name} could not be downloaded; please try again`);
    const timer = setInterval(() => {
      const got = SidekickNative.downloadPartBytes(dest);
      onProgress(formatProgress(got, f.bytes), Math.min(1, got / f.bytes));
    }, 1000);
    try {
      await SidekickNative.downloadResume(f.url, dest);
      status = 'done';
    } catch (e) {
      console.log(`[download] ${f.name}: resume failed: ${errorLabel(e)}`);
      await new Promise((r) => setTimeout(r, 3000));
    } finally {
      clearInterval(timer);
    }
  }
  onProgress('Checking file…', 1);
  if (!(await SidekickNative.downloadFinish(dest, f.sha256))) {
    throw new WrongFileError(f.name);
  }
  if (f.unpackedCheck) {
    onProgress('Unpacking…', 1);
    await SidekickNative.extractTarBz2(dest, modelsDir());
  }
}

/** iPhone: may the transfer run on this network right now? (Wi-Fi-only waits for Wi-Fi.) */
export function mayDownloadOn(net: { wifi: boolean; online: boolean }, wifiOnly: boolean): boolean {
  return net.online && (!wifiOnly || net.wifi);
}

function fileUri(path: string): string {
  return path.startsWith('file://') ? path : `file://${path}`;
}

const sleep = (ms: number) => new Promise<'tick'>((r) => setTimeout(() => r('tick'), ms));

/**
 * iPhone: downloads [f] with iOS's background transfer (expo-file-system), so it carries on while
 * Sidekick is in the background. Wi-Fi-only pauses it off Wi-Fi and resumes on Wi-Fi. The file
 * lands as "<name>.part" and is only moved into place once its SHA-256 matches (downloadFinish).
 */
async function downloadFileIos(
  f: ModelFile,
  onProgress: (text: string, fraction: number, waiting?: boolean) => void,
  wifiOnly: boolean,
  cancelled: () => boolean,
): Promise<void> {
  const dest = modelPath(f);
  new Directory(fileUri(modelsDir())).create({ intermediates: true, idempotent: true });
  const part = new File(fileUri(`${dest}.part`));
  for (let attempt = 0; ; attempt++) {
    if (part.exists) part.delete();
    let bytes = 0;
    let total = f.bytes;
    const report = (waiting: boolean) =>
      onProgress(formatProgress(bytes, total), Math.min(1, bytes / total), waiting);
    const task = File.createDownloadTask(f.url, part, {
      sessionType: 'background',
      // The app's name only, and no language list (iOS would add the phone's own to both).
      headers: { 'User-Agent': USER_AGENT, 'Accept-Language': '*' },
      onProgress: (p) => {
        bytes = p.bytesWritten;
        if (p.totalBytes > 0) total = p.totalBytes;
        report(false);
      },
    });
    let started = false;
    let paused = false;
    let result: Promise<File | null> | null = null;
    try {
      for (;;) {
        if (cancelled()) {
          task.cancel();
          throw new DownloadCancelled();
        }
        if (!mayDownloadOn(await connection(), wifiOnly)) {
          if (started && !paused) {
            await task.pauseAsync();
            paused = true;
            result = null;
          }
          report(true);
          await sleep(2000);
          continue;
        }
        if (!started) {
          started = true;
          result = task.downloadAsync();
        } else if (paused || !result) {
          paused = false;
          result = task.resumeAsync();
        }
        const r = await Promise.race([result, sleep(2000)]);
        if (r === 'tick') {
          report(false); // iOS reports only new bytes: without this a stall would go unseen
          continue;
        }
        if (r) break;
        // Null: the transfer paused itself; resume it on the next pass.
        paused = true;
        result = null;
      }
      break;
    } catch (e) {
      if (e instanceof DownloadCancelled) throw e;
      console.log(`[download] ${f.name}: attempt ${attempt + 1} failed: ${errorLabel(e)}`);
      if (afterSystemDownload('failed', attempt) === 'fail')
        throw new Error(`${f.name} could not be downloaded; please try again`);
      await sleep(3000);
    }
  }
  onProgress('Checking file…', 1);
  if (!(await SidekickNative.downloadFinish(dest, f.sha256))) {
    throw new WrongFileError(f.name);
  }
}

export type Progress = {
  bytes: number;
  total: number;
  /** Seconds left at the recent speed, or null while unknown. */
  secondsLeft: number | null;
  waiting: boolean;
  /** Nothing has come in for half a minute, though the phone has a connection. */
  stalled: boolean;
  text: string;
};

/** The speed is taken over this long, and a download with no new bytes for this long has stalled. */
const ETA_WINDOW_MS = 30_000;

/**
 * The time left at the speed of the last half minute. Files download side by side and each reports
 * once a second, so two reports can be a millisecond apart: a speed worked out between them made a
 * slow download show "Less than a minute left" all the way.
 */
export class Eta {
  private points: { at: number; bytes: number }[] = [];
  private grewAt: number | null = null;

  /** Forget the speed: bytes that were already on the phone are about to be counted. */
  reset() {
    this.points = [];
    this.grewAt = null;
  }

  update(bytes: number, total: number, now: number): number | null {
    const last = this.points.at(-1);
    // Fewer than before: a file starts again.
    if (last && bytes < last.bytes) this.reset();
    if (this.grewAt === null || (last && bytes > last.bytes)) this.grewAt = now;
    this.points.push({ at: now, bytes });
    // One point from before the window stays, so that the speed covers all of it.
    while (this.points.length > 2 && this.points[1].at <= now - ETA_WINDOW_MS) this.points.shift();
    const first = this.points[0];
    const ms = now - first.at;
    if (ms < 1000 || bytes <= first.bytes) return null;
    return ((total - bytes) * ms) / (bytes - first.bytes) / 1000;
  }

  stalled(now: number): boolean {
    return this.grewAt !== null && now - this.grewAt >= ETA_WINDOW_MS;
  }
}

/** "About 12 minutes left" */
export function formatTimeLeft(s: number | null): string {
  if (s == null) return t('Working out time left…');
  if (s < 60) return t('Less than a minute left');
  const m = Math.round(s / 60);
  if (m < 60) return m === 1 ? t('About 1 minute left') : t('About {n} minutes left', { n: m });
  const h = Math.floor(m / 60);
  const rest = m % 60;
  return t('About {h} h {m} min left', { h, m: rest });
}

/**
 * Downloads several files at once (the system queue runs them in parallel) with one combined
 * progress and time left.
 */
export async function downloadAll(
  files: ModelFile[],
  onProgress: (p: Progress) => void,
  wifiOnly: boolean,
  cancelled: () => boolean = () => false,
): Promise<void> {
  const total = files.reduce((n, f) => n + f.bytes, 0);
  const got = new Map<string, number>();
  const waiting = new Map<string, boolean>();
  const eta = new Eta();
  let text = '';
  const emit = () => {
    const bytes = [...got.values()].reduce((a, b) => a + b, 0);
    const now = Date.now();
    const held = [...waiting.values()].some(Boolean) && bytes < total;
    // The time spent waiting for a network is not the speed of the download.
    if (held) eta.reset();
    onProgress({
      bytes,
      total,
      secondsLeft: eta.update(bytes, total, now),
      waiting: held,
      stalled: bytes < total && eta.stalled(now),
      text,
    });
  };
  await Promise.all(
    files.map((f) =>
      downloadFile(
        f,
        (t, fraction, w) => {
          if (!got.has(f.name)) eta.reset();
          got.set(f.name, fraction * f.bytes);
          waiting.set(f.name, !!w && fraction < 1);
          if (t === 'Checking file…' || t === 'Unpacking…') text = t;
          emit();
        },
        wifiOnly,
        cancelled,
      ).then(() => {
        got.set(f.name, f.bytes);
        waiting.set(f.name, false);
        emit();
      }),
    ),
  );
}
