import { friendlyMessage } from './friendly-error';
import { getNetworkStateAsync, NetworkStateType } from 'expo-network';

import SidekickNative from '../../modules/sidekick-native';
import { batteryState } from './battery';
import { notices } from './notices';
import { tx } from '@/i18n';
import { getSettings, updateSettings } from './settings';
import { backupDue, backupToDrive } from '@/integrations/drive-backup';
import { googleConfigured, OfflineError } from '@/integrations/google';
import { isOn } from '@/integrations/prefs';
import { BackupError, hasPassphrase, makeBackup, savedPassphrase } from '@/backup/backup';
import { BACKUP_EXT, BACKUP_MIME, FAILURE_TEXT } from '@/backup/backup-logic';

let running: Promise<boolean> | null = null;
let lastTryAt: number | null = null;

export const driveBackupOn = () => googleConfigured() && isOn('driveBackup', 'backup');

/** Nothing goes to Drive unencrypted: what a phone without a passphrase is told instead. */
export const NEEDS_PASSPHRASE = tx(
  'Google Drive backup waits until you set a passphrase. Nothing is uploaded without one.',
);

let toldToSet = false;

/** Why a backup can't start now, or null. The person is told where to set the passphrase. */
export async function backupBlocked(): Promise<string | null> {
  if (await hasPassphrase()) {
    toldToSet = false;
    return null;
  }
  notices.post({
    key: 'drive-backup',
    app: true,
    kind: 'info',
    text: NEEDS_PASSPHRASE,
    href: '/settings/backup',
  });
  return NEEDS_PASSPHRASE;
}

/**
 * Backs everything up to Drive (keeping the last two) as the encrypted backup file, which
 * Settings → Backup can restore; a notice says how it went. Without a passphrase nothing is
 * made or uploaded.
 */
export function backupNow(): Promise<boolean> {
  if (running) return running;
  running = (async () => {
    let file: string | null = null;
    try {
      const passphrase = await savedPassphrase();
      if (!passphrase) {
        await backupBlocked();
        return false;
      }
      lastTryAt = Date.now();
      const made = await makeBackup(passphrase);
      file = made.path;
      await backupToDrive({
        path: made.path,
        name: made.name,
        mime: BACKUP_MIME,
        ext: BACKUP_EXT,
      });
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
      if (file) SidekickNative.deleteFile(file);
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
  // Waits for a passphrase, however long that takes; said once each time the app is started.
  if (!(await hasPassphrase())) {
    if (!toldToSet) {
      toldToSet = true;
      await backupBlocked();
    }
    return;
  }
  const [net, bat] = await Promise.all([getNetworkStateAsync(), batteryState()]);
  const wifi = net.type === NetworkStateType.WIFI && net.isInternetReachable !== false;
  if (!backupDue({ lastAt, lastTryAt, now, wifi, charging: bat.charging })) return;
  await backupNow();
}
