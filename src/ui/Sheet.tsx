import type { ReactNode } from 'react';
import { KeyboardAvoidingView, Modal, Pressable, ScrollView, StyleSheet, View } from 'react-native';

import { useBottomInset, useInsets } from './insets';
import { useOnScreen } from './on-screen';
import { AppText } from './Text';
import { makeStyles } from './theme';
import { radius, space } from './tokens';

/**
 * A bottom sheet (the same on Android and iOS): pickers and short lists of choices slide up
 * from the bottom; tapping outside or the back gesture closes it.
 */
export function Sheet(props: {
  visible: boolean;
  title: string;
  onClose: () => void;
  children: ReactNode;
  footer?: ReactNode;
  /** What it holds, in words, for the model's "what is on screen" (a picker: its choices). */
  summary?: string;
}) {
  const s = useStyles();
  useOnScreen(
    `sheet:${props.title}`,
    props.visible && `Sheet open: "${props.title}"${props.summary ? ` — ${props.summary}` : ''}`,
  );
  // No room kept for the home indicator while the keyboard is up (it covers it).
  const bottom = useBottomInset();
  const side = useInsets();
  return (
    <Modal
      visible={props.visible}
      transparent
      animationType="slide"
      onRequestClose={props.onClose}
      statusBarTranslucent
    >
      {/* The keyboard pushes the sheet up: the modal's window isn't resized for it (edge to edge),
          so a field near the bottom and the buttons under it were hidden while typing (the
          DELETE sheet in the cloud emulator flows). */}
      <KeyboardAvoidingView style={styles.fill} behavior="padding">
        <Pressable style={s.scrim} onPress={props.onClose} accessibilityLabel="Close" />
        <View
          style={[
            s.sheet,
            { paddingBottom: bottom + space.sm, marginLeft: side.left, marginRight: side.right },
          ]}
        >
          <View style={s.grabber} />
          <AppText variant="titleSmall" style={styles.title} accessibilityRole="header">
            {props.title}
          </AppText>
          <ScrollView style={styles.body} keyboardShouldPersistTaps="handled">
            {props.children}
          </ScrollView>
          {props.footer ? <View style={styles.footer}>{props.footer}</View> : null}
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const useStyles = makeStyles((c) => ({
  scrim: { ...StyleSheet.absoluteFill, backgroundColor: c.scrim },
  sheet: {
    backgroundColor: c.surface,
    borderTopLeftRadius: radius.xl,
    borderTopRightRadius: radius.xl,
    paddingTop: space.sm,
    maxHeight: '80%',
  },
  grabber: {
    alignSelf: 'center',
    width: 36,
    height: 4,
    borderRadius: 2,
    backgroundColor: c.border,
    marginBottom: space.md,
  },
}));

const styles = StyleSheet.create({
  fill: { flex: 1, justifyContent: 'flex-end' },
  title: { paddingHorizontal: space.lg, marginBottom: space.sm },
  body: { flexGrow: 0, paddingHorizontal: space.lg },
  footer: { paddingHorizontal: space.lg, paddingTop: space.sm },
});
