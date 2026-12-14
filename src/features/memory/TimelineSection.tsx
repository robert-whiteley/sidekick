import { router } from 'expo-router';
import { Image, View } from 'react-native';

import { AudioClip } from '@/features/media/AudioClip';
import { who } from '@/features/settings/MemorySection';
import { Button, confirm, Section, styles } from '@/features/settings/ui';
import { deleteMoment, type Moment } from '@/memory/store';
import { groupByDay } from './timeline-logic';
import { AppText, radius, space, TextButton } from '@/ui';
import { t } from '@/i18n';

const time = (at: number) =>
  new Date(at).toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' });

/** Everything remembered, by day, newest first. */
export function TimelineSection(props: {
  moments: Moment[];
  hasMore: boolean;
  onMore: () => void;
  onChanged: () => void;
}) {
  const days = groupByDay(props.moments);
  return (
    <Section title="Timeline">
      {days.length === 0 && (
        <AppText variant="bodySmall" tone="muted">
          {t(
            'Nothing remembered yet. What Sidekick sees, hears or is told to remember shows up here, by day.',
          )}
        </AppText>
      )}
      {days.map((d) => (
        <View key={d.day} style={styles.group}>
          <AppText>{d.day}</AppText>
          {d.items.map((m) => (
            <View key={m.id} style={styles.item}>
              <View style={styles.itemRow}>
                <AppText variant="bodySmall" tone="muted" style={styles.rowText}>
                  {time(m.at)} · {who(m)}
                  {m.place ? ` · ${m.place}` : ''}
                  {m.photoPath ? ` · ${t('photo')}` : ''}
                </AppText>
                <TextButton
                  title="Delete"
                  onPress={() =>
                    confirm(
                      'Delete this memory?',
                      'It is forgotten. This can’t be undone.',
                      async () => {
                        await deleteMoment(m.id);
                        props.onChanged();
                      },
                    )
                  }
                  accessibilityLabel={t('Delete memory')}
                  danger
                />
              </View>
              {m.kind === 'conversation_note' ? (
                <>
                  <AppText numberOfLines={4}>{m.text}</AppText>
                  <TextButton title="Open notes" onPress={() => router.push(`/note/${m.id}`)} />
                </>
              ) : m.text ? (
                <AppText numberOfLines={4}>{m.text}</AppText>
              ) : null}
              {m.photoPath && (m.kind === 'frame' || m.kind === 'photo' || m.kind === 'picture') ? (
                <Image
                  source={{ uri: `file://${m.photoPath}` }}
                  style={{ width: 160, height: 120, borderRadius: radius.sm, marginTop: space.sm }}
                  accessibilityLabel={m.kind === 'frame' ? t('What the camera saw') : t('Photo')}
                />
              ) : null}
              {m.audioPath ? <AudioClip path={m.audioPath} /> : null}
            </View>
          ))}
        </View>
      ))}
      {props.hasMore && <Button title="Load more" onPress={props.onMore} />}
    </Section>
  );
}
