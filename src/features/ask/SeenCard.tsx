import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { anotherOne, mediaLabel, timeLabel, type ChatMedia } from '@/features/media/answer-media';
import { MomentPlayer } from '@/features/media/MomentPlayer';
import { deleteMoment } from '@/memory/store';
import { AppText, showDialog, space, TextButton } from '@/ui';

/**
 * A moment the camera remembered, inside an answer: the picture or clip, when and where it was
 * ("14:32, Kitchen"), and what can be done with it: Save and Share (in the player), "Not this
 * one" (the next best candidate, no new question to the model), and Delete this moment.
 */
export function SeenCard({ media, topic }: { media: ChatMedia; topic?: string }) {
  const [shown, setShown] = useState(media);
  const [gone, setGone] = useState(false);
  const next = anotherOne(shown);

  if (gone)
    return (
      <AppText variant="bodySmall" tone="muted" style={styles.note}>
        Deleted that moment.
      </AppText>
    );

  const askDelete = () =>
    showDialog(
      'Delete this moment?',
      'The picture, the video of it and what was written down about it are removed from this phone.',
      [
        { text: 'Keep it', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: () => {
            if (shown.momentId != null) void deleteMoment(shown.momentId).then(() => setGone(true));
          },
        },
      ],
    );

  return (
    <View testID="seen-card" style={styles.card}>
      <AppText
        variant="caption"
        tone="muted"
        style={styles.label}
        accessibilityLabel={mediaLabel(shown)}
      >
        {timeLabel(shown.momentAt, shown.place)}
      </AppText>
      <MomentPlayer
        key={`${shown.kind}${shown.momentAt}${shown.path ?? ''}`}
        momentAt={shown.momentAt}
        kind={shown.kind === 'video' ? 'video' : 'photo'}
        path={shown.path}
        startAt={shown.startAt}
        endAt={shown.endAt}
        topic={topic}
      />
      <View style={styles.row}>
        {next && <TextButton title="Not this one" onPress={() => setShown(next)} />}
        {shown.momentId != null && <TextButton title="Delete this moment" onPress={askDelete} />}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { gap: space.xs },
  label: { paddingHorizontal: space.xs },
  note: { padding: space.xs },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: space.xs, paddingHorizontal: space.xs },
});
