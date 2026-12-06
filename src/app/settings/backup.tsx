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
} from '@/backup/backup';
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
import { driveBackupOn } from '@/engine/drive-backup-schedule';
import { Page } from '@/features/settings/Page';
import { Button, formatTime, Section } from '@/features/settings/ui';
import type { DriveBackup } from '@/integrations/drive-backup';
import { AppText, showDialog, TextField } from '@/ui';

const STEP: Record<Parameters<Progress>[0], string> = {
  reading: 'Collecting your data…',
  sealing: 'Encrypting… keep Sidekick open.',
  opening: 'Opening and checking the backup…',
  restoring: 'Restoring…',
};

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

  const onStep: Progress = (step, done) =>
    setBusy(done ? `${STEP[step]} ${done.toLocaleString()}` : STEP[step]);
  const problem = passphraseProblem(p1, p2);
  const available = backupAvailable();
  const canDrive = Platform.OS === 'android' && driveBackupOn();

  const savePassphrase = async () => {
    if (problem) return;
    await setPassphrase(p1);
    setP1('');
    setP2('');
    setChanging(false);
    setPassSet(true);
    setMsg('Passphrase set. Write it down somewhere safe.');
  };

  const saveFile = async () => {
    const passphrase = await savedPassphrase();
    if (!passphrase || busy) return;
    setMsg('');
    setBusy('Choose a folder for the backup…');
    const r = await saveBackupFile(passphrase, onStep);
    setBusy('');
    if (r) setMsg(r.text);
  };

  const send = async () => {
    const passphrase = await savedPassphrase();
    if (!passphrase || busy) return;
    setMsg('');
    setBusy(STEP.reading);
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
    setBusy('Choose the backup file…');
    choose(await pickBackupFile());
  };

  const listDrive = async () => {
    if (busy) return;
    setMsg('');
    setBusy('Looking in Google Drive…');
    const r = await driveBackups();
    setBusy('');
    if ('text' in r) return setMsg(r.text);
    setDrive(r);
    if (!r.length)
      setMsg(
        'No encrypted backups in Google Drive yet. Backups made before a passphrase was set can’t be restored in the app.',
      );
  };

  const fromDrive = async (b: DriveBackup) => {
    if (busy) return;
    setBusy('Downloading from Google Drive…');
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
      'Replace what is on this phone?',
      'Restoring replaces the chat, memories, people, notes, reminders and settings Sidekick holds on this phone with the backup. This can’t be undone.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Restore',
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
                `Restored ${r.rows.toLocaleString()} items and ${r.files.toLocaleString()} files. Restarting Sidekick…`,
              );
              if (!(await restartAfterRestore())) {
                setBusy('');
                setMsg('Restored. Close Sidekick and open it again to see your data.');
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
          A backup is one encrypted file with your chat, memories, people and their voices, facts,
          notes, reminders, routines, settings, photos and audio. It needs no account.
        </AppText>
        <AppText variant="bodySmall" tone="muted">
          Not in it: the AI models (they download again), video, sign-ins and the folders you picked
          for Phone search (pick them again after a restore).
        </AppText>
        {!available ? (
          <AppText variant="bodySmall" tone="muted">
            {FAILURE_TEXT['needs-update']}
          </AppText>
        ) : null}
      </Section>

      <Section title="Passphrase">
        {passSet && !changing ? (
          <>
            <AppText variant="bodySmall" tone="muted">
              A passphrase is set. It is kept in this phone’s secure keystore so backups can be made
              without typing it; a restore always asks for it.
            </AppText>
            <Button title="Change passphrase" onPress={() => setChanging(true)} />
            <Button
              title="Forget passphrase on this phone"
              danger
              onPress={() => {
                void setPassphrase(null).then(() => {
                  setPassSet(false);
                  setMsg(
                    'The passphrase was removed from this phone. Earlier backups still need it.',
                  );
                });
              }}
            />
          </>
        ) : (
          <>
            <AppText variant="bodySmall" tone="muted">
              {`At least ${MIN_PASSPHRASE} characters; several words are best. Write it down: without it a backup can’t be opened, and nobody can reset it.`}
            </AppText>
            <TextField
              label="Passphrase"
              value={p1}
              onChangeText={setP1}
              autoCapitalize="none"
              autoCorrect={false}
              secureTextEntry
            />
            <TextField
              label="Passphrase again"
              value={p2}
              onChangeText={setP2}
              autoCapitalize="none"
              autoCorrect={false}
              secureTextEntry
            />
            {p2 && problem === 'different' ? (
              <AppText variant="bodySmall" tone="muted">
                The two don’t match yet.
              </AppText>
            ) : null}
            <Button
              title="Set passphrase"
              disabled={problem !== null || passSet === null}
              onPress={() => void savePassphrase()}
            />
          </>
        )}
      </Section>

      <Section title="Back up">
        <Button
          title="Save a backup file"
          disabled={!available || !passSet || !!busy}
          onPress={() => void saveFile()}
        />
        <AppText variant="bodySmall" tone="muted">
          {passSet
            ? 'You choose the folder. Keep the file somewhere other than this phone.'
            : 'Set a passphrase first.'}
        </AppText>
      </Section>

      <Section title="Move to a new phone">
        <AppText variant="bodySmall" tone="muted">
          1. Here, send a backup straight to the new phone with Quick Share, AirDrop or a cable.
          Sidekick uploads nothing; the file only goes online if you pick an online app.
        </AppText>
        <AppText variant="bodySmall" tone="muted">
          2. On the new phone, install Sidekick and finish its set-up.
        </AppText>
        <AppText variant="bodySmall" tone="muted">
          {Platform.OS === 'android'
            ? '3. There, share the received file to Sidekick, or use “Restore from a file” below, and type your passphrase. It works between Android and iPhone.'
            : '3. There, save the received file to Files, use “Restore from a file” below, and type your passphrase. It works between Android and iPhone.'}
        </AppText>
        <Button
          title="Send a backup to another phone"
          disabled={!available || !passSet || !!busy}
          onPress={() => void send()}
        />
      </Section>

      <Section title="Restore">
        <AppText variant="bodySmall" tone="muted">
          Restoring replaces what Sidekick holds on this phone with the backup, then restarts
          Sidekick. Backups from an older version of the app can be restored.
        </AppText>
        <Button
          title="Restore from a file"
          disabled={!available || !!busy}
          onPress={() => void pickFile()}
        />
        {canDrive ? (
          <Button
            title="Restore from Google Drive"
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
              label="Passphrase of this backup"
              value={restorePass}
              onChangeText={setRestorePass}
              autoCapitalize="none"
              autoCorrect={false}
              secureTextEntry
            />
            <Button
              title="Restore this backup"
              danger
              disabled={!!busy || !restorePass.trim()}
              onPress={restore}
            />
            <Button title="Cancel" disabled={!!busy} onPress={cancelPicked} />
          </>
        ) : null}
      </Section>

      {busy ? <AppText accessibilityLiveRegion="polite">{busy}</AppText> : null}
      {msg ? (
        <AppText variant="bodySmall" tone="muted" accessibilityLiveRegion="polite">
          {msg}
        </AppText>
      ) : null}
    </Page>
  );
}
