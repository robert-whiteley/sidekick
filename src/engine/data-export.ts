import { record } from './activity';
import { Directory, File, Paths } from 'expo-file-system';
import { BackHandler, Platform } from 'react-native';

import SidekickNative from '../../modules/sidekick-native';
import { closeDb, getDb } from '@/memory/db';
import { setPassphrase } from '@/backup/backup';
import { t } from '@/i18n';
import { deleteEverything, exportEverything } from '@/memory/store';
import { forgetConversation } from './assistant';
import { modelsDir } from './paths';
import {
  EXPORTED_FOLDERS,
  EXPORTED_KV,
  IPHONE_FOLDERS_OUTSIDE,
  KV_NOT_EXPORTED,
} from '@/memory/kept-data';
import { errorLabel } from './log';

/**
 * Export everything to a folder the user picks, and Delete all data (docs/PLAN-v2.md "Quality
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

export type ExportResult = { folder: string; files: number } | null;

/** What the export did, in the app's language. */
export const exportedText = (r: { folder: string; files: number }): string =>
  r.files === 1
    ? t('Exported 1 file to “{folder}”.', { folder: r.folder })
    : t('Exported {n} files to “{folder}”.', { n: r.files, folder: r.folder });

/**
 * Asks for a folder (the system picker), then writes into a new "Sidekick export <date>" folder
 * there: memory.zip (all it keeps as JSON, kept-data.ts, plus the photos) and the video, stills,
 * audio, edited pictures and receipt sheets. Null if the user closed the picker.
 */
export async function exportAllData(): Promise<ExportResult> {
  let target: Directory;
  try {
    target = await Directory.pickDirectoryAsync();
  } catch {
    return null;
  }
  const zipPath = await exportEverything();
  const name = exportFolderName();
  const out = target.createDirectory(name);
  let files = 0;
  const zip = new File(`file://${zipPath}`);
  try {
    await zip.copy(out);
    files++;
  } finally {
    SidekickNative.deleteFile(zipPath);
  }
  for (const [kind, rel] of Object.entries(EXPORTED_FOLDERS)) {
    const src = new Directory(`file://${encodeURI(keptFolder(rel))}`);
    if (!src.exists) continue;
    const dst = out.createDirectory(kind);
    const copyAll = async (d: Directory, to: Directory) => {
      for (const e of d.list()) {
        if (e instanceof Directory) await copyAll(e, to.createDirectory(e.name));
        else {
          await e.copy(to);
          files++;
        }
      }
    };
    await copyAll(src, dst);
  }
  record({
    tool: 'export_data',
    kind: 'file',
    app: 'Files',
    item: name,
    open: null,
    status: 'done',
    note: 'Saved your export in the folder you chose.',
    by: 'sidekick',
  });
  return { folder: name, files };
}

async function restartApp() {
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    await (require('expo-updates') as typeof import('expo-updates')).reloadAsync();
  } catch (e) {
    console.log(`[wipe] restart failed: ${errorLabel(e)}`);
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
  try {
    SidekickNative.listenStop();
  } catch {
    // Not listening.
  }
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
  if (SidekickNative.wipeAllData?.()) return;
  await clearSmallStores();
  await deleteEverything();
  await setPassphrase(null).catch(() => {});
  for (const f of ['data', 'camera', 'edits', 'sheets', 'exports', 'backup-work'])
    SidekickNative.deleteFile(keptFolder(f));
  clearCaches();
  // What the chat model keeps between starts (the engine's no_backup folder).
  SidekickNative.deleteFile(filesDir().replace(/[^/]+$/, 'no_backup'));
  SidekickNative.deleteFile(modelsDir());
  // wipeAllData normally ends the app itself; otherwise close it so it starts fresh.
  BackHandler.exitApp();
}
