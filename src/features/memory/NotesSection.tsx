import { router, useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { View } from 'react-native';

import { formatTime, Section, styles } from '@/features/settings/ui';
import { errorLabel } from '@/engine/log';
import { listNotes, onNotesChange, saveNote, searchNotes } from '@/memory/notes';
import { type Note, noteHref, noteName, splitNote } from '@/memory/notes-logic';
import { AppText, ListRow, TextButton, TextField } from '@/ui';
import { t } from '@/i18n';

/** Notes kept in Sidekick, newest first, with a search and a field to write one. */
export function NotesSection() {
  const [notes, setNotes] = useState<Note[]>([]);
  const [query, setQuery] = useState('');
  const [draft, setDraft] = useState('');

  const reload = useCallback(async () => {
    try {
      setNotes(query.trim() ? await searchNotes(query, 100) : await listNotes(200));
    } catch (e) {
      console.log(`[notes] list failed: ${errorLabel(e)}`);
    }
  }, [query]);

  useFocusEffect(
    useCallback(() => {
      void reload();
    }, [reload]),
  );
  useEffect(() => onNotesChange(() => void reload()), [reload]);

  const save = async () => {
    if (!draft.trim()) return;
    await saveNote('', draft);
    setDraft('');
  };

  return (
    <Section title="Notes">
      <AppText variant="bodySmall" tone="muted">
        {t('Notes you write here or ask Sidekick to keep.')}
      </AppText>
      <View style={styles.itemRow}>
        <TextField
          containerStyle={styles.flex}
          value={draft}
          onChangeText={setDraft}
          placeholder="Write a note"
          accessibilityLabel={t('New note')}
          multiline
        />
        <TextButton title="Save" onPress={() => void save()} />
      </View>
      <TextField
        value={query}
        onChangeText={setQuery}
        placeholder="Search notes"
        accessibilityLabel={t('Search notes')}
      />
      {notes.length === 0 && (
        <AppText variant="bodySmall" tone="muted">
          {query.trim() ? t('No notes with those words.') : t('No notes yet.')}
        </AppText>
      )}
      {notes.map((n) => {
        const { title, body } = splitNote(n.text);
        return (
          <ListRow
            key={n.id}
            title={title || noteName(body, 60)}
            supporting={`${formatTime(n.at)}${title && body ? ` · ${noteName(body, 80)}` : ''}`}
            navigates
            onPress={() => router.push(noteHref(n.id))}
          />
        );
      })}
    </Section>
  );
}
