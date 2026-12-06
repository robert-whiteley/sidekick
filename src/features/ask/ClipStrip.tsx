import { useState } from 'react';
import { FlatList, Image, StyleSheet, View } from 'react-native';

import { clock } from '@/features/media/media-logic';
import { mediaLabel, stripCaption, type ChatMedia } from '@/features/media/answer-media';
import { MomentPlayer } from '@/features/media/MomentPlayer';
import { AppText, DARK_COLORS, radius, space, Tappable, useColors } from '@/ui';

const THUMB = 96;
const uri = (p: string) => (p.includes('://') ? p : `file://${p}`);

/**
 * A row of pictures from one stretch of time (the evidence under a count, "show me everything
 * with a red door"): each with its time, tap one to open it in the photo viewer below the row.
 */
export function ClipStrip({ media, topic }: { media: ChatMedia; topic?: string }) {
  const frames = media.frames ?? [];
  const c = useColors();
  const [open, setOpen] = useState<number | null>(null);
  if (!frames.length) return null;
  const picked = open != null ? frames[open] : null;
  return (
    <View testID="clip-strip" style={styles.card}>
      <AppText
        variant="caption"
        tone="muted"
        style={styles.label}
        accessibilityLabel={mediaLabel(media)}
      >
        {stripCaption(frames)}
      </AppText>
      <FlatList
        data={frames}
        horizontal
        keyExtractor={(f) => `${f.at}`}
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.list}
        renderItem={({ item, index }) => (
          <Tappable
            onPress={() => setOpen(open === index ? null : index)}
            accessibilityRole="button"
            accessibilityLabel={`Picture from ${clock(item.at)}`}
            accessibilityState={{ selected: open === index }}
            style={styles.item}
          >
            <Image
              source={{ uri: uri(item.path) }}
              style={[styles.thumb, open === index && { borderWidth: 2, borderColor: c.primary }]}
              resizeMode="cover"
            />
            <AppText variant="caption" tone="muted" style={styles.time}>
              {clock(item.at)}
            </AppText>
          </Tappable>
        )}
      />
      {picked && (
        <MomentPlayer momentAt={picked.at} kind="photo" path={picked.path} topic={topic} />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { gap: space.xs },
  label: { paddingHorizontal: space.xs },
  list: { gap: space.xs, paddingHorizontal: space.xs },
  item: { width: THUMB, gap: 2 },
  thumb: {
    width: THUMB,
    height: THUMB * 0.75,
    borderRadius: radius.sm,
    backgroundColor: DARK_COLORS.media,
  },
  time: { textAlign: 'center', fontVariant: ['tabular-nums'] },
});
