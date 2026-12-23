import { router, useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';

import { hasPassphrase } from '@/backup/backup';

import { backupNow, driveBackupOn } from '@/engine/drive-backup-schedule';
import {
  type DriveBackup,
  deletePlainDriveBackups,
  plainDriveBackups,
} from '@/integrations/drive-backup';
import { googleConfigured } from '@/integrations/google';
import { errorLabel } from '@/engine/log';
import { friendlyMessage } from '@/engine/friendly-error';
import { onPrefsChange } from '@/integrations/prefs';
import { pageText } from './registry-text';
import { Button, formatTime, NavRow, Section } from './ui';
import { useSettings } from './useSettings';
import { AppText, showDialog } from '@/ui';
import { t } from '@/i18n';

/**
 * Settings → Privacy: the Google Drive backup (weekly on Wi-Fi + charging) and "Back up now". It
 * needs a passphrase: nothing is uploaded unencrypted. Unencrypted zips from before stay in Drive
 * until the person taps to delete them.
 */
export function DriveBackupSection() {
  const { s } = useSettings();
  const [on, setOn] = useState(driveBackupOn);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const [encrypted, setEncrypted] = useState<boolean | null>(null);
  const [plain, setPlain] = useState<DriveBackup[]>([]);
  useEffect(() => onPrefsChange(() => setOn(driveBackupOn())), []);
  useFocusEffect(
    useCallback(() => {
      void hasPassphrase().then(setEncrypted);
      if (!driveBackupOn()) return;
      plainDriveBackups()
        .then(setPlain)
        .catch((e) => console.log(`[backup] older Drive files not listed: ${errorLabel(e)}`));
    }, []),
  );
  if (!googleConfigured()) return null;
  const deletePlain = () =>
    showDialog(
      t('Delete the older backups that are not encrypted?'),
      t(
        'They are deleted from your Google Drive for good. The app can’t restore them; on a computer they can still be opened and read.',
      ),
      [
        { text: t('Cancel'), style: 'cancel' },
        {
          text: t('Delete'),
          style: 'destructive',
          onPress: () => {
            void (async () => {
              try {
                const gone = await deletePlainDriveBackups(plain);
                setMsg(
                  gone === plain.length
                    ? t('Deleted from Google Drive.')
                    : t('Not all of them could be deleted. Try again, or delete them in Drive.'),
                );
                setPlain(await plainDriveBackups());
              } catch (e) {
                setMsg(friendlyMessage(e));
              }
            })();
          },
        },
      ],
    );
  return (
    <Section title="Google Drive backup">
      <AppText variant="bodySmall" tone="muted">
        {on
          ? s.lastDriveBackupAt
            ? t('Last backup: {when}.', { when: formatTime(s.lastDriveBackupAt) })
            : t('Not backed up yet.')
          : t('Off: turn on “Back up to Google Drive” in Connections.')}
      </AppText>
      {on && encrypted === false ? (
        <>
          <AppText>
            {t(
              'A backup needs a passphrase: only encrypted backups go to Google Drive. Until you set one, nothing is uploaded.',
            )}
          </AppText>
          <AppText variant="bodySmall" tone="muted">
            {t(
              'Write the passphrase down. If you forget it, nobody can recover it and the backups can’t be opened.',
            )}
          </AppText>
          <Button title={t('Set a passphrase')} onPress={() => router.push('/settings/backup')} />
        </>
      ) : on ? (
        <Button
          title={busy ? 'Backing up…' : 'Back up now'}
          onPress={() => {
            if (busy) return;
            setBusy(true);
            setMsg('');
            void backupNow()
              .then((ok) =>
                setMsg(ok ? t('Backed up to Google Drive.') : t('Backup failed; see the chat.')),
              )
              .finally(() => setBusy(false));
          }}
        />
      ) : (
        <NavRow {...pageText('connections')} href="/settings/connections" />
      )}
      {on && plain.length ? (
        <>
          <AppText variant="bodySmall" tone="muted">
            {t(
              'Backups from before are still in your Google Drive, not encrypted. They stay there unless you delete them.',
            )}
          </AppText>
          <Button title={t('Delete the older backups')} danger onPress={deletePlain} />
        </>
      ) : null}
      {msg ? (
        <AppText variant="bodySmall" tone="muted">
          {msg}
        </AppText>
      ) : null}
    </Section>
  );
}
