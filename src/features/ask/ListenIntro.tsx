import { View } from 'react-native';

import { t } from '@/i18n';
import { AppText, makeStyles, radius, space, TextButton, useOnScreen } from '@/ui';

/**
 * Shown above the chat the first time Listen is switched on (listen-intro.ts): what it does, how
 * to ask something while it is on and where its notes go, with "Got it" to close it.
 */
export function ListenIntro({ text, onDismiss }: { text: string; onDismiss: () => void }) {
  const st = useStyles();
  useOnScreen('banner:listen-intro', `Notice above the chat [Got it]: ${text}`);
  return (
    <View style={st.box} accessibilityRole="alert">
      <AppText variant="bodySmall">{text}</AppText>
      <View style={st.actions}>
        <TextButton title={t('Got it')} onPress={onDismiss} />
      </View>
    </View>
  );
}

const useStyles = makeStyles((c) => ({
  box: {
    marginHorizontal: space.lg,
    marginTop: space.sm,
    paddingHorizontal: space.md,
    paddingTop: space.sm,
    borderRadius: radius.md,
    backgroundColor: c.surface,
  },
  actions: { flexDirection: 'row' as const, justifyContent: 'flex-end' as const },
}));
