import { friendlyMessage } from '@/engine/friendly-error';
import { useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { AppState, Platform, View } from 'react-native';

import { askToDelete } from '@/engine/delete-plans';
import { getSettings, onSettingsChange, type Settings, updateSettings } from '@/engine/settings';
import {
  addNote,
  clearContacts,
  countKind,
  deleteSource,
  notificationAccessGranted,
  openNotificationAccess,
  requestCalendar,
  requestContacts,
  setNotificationCapture,
  syncNow,
} from '@/memory/sources';
import { pageText, st } from './registry-text';
import { Button, NavRow, Row, Section, styles } from './ui';
import { AppText, TextButton, TextField } from '@/ui';
import { errorLabel } from '@/engine/log';
import { t } from '@/i18n';

const isAndroid = Platform.OS === 'android';

function useSettings(): Settings {
  const [s, setS] = useState(getSettings());
  useEffect(() => onSettingsChange(setS), []);
  return s;
}

const errText = friendlyMessage;

/** "Your data sources": each off until turned on, each with its own permission. */
export function SourcesSection({ onChanged }: { onChanged: () => void }) {
  const s = useSettings();
  const [note, setNote] = useState('');
  const [msg, setMsg] = useState('');
  const [notifAccess, setNotifAccess] = useState(notificationAccessGranted());
  const [counts, setCounts] = useState({ note: 0, file: 0, event: 0, notification: 0 });

  const refresh = useCallback(async () => {
    try {
      const [note, file, event, notification] = await Promise.all([
        countKind('note'),
        countKind('file'),
        countKind('event'),
        countKind('notification'),
      ]);
      setCounts({ note, file, event, notification });
    } catch (e) {
      console.log(`[sources] counts: ${errorLabel(e)}`);
    }
    setNotifAccess(notificationAccessGranted());
  }, []);

  // Coming back from the system's notification-access screen.
  useFocusEffect(
    useCallback(() => {
      void refresh();
      const sub = AppState.addEventListener('change', (st) => {
        if (st === 'active') void refresh();
      });
      return () => sub.remove();
    }, [refresh]),
  );

  const run = async (label: string, fn: () => Promise<number | void>) => {
    setMsg(`${label}…`);
    try {
      await fn();
      setMsg('');
    } catch (e) {
      setMsg(`${label} ${t('failed:')} ${errText(e)}`);
    }
    await refresh();
    onChanged();
  };

  const toggleContacts = async (on: boolean) => {
    if (!on) {
      updateSettings({ sourceContacts: false });
      await clearContacts();
      return;
    }
    if (!(await requestContacts())) {
      setMsg(t('Contacts permission was not given.'));
      return;
    }
    updateSettings({ sourceContacts: true });
    await run(t('Reading contacts'), () => syncNow('contacts'));
  };

  const toggleCalendar = async (on: boolean) => {
    if (!on) {
      updateSettings({ sourceCalendar: false });
      return;
    }
    if (!(await requestCalendar())) {
      setMsg(t('Calendar permission was not given.'));
      return;
    }
    updateSettings({ sourceCalendar: true });
    await run(t('Reading calendar'), () => syncNow('calendar'));
  };

  const toggleNotifications = (on: boolean) => {
    updateSettings({ sourceNotifications: on });
    setNotificationCapture(on);
    if (on && !notificationAccessGranted()) openNotificationAccess();
  };

  const saveNote = async () => {
    if (!note.trim()) return;
    await addNote(note);
    setNote('');
    await refresh();
    onChanged();
  };

  return (
    <Section title="Your data sources">
      <AppText variant="bodySmall" tone="muted">
        {t(
          '{notes} notes, {files} passages read, {events} events, {notifications} notifications kept.',
          {
            notes: counts.note,
            files: counts.file,
            events: counts.event,
            notifications: counts.notification,
          },
        )}
      </AppText>

      <Row
        {...st('notes_source')}
        value={s.sourceNotes}
        onChange={(v) => updateSettings({ sourceNotes: v })}
      />
      {s.sourceNotes && (
        <View style={styles.itemRow}>
          <TextField
            containerStyle={styles.flex}
            value={note}
            onChangeText={setNote}
            onSubmitEditing={() => void saveNote()}
            placeholder="Write a note"
            accessibilityLabel="New note"
            multiline
          />
          <TextButton title="Save" onPress={() => void saveNote()} />
        </View>
      )}

      <NavRow {...pageText('phoneSearch')} href="/settings/phone-search" />

      <Row
        {...st('contacts_source')}
        value={s.sourceContacts}
        onChange={(v) => void toggleContacts(v)}
      />

      <Row
        {...st('calendar_source')}
        value={s.sourceCalendar}
        onChange={(v) => void toggleCalendar(v)}
      />

      {isAndroid && (
        <>
          <Row
            {...st('notifications_source')}
            value={s.sourceNotifications}
            onChange={toggleNotifications}
          />
          {s.sourceNotifications && !notifAccess && (
            <>
              <Button
                title="Allow “Sidekick memory” in the phone’s settings"
                onPress={openNotificationAccess}
              />
            </>
          )}
        </>
      )}
      {msg ? (
        <AppText variant="bodySmall" tone="muted">
          {msg}
        </AppText>
      ) : null}
    </Section>
  );
}

const SOURCES = [
  { id: 'notes', label: 'notes' },
  { id: 'folders', label: 'files read from folders' },
  { id: 'calendar', label: 'calendar events' },
  { id: 'contacts', label: 'contacts copy' },
  { id: 'notifications', label: 'notifications' },
] as const;

/** Data control: delete everything one source added. */
export function DeleteBySource({ onChanged }: { onChanged: () => void }) {
  return (
    <>
      {SOURCES.filter((x) => isAndroid || x.id !== 'notifications').map((x) => (
        <Button
          key={x.id}
          danger
          title={t('Delete {name}', { name: x.label })}
          onPress={() =>
            void askToDelete({ kind: 'source', source: x.id }, async () => {
              await deleteSource(x.id);
              onChanged();
            })
          }
        />
      ))}
    </>
  );
}
