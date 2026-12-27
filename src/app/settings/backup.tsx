import { useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { Platform } from 'react-native';

import {
  backupAvailable,
  hasPassphrase,
  type Progress,
  restartAfterRestore,
  savedPassphrase,
  setPassphrase,
  stopBackup,
} from '@/backup/backup';
import { t } from '@/i18n';
import { FAILURE_TEXT, MIN_PASSPHRASE, passphraseProblem, sizeText } from '@/backup/backup-logic';
import {
  discardPicked,
  driveBackups,
  fetchDriveBackup,
  type PickedBackup,
  pickBackupFile,
  removeOldMadeBackups,
  restoreFrom,
  saveBackupFile,
  sendBackup,
  sharedBackup,
} from '@/backup/backup-ui';
import { errorLabel } from '@/engine/log';
import { driveBackupOn } from '@/engine/drive-backup-schedule';
import { Page } from '@/features/settings/Page';
import { Button, formatTime, Section } from '@/features/settings/ui';
import type { DriveBackup } from '@/integrations/drive-backup';
import { AppText, showDialog, TextField } from '@/ui';

const stepText = (step: Parameters<Progress>[0]): string =>
  step === 'reading'
    ? t('Collecting your data…')
    : step === 'sealing'
      ? t('Encrypting… keep Sidekick open.')
      : step === 'saving'
        ? t('Saving the backup in the folder…')
        : step === 'opening'
          ? t('Opening and checking the backup…')
          : t('Restoring…');

/**
 * Settings → Privacy → Backup and restore: the backup passphrase, an encrypted backup file saved
 * to a folder the user picks, and restoring from a file or (Android) from Google Drive. The
 * passphrase is typed here only; it never goes through the chat.
 */
export default function BackupSettings() {
  const [passSet, setPassSet] = useState<boolean | null>(null);
  const [changing, setChanging] = useState(false);
  const [p1, setP1] = useState('');
  const [p2, setP2] = useState('');
  const [busy, setBusy] = useState('');
  // Making, saving or opening a backup can be stopped; replacing what is on the phone can't.
  // The step it is offered for: any other text in `busy` has no Stop beside it.
  const [canStop, setCanStop] = useState('');
  const [msg, setMsg] = useState('');
  // A backup file shared into Sidekick arrives here ready to restore (each share opens the page anew).
  const shared = useLocalSearchParams<{ file?: string; name?: string }>();
  const [picked, setPicked] = useState<PickedBackup | null>(() =>
    sharedBackup(shared.file, shared.name),
  );
  const [restorePass, setRestorePass] = useState('');
  const [drive, setDrive] = useState<DriveBackup[] | null>(null);
  useEffect(() => {
    void hasPassphrase().then(setPassSet);
    removeOldMadeBackups();
  }, []);

  const onStep: Progress = (step, done, total) => {
    const far = done
      ? ` ${done.toLocaleString()}${total ? ` / ${total.toLocaleString()}` : ''}`
      : '';
    const text = `${stepText(step)}${far}${far && step === 'saving' ? ' MB' : ''}`;
    setCanStop(step === 'restoring' ? '' : text);
    setBusy(text);
  };
  const problem = passphraseProblem(p1, p2);
  const available = backupAvailable();
  const canDrive = Platform.OS === 'android' && driveBackupOn();

  const savePassphrase = async () => {
    if (problem) return;
    try {
      await setPassphrase(p1);
    } catch (e) {
      console.log(`[backup] passphrase not kept: ${errorLabel(e)}`);
      setMsg(t('The passphrase could not be kept on this phone.'));
      return;
    }
    setP1('');
    setP2('');
    setChanging(false);
    setPassSet(true);
    setMsg(t('Passphrase set. Write it down somewhere safe.'));
  };

  const saveFile = async () => {
    const passphrase = await savedPassphrase();
    if (!passphrase || busy) return;
    setMsg('');
    setBusy(t('Choose a folder for the backup…'));
    const r = await saveBackupFile(passphrase, onStep);
    setBusy('');
    if (r) setMsg(r.text);
  };

  const send = async () => {
    const passphrase = await savedPassphrase();
    if (!passphrase || busy) return;
    setMsg('');
    setBusy(stepText('reading'));
    const r = await sendBackup(passphrase, onStep);
    setBusy('');
    setMsg(r.text);
  };

  const choose = (file: PickedBackup | { ok: boolean; text: string } | null) => {
    setBusy('');
    if (!file) return;
    if ('text' in file) return setMsg(file.text);
    setRestorePass('');
    setDrive(null);
    setPicked(file);
  };

  const pickFile = async () => {
    if (busy) return;
    setMsg('');
    setBusy(t('Choose the backup file…'));
    choose(await pickBackupFile());
  };

  const listDrive = async () => {
    if (busy) return;
    setMsg('');
    setBusy(t('Looking in Google Drive…'));
    const r = await driveBackups();
    setBusy('');
    if ('text' in r) return setMsg(r.text);
    setDrive(r);
    if (!r.length)
      setMsg(
        t(
          'No encrypted backups in Google Drive yet. Backups made before a passphrase was set can’t be restored in the app.',
        ),
      );
  };

  const fromDrive = async (b: DriveBackup) => {
    if (busy) return;
    setBusy(t('Downloading from Google Drive…'));
    choose(await fetchDriveBackup(b));
  };

  const cancelPicked = () => {
    if (picked) discardPicked(picked);
    setPicked(null);
    setRestorePass('');
  };

  const restore = () => {
    const file = picked;
    if (!file || busy || !restorePass.trim()) return;
    showDialog(
      t('Replace what is on this phone?'),
      t(
        'Restoring replaces the chat, memories, people, notes, reminders and settings Sidekick holds on this phone with the backup. This can’t be undone.',
      ),
      [
        { text: t('Cancel'), style: 'cancel' },
        {
          text: t('Restore'),
          style: 'destructive',
          onPress: () => {
            void (async () => {
              setMsg('');
              const r = await restoreFrom(file, restorePass, onStep);
              if ('text' in r) {
                setBusy('');
                setMsg(r.text);
                // Only a wrong passphrase keeps the file for another try.
                if (r.text !== FAILURE_TEXT['wrong-passphrase']) setPicked(null);
                return;
              }
              setPicked(null);
              setRestorePass('');
              setBusy(
                r.files === 1
                  ? t('Restored {rows} items and 1 file. Restarting Sidekick…', {
                      rows: r.rows.toLocaleString(),
                    })
                  : t('Restored {rows} items and {files} files. Restarting Sidekick…', {
                      rows: r.rows.toLocaleString(),
                      files: r.files.toLocaleString(),
                    }),
              );
              if (!(await restartAfterRestore())) {
                setBusy('');
                setMsg(t('Restored. Close Sidekick and open it again to see your data.'));
              }
            })();
          },
        },
      ],
    );
  };

  return (
    <Page title="Backup and restore">
      <Section title="Backup">
        <AppText>
          {t(
            'A backup is one encrypted file with your chat, memories, people and their voices, facts, notes, reminders, routines, settings, photos and audio. Messages waiting to send are in it too: after a restore each one is a draft, sent only if you tap Send. It needs no account.',
          )}
        </AppText>
        <AppText variant="bodySmall" tone="muted">
          {t(
            'Not in it: the AI models (they download again), video, pictures you edited, receipt sheets, sign-ins, the location history and the places you named (a memory still says where it was made), and the folders you picked for Phone search (pick them again after a restore).',
          )}
        </AppText>
        {!available ? (
          <AppText variant="bodySmall" tone="muted">
            {t(FAILURE_TEXT['needs-update'])}
          </AppText>
        ) : null}
      </Section>

      <Section title="Passphrase">
        {passSet && !changing ? (
          <>
            <AppText variant="bodySmall" tone="muted">
              {t(
                'A passphrase is set. It is kept in this phone’s secure keystore so backups can be made without typing it; a restore always asks for it.',
              )}
            </AppText>
            <Button title={t('Change passphrase')} onPress={() => setChanging(true)} />
            <Button
              title={t('Forget passphrase on this phone')}
              danger
              onPress={() => {
                void setPassphrase(null).then(() => {
                  setPassSet(false);
                  setMsg(
                    t('The passphrase was removed from this phone. Earlier backups still need it.'),
                  );
                });
              }}
            />
          </>
        ) : (
          <>
            <AppText variant="bodySmall" tone="muted">
              {t(
                'At least {count} characters; several words are best. Write it down: without it a backup can’t be opened, and nobody can reset it.',
                { count: MIN_PASSPHRASE },
              )}
            </AppText>
            <TextField
              label={t('Passphrase')}
              value={p1}
              onChangeText={setP1}
              autoCapitalize="none"
              autoCorrect={false}
              secureTextEntry
            />
            <TextField
              label={t('Passphrase again')}
              value={p2}
              onChangeText={setP2}
              autoCapitalize="none"
              autoCorrect={false}
              secureTextEntry
            />
            {p2 && problem === 'different' ? (
              <AppText variant="bodySmall" tone="muted">
                {t('The two don’t match yet.')}
              </AppText>
            ) : null}
            <Button
              title={t('Set passphrase')}
              disabled={problem !== null || passSet === null}
              onPress={() => void savePassphrase()}
            />
          </>
        )}
      </Section>

      <Section title="Back up">
        <Button
          title={t('Save a backup file')}
          disabled={!available || !passSet || !!busy}
          onPress={() => void saveFile()}
        />
        <AppText variant="bodySmall" tone="muted">
          {passSet
            ? t('You choose the folder. Keep the file somewhere other than this phone.')
            : t('Set a passphrase first.')}
        </AppText>
      </Section>

      <Section title="Move to a new phone">
        <AppText variant="bodySmall" tone="muted">
          {t(
            '1. Here, send a backup straight to the new phone with Quick Share, AirDrop or a cable. Sidekick uploads nothing; the file only goes online if you pick an online app.',
          )}
        </AppText>
        <AppText variant="bodySmall" tone="muted">
          {t('2. On the new phone, install Sidekick and finish its set-up.')}
        </AppText>
        <AppText variant="bodySmall" tone="muted">
          {Platform.OS === 'android'
            ? t(
                '3. There, share the received file to Sidekick, or use “Restore from a file” below, and type your passphrase. It works between Android and iPhone.',
              )
            : t(
                '3. There, save the received file to Files, use “Restore from a file” below, and type your passphrase. It works between Android and iPhone.',
              )}
        </AppText>
        <Button
          title={t('Send a backup to another phone')}
          disabled={!available || !passSet || !!busy}
          onPress={() => void send()}
        />
      </Section>

      <Section title="Restore">
        <AppText variant="bodySmall" tone="muted">
          {t(
            'Restoring replaces what Sidekick holds on this phone with the backup, then restarts Sidekick. Backups from an older version of the app can be restored.',
          )}
        </AppText>
        <Button
          title={t('Restore from a file')}
          disabled={!available || !!busy}
          onPress={() => void pickFile()}
        />
        {canDrive ? (
          <Button
            title={t('Restore from Google Drive')}
            disabled={!available || !!busy}
            onPress={() => void listDrive()}
          />
        ) : null}
        {drive?.map((b) => (
          <Button
            key={b.id}
            title={`${b.name} · ${formatTime(b.at)} · ${sizeText(b.bytes)}`}
            disabled={!!busy}
            onPress={() => void fromDrive(b)}
          />
        ))}
        {picked ? (
          <>
            <AppText>{picked.name}</AppText>
            <TextField
              label={t('Passphrase of this backup')}
              value={restorePass}
              onChangeText={setRestorePass}
              autoCapitalize="none"
              autoCorrect={false}
              secureTextEntry
            />
            <Button
              title={t('Restore this backup')}
              danger
              disabled={!!busy || !restorePass.trim()}
              onPress={restore}
            />
            <Button title={t('Cancel')} disabled={!!busy} onPress={cancelPicked} />
          </>
        ) : null}
      </Section>

      {busy ? <AppText accessibilityLiveRegion="polite">{busy}</AppText> : null}
      {busy && canStop === busy ? (
        <Button
          title={t('Stop')}
          onPress={() => {
            setCanStop('');
            stopBackup();
          }}
        />
      ) : null}
      {msg ? (
        <AppText variant="bodySmall" tone="muted" accessibilityLiveRegion="polite">
          {t(msg)}
        </AppText>
      ) : null}
    </Page>
  );
}
