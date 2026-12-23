import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { Button, confirm, formatTime, Section, styles } from '@/features/settings/ui';
import {
  acceptSuggestedName,
  deleteFact,
  deleteMoment,
  deleteSpeaker,
  dismissSuggestedName,
  getSpeaker,
  listSpeakers,
  type Moment,
  nameSpeaker,
  speakerMoments,
} from '@/memory/store';
import { contactNameMatches } from '@/memory/names';
import { contactNames } from '@/memory/sources';
import { formatDueShown, type Followup } from '@/memory/followup-logic';
import { dismissFollowup, updateFollowup } from '@/memory/followups';
import { speakerLabel, type ConversationSummary } from '@/memory/people-logic';
import {
  approvePersonFact,
  confirmAutoName,
  personConversations,
  personFacts,
  type PersonFact,
  personRequests,
  setPersonNotes,
  undoAutoName,
} from '@/memory/people';
import { Page } from '@/features/settings/Page';
import { AppText, RowActions, TextButton, TextField, useSaveOnBlur } from '@/ui';
import { errorLabel } from '@/engine/log';
import { t } from '@/i18n';

type Person = NonNullable<Awaited<ReturnType<typeof getSpeaker>>>;

/** One person: their name, whether they agreed to notes, and what Sidekick kept of them. */
export default function PersonScreen() {
  const { id: idParam } = useLocalSearchParams<{ id: string }>();
  const id = Number(idParam);
  const [person, setPerson] = useState<Person | null>(null);
  const [moments, setMoments] = useState<Moment[]>([]);
  const [name, setName] = useState('');
  const [loaded, setLoaded] = useState(false);
  const [contacts, setContacts] = useState<string[]>([]);
  const [notes, setNotes] = useState('');
  const [facts, setFacts] = useState<PersonFact[]>([]);
  const [requests, setRequests] = useState<Followup[]>([]);
  const [talks, setTalks] = useState<ConversationSummary[]>([]);
  const [labels, setLabels] = useState<Map<number, string>>(new Map());

  const reload = useCallback(async () => {
    try {
      const [p, m, c, f, r, t, all] = await Promise.all([
        getSpeaker(id),
        speakerMoments(id),
        contactNames().catch(() => []),
        personFacts(id),
        personRequests(id),
        personConversations(id),
        listSpeakers(),
      ]);
      setContacts(c);
      setPerson(p);
      setName(p?.name ?? '');
      setNotes(p?.notes ?? '');
      setMoments(m);
      setFacts(f);
      setRequests(r);
      setTalks(t);
      setLabels(new Map(all.map((x) => [x.id, speakerLabel(x)])));
    } catch (e) {
      console.log(`[person] unavailable: ${errorLabel(e)}`);
    } finally {
      setLoaded(true);
    }
  }, [id]);

  useFocusEffect(
    useCallback(() => {
      void reload();
    }, [reload]),
  );

  // Kept when a box is left or the keyboard closes, not only on Enter or the Save button.
  const nameOnBlur = useSaveOnBlur(() => {
    if (!person || person.isOwner || name === (person.name ?? '')) return;
    void nameSpeaker(person.id, name).then(reload);
  });
  const notesOnBlur = useSaveOnBlur(() => {
    if (!person || person.isOwner || notes === (person.notes ?? '')) return;
    void setPersonNotes(person.id, notes).then(reload);
  });

  if (!loaded) return null;
  if (!person) {
    return (
      <Page title="Person">
        <AppText>{t('This person was deleted.')}</AppText>
      </Page>
    );
  }

  const label = speakerLabel(person);
  const now = new Date();
  const saveName = async () => {
    await nameSpeaker(person.id, name);
    await reload();
  };

  return (
    <Page title={label}>
      {!person.isOwner && (
        <Section title="Name">
          <View style={styles.itemRow}>
            <TextField
              containerStyle={styles.flex}
              value={name}
              onChangeText={setName}
              {...nameOnBlur}
              placeholder="Name"
              accessibilityLabel={t('Name')}
            />
            <TextButton title="Save" onPress={() => void saveName()} />
          </View>
          {name !== (person.name ?? '') && contactNameMatches(name, contacts).length > 0 && (
            <View style={styles.actions}>
              {contactNameMatches(name, contacts).map((c) => (
                <TextButton
                  key={c}
                  title={t('Use {name}', { name: c })}
                  onPress={() => setName(c)}
                  accessibilityLabel={t('Use contact {name}', { name: c })}
                />
              ))}
            </View>
          )}
          {person.nameAuto && (
            <View style={styles.itemRow}>
              <AppText variant="bodySmall" tone="muted" style={styles.flex}>
                {t('Named automatically (they said their name).')}
              </AppText>
              <TextButton
                title="Keep"
                onPress={async () => {
                  await confirmAutoName(person.id);
                  await reload();
                }}
              />
              <TextButton
                title="Undo"
                onPress={async () => {
                  await undoAutoName(person.id);
                  await reload();
                }}
              />
            </View>
          )}
          {person.suggestedName && (
            <View style={styles.itemRow}>
              <AppText style={styles.flex}>
                {t('Is this {name}?', { name: person.suggestedName })}
              </AppText>
              <TextButton
                title="Yes"
                onPress={async () => {
                  await acceptSuggestedName(person.id);
                  await reload();
                }}
              />
              <TextButton
                title="No"
                onPress={async () => {
                  await dismissSuggestedName(person.id);
                  await reload();
                }}
              />
            </View>
          )}
          {moments.length > 0 && (
            <AppText variant="bodySmall" tone="muted">
              {t('Last heard {when}.', { when: formatTime(moments[0].at) })}
            </AppText>
          )}
          <AppText variant="bodySmall" tone="muted">
            {person.consented
              ? t('Agreed to notes: what they say is remembered.')
              : t('Has not agreed to notes. With consent mode on, what they say is not kept.')}
          </AppText>
        </Section>
      )}
      {!person.isOwner && (
        <Section title="Notes">
          <TextField
            style={local.notes}
            value={notes}
            onChangeText={setNotes}
            {...notesOnBlur}
            placeholder={t('Anything to remember about {name}', { name: label })}
            accessibilityLabel={t('Notes')}
            multiline
          />
          {notes !== person.notes && (
            <TextButton
              title="Save notes"
              onPress={async () => {
                await setPersonNotes(person.id, notes);
                await reload();
              }}
            />
          )}
        </Section>
      )}
      {!person.isOwner && (
        <Section title="Asked of them">
          {requests.length === 0 && (
            <AppText variant="bodySmall" tone="muted">
              {t(
                'Nothing yet. When you say e.g. “{name}, can you send the report by Friday?” it shows here.',
                { name: label },
              )}
            </AppText>
          )}
          {requests.map((f) => (
            <View key={f.id} style={styles.item}>
              <AppText tone={f.status === 'done' ? 'muted' : 'default'}>
                {f.title}
                {formatDueShown(f, now) ? ` · ${formatDueShown(f, now)}` : ''}
              </AppText>
              <View style={styles.itemRow}>
                <AppText variant="bodySmall" tone="muted" style={styles.flex}>
                  {f.status === 'suggested'
                    ? t('Not tracked yet')
                    : f.status === 'done'
                      ? t('Done')
                      : t('Being tracked')}
                </AppText>
                <RowActions
                  actions={[
                    {
                      title: 'Track',
                      hidden: f.status !== 'suggested',
                      onPress: async () => {
                        await updateFollowup(f.id, { status: 'approved' });
                        await reload();
                      },
                    },
                    {
                      title: 'Done',
                      hidden: f.status === 'done',
                      onPress: async () => {
                        await updateFollowup(f.id, { status: 'done' });
                        await reload();
                      },
                    },
                    {
                      title: 'Remove',
                      icon: 'delete',
                      danger: true,
                      onPress: async () => {
                        await dismissFollowup(f.id);
                        await reload();
                      },
                    },
                  ]}
                />
              </View>
            </View>
          ))}
        </Section>
      )}
      {!person.isOwner && (
        <Section title="About them">
          {facts.length === 0 && (
            <AppText variant="bodySmall" tone="muted">
              {t('Things they say about themselves (“I live in Leeds”) are suggested here.')}
            </AppText>
          )}
          {facts.map((f) => (
            <View key={f.id} style={styles.itemRow}>
              <AppText style={styles.flex} tone={f.status === 'suggested' ? 'muted' : 'default'}>
                “{f.text}”
              </AppText>
              {f.status === 'suggested' && (
                <TextButton
                  title="Keep"
                  onPress={async () => {
                    await approvePersonFact(f.id);
                    await reload();
                  }}
                />
              )}
              <TextButton
                title={f.status === 'suggested' ? t('No') : t('Delete')}
                onPress={async () => {
                  const go = async () => {
                    await deleteFact(f.id);
                    await reload();
                  };
                  // Saying No to a suggestion is harmless; deleting a fact asks first.
                  if (f.status === 'suggested') await go();
                  else confirm('Delete this fact?', 'It is forgotten. This can’t be undone.', go);
                }}
                danger
              />
            </View>
          ))}
          {facts.some((f) => f.status === 'suggested') && (
            <AppText variant="bodySmall" tone="muted">
              {t('Only kept facts are used in answers.')}
            </AppText>
          )}
        </Section>
      )}
      {!person.isOwner && talks.length > 0 && (
        <Section title="Recent conversations">
          {talks.map((talk) => (
            <View key={talk.from} style={styles.item}>
              <AppText variant="bodySmall" tone="muted">
                {formatTime(talk.from)} ·{' '}
                {talk.lines.length === 1 ? t('1 line') : t('{n} lines', { n: talk.lines.length })}
              </AppText>
              {talk.lines.slice(-4).map((l) => (
                <AppText key={l.id} numberOfLines={2}>
                  <AppText variant="bodyStrong">
                    {l.speakerId != null ? (labels.get(l.speakerId) ?? t('Someone')) : t('Someone')}
                    :{' '}
                  </AppText>
                  {l.text}
                </AppText>
              ))}
            </View>
          ))}
        </Section>
      )}
      <Section title={t('Memories ({n})', { n: person.moments })}>
        {moments.length === 0 && (
          <AppText variant="bodySmall" tone="muted">
            {t('Nothing kept.')}
          </AppText>
        )}
        {moments.map((m) => (
          <View key={m.id} style={styles.item}>
            <View style={styles.itemRow}>
              <AppText variant="bodySmall" tone="muted" style={styles.flex}>
                {formatTime(m.at)}
              </AppText>
              <TextButton
                title="Delete"
                onPress={async () => {
                  await deleteMoment(m.id);
                  await reload();
                }}
                danger
              />
            </View>
            <AppText>{m.text}</AppText>
          </View>
        ))}
      </Section>
      <Button
        title={t('Delete {name} and everything they said', { name: label })}
        danger
        onPress={() =>
          confirm(
            t('Delete {name}?', { name: label }),
            'This deletes this voice and everything they said.',
            async () => {
              await deleteSpeaker(person.id);
              router.back();
            },
          )
        }
      />
    </Page>
  );
}

const local = StyleSheet.create({
  notes: { minHeight: 72, textAlignVertical: 'top' },
});
