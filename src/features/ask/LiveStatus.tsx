import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import SidekickNative from '../../../modules/sidekick-native';
import { getSettings } from '@/engine/settings';
import { videoReading } from '@/engine/video-reading';
import { AppText, DARK_COLORS, ProgressBar, radius, space, TextButton } from '@/ui';

import {
  liveStatus,
  readingText,
  type LiveStatus as Status,
  type ReadingVideo,
} from './live-status-logic';

const MEDIA = DARK_COLORS;
const POLL_MS = 2_000;

const DOT: Record<Status['state'], string> = {
  watching: MEDIA.recording,
  paused: MEDIA.onMedia,
  slowed: MEDIA.warning,
  off: MEDIA.onMedia,
};

/**
 * What the live camera is doing, on its view: Watching / Paused / Slowed down, and which camera.
 * Read from the recorder every two seconds while shown. Not a switch (the toggle beside it is).
 */
export function LiveStatus({ visible = true }: { visible?: boolean }) {
  const [st, setSt] = useState<Status | null>(null);
  useEffect(() => {
    if (!visible) return;
    const read = () => {
      try {
        const s = SidekickNative.cameraStatus();
        setSt(liveStatus(s, getSettings().cameraLens));
      } catch {
        setSt(null);
      }
    };
    read();
    const t = setInterval(read, POLL_MS);
    return () => clearInterval(t);
  }, [visible]);
  if (!st || st.state === 'off') return null;
  return (
    <View style={styles.pill} accessible accessibilityRole="text" accessibilityLabel={st.text}>
      <View style={[styles.dot, { backgroundColor: DOT[st.state] }]} />
      <AppText variant="caption" tone="onMedia" numberOfLines={1}>
        {st.text}
      </AppText>
    </View>
  );
}

/** One row per link video being read: its progress, and Stop. Nothing when none is. */
export function VideoReadingRows() {
  const [rows, setRows] = useState<ReadingVideo[]>(videoReading.all);
  useEffect(() => videoReading.subscribe(setRows), []);
  if (!rows.length) return null;
  return (
    <View style={styles.rows}>
      {rows.map((v) => (
        <View key={v.id} style={styles.row} testID="video-reading-row">
          <View style={styles.rowText}>
            <AppText variant="caption" numberOfLines={1}>
              {readingText(v)}
            </AppText>
            {v.progress != null ? (
              <ProgressBar fraction={v.progress} label="Reading the video" />
            ) : null}
          </View>
          <TextButton title="Stop" onPress={() => videoReading.stop(v.id)} />
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  pill: {
    position: 'absolute',
    start: space.sm,
    bottom: space.sm,
    maxWidth: '70%',
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.xs,
    paddingHorizontal: space.sm,
    paddingVertical: 4,
    borderRadius: radius.full,
    backgroundColor: MEDIA.mediaScrim,
  },
  dot: { width: 8, height: 8, borderRadius: 4 },
  rows: { gap: space.xs, paddingHorizontal: space.md, paddingVertical: space.xs },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  rowText: { flex: 1, gap: 2 },
});
