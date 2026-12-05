import { useEffect, useState } from 'react';
import { AccessibilityInfo, Animated, StyleSheet, View } from 'react-native';

import { t } from '@/i18n';
import { AppText, ErrorDetailsButton, radius, space, TextButton } from '@/ui';

import { Icon } from './Icon';
import type { ChatTheme } from './theme';

/**
 * Inside the answer being written, before its first words: what Sidekick is doing now
 * ("Thinking…", "Searching memory… 12 s") beside a softly pulsing dot. Still when the phone
 * asks for reduced motion, and when nothing is being answered ([still]): the pulse runs on the
 * UI thread every frame, even scrolled out of sight where it draws nothing.
 */
export function ReplyProgress({
  line,
  theme,
  still = false,
}: {
  line: string;
  theme: ChatTheme;
  still?: boolean;
}) {
  const [pulse] = useState(() => new Animated.Value(1));
  useEffect(() => {
    let loop: Animated.CompositeAnimation | null = null;
    let live = true;
    if (still) {
      pulse.setValue(1);
      return;
    }
    void AccessibilityInfo.isReduceMotionEnabled()
      .catch(() => false)
      .then((reduce) => {
        if (!live || reduce) return;
        loop = Animated.loop(
          Animated.sequence([
            Animated.timing(pulse, { toValue: 0.3, duration: 600, useNativeDriver: true }),
            Animated.timing(pulse, { toValue: 1, duration: 600, useNativeDriver: true }),
          ]),
        );
        loop.start();
      });
    return () => {
      live = false;
      loop?.stop();
    };
  }, [pulse, still]);
  return (
    <View style={styles.progress}>
      <Animated.View
        style={[styles.dot, { backgroundColor: theme.faint, opacity: pulse }]}
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
      />
      <AppText variant="bodySmall" style={{ color: theme.faint }} accessibilityLiveRegion="polite">
        {line}
      </AppText>
    </View>
  );
}

/**
 * A failed or stalled answer, inside its bubble: a plain line, Retry (asks the same question
 * again, when it can be asked again) and the raw details only behind Copy error details.
 */
export function ReplyError({
  message,
  theme,
  onRetry,
  details,
}: {
  message: string;
  theme: ChatTheme;
  onRetry?: () => void;
  details?: () => string;
}) {
  return (
    <View
      style={[styles.error, { borderColor: theme.border, backgroundColor: theme.card }]}
      accessibilityLiveRegion="polite"
    >
      <View style={styles.errorLine}>
        <Icon name="warning" size={18} color={theme.danger} />
        <AppText variant="bodySmall" style={[styles.flex, { color: theme.text }]}>
          {message}
        </AppText>
      </View>
      <View style={styles.errorActions}>
        {onRetry ? <TextButton title={t('Retry')} onPress={onRetry} /> : null}
        {details ? <ErrorDetailsButton details={details} /> : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flexShrink: 1 },
  progress: { flexDirection: 'row', alignItems: 'center', gap: space.sm, minHeight: 24 },
  dot: { width: 10, height: 10, borderRadius: 5 },
  error: {
    borderWidth: 1,
    borderRadius: radius.lg,
    paddingHorizontal: space.md,
    paddingVertical: space.sm,
    gap: space.xs,
    maxWidth: '100%',
  },
  errorLine: { flexDirection: 'row', alignItems: 'flex-start', gap: space.sm },
  errorActions: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: space.sm },
});
