import { useEffect, useState } from 'react';
import { View } from 'react-native';

import { askNotificationPermission } from '@/engine/followup-notify';
import { type Routine, MAX_ROUTINES, TEMPLATES, describeWhen } from '@/engine/routines-logic';
import {
  deleteRoutine,
  editRoutine,
  exactRoutinesAllowed,
  listRoutines,
  onRoutinesChange,
  openExactRoutineSettings,
  routineRequest,
  updateRoutine,
} from '@/engine/routines-store';
import { Page } from '@/features/settings/Page';
import { pageText, st } from '@/features/settings/registry-text';
import { Button, Section, confirm, formatTime, styles } from '@/features/settings/ui';
import { AppText, ListRow, SwitchRow, TextButton, TextField } from '@/ui';
import { t } from '@/i18n';

/** Settings › Assistant › Routines: what Sidekick does by itself, at a time or on a trigger. */
export default function RoutinesSettings() {
  const [items, setItems] = useState<Routine[]>(listRoutines);
  const [editing, setEditing] = useState<string | null>(null);
  const [text, setText] = useState('');
  const [msg, setMsg] = useState('');
  const [exact, setExact] = useState(exactRoutinesAllowed);

  useEffect(() => onRoutinesChange(setItems), []);

  const add = async (said: string) => {
    const r = routineRequest(said);
    if (!r) {
      setMsg(
        t(
          'Start with when: "Every day at 6pm …", "Whenever Sam messages me, …" or "When a notification about my parcel arrives, …".',
        ),
      );
      return;
    }
    setMsg(r.text);
    if (r.routineId) {
      setText('');
      if (!(await askNotificationPermission()))
        setMsg(
          `${r.text} ${t('Notifications are off for Sidekick, so results show only in the chat.')}`,
        );
    }
  };

  const save = (id: string) => {
    const why = editRoutine(id, text);
    if (why) setMsg(why);
    else {
      setEditing(null);
      setText('');
      setMsg('');
    }
  };

  const unused = TEMPLATES.filter(
    (tpl) => !items.some((r) => r.said.toLowerCase() === tpl.said.toLowerCase()),
  );

  return (
    <Page title="Routines">
      <AppText variant="bodySmall" tone="muted">
        {pageText('routines').hint}
      </AppText>
      {!exact ? (
        <TextButton
          title={st('exact_times').label}
          onPress={() => {
            openExactRoutineSettings();
            setTimeout(() => setExact(exactRoutinesAllowed()), 3000);
          }}
        />
      ) : null}
      <Section title={t('Your routines ({n} of {max})', { n: items.length, max: MAX_ROUTINES })}>
        {items.length === 0 ? (
          <AppText variant="bodySmall" tone="muted">
            {t('None yet.')}
          </AppText>
        ) : null}
        {items.map((r) => (
          <View key={r.id} style={styles.item}>
            <SwitchRow
              title={r.action}
              supporting={`${describeWhen(r.when)}${r.paused ? ` · ${t('paused')}` : ''}${r.lastRunAt ? ` · ${t('last ran {when}', { when: formatTime(r.lastRunAt) })}` : ''}`}
              value={!r.paused}
              onChange={(on) => updateRoutine(r.id, { paused: !on })}
            />
            {editing === r.id ? (
              <View style={styles.item}>
                <TextField
                  value={text}
                  onChangeText={setText}
                  autoFocus
                  multiline
                  accessibilityLabel={t('Routine')}
                />
                <View style={styles.row}>
                  <Button title="Save" onPress={() => save(r.id)} />
                  <Button title="Cancel" onPress={() => setEditing(null)} />
                </View>
              </View>
            ) : (
              <View style={styles.row}>
                <TextButton
                  title="Edit"
                  onPress={() => {
                    setEditing(r.id);
                    setText(r.said);
                  }}
                />
                <TextButton
                  title="Delete"
                  onPress={() =>
                    confirm('Delete this routine?', r.action, () => deleteRoutine(r.id))
                  }
                  danger
                />
              </View>
            )}
          </View>
        ))}
      </Section>
      <Section title="Add a routine">
        <TextField
          value={editing ? '' : text}
          onChangeText={setText}
          placeholder="Every weekday at 8am brief me"
          editable={!editing}
          accessibilityLabel={t('New routine')}
        />
        <Button title="Add" onPress={() => void add(text)} />
        {msg ? (
          <AppText variant="bodySmall" tone="muted">
            {msg}
          </AppText>
        ) : null}
        {unused.length ? (
          <AppText variant="bodySmall" tone="muted">
            {t('Tap one to add it.')}
          </AppText>
        ) : null}
        {unused.map((tpl) => (
          <ListRow
            key={tpl.said}
            title={tpl.said}
            onPress={() => void add(tpl.said)}
            accessibilityHint={t('Adds this routine')}
          />
        ))}
      </Section>
    </Page>
  );
}
