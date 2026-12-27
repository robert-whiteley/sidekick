/**
 * The Backup page's actions: the system pickers around backup.ts. Each resolves to a line to
 * show (what happened, in plain words) and never throws.
 */
import { Directory, File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';

import SidekickNative from '../../modules/sidekick-native';
import { record } from '@/engine/activity';
import { errorLabel } from '@/engine/log';
import { holdWhile } from '@/engine/tasks-hold';
import {
  type DriveBackup,
  downloadDriveBackup,
  listDriveBackups,
} from '@/integrations/drive-backup';
import {
  BackupError,
  makeBackup,
  type Progress,
  type Restored,
  restoreBackup,
  watched,
} from './backup';
import {
  BACKUP_EXT,
  BACKUP_MIME,
  failureCode,
  FAILURE_TEXT,
  insideDir,
  isBackupName,
  sizeText,
  staleBackups,
} from './backup-logic';

export type Outcome = { ok: boolean; text: string };

const failed = (e: unknown, what: string): Outcome => {
  if (e instanceof BackupError) return { ok: false, text: FAILURE_TEXT[e.code] };
  console.log(`[backup] ${what}: ${errorLabel(e)}`);
  return { ok: false, text: FAILURE_TEXT.io };
};

/** Makes the backup file and puts it in a folder the user picks. Null: the picker was closed. */
export async function saveBackupFile(
  passphrase: string,
  onStep: Progress,
): Promise<Outcome | null> {
  let target: Directory;
  try {
    target = await Directory.pickDirectoryAsync();
  } catch {
    return null;
  }
  let made: Awaited<ReturnType<typeof makeBackup>> | null = null;
  try {
    made = await makeBackup(passphrase, onStep);
    onStep('saving');
    // Copied by the app's own native code: under a name ending in ".part" until all of it is there,
    // and without Android listing the whole folder first.
    const saved = await holdWhile(() =>
      watched(
        'save',
        (done, total) => onStep('saving', done, total),
        () => SidekickNative.saveFile(made!.path, target.uri, made!.name),
      ),
    );
    if (!saved.ok) throw new BackupError(failureCode(saved.code));
    record({
      tool: 'backup',
      kind: 'file',
      app: 'Files',
      item: saved.name,
      open: null,
      status: 'done',
      note: 'Saved an encrypted backup in the folder you chose.',
      by: 'you',
    });
    return {
      ok: true,
      text: `Saved “${saved.name}” (${sizeText(made.bytes)}) in the folder you chose.`,
    };
  } catch (e) {
    return failed(e, 'save');
  } finally {
    if (made) SidekickNative.deleteFile(made.path);
  }
}

export type PickedBackup = { path: string; name: string };

const inbox = () => {
  const dir = new Directory(Paths.cache, 'backup-in');
  if (dir.exists) dir.delete();
  dir.create({ intermediates: true });
  return dir;
};

const pathOf = (f: File) => decodeURI(f.uri.replace(/^file:\/\//, ''));

/** The system file picker; the picked file is copied into the app so it can be opened. */
export async function pickBackupFile(): Promise<PickedBackup | Outcome | null> {
  try {
    const r = await File.pickFileAsync({ mimeTypes: ['*/*'] });
    if (r.canceled || !r.result) return null;
    const picked = r.result;
    let name = picked.name;
    try {
      name = SidekickNative.displayName?.(picked.uri) ?? name;
    } catch {
      // The picker's own name will do.
    }
    const copy = new File(inbox(), `picked.${BACKUP_EXT}`);
    await picked.copy(copy);
    return { path: pathOf(copy), name };
  } catch (e) {
    return failed(e, 'pick');
  }
}

/** The backups in the user's Google Drive that can be restored, newest first. */
export async function driveBackups(): Promise<DriveBackup[] | Outcome> {
  try {
    return (await listDriveBackups(BACKUP_EXT)).filter((b) => isBackupName(b.name));
  } catch (e) {
    console.log(`[backup] drive list: ${errorLabel(e)}`);
    return { ok: false, text: 'Couldn’t reach Google Drive. Check the connection and try again.' };
  }
}

/** Downloads a Drive backup into the app. */
export async function fetchDriveBackup(b: DriveBackup): Promise<PickedBackup | Outcome> {
  try {
    const copy = new File(inbox(), `drive.${BACKUP_EXT}`);
    await downloadDriveBackup(b.id, copy.uri);
    return { path: pathOf(copy), name: b.name };
  } catch (e) {
    console.log(`[backup] drive download: ${errorLabel(e)}`);
    return { ok: false, text: 'The download from Google Drive didn’t finish. Try again.' };
  }
}

/** Restores from a file already in the app; the copy is removed whatever happens. */
export async function restoreFrom(
  file: PickedBackup,
  passphrase: string,
  onStep: Progress,
): Promise<Restored | Outcome> {
  try {
    const r = await restoreBackup(file.path, passphrase, onStep);
    SidekickNative.deleteFile(file.path);
    return r;
  } catch (e) {
    // A wrong passphrase keeps the copy, so it can be tried again without picking the file again.
    if (!(e instanceof BackupError && e.code === 'wrong-passphrase'))
      SidekickNative.deleteFile(file.path);
    return failed(e, 'restore');
  }
}

export const discardPicked = (file: PickedBackup) => SidekickNative.deleteFile(file.path);

const madeDir = () =>
  new Directory(
    `file://${encodeURI(`${SidekickNative.getDeviceInfo().filesDir.replace(/\/+$/, '')}/exports`)}`,
  );

/** Removes backups made for sending more than a day ago (they wait for the receiving app). */
export function removeOldMadeBackups(now = Date.now()): number {
  try {
    const dir = madeDir();
    if (!dir.exists) return 0;
    const files = dir.list().filter((e): e is File => e instanceof File);
    const stale = new Set(
      staleBackups(
        files.map((f) => ({ name: f.name, modifiedAt: f.modificationTime })),
        now,
      ),
    );
    for (const f of files) if (stale.has(f.name)) f.delete();
    return stale.size;
  } catch (e) {
    console.log(`[backup] tidy: ${errorLabel(e)}`);
    return 0;
  }
}

/**
 * Moving to a new phone: makes the backup and hands it to the phone's share sheet (Quick Share,
 * AirDrop, a cable, a memory stick: whatever the phone offers). Nothing is uploaded by Sidekick.
 * The file stays in the app's own folder for a day, because the receiving app reads it after
 * the share sheet has closed.
 */
export async function sendBackup(passphrase: string, onStep: Progress): Promise<Outcome> {
  try {
    if (!(await Sharing.isAvailableAsync()))
      return { ok: false, text: 'This phone has no share sheet. Use “Save a backup file”.' };
    removeOldMadeBackups();
    const made = await makeBackup(passphrase, onStep);
    record({
      tool: 'backup',
      kind: 'file',
      app: 'Share',
      item: made.name,
      open: null,
      status: 'done',
      note: 'Made an encrypted backup to send to another phone.',
      by: 'you',
    });
    await Sharing.shareAsync(`file://${encodeURI(made.path)}`, {
      mimeType: BACKUP_MIME,
      UTI: 'public.data',
      dialogTitle: 'Send the backup to your new phone',
    });
    return {
      ok: true,
      text: `“${made.name}” (${sizeText(made.bytes)}) is ready. On the new phone, open Sidekick, go to Settings, Privacy, Backup and restore, and restore it with your passphrase.`,
    };
  } catch (e) {
    return failed(e, 'send');
  }
}

/** The file a share handed to the Backup page, if it is one the share target copied in. */
export function sharedBackup(file: unknown, name: unknown): PickedBackup | null {
  const dir = decodeURI(new Directory(Paths.cache, 'shared').uri.replace(/^file:\/\//, ''));
  if (!insideDir(file, dir)) return null;
  return { path: file, name: typeof name === 'string' && name ? name : 'Shared backup' };
}
