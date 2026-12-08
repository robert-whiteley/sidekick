import { useEffect, useRef, useState } from 'react';
import { AppState, Image, StyleSheet } from 'react-native';

import SidekickNative from '../../../modules/sidekick-native';
import { DARK_COLORS } from '@/ui';
import { newestShown } from './live-frame-logic';

const MEDIA_BG = DARK_COLORS.media;

/** The camera's newest frame, with when it was taken; null when none (or the camera is off). */
function newest(): { at: number; path: string } | null {
  try {
    if (!SidekickNative.cameraStatus().running) return null;
    return SidekickNative.cameraLatestFrames(1).at(-1) ?? null;
  } catch {
    return null;
  }
}

/**
 * While live camera memory runs, the view shows its newest frame (the recorder holds the camera).
 * A frame older than the moment the view came back (opened, or the app returned from HOME) is
 * not shown: it was a stale picture of about 3 s before the first fresh one (Pixel 5, 8 Dec).
 */
export function LiveFrame() {
  const since = useRef(0);
  const [path, setPath] = useState<string | null>(null);
  useEffect(() => {
    const pick = () => setPath(newestShown(newest(), since.current));
    since.current = Date.now();
    pick();
    const t = setInterval(pick, 700);
    const sub = AppState.addEventListener('change', (st) => {
      if (st !== 'active') return;
      since.current = Date.now();
      setPath(null);
    });
    return () => {
      clearInterval(t);
      sub.remove();
    };
  }, []);
  if (!path) return null;
  return <Image source={{ uri: `file://${path}` }} style={styles.frame} fadeDuration={0} />;
}

const styles = StyleSheet.create({
  frame: { flex: 1, backgroundColor: MEDIA_BG },
});
