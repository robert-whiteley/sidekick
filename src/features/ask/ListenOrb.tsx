import { useEffect, useState } from 'react';
import { AccessibilityInfo, Animated, StyleSheet, View } from 'react-native';

import SidekickNative from '../../../modules/sidekick-native';

/** The orb's scale for a mic level (0..1): a resting size, growing with the voice. */
export const orbScale = (level: number) => 1 + Math.max(0, Math.min(1, level)) * 0.9;

/**
 * A small orb that swells with the voice while the mic is listening, so the user sees they are
 * being heard (ChatGPT, Gemini and Claude voice do the same). Android sends the level about 12
 * times a second (`onMicLevel`); elsewhere, or with reduced motion, it only glows steadily.
 * Nothing runs while [active] is false.
 */
export function ListenOrb({
  active,
  color,
  size = 14,
}: {
  active: boolean;
  color: string;
  size?: number;
}) {
  const [scale] = useState(() => new Animated.Value(1));
  useEffect(() => {
    scale.setValue(1);
    if (!active) return;
    let live = true;
    let sub: { remove: () => void } | null = null;
    void AccessibilityInfo.isReduceMotionEnabled()
      .catch(() => false)
      .then((reduce) => {
        if (!live || reduce) return;
        try {
          sub = SidekickNative.addListener('onMicLevel', (e: { level: number }) => {
            Animated.timing(scale, {
              toValue: orbScale(e.level),
              duration: 90,
              useNativeDriver: true,
            }).start();
          });
        } catch {
          // an older native module: the orb stays still
        }
      });
    return () => {
      live = false;
      sub?.remove();
    };
  }, [active, scale]);
  return (
    <View
      style={{ width: size * 2, height: size * 2, alignItems: 'center', justifyContent: 'center' }}
    >
      <Animated.View
        style={[
          styles.glow,
          {
            width: size,
            height: size,
            borderRadius: size / 2,
            backgroundColor: color,
            opacity: 0.35,
          },
          { transform: [{ scale }] },
        ]}
      />
      <View
        style={[
          styles.core,
          {
            width: size * 0.6,
            height: size * 0.6,
            borderRadius: size * 0.3,
            backgroundColor: color,
          },
        ]}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  glow: { position: 'absolute' },
  core: {},
});
