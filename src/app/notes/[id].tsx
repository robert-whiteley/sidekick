import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { Platform, View } from 'react-native';

import { Page } from '@/features/settings/Page';
import { Button, confirm, formatTime, Section, styles } from '@/features/settings/ui';
import { chosenNotesApp, openNoteIn } from '@/engine/notes-tool';
import { installedNoteApps } from '@/integrations/note-apps';
import { noteAppLabel } from '@/integrations/note-apps-logic';
import { deleteNotes, getNote, updateNote } from '@/memory/notes';
import { type Note, noteName, noteText, splitNote } from '@/memory/notes-logic';
import { AppText, TextField } from '@/ui';
import { t } from '@/i18n';

/** One note kept in Sidekick: edit it, delete it, or send it to a notes app. */
export default function NoteScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const [note, setNote] = useState<Note | null | undefined>(undefined);
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [msg, setMsg] = useState('');
  const [apps] = useState(() => installedNoteApps());

  useEffect(() => {
    let live = true;
    void getNote(Number(id))
      .catch(() => null)
      .then((n) => {
        if (!live) return;
        setNote(n);
        if (n) {
          const parts = splitNote(n.text);
          setTitle(parts.title);
          setBody(parts.body);
        }
      });
    return () => {
      live = false;
    };
  }, [id]);

  if (note === undefined) return null;
  if (!note)
    return (
      <Page title="Note">
        <AppText variant="bodySmall" tone="muted">
          {t('This note was deleted.')}
        </AppText>
      </Page>
    );

  const text = noteText(title, body);
  const edited = text !== note.text.trim();
  const save = async () => {
    if (!text) return setMsg(t('A note needs some words.'));
    const ok = await updateNote(note.id, text);
    if (ok) setNote({ ...note, text });
    setMsg(ok ? t('Saved.') : t('This note was deleted.'));
  };
  const send = async (pkg: string | null) => setMsg(await openNoteIn(note.id, pkg));
  // The chosen app first, then the other notes apps on the phone.
  const chosen = chosenNotesApp();
  const targets = [
    ...(chosen ? [chosen] : []),
    ...apps.map((a) => a.pkg).filter((p) => p !== chosen),
  ].slice(0, 4);

  return (
    <Page title="Note">
      <AppText variant="bodySmall" tone="muted">
        {t('Kept in Sidekick since {when}; edit it, delete it or send it to a notes app.', {
          when: formatTime(note.at),
        })}
      </AppText>
      <TextField
        value={title}
        onChangeText={setTitle}
        placeholder="Title"
        accessibilityLabel={t('Title')}
      />
      <TextField
        value={body}
        onChangeText={setBody}
        placeholder="Note"
        accessibilityLabel={t('Note')}
        multiline
        maxLines={14}
      />
      {edited ? <Button title="Save" onPress={() => void save()} /> : null}
      <Section title="Send">
        <View style={styles.actions}>
          {targets.map((pkg) => (
            <Button
              key={pkg}
              title={t('Open in {app}', { app: noteAppLabel(pkg, apps) })}
              onPress={() => void send(pkg)}
            />
          ))}
          {/* iPhone, or no notes app found: the share sheet, where any notes app can be picked. */}
          {Platform.OS === 'ios' || targets.length === 0 ? (
            <Button title="Share" onPress={() => void send(null)} />
          ) : null}
        </View>
      </Section>
      {msg ? (
        <AppText variant="bodySmall" tone="muted">
          {msg}
        </AppText>
      ) : null}
      <Button
        danger
        title="Delete this note"
        onPress={() =>
          confirm(
            'Delete this note?',
            `“${noteName(note.text)}” is deleted for good.`,
            async () => {
              await deleteNotes([note.id]);
              router.back();
            },
          )
        }
      />
    </Page>
  );
}
