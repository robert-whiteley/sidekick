import { StyleSheet } from 'react-native';

import { t } from '@/i18n';

import { AppText, space, Tappable } from '@/ui';

/**
 * Online lookup is on and the answer could not give the facts asked for (the model's own check,
 * lookup-logic.ts): one tap looks the question up and the answer is replaced.
 */
export function LookupOffer({ onPress }: { onPress: () => void }) {
  return (
    <Tappable feedback="dim" style={styles.line} accessibilityRole="button" onPress={onPress}>
      <AppText variant="bodySmall" tone="primary">
        {t('Look it up online')}
      </AppText>
    </Tappable>
  );
}

const styles = StyleSheet.create({
  line: { alignSelf: 'flex-start', paddingVertical: space.xs },
});
