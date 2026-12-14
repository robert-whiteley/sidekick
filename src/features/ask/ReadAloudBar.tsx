import { StyleSheet, View } from 'react-native';

import type { ReadState } from '@/engine/read-aloud-logic';
import { t } from '@/i18n';
import { AppText, IconButton, makeStyles, radius, space } from '@/ui';

/**
 * Pause, Back, Skip and Stop for a screen being read aloud (engine/read-aloud.ts). Shown only
 * while a reading is in progress or paused.
 */
export function ReadAloudBar(props: {
  state: ReadState;
  onPause: () => void;
  onResume: () => void;
  onNext: () => void;
  onBack: () => void;
  onStop: () => void;
}) {
  const s = useStyles();
  const { chunks, index, status } = props.state;
  if (status === 'idle' || status === 'done') return null;
  return (
    <View style={s.bar} accessibilityRole="toolbar">
      <AppText variant="bodySmall" style={styles.text} numberOfLines={1}>
        {t('Reading {n} of {m}', { n: Math.min(index + 1, chunks.length), m: chunks.length })}
      </AppText>
      <IconButton
        name="chevronLeft"
        size={22}
        onPress={props.onBack}
        accessibilityLabel={t('Back a bit')}
      />
      {status === 'paused' ? (
        <IconButton
          name="play"
          size={22}
          onPress={props.onResume}
          accessibilityLabel={t('Resume reading aloud')}
        />
      ) : (
        <IconButton
          name="pause"
          size={22}
          onPress={props.onPause}
          accessibilityLabel={t('Pause reading aloud')}
        />
      )}
      <IconButton
        name="chevron"
        size={22}
        onPress={props.onNext}
        accessibilityLabel={t('Skip ahead')}
      />
      <IconButton
        name="stop"
        size={22}
        onPress={props.onStop}
        accessibilityLabel={t('Stop reading aloud')}
      />
    </View>
  );
}

const useStyles = makeStyles((c) => ({
  bar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.xs,
    marginHorizontal: space.lg,
    marginTop: space.sm,
    paddingLeft: space.md,
    paddingRight: space.xs,
    borderRadius: radius.md,
    backgroundColor: c.surface,
  },
}));

const styles = StyleSheet.create({ text: { flex: 1 } });
