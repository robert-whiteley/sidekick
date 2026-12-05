import { router } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import type { AnswerSource } from '@/engine/answer-source';
import { AppText, space, Tappable } from '@/ui';

/**
 * "From your memory · Saved fact" under an answer drawn from a note (answer-source.ts): a tap
 * opens the note's own words under it, and a saved fact also links to where it is kept and can
 * be changed or forgotten. Web answers have their own source lines (WebLookupUi.tsx).
 */
export function SourceLine({ source }: { source: AnswerSource }) {
  const [open, setOpen] = useState(false);
  return (
    <View style={styles.wrap}>
      <Tappable
        feedback="dim"
        style={styles.line}
        onPress={() => setOpen((o) => !o)}
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        accessibilityLabel={`From your memory: ${source.label}. ${open ? 'Hide' : 'Show'} the note`}
      >
        <AppText variant="bodySmall" tone="primary">
          {`From your memory · ${source.label}`}
        </AppText>
      </Tappable>
      {open ? (
        <View style={styles.note}>
          <AppText variant="bodySmall" tone="muted" selectable>
            {source.text}
          </AppText>
          {source.fact ? (
            <Tappable
              feedback="dim"
              style={styles.line}
              accessibilityRole="link"
              onPress={() => router.push('/memory?tab=you' as never)}
            >
              <AppText variant="bodySmall" tone="primary">
                Open saved facts
              </AppText>
            </Tappable>
          ) : null}
        </View>
      ) : null}
    </View>
  );
}

/**
 * Online lookup is on and the answer could not give the facts asked for (the model's own check,
 * lookup-logic.ts): one tap looks the question up and the answer is replaced.
 */
export function LookupOffer({ onPress }: { onPress: () => void }) {
  return (
    <Tappable feedback="dim" style={styles.line} accessibilityRole="button" onPress={onPress}>
      <AppText variant="bodySmall" tone="primary">
        Look it up online
      </AppText>
    </Tappable>
  );
}

const styles = StyleSheet.create({
  wrap: { marginTop: space.sm },
  line: { alignSelf: 'flex-start', paddingVertical: space.xs },
  note: { gap: space.xs, paddingTop: space.xs },
});
