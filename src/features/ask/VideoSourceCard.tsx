import { useState } from 'react';
import { Image, Linking, StyleSheet, View } from 'react-native';

import {
  captionsNote,
  linkAtTime,
  mediaLabel,
  mmss,
  passageLine,
  readingLine,
  type ChatMedia,
} from '@/features/media/answer-media';
import { t } from '@/i18n';
import {
  AppText,
  Card,
  DARK_COLORS,
  ProgressBar,
  radius,
  RowActions,
  space,
  useCopied,
} from '@/ui';

const uri = (p: string) => (p.includes('://') ? p : `file://${p}`);

/**
 * A passage of a link video: its title and channel, the time it starts ("12:40"), what is said
 * there and a picture from there. Open at that second (in the browser or the video app, not in
 * Sidekick), Copy link at that time, and while the rest of the video is still being read, its
 * progress and Stop. "Forget this video" removes what was read from it.
 */
export function VideoSourceCard({
  media,
  onStop,
  onForget,
  onOpen = (url) => void Linking.openURL(url).catch(() => {}),
}: {
  media: ChatMedia;
  /** Stop reading the video (shown only while it is being read). */
  onStop?: () => void;
  /** Forget what was read from the video; the card confirms first through the caller. */
  onForget?: () => void;
  onOpen?: (url: string) => void;
}) {
  const link = media.link;
  const { copied, copy } = useCopied();
  const [stopped, setStopped] = useState(false);
  if (!link) return null;
  const at = mmss(link.tSec);
  const url = linkAtTime(link.url, link.tSec);
  const reading = stopped ? null : readingLine(link.progress);
  const note = captionsNote(link.captions);
  const picture = link.thumb ?? media.path ?? null;
  const passage = passageLine(link.passage);
  return (
    <View testID="video-source-card" style={styles.card} accessibilityLabel={mediaLabel(media)}>
      <Card>
        <View style={styles.top}>
          {picture ? (
            <Image source={{ uri: uri(picture) }} style={styles.thumb} resizeMode="cover" />
          ) : null}
          <View style={styles.text}>
            {link.title ? (
              <AppText variant="label" numberOfLines={2}>
                {link.title}
              </AppText>
            ) : null}
            {link.channel ? (
              <AppText variant="caption" tone="muted" numberOfLines={1}>
                {link.channel}
              </AppText>
            ) : null}
            <AppText variant="caption" tone="muted" style={styles.at}>
              {t('At {time}', { time: at })}
            </AppText>
          </View>
        </View>
        {passage ? <AppText variant="bodySmall">{passage}</AppText> : null}
        {note ? (
          <AppText variant="caption" tone="muted">
            {note}
          </AppText>
        ) : null}
        {reading ? (
          <View style={styles.progress}>
            <AppText variant="caption" tone="muted">
              {reading}
            </AppText>
            <ProgressBar fraction={link.progress ?? 0} label="Reading the video" />
          </View>
        ) : null}
        <View style={styles.row}>
          <RowActions
            actions={[
              { title: `Open at ${at}`, onPress: () => onOpen(url) },
              {
                title: 'Stop',
                icon: 'stop',
                hidden: !(onStop && reading),
                onPress: () => {
                  setStopped(true);
                  onStop?.();
                },
              },
              {
                title: copied ? 'Copied' : 'Copy link',
                icon: 'copy',
                onPress: () => copy(url),
              },
              {
                title: 'Forget this video',
                icon: 'delete',
                hidden: !onForget,
                onPress: () => onForget?.(),
              },
            ]}
          />
        </View>
      </Card>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { width: 320, maxWidth: '100%', gap: space.xs },
  top: { flexDirection: 'row', gap: space.sm },
  thumb: { width: 96, height: 72, borderRadius: radius.sm, backgroundColor: DARK_COLORS.media },
  text: { flex: 1, gap: 2 },
  at: { fontVariant: ['tabular-nums'] },
  progress: { gap: space.xs },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: space.xs },
});
