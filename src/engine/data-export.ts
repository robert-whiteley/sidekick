import { record } from './activity';
import { Directory, File, Paths } from 'expo-file-system';
import { BackHandler, Platform } from 'react-native';

import SidekickNative from '../../modules/sidekick-native';
import { closeDb, getDb } from '@/memory/db';
import { setPassphrase } from '@/backup/backup';
import { t } from '@/i18n';
import { deleteEverything, writeMemoryJson } from '@/memory/store';
import { forgetConversation } from './assistant';
import { modelsDir } from './paths';
import {
  EXPORTED_FOLDERS,
  EXPORTED_KV,
  IPHONE_FOLDERS_OUTSIDE,
  KV_NOT_EXPORTED,
} from '@/memory/kept-data';
import { friendlyError } from './friendly-error';
import { errorLabel } from './log';
import { forgetRecentView } from './recent-view';
import { holdWhile } from './tasks-hold';

/**
 * Export everything into one zip in a folder the user picks, and Delete all data (docs/PLAN-v2.md "Quality
 * of life", "Uninstall").
 *
 * Where things live (all removed by Android on uninstall, with allowBackup off): memories,
 * photos, audio, video and the journal in internal app storage (filesDir/data), the database in
 * the app's databases folder, settings in its shared preferences, and the re-downloadable
 * models in the app-specific external folder (Android/data/<app>/files/models). Only what the
 * user exported or saved to shared folders stays.
 */

export function exportFolderName(now = new Date()): string {
  const p = (n: number) => String(n).padStart(2, '0');
  return `Sidekick export ${now.getFullYear()}-${p(now.getMonth() + 1)}-${p(now.getDate())} ${p(now.getHours())}${p(now.getMinutes())}`;
}

const filesDir = () => SidekickNative.getDeviceInfo().filesDir.replace(/\/+$/, '');

/**
 * Where a folder of the list (kept-data.ts) is on this phone. On Android all are in the app's files
 * folder. On iPhone the camera's folder is beside it and the receipt sheets are in Documents.
 */
function keptFolder(rel: string): string {
  if (Platform.OS === 'ios') {
    if (rel === 'sheets')
      return decodeURI(Paths.document.uri)
        .replace(/^file:\/\//, '')
        .replace(/\/*$/, '/sheets');
    if (rel.startsWith('camera')) return filesDir().replace(/[^/]+$/, rel);
  }
  return `${filesDir()}/${rel}`;
}

/** Where each exported folder is on this phone, by its name in the export. */
const exportFolders = (): Record<string, string> =>
  Object.fromEntries(Object.entries(EXPORTED_FOLDERS).map(([k, rel]) => [k, keptFolder(rel)]));

export type ExportResult = { folder: string; files: number; missing: number } | null;

/** What the export did, in the app's language. */
export const exportedText = (r: { folder: string; files: number; missing?: number }): string => {
  const done =
    r.files === 1
      ? t('Exported 1 file to “{folder}”.', { folder: r.folder })
      : t('Exported {n} files to “{folder}”.', { n: r.files, folder: r.folder });
  if (!r.missing) return done;
  return `${done} ${
    r.missing === 1
      ? t('1 file could not be read and is not in it.')
      : t('{n} files could not be read and are not in it.', { n: r.missing })
  }`;
};

export class ExportError extends Error {
  constructor(public code: 'stopped' | 'no-space' | 'io') {
    super(`export ${code}`);
  }
}

/** Why there is no export, in the app's language. */
export function exportFailedText(e: unknown): string {
  const code = e instanceof ExportError ? e.code : null;
  if (code === 'stopped') return t('Export stopped. Nothing was saved.');
  if (code === 'no-space' || friendlyError(e).kind === 'storage')
    return t(
      'There is not enough free storage for the export, so nothing was saved. Free some space or pick another folder, then try again.',
    );
  return t(
    'The export could not be written, so nothing was saved. Try again, or pick another folder.',
  );
}

/** How far the export going on now is; total 0 while the words are collected. Null: none. */
export type ExportProgress = { done: number; total: number; stopping: boolean };

let progress: ExportProgress | null = null;
let running: Promise<ExportResult> | null = null;
const listeners = new Set<() => void>();

export const exportProgress = () => progress;

export function onExportProgress(f: () => void): () => void {
  listeners.add(f);
  return () => void listeners.delete(f);
}

function show(p: ExportProgress | null) {
  progress = p;
  listeners.forEach((f) => f());
}

/** Ends the export going on now; nothing of it is left in the folder. */
export function stopExport() {
  if (!progress) return;
  show({ ...progress, stopping: true });
  SidekickNative.fileJobStop('export');
}

/** The words on their way into the zip. */
const workDir = () => `${filesDir()}/backup-work/export`;

/** Set while an export is made: still there at the next start, the app was closed in the middle. */
const RUNNING_KEY = 'export.running.v1';

/** Whether the last export was cut off by the app being closed; says it once. */
export function exportCutOff(): boolean {
  if (running || !SidekickNative.kvGet(RUNNING_KEY)) return false;
  SidekickNative.kvSet(RUNNING_KEY, null);
  SidekickNative.deleteFile(workDir());
  return true;
}

/**
 * Asks for a folder (the system picker), then writes one "Sidekick export <date>.zip" into it:
 * memory.json (all it keeps, kept-data.ts), the photos, video, stills, audio, edited pictures and
 * receipt sheets. The native side writes it as a stream straight into the folder (ExportZip.kt,
 * ExportZip.swift). It used to copy each file into the folder by itself: before each, Android was
 * asked for the name of every file already there, so 5,500 files would have taken hours.
 * Until it is whole its name ends in ".part". Null if the user closed the picker; else an ExportError.
 */
export async function exportAllData(): Promise<ExportResult> {
  if (running) return running;
  let target: Directory;
  try {
    target = await Directory.pickDirectoryAsync();
  } catch {
    return null;
  }
  running ??= exportTo(target).finally(() => {
    running = null;
  });
  return running;
}

async function exportTo(target: Directory): Promise<ExportResult> {
  const t0 = Date.now();
  show({ done: 0, total: 0, stopping: false });
  SidekickNative.kvSet(RUNNING_KEY, '1');
  const poll = setInterval(() => {
    if (progress?.stopping) return SidekickNative.fileJobStop('export');
    const p = SidekickNative.fileJob('export');
    if (p && progress) show({ ...progress, ...p });
  }, 500);
  try {
    const r = await holdWhile(() =>
      writeExportZip(target.uri, `${exportFolderName()}.zip`, () => {
        if (progress?.stopping) throw new ExportError('stopped');
      }),
    );
    console.log(`[export] made: ${r.files} files, ${r.missing} unread, ${Date.now() - t0} ms`);
    record({
      tool: 'export_data',
      kind: 'file',
      app: 'Files',
      item: r.folder,
      open: null,
      status: 'done',
      note: 'Saved your export in the folder you chose.',
      by: 'sidekick',
    });
    return r;
  } catch (e) {
    const why = e instanceof ExportError ? e.code : errorLabel(e);
    console.log(`[export] ended after ${Date.now() - t0} ms: ${why}`);
    throw e;
  } finally {
    clearInterval(poll);
    SidekickNative.kvSet(RUNNING_KEY, null);
    show(null);
  }
}

/** The zip itself, into [folder] (an address); [check] throws when it should stop. */
async function writeExportZip(
  folder: string,
  name: string,
  check: () => void,
  forDrive = false,
): Promise<NonNullable<ExportResult>> {
  const work = workDir();
  SidekickNative.deleteFile(work);
  try {
    const json = `${work}/memory.json`;
    const folders = exportFolders();
    const file = new File(`file://${encodeURI(json)}`);
    file.create({ intermediates: true });
    const write = (text: string) => file.writeSync(text, { append: true });
    const photos = await writeMemoryJson(write, folders, { forDrive, check });
    check();
    const r = await SidekickNative.exportZip({
      folder,
      name,
      names: ['memory.json', ...photos.map((p) => p.name)],
      paths: [json, ...photos.map((p) => p.path)],
      dirNames: forDrive ? [] : Object.keys(folders),
      dirs: forDrive ? [] : Object.values(folders),
    });
    if (!r.ok) throw new ExportError(r.code === 'stopped' || r.code === 'no-space' ? r.code : 'io');
    return { folder: r.name, files: r.files ?? 0, missing: r.missing ?? 0 };
  } finally {
    SidekickNative.deleteFile(work);
  }
}

/** The plain zip for Google Drive (no passphrase set), in the app's own folder; returns its path. */
export async function driveZip(): Promise<string> {
  const dir = `${filesDir()}/exports`;
  const name = `sidekick-export-${Date.now()}.zip`;
  const r = await writeExportZip(`file://${encodeURI(dir)}`, name, () => {}, true);
  return `${dir}/${r.folder}`;
}

async function restartApp() {
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    await (require('expo-updates') as typeof import('expo-updates')).reloadAsync();
  } catch (e) {
    console.log(`[wipe] restart failed: ${errorLabel(e)}`);
    // The app must not go on with what it still holds in memory.
    SidekickNative.endProcess?.();
  }
}

/** Pictures shared into the app, pages read for an answer, and other copies the caches hold. */
function clearCaches() {
  let items: ReturnType<typeof Paths.cache.list> = [];
  try {
    items = Paths.cache.list();
  } catch (e) {
    console.log(`[wipe] the caches could not be read: ${errorLabel(e)}`);
  }
  for (const item of items) {
    try {
      item.delete();
    } catch (e) {
      // One the system holds: the rest still go.
      console.log(`[wipe] a cache was not cleared: ${errorLabel(e)}`);
    }
  }
}

/** Settings, routines, the chat's state and every other entry of the small settings store. */
async function clearSmallStores() {
  const db = await getDb();
  // One entry per video in memory ("video-saved.<id>"): found from the videos before they go.
  const videos = await db
    .execute("SELECT DISTINCT source_key AS k FROM moments WHERE source_key LIKE 'video:%'")
    .catch(() => null);
  const marks = (videos?.rows ?? []).map(
    (r) => `video-saved.${String(r.k).slice('video:'.length)}`,
  );
  for (const k of [...Object.keys(EXPORTED_KV), ...Object.keys(KV_NOT_EXPORTED), ...marks])
    SidekickNative.kvSet(k, null);
}

/**
 * Deletes everything Sidekick keeps: memories, people, media, settings and the downloaded
 * models, as an uninstall would. On Android the system does it (and closes the app; opening it
 * again starts the first run). On iPhone the native module wipes the same and the app restarts.
 * Elsewhere the files and database are cleared and the app restarts.
 */
export async function deleteAllData(): Promise<void> {
  // An export still going on ends first, so its unfinished file is gone from the picked folder.
  if (progress) {
    stopExport();
    await Promise.race([running?.catch(() => null), new Promise((done) => setTimeout(done, 5000))]);
  }
  try {
    SidekickNative.listenStop();
  } catch {
    // Not listening.
  }
  // Without keeping its last pictures, as a normal stop does; those kept before go too.
  try {
    SidekickNative.cameraStop();
  } catch {
    // Not filming.
  }
  forgetRecentView();
  forgetConversation();
  // The smart-home address and token live in the keystore, which an iPhone keeps across a wipe.
  /* eslint-disable @typescript-eslint/no-require-imports */
  const { forgetHomeAssistant } =
    require('@/integrations/home-assistant') as typeof import('@/integrations/home-assistant');
  /* eslint-enable @typescript-eslint/no-require-imports */
  await forgetHomeAssistant().catch(() => {});
  // The mailbox password sits in the keystore too.
  /* eslint-disable @typescript-eslint/no-require-imports */
  const { forgetMail } = require('@/integrations/mail') as typeof import('@/integrations/mail');
  /* eslint-enable @typescript-eslint/no-require-imports */
  await forgetMail().catch(() => {});
  // Android clears the app and ends it at once, models and all. Waiting here for a busy model to stop
  // took over 20 seconds on an emulator, and the app closed meanwhile would have deleted nothing.
  if (Platform.OS !== 'ios' && SidekickNative.wipeAllData?.()) return;
  await SidekickNative.llmUnload().catch(() => {});
  await SidekickNative.embedUnload().catch(() => {});
  if (Platform.OS === 'ios') {
    // iPhone apps can't close themselves: wipe natively, then restart the app's JS. The wipe
    // clears the app's files folder; the camera's folder, the sheets and the caches are elsewhere.
    closeDb();
    for (const f of Object.keys(IPHONE_FOLDERS_OUTSIDE)) SidekickNative.deleteFile(keptFolder(f));
    clearCaches();
    SidekickNative.wipeAllData?.();
    await restartApp();
    return;
  }
  await clearSmallStores();
  await deleteEverything();
  await setPassphrase(null).catch(() => {});
  for (const f of ['data', 'camera', 'edits', 'sheets', 'exports', 'backup-work'])
    SidekickNative.deleteFile(keptFolder(f));
  clearCaches();
  // What the chat model keeps between starts (the engine's no_backup folder).
  SidekickNative.deleteFile(filesDir().replace(/[^/]+$/, 'no_backup'));
  SidekickNative.deleteFile(modelsDir());
  // wipeAllData normally ends the app itself; otherwise close it, and what it holds in memory with it.
  BackHandler.exitApp();
  SidekickNative.endProcess?.();
}
