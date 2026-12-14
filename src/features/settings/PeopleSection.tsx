import { router } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import {
  acceptSuggestedName,
  deleteSpeaker,
  dismissSuggestedName,
  listSpeakers,
  nameSpeaker,
} from '@/memory/store';
import { broadcastSummary, speakerLabel, splitBroadcast } from '@/memory/people-logic';
import { confirm, Section, styles } from './ui';
import { AppText, Tappable, TextButton, TextField, useSaveOnBlur } from '@/ui';
import { t } from '@/i18n';

export type Person = Awaited<ReturnType<typeof listSpeakers>>[number];

export function PeopleSection({ people, onChanged }: { people: Person[]; onChanged: () => void }) {
  // Voices from a TV, radio or video are not people: folded away, still there to check or delete.
  const [showBroadcast, setShowBroadcast] = useState(false);
  const { listed, broadcast } = splitBroadcast(people);
  return (
    <Section title="People">
      {listed.length === 0 ? (
        <AppText variant="bodySmall" tone="muted">
          {t('No voices yet. They appear as Sidekick hears people.')}
        </AppText>
      ) : (
        listed.map((p) => <PersonRow key={p.id} person={p} onChanged={onChanged} />)
      )}
      {broadcast.length > 0 && (
        <View style={styles.item}>
          <View style={styles.itemRow}>
            <AppText style={styles.rowText} variant="bodySmall" tone="muted">
              {broadcastSummary(broadcast.length)}
            </AppText>
            <TextButton
              title={showBroadcast ? 'Hide' : 'Show'}
              onPress={() => setShowBroadcast((v) => !v)}
            />
            <TextButton
              title="Delete all"
              onPress={() =>
                confirm(
                  'Delete these voices?',
                  'This deletes the TV, radio and video voices and everything they said.',
                  async () => {
                    for (const p of broadcast) await deleteSpeaker(p.id);
                    onChanged();
                  },
                )
              }
              danger
            />
          </View>
          {showBroadcast && (
            <AppText variant="bodySmall" tone="muted">
              {t('If one of these is a person, rename them and they go back in the list.')}
            </AppText>
          )}
        </View>
      )}
      {showBroadcast &&
        broadcast.map((p) => <PersonRow key={p.id} person={p} onChanged={onChanged} />)}
    </Section>
  );
}

function PersonRow({ person, onChanged }: { person: Person; onChanged: () => void }) {
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState(person.name ?? '');
  const label = `${speakerLabel(person)}${person.nameAuto ? ' (auto)' : ''}`;

  const save = async () => {
    await nameSpeaker(person.id, name);
    setEditing(false);
    onChanged();
  };
  // Kept when the box is left or the keyboard closes, not only on Enter or Save.
  const saveOnBlur = useSaveOnBlur(() => {
    if (editing && name !== (person.name ?? '')) void save();
  });

  return (
    <View style={styles.item}>
      <View style={styles.itemRow}>
        {editing ? (
          <TextField
            containerStyle={styles.flex}
            value={name}
            onChangeText={setName}
            {...saveOnBlur}
            placeholder="Name"
            autoFocus
          />
        ) : (
          <Tappable
            style={[styles.rowText, styles.tapRow]}
            accessibilityRole="link"
            onPress={() =>
              router.push({ pathname: '/person/[id]', params: { id: String(person.id) } })
            }
          >
            <AppText tone="primary">{label}</AppText>
          </Tappable>
        )}
        {!person.isOwner &&
          (editing ? (
            <TextButton title="Save" onPress={() => void save()} />
          ) : (
            <TextButton title="Rename" onPress={() => setEditing(true)} />
          ))}
        <TextButton
          title="Delete"
          onPress={() =>
            confirm(
              `Delete ${label}?`,
              'This deletes this voice and everything they said.',
              async () => {
                await deleteSpeaker(person.id);
                onChanged();
              },
            )
          }
          danger
        />
      </View>
      {person.suggestedName && !person.isOwner && (
        <View style={styles.itemRow}>
          <AppText style={styles.rowText}>
            {t('Is this {name}?', { name: person.suggestedName })}
          </AppText>
          <TextButton
            title="Yes"
            onPress={async () => {
              await acceptSuggestedName(person.id);
              onChanged();
            }}
          />
          <TextButton
            title="No"
            onPress={async () => {
              await dismissSuggestedName(person.id);
              onChanged();
            }}
          />
        </View>
      )}
      <AppText variant="bodySmall" tone="muted">
        {person.moments === 1 ? t('1 memory') : t('{n} memories', { n: person.moments })}
        {!person.isOwner && (person.consented ? ` · ${t('agreed to notes')}` : '')}
      </AppText>
    </View>
  );
}
