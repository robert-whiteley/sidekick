/**
 * The Backup page's actions: the system pickers around backup.ts. Each resolves to a line to
 * show (what happened, in plain words) and never throws.
 */
import { Directory, File, Paths } from 'expo-file-system';

import SidekickNative from '../../modules/sidekick-native';
import { record } from '@/engine/activity';
import { errorLabel } from '@/engine/log';
import {
  type DriveBackup,
  downloadDriveBackup,
  listDriveBackups,
} from '@/integrations/drive-backup';
import { BackupError, makeBackup, type Progress, type Restored, restoreBackup } from './backup';
import { BACKUP_EXT, FAILURE_TEXT, isBackupName, sizeText } from './backup-logic';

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
    await new File(`file://${encodeURI(made.path)}`).copy(target);
    record({
      tool: 'backup',
      kind: 'file',
      app: 'Files',
      item: made.name,
      open: null,
      status: 'done',
      note: 'Saved an encrypted backup in the folder you chose.',
      by: 'you',
    });
    return {
      ok: true,
      text: `Saved “${made.name}” (${sizeText(made.bytes)}) in the folder you chose.`,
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
