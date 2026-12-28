import { repeatShown } from '@/engine/approval-logic';
import { friendlyMessage } from '@/engine/friendly-error';
import { useCallback, useEffect, useState } from 'react';
import { Platform, View } from 'react-native';

import {
  addToCalendar,
  allowExactReminders,
  askNotificationPermission,
  exactRemindersAllowed,
} from '@/engine/followup-notify';
import { getSettings, updateSettings } from '@/engine/settings';
import {
  type Followup,
  type FollowupKind,
  formatDueShown,
  kindShown,
  parseReminderRequest,
  parseWhen,
} from '@/memory/followup-logic';
import {
  deleteFollowup,
  dismissFollowup,
  listFollowups,
  onFollowupsChange,
  updateFollowup,
} from '@/memory/followups';
import { pageText, st } from './registry-text';
import { confirm, NavRow, Row, Section, styles } from './ui';
import { AppText, ListRow, RowActions, Segmented, TextButton, TextField } from '@/ui';
import { errorLabel } from '@/engine/log';
import { t } from '@/i18n';

const KINDS: FollowupKind[] = ['todo', 'event', 'reminder'];

/** "tomorrow 07:00 · every day": when it is due, and that it comes again. */
const dueShown = (f: Pick<Followup, 'dueAt' | 'allDay' | 'repeat'>) =>
  [formatDueShown(f, new Date()), f.dueAt != null && f.repeat ? repeatShown(f.repeat) : '']
    .filter(Boolean)
    .join(' · ');

/** Suggested and approved to-dos, events and reminders; nothing happens until approved. */
export function FollowupsSection({ part = 'both' }: { part?: 'settings' | 'list' | 'both' }) {
  const showSettings = part !== 'list';
  const showList = part !== 'settings';
  const [items, setItems] = useState<Followup[]>([]);
  const [suggest, setSuggest] = useState(getSettings().suggestFollowups);
  const [exact, setExact] = useState(true);
  const [editing, setEditing] = useState<number | null>(null);
  const [msg, setMsg] = useState('');

  const reload = useCallback(() => {
    listFollowups()
      .then(setItems)
      .catch((e) => console.log(`[followups] unavailable: ${errorLabel(e)}`));
  }, []);
  useEffect(() => {
    reload();
    exactRemindersAllowed()
      .then(setExact)
      .catch(() => {});
    return onFollowupsChange(reload);
  }, [reload]);

  const approve = async (f: Followup) => {
    if (f.kind === 'reminder' && f.dueAt == null) {
      setEditing(f.id);
      setMsg(t('Add a time for this reminder first.'));
      return;
    }
    await updateFollowup(f.id, { status: 'approved' });
    if (f.kind === 'reminder' && !(await askNotificationPermission())) {
      setMsg(t('Notifications are off for Sidekick, so this reminder will not alert you.'));
    }
  };

  const toCalendar = async (f: Followup) => {
    try {
      await addToCalendar(f);
    } catch (e) {
      setMsg(`${t('Couldn’t open the calendar.')} ${friendlyMessage(e)}`);
    }
  };

  const suggested = items.filter((f) => f.status === 'suggested');
  const approved = items.filter((f) => f.status === 'approved');
  const done = items.filter((f) => f.status === 'done');

  const line = (f: Followup) => {
    const due = dueShown(f);
    return (
      <AppText style={styles.rowText} tone={f.status === 'done' ? 'muted' : 'default'}>
        {`${kindShown(f.kind)}: ${f.personName ? `${f.personName} — ` : ''}${f.title}${due ? ` · ${due}` : f.whenText ? ` · “${f.whenText}”` : ''}`}
      </AppText>
    );
  };

  return (
    <Section title={part === 'list' ? 'To-dos and reminders' : 'Follow-ups'}>
      {showSettings && (
        <Row
          {...st('suggest_follow_ups')}
          value={suggest}
          onChange={(v) => {
            setSuggest(v);
            updateSettings({ suggestFollowups: v });
          }}
        />
      )}
      {showSettings && Platform.OS !== 'ios' && (
        <NavRow {...pageText('routines')} href="/settings/routines" />
      )}
      {showSettings && !exact && (
        <ListRow
          title="Allow exact reminder times"
          supporting="Otherwise Android may deliver reminders late."
          navigates
          onPress={() =>
            void allowExactReminders()
              .then(setExact)
              .catch(() => {})
          }
        />
      )}
      {msg ? (
        <AppText variant="bodySmall" tone="muted">
          {msg}
        </AppText>
      ) : null}

      {showList && suggested.length > 0 && (
        <AppText>{t('Suggested (approve, edit or dismiss)')}</AppText>
      )}
      {showList &&
        suggested.map((f) =>
          editing === f.id ? (
            <Editor key={f.id} f={f} onDone={() => setEditing(null)} />
          ) : (
            <View key={f.id} style={[styles.item, styles.itemRow]}>
              {line(f)}
              <RowActions
                actions={[
                  { title: 'Approve', onPress: () => void approve(f) },
                  { title: 'Edit', icon: 'edit', onPress: () => setEditing(f.id) },
                  {
                    title: 'Dismiss',
                    icon: 'delete',
                    danger: true,
                    onPress: () => void dismissFollowup(f.id),
                  },
                ]}
              />
            </View>
          ),
        )}

      {showList && approved.length === 0 && suggested.length === 0 && (
        <AppText variant="bodySmall" tone="muted">
          {t('No follow-ups yet.')}
        </AppText>
      )}
      {showList &&
        approved.map((f) =>
          editing === f.id ? (
            <Editor key={f.id} f={f} onDone={() => setEditing(null)} />
          ) : (
            <View key={f.id} style={[styles.item, styles.itemRow]}>
              {line(f)}
              <RowActions
                actions={[
                  { title: 'Done', onPress: () => void updateFollowup(f.id, { status: 'done' }) },
                  {
                    title: 'Calendar',
                    icon: 'calendar',
                    hidden: !(f.kind === 'event' && f.dueAt != null),
                    onPress: () => void toCalendar(f),
                  },
                  { title: 'Edit', icon: 'edit', onPress: () => setEditing(f.id) },
                  // The way out of a repeating one: "Done" only moves it to its next time.
                  {
                    title: 'Delete',
                    icon: 'delete',
                    danger: true,
                    onPress: () =>
                      confirm(t('Delete {name}?', { name: f.title }), 'This can’t be undone.', () =>
                        deleteFollowup(f.id),
                      ),
                  },
                ]}
              />
            </View>
          ),
        )}
      {showList &&
        done.map((f) => (
          <View key={f.id} style={[styles.item, styles.itemRow]}>
            {line(f)}
            <TextButton title="Delete" onPress={() => void deleteFollowup(f.id)} danger />
          </View>
        ))}
    </Section>
  );
}

function Editor({ f, onDone }: { f: Followup; onDone: () => void }) {
  const [title, setTitle] = useState(f.title);
  const [kind, setKind] = useState(f.kind);
  const [when, setWhen] = useState(f.whenText);
  const parsed = when.trim() ? parseWhen(when, new Date()) : null;
  const unchanged = when === f.whenText;
  // The words as written now say whether it repeats: a repeat taken out of them ends.
  const again = parsed ? parseReminderRequest(`remind me to x ${when}`, new Date()) : null;
  const next = unchanged
    ? f
    : again?.repeat
      ? { dueAt: again.dueAt, allDay: again.allDay, repeat: again.repeat }
      : { dueAt: parsed?.at ?? null, allDay: parsed?.allDay ?? false, repeat: null };
  const preview = dueShown(next);

  const save = async () => {
    if (!title.trim()) return;
    await updateFollowup(f.id, {
      title: title.trim(),
      kind,
      whenText: when.trim(),
      ...(unchanged ? {} : { dueAt: next.dueAt, allDay: next.allDay, repeat: next.repeat }),
    });
    onDone();
  };

  return (
    <View style={styles.item}>
      <Segmented
        accessibilityLabel={t('Kind')}
        options={KINDS.map((k) => ({ value: k, label: kindShown(k) }))}
        value={kind}
        onChange={setKind}
      />
      <TextField value={title} onChangeText={setTitle} placeholder="What" />
      <TextField
        value={when}
        onChangeText={setWhen}
        placeholder={t('When, e.g. “next Tuesday at 3” (optional)')}
      />
      <AppText variant="bodySmall" tone="muted">
        {when.trim()
          ? preview
            ? t('Due {when}', { when: preview })
            : t('Couldn’t read that time')
          : t('No time')}
      </AppText>
      <View style={styles.itemRow}>
        <TextButton title="Save" onPress={() => void save()} />
        <TextButton title="Cancel" onPress={onDone} />
      </View>
    </View>
  );
}
