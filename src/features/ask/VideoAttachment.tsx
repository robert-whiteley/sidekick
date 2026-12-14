import { File } from 'expo-file-system';
import { useVideoPlayer, VideoView } from 'expo-video';
import { useState } from 'react';
import { Image, Modal, StyleSheet, View } from 'react-native';

import { durationLabel } from '@/engine/video-attach-logic';
import { t } from '@/i18n';
import {
  AppText,
  DARK_COLORS,
  Icon,
  IconButton,
  radius,
  space,
  Tappable,
  useInsets,
  useOnScreen,
} from '@/ui';

import type { SentFile } from './composer-attachments';

const fileUri = (p: string) => (p.includes('://') ? p : `file://${p}`);

/**
 * A video sent with a message: its still with a play button and its length, which plays on tap
 * in a full-screen viewer (the file stays on the phone while it is in the cache; after that the
 * still stays and the tap says the file is gone).
 */
export function VideoAttachment({ file }: { file: SentFile }) {
  const [open, setOpen] = useState(false);
  const [gone, setGone] = useState(false);
  const play = file.playPath;
  const tap = () => {
    let there = false;
    try {
      there = !!play && new File(fileUri(play)).exists;
    } catch {
      there = false;
    }
    setGone(!there);
    if (there) setOpen(true);
  };
  return (
    <View>
      <Tappable
        feedback="dim"
        onPress={tap}
        accessibilityRole="button"
        accessibilityLabel={
          file.durationMs
            ? t('Play video {name}, {length}', {
                name: file.name,
                length: durationLabel(file.durationMs),
              })
            : t('Play video {name}', { name: file.name })
        }
        style={styles.box}
      >
        <Image
          source={{ uri: fileUri(file.thumbPath!) }}
          style={styles.thumb}
          resizeMethod="resize"
          accessibilityIgnoresInvertColors
        />
        <View style={styles.playWrap} pointerEvents="none">
          <View style={styles.play}>
            <Icon name="play" size={28} color={DARK_COLORS.onMedia} />
          </View>
        </View>
        {file.durationMs ? (
          <View style={styles.badge} pointerEvents="none">
            <AppText variant="caption" style={{ color: DARK_COLORS.onMedia }}>
              {durationLabel(file.durationMs)}
            </AppText>
          </View>
        ) : null}
      </Tappable>
      {gone ? (
        <AppText variant="bodySmall" tone="muted">
          {t('The video file is no longer on this phone, so it can’t be played here.')}
        </AppText>
      ) : null}
      {open && play ? <Viewer uri={fileUri(play)} onClose={() => setOpen(false)} /> : null}
    </View>
  );
}

function Viewer({ uri, onClose }: { uri: string; onClose: () => void }) {
  const inset = useInsets();
  useOnScreen('modal:video', 'Full-screen viewer of an attached video is open');
  const player = useVideoPlayer({ uri }, (p) => {
    p.play();
  });
  return (
    <Modal visible animationType="fade" onRequestClose={onClose}>
      <View style={[styles.full, { paddingBottom: inset.bottom }]}>
        <VideoView player={player} style={styles.video} nativeControls contentFit="contain" />
        <IconButton
          name="close"
          color={DARK_COLORS.onMedia}
          style={[styles.close, { top: inset.top + space.sm, right: inset.right + space.lg }]}
          onPress={onClose}
          accessibilityLabel="Close"
        />
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  box: { borderRadius: radius.lg, overflow: 'hidden' },
  thumb: { width: 220, height: 124, backgroundColor: DARK_COLORS.media },
  playWrap: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    alignItems: 'center',
    justifyContent: 'center',
  },
  play: {
    width: 52,
    height: 52,
    borderRadius: 26,
    backgroundColor: DARK_COLORS.mediaScrim,
    alignItems: 'center',
    justifyContent: 'center',
  },
  badge: {
    position: 'absolute',
    right: space.xs,
    bottom: space.xs,
    paddingHorizontal: space.xs,
    borderRadius: radius.sm,
    backgroundColor: DARK_COLORS.mediaScrim,
  },
  full: { flex: 1, backgroundColor: DARK_COLORS.media, justifyContent: 'center' },
  video: { flex: 1 },
  close: { position: 'absolute' },
});
