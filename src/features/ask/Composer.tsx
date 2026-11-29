// ui-exception: the chat composer is a one-off rounded message field with round buttons, not a form field
import { StyleSheet, TextInput, View } from 'react-native';
import { useEffect, useState } from 'react';

import { AppText, radius, space, Tappable, TOUCH, type as typeScale } from '@/ui';

import { Icon } from './Icon';
import type { ChatTheme } from './theme';

/**
 * The composer's button sizes (dp). Every control is its own touch target of at least 48 (the
 * Material / Android minimum, and what WhatsApp and ChatGPT use for the mic and send), with a
 * gap between neighbours, so no press lands on the button next to it: the hit area is the
 * button itself (no hitSlop reaching over the gap). `large`: hands-free (driving / walking).
 */
export function composerSizes(large = false) {
  return large
    ? { button: 64, primary: 72, icon: 32, gap: space.md }
    : { button: TOUCH, primary: TOUCH, icon: 24, gap: space.sm };
}

/** m:ss since the mic opened. */
export const listeningClock = (ms: number) => {
  const s = Math.max(0, Math.floor(ms / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
};

/** "Listening 0:12": a red dot, the time so far and how to end it, above the field. */
function ListeningLine({
  theme,
  since,
  hint,
}: {
  theme: ChatTheme;
  since?: number | null;
  hint: string;
}) {
  const [shownAt] = useState(() => Date.now());
  const [now, setNow] = useState(shownAt);
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);
  return (
    <View style={styles.listening} accessible accessibilityLabel={`Listening. ${hint}`}>
      <View style={[styles.dot, { backgroundColor: theme.danger }]} />
      <AppText variant="bodySmall" style={{ color: theme.text }}>
        {`Listening ${listeningClock(now - (since || shownAt))}`}
      </AppText>
      <AppText variant="bodySmall" style={[styles.flex, { color: theme.faint }]} numberOfLines={1}>
        {hint}
      </AppText>
    </View>
  );
}

/**
 * "Ask Sidekick": camera, the field (with the paperclip), then the round buttons: Stop while
 * answering, the mic, and Send once there is text or an attachment. The mic is the main button
 * until there is something to send (filled; red while listening): tap to dictate and tap again
 * when done, or hold and let go; the words appear in the field as they are heard and stay there
 * to edit or send. It turns red the moment it is pressed. Return is a new line; only Send sends.
 * What is sent while answering waits its turn (send-queue.ts) and never stops the answer; only
 * Stop (or Send now on a queued message) does. To keep room for the words, the camera hides
 * while there is text and the paperclip while listening. The paperclip attaches a file to ask
 * about (any kind; not in hands-free); what it picks, and a photo from the camera's shutter,
 * waits above the field until Send. `large`: hands-free (driving / walking) sizes.
 */
export function Composer({
  theme,
  value,
  onChange,
  placeholder,
  onSend,
  answering,
  onStop,
  micOn,
  micSince,
  micHint = 'Tap the mic when done',
  onMicIn,
  onMicOut,
  cameraOn,
  onCamera,
  onAttach,
  attached = false,
  large = false,
}: {
  theme: ChatTheme;
  value: string;
  onChange: (t: string) => void;
  placeholder: string;
  onSend: () => void;
  answering: boolean;
  onStop: () => void;
  micOn: boolean;
  /** When the mic opened (ms): the line above the field counts from it. */
  micSince?: number | null;
  /** How this listening ends ("Tap the mic when done", "Let go when done"). */
  micHint?: string;
  onMicIn: () => void;
  onMicOut: () => void;
  cameraOn: boolean;
  onCamera: () => void;
  onAttach?: () => void;
  /** A photo or file waits above the field (ComposerAttachments): Send shows, even with no words. */
  attached?: boolean;
  large?: boolean;
}) {
  const hasText = value.trim().length > 0 || attached;
  const size = composerSizes(large);
  const circle = (d: number) => ({ width: d, height: d, borderRadius: d / 2 });
  const button = [styles.button, circle(size.button)];
  const primary = [styles.button, circle(size.primary)];
  const canSend = hasText && !micOn;
  // The mic is the main action until there is something to send.
  const micMain = !canSend;
  return (
    <View>
      {micOn ? <ListeningLine theme={theme} since={micSince} hint={micHint} /> : null}
      <View style={[styles.row, { gap: size.gap }]}>
        {(!hasText && !micOn) || cameraOn ? (
          <Tappable
            feedback="dim"
            hitSlop={0}
            onPress={onCamera}
            style={[button, { backgroundColor: cameraOn ? theme.accent : theme.field }]}
            accessibilityRole="switch"
            accessibilityState={{ checked: cameraOn }}
            accessibilityLabel="Camera"
          >
            <Icon
              name={cameraOn ? 'cameraOff' : 'camera'}
              size={size.icon}
              color={cameraOn ? theme.bg : theme.icon}
            />
          </Tappable>
        ) : null}
        <View
          style={[
            styles.field,
            { backgroundColor: theme.field, minHeight: size.button, borderRadius: size.button / 2 },
          ]}
        >
          <TextInput
            style={[styles.input, { color: theme.text }]}
            value={value}
            onChangeText={onChange}
            placeholder={placeholder}
            placeholderTextColor={theme.faint}
            multiline
          />
          {onAttach && !large && !micOn ? (
            <Tappable
              feedback="dim"
              hitSlop={0}
              onPress={onAttach}
              style={button}
              accessibilityRole="button"
              accessibilityLabel="Attach a file"
              accessibilityHint="A document, spreadsheet, picture, recording, video or any file to ask about"
            >
              <Icon name="attach" size={size.icon} color={theme.icon} />
            </Tappable>
          ) : null}
        </View>
        {answering ? (
          <Tappable
            feedback="dim"
            hitSlop={0}
            onPress={onStop}
            style={[button, { borderColor: theme.accent }, styles.stop]}
            accessibilityRole="button"
            accessibilityLabel="Stop"
            accessibilityHint="Stops the answer being written"
          >
            <Icon name="stop" size={size.icon - 4} color={theme.accent} />
          </Tappable>
        ) : null}
        <Tappable
          feedback="dim"
          hitSlop={0}
          onPressIn={onMicIn}
          onPressOut={onMicOut}
          style={[
            micMain ? primary : button,
            { backgroundColor: micOn ? theme.danger : micMain ? theme.accent : theme.field },
          ]}
          accessibilityRole="button"
          accessibilityState={{ selected: micOn }}
          accessibilityLabel={micOn ? 'Listening, tap when done' : 'Talk'}
          accessibilityHint={
            micOn
              ? 'Your words stay in the box to edit or send'
              : 'Tap to talk and tap again when done, or hold to talk. Your words appear in the box.'
          }
        >
          <Icon name="mic" size={size.icon} color={micOn || micMain ? theme.bg : theme.icon} />
        </Tappable>
        {canSend ? (
          <Tappable
            feedback="dim"
            hitSlop={0}
            onPress={onSend}
            style={[primary, { backgroundColor: theme.accent }]}
            accessibilityRole="button"
            accessibilityLabel="Send"
            accessibilityHint={answering ? 'It waits until this answer is finished' : undefined}
          >
            <Icon name="send" size={size.icon} color={theme.bg} />
          </Tappable>
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  row: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    paddingHorizontal: space.md,
    paddingVertical: space.sm,
  },
  button: { alignItems: 'center', justifyContent: 'center' },
  field: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'flex-end',
    paddingLeft: space.lg,
  },
  input: { flex: 1, ...typeScale.chat, maxHeight: 120, paddingVertical: space.sm },
  stop: { borderWidth: 2 },
  listening: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    paddingHorizontal: space.lg,
    paddingTop: space.sm,
  },
  dot: { width: 10, height: 10, borderRadius: radius.full },
});
