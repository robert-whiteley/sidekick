import * as Sharing from 'expo-sharing';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { t } from '@/i18n';

import { anotherOne, mediaLabel, timeLabel, type ChatMedia } from '@/features/media/answer-media';
import { MomentPlayer } from '@/features/media/MomentPlayer';
import { deleteMoment } from '@/memory/store';
import { AppText, IconButton, ListRow, Sheet, showDialog, space } from '@/ui';

/**
 * A moment the camera remembered, inside an answer: the picture or clip, when and where it was
 * ("14:32, Kitchen"), and what can be done with it: Save and Share (in the player), "Not this
 * one" (the next best candidate, no new question to the model), and Delete this moment.
 */
export function SeenCard({ media, topic }: { media: ChatMedia; topic?: string }) {
  const [shown, setShown] = useState(media);
  const [gone, setGone] = useState(false);
  const [menu, setMenu] = useState(false);
  const next = anotherOne(shown);

  if (gone)
    return (
      <AppText variant="bodySmall" tone="muted" style={styles.note}>
        {t('Deleted that moment.')}
      </AppText>
    );

  const askDelete = () =>
    showDialog(
      t('Delete this moment?'),
      t(
        'The picture, the video of it and what was written down about it are removed from this phone.',
      ),
      [
        { text: t('Keep it'), style: 'cancel' },
        {
          text: t('Delete'),
          style: 'destructive',
          onPress: () => {
            if (shown.momentId != null) void deleteMoment(shown.momentId).then(() => setGone(true));
          },
        },
      ],
    );

  return (
    <View testID="seen-card" style={styles.card}>
      <View style={styles.head}>
        <AppText
          variant="caption"
          tone="muted"
          style={styles.label}
          accessibilityLabel={mediaLabel(shown)}
        >
          {timeLabel(shown.momentAt, shown.place)}
        </AppText>
        <IconButton
          name="more"
          size={20}
          onPress={() => setMenu(true)}
          accessibilityLabel={t('More')}
        />
      </View>
      <MomentPlayer
        key={`${shown.kind}${shown.momentAt}${shown.path ?? ''}`}
        momentAt={shown.momentAt}
        kind={shown.kind === 'video' ? 'video' : 'photo'}
        path={shown.path}
        startAt={shown.startAt}
        endAt={shown.endAt}
        topic={topic}
        actions={false}
      />
      <Sheet visible={menu} title={t('More')} onClose={() => setMenu(false)}>
        {shown.path ? (
          <ListRow
            icon="share"
            title={t('Share')}
            onPress={() => {
              setMenu(false);
              void Sharing.shareAsync(
                shown.path!.includes('://') ? shown.path! : `file://${shown.path}`,
              ).catch(() => {});
            }}
          />
        ) : null}
        {next ? (
          <ListRow
            icon="retry"
            title={t('Not this one')}
            onPress={() => {
              setMenu(false);
              setShown(next);
            }}
          />
        ) : null}
        {shown.momentId != null ? (
          <ListRow
            icon="delete"
            title={t('Delete this moment')}
            onPress={() => {
              setMenu(false);
              askDelete();
            }}
          />
        ) : null}
      </Sheet>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { gap: space.xs },
  label: { paddingHorizontal: space.xs, flexShrink: 1 },
  note: { padding: space.xs },
  head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
});
