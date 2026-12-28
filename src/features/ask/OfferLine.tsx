import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { AppText, space } from '@/ui';

/**
 * A line above the composer with its buttons ("Keep it to ask about later?"). At large text sizes
 * the buttons drop below the words: beside them they left the words a column one word wide that
 * filled the screen (200% text).
 */
export function OfferLine(props: { text: string; color: string; children: ReactNode }) {
  return (
    <View style={styles.line} testID="offer-line">
      <AppText variant="bodySmall" style={[styles.text, { color: props.color }]}>
        {props.text}
      </AppText>
      <View style={styles.buttons}>{props.children}</View>
    </View>
  );
}

const styles = StyleSheet.create({
  line: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: space.sm,
    paddingHorizontal: space.lg,
  },
  // The width the words keep: with less beside them, the buttons take the next row.
  text: { flexGrow: 1, flexShrink: 1, flexBasis: 240 },
  buttons: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm, marginStart: 'auto' },
});
