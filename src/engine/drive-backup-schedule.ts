import { friendlyMessage } from './friendly-error';
import { getNetworkStateAsync, NetworkStateType } from 'expo-network';

import SidekickNative from '../../modules/sidekick-native';
import { batteryState } from './battery';
import { notices } from './notices';
import { getSettings, updateSettings } from './settings';
import { backupDue, backupToDrive } from '@/integrations/drive-backup';
import { googleConfigured, OfflineError } from '@/integrations/google';
import { isOn } from '@/integrations/prefs';
import { exportEverything } from '@/memory/store';
import { backupAvailable, BackupError, makeBackup, savedPassphrase } from '@/backup/backup';
import { BACKUP_MIME, FAILURE_TEXT } from '@/backup/backup-logic';

let running: Promise<boolean> | null = null;
let lastTryAt: number | null = null;

export const driveBackupOn = () => googleConfigured() && isOn('driveBackup', 'backup');

/**
 * Backs everything up to Drive (keeping the last two); a notice says how it went. With a backup
 * passphrase saved on the phone it is the encrypted backup file, which Settings → Backup can
 * restore; without one, the plain export zip as before.
 */
export function backupNow(): Promise<boolean> {
  if (running) return running;
  running = (async () => {
    lastTryAt = Date.now();
    let zip: string | null = null;
    try {
      const passphrase = backupAvailable() ? await savedPassphrase() : null;
      if (passphrase) {
        const made = await makeBackup(passphrase);
        zip = made.path;
        await backupToDrive(zip, made.name, undefined, undefined, BACKUP_MIME);
      } else {
        // Not encrypted, so without where the phone was, the places or the messages waiting.
        zip = await exportEverything({ forDrive: true });
        await backupToDrive(zip);
      }
      updateSettings({ lastDriveBackupAt: Date.now() });
      notices.post({
        key: 'drive-backup',
        app: true,
        kind: 'info',
        text: 'Backed up to Google Drive',
        href: '/settings/privacy',
      });
      return true;
    } catch (e) {
      notices.post({
        key: 'drive-backup',
        app: true,
        kind: 'info',
        text:
          e instanceof OfflineError
            ? 'Google Drive backup waits for a connection'
            : e instanceof BackupError
              ? `Google Drive backup failed: ${FAILURE_TEXT[e.code]}`
              : `Google Drive backup failed. ${friendlyMessage(e)}`,
        href: '/settings/privacy',
      });
      return false;
    } finally {
      if (zip) SidekickNative.deleteFile(zip);
    }
  })().finally(() => {
    running = null;
  });
  return running;
}

/** Weekly, on Wi-Fi and charging, while the Drive backup switch is on. */
export async function driveBackupIfDue(now = Date.now()) {
  if (running || !driveBackupOn()) return;
  const lastAt = getSettings().lastDriveBackupAt;
  if (!backupDue({ lastAt, lastTryAt, now, wifi: true, charging: true })) return;
  const [net, bat] = await Promise.all([getNetworkStateAsync(), batteryState()]);
  const wifi = net.type === NetworkStateType.WIFI && net.isInternetReachable !== false;
  if (!backupDue({ lastAt, lastTryAt, now, wifi, charging: bat.charging })) return;
  await backupNow();
}
