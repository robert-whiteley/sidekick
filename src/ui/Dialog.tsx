import { useSyncExternalStore } from 'react';
import {
  Alert,
  type AlertButton,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';

import { t } from '@/i18n';
import { Button } from './Button';
import { useInsets } from './insets';
import { useOnScreen } from './on-screen';
import { AppText } from './Text';
import { makeStyles } from './theme';
import { radius, space } from './tokens';

type Req = {
  title: string;
  message?: string;
  buttons: AlertButton[];
  onDismiss?: () => void;
};

let current: Req | null = null;
let hosted = 0;
const listeners = new Set<() => void>();
const set = (r: Req | null) => {
  current = r;
  listeners.forEach((l) => l());
};

const shownListeners = new Set<(title: string, message?: string) => void>();

/** Called with the words of every dialog the app opens (the chat's record of what was shown). */
export function onDialogShown(l: (title: string, message?: string) => void): () => void {
  shownListeners.add(l);
  return () => void shownListeners.delete(l);
}

/**
 * The app's alert dialog, drawn the same on Android and iOS (the system Alert looks different on
 * each). Same arguments as Alert.alert; falls back to it when no DialogHost is mounted.
 */
export function showDialog(
  title: string,
  message?: string,
  buttons: AlertButton[] = [{ text: 'OK' }],
  opts?: { onDismiss?: () => void },
) {
  shownListeners.forEach((l) => l(title, message));
  if (!hosted) return Alert.alert(title, message, buttons, { cancelable: true, ...opts });
  set({ title, message, buttons, onDismiss: opts?.onDismiss });
}

/**
 * A yes-or-no question that an answer waits on, given up after [waitMs] with no tap (the dialog
 * closes): left open, the answer sat behind it until the chat stopped waiting and said "that took
 * too long" (an unanswered "Count your steps?", phone vc16). 'unanswered' lets the caller say so.
 */
export function askOrGiveUp(
  title: string,
  message: string,
  no: string,
  yes: string,
  waitMs: number,
): Promise<'yes' | 'no' | 'unanswered'> {
  return new Promise((resolve) => {
    let settled = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const end = (r: 'yes' | 'no' | 'unanswered') => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      resolve(r);
    };
    showDialog(
      title,
      message,
      [
        { text: no, style: 'cancel', onPress: () => end('no') },
        { text: yes, onPress: () => end('yes') },
      ],
      { onDismiss: () => end('no') },
    );
    const mine = current;
    timer = setTimeout(() => {
      if (mine && current === mine) set(null);
      end('unanswered');
    }, waitMs);
  });
}

/** Mount once at the root (src/app/_layout.tsx). */
export function DialogHost() {
  const req = useSyncExternalStore(
    (l) => {
      listeners.add(l);
      hosted++;
      return () => {
        listeners.delete(l);
        hosted--;
      };
    },
    () => current,
  );
  const s = useStyles();
  const inset = useInsets();
  useOnScreen(
    'dialog',
    req &&
      `Dialog open: ${req.title}${req.message ? ` — ${req.message}` : ''} [${req.buttons.map((b) => b.text).join(' / ')}]`,
  );
  if (!req) return null;
  const close = (b?: AlertButton) => {
    set(null);
    if (b) b.onPress?.();
    else req.onDismiss?.();
  };
  const cancel = req.buttons.find((b) => b.style === 'cancel');
  return (
    <Modal visible transparent animationType="fade" onRequestClose={() => close(cancel)}>
      <View
        style={[
          styles.center,
          {
            paddingTop: space.xl + inset.top,
            paddingBottom: space.xl + inset.bottom,
            paddingLeft: space.xl + inset.left,
            paddingRight: space.xl + inset.right,
          },
        ]}
      >
        <Pressable
          style={[StyleSheet.absoluteFill, s.scrim]}
          onPress={() => close(cancel)}
          accessibilityLabel={t('Close')}
          accessibilityRole="button"
        />
        <View style={s.box} accessibilityViewIsModal>
          <AppText variant="titleSmall" accessibilityRole="header">
            {t(req.title)}
          </AppText>
          {req.message ? (
            <ScrollView style={styles.body}>
              <AppText tone="muted">{t(req.message)}</AppText>
            </ScrollView>
          ) : null}
          <View style={styles.actions}>
            {req.buttons.map((b, i) => (
              <Button
                key={`${b.text}${i}`}
                title={b.text ?? 'OK'}
                variant={
                  b.style === 'cancel' ? 'text' : i === req.buttons.length - 1 ? 'filled' : 'tonal'
                }
                danger={b.style === 'destructive'}
                onPress={() => close(b)}
              />
            ))}
          </View>
        </View>
      </View>
    </Modal>
  );
}

const useStyles = makeStyles((c) => ({
  scrim: { backgroundColor: c.scrim },
  box: {
    backgroundColor: c.surface,
    borderRadius: radius.xl,
    padding: space.xl,
    gap: space.md,
    maxHeight: '80%',
    width: '100%',
    maxWidth: 400,
  },
}));

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  body: { flexGrow: 0 },
  actions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'flex-end',
    gap: space.sm,
  },
});
