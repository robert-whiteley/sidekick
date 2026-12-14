import { useState } from 'react';
import { Image, StyleSheet, View } from 'react-native';

import {
  mediaLabel,
  stripCaption,
  stripLayout,
  type ChatMedia,
  type StripFrame,
} from '@/features/media/answer-media';
import { t } from '@/i18n';
import { clock } from '@/features/media/media-logic';
import { MomentPlayer } from '@/features/media/MomentPlayer';
import { AppText, DARK_COLORS, radius, space, Tappable, TextButton, useColors } from '@/ui';

const THUMB = 96;
const uri = (p: string) => (p.includes('://') ? p : `file://${p}`);

/**
 * Pictures from one stretch of time. A few are a row, oldest first (the evidence under a count);
 * many are a grid, newest first, a page at a time ("show me everything with a red door"). Each
 * has its time; tap one to open it in the photo viewer below (swipe there for its neighbours).
 */
export function ClipStrip({ media, topic }: { media: ChatMedia; topic?: string }) {
  const c = useColors();
  const all = media.frames ?? [];
  const [pages, setPages] = useState(1);
  const [open, setOpen] = useState<number | null>(null);
  const { layout, shown, more } = stripLayout(all, pages);
  if (!all.length) return null;
  const picked = shown.find((f) => f.at === open) ?? null;

  const thumb = (item: StripFrame) => (
    <Tappable
      key={item.at}
      onPress={() => setOpen(open === item.at ? null : item.at)}
      accessibilityRole="button"
      accessibilityLabel={t('Picture from {time}', { time: clock(item.at) })}
      accessibilityState={{ selected: open === item.at }}
      style={styles.item}
    >
      <Image
        source={{ uri: uri(item.path) }}
        style={[styles.thumb, open === item.at && { borderWidth: 2, borderColor: c.primary }]}
        resizeMode="cover"
      />
      <AppText variant="caption" tone="muted" style={styles.time}>
        {clock(item.at)}
      </AppText>
    </Tappable>
  );

  return (
    <View testID="clip-strip" style={styles.card}>
      <AppText
        variant="caption"
        tone="muted"
        style={styles.label}
        accessibilityLabel={mediaLabel(media)}
      >
        {stripCaption(all)}
      </AppText>
      {/* A row wraps rather than scrolling sideways: a sideways list wider than the chat, inside
          the chat's own scroll, stopped the chat following the answer below it on Android (the
          recap's 6 pictures hid the answer's words; emulator video_count V27, 7 Dec). */}
      {layout === 'row' ? (
        <View testID="clip-row" style={styles.grid}>
          {shown.map(thumb)}
        </View>
      ) : (
        <View testID="clip-grid" style={styles.grid}>
          {shown.map(thumb)}
        </View>
      )}
      {more > 0 && (
        <TextButton
          title={t('Show {n} more', { n: Math.min(more, 12) })}
          onPress={() => setPages((p) => p + 1)}
        />
      )}
      {picked && (
        <MomentPlayer momentAt={picked.at} kind="photo" path={picked.path} topic={topic} />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { gap: space.xs, maxWidth: '100%' },
  label: { paddingHorizontal: space.xs },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: space.xs, paddingHorizontal: space.xs },
  item: { width: THUMB, gap: 2 },
  thumb: {
    width: THUMB,
    height: THUMB * 0.75,
    borderRadius: radius.sm,
    backgroundColor: DARK_COLORS.media,
  },
  time: { textAlign: 'center', fontVariant: ['tabular-nums'] },
});
