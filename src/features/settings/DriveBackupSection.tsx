import { useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';

import { hasPassphrase } from '@/backup/backup';

import { backupNow, driveBackupOn } from '@/engine/drive-backup-schedule';
import { googleConfigured } from '@/integrations/google';
import { onPrefsChange } from '@/integrations/prefs';
import { pageText } from './registry-text';
import { Button, formatTime, NavRow, Section } from './ui';
import { useSettings } from './useSettings';
import { AppText } from '@/ui';
import { t } from '@/i18n';

/** Settings → Privacy: the Google Drive backup (weekly on Wi-Fi + charging) and "Back up now". */
export function DriveBackupSection() {
  const { s } = useSettings();
  const [on, setOn] = useState(driveBackupOn);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const [encrypted, setEncrypted] = useState<boolean | null>(null);
  useEffect(() => onPrefsChange(() => setOn(driveBackupOn())), []);
  useFocusEffect(
    useCallback(() => {
      void hasPassphrase().then(setEncrypted);
    }, []),
  );
  if (!googleConfigured()) return null;
  return (
    <Section title="Google Drive backup">
      <AppText variant="bodySmall" tone="muted">
        {on
          ? s.lastDriveBackupAt
            ? t('Last backup: {when}.', { when: formatTime(s.lastDriveBackupAt) })
            : t('Not backed up yet.')
          : t('Off: turn on “Back up to Google Drive” in Connections.')}
      </AppText>
      {on ? (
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
      {on && encrypted === false ? (
        <AppText variant="bodySmall" tone="muted">
          {t(
            'These backups are not encrypted and can’t be restored in the app. Set a passphrase under Backup and restore to change that.',
          )}
        </AppText>
      ) : null}
      {msg ? (
        <AppText variant="bodySmall" tone="muted">
          {msg}
        </AppText>
      ) : null}
    </Section>
  );
}
