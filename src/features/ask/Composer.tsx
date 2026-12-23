// ui-exception-file: the chat composer is a one-off rounded message field with round buttons, not a form field
import { type GestureResponderEvent, Keyboard, StyleSheet, TextInput, View } from 'react-native';
import { type ComponentRef, useEffect, useRef, useState } from 'react';

import { t, tx } from '@/i18n';
import { AppText, radius, space, Tappable, TOUCH, type as typeScale } from '@/ui';
import { useGrowingInput } from '@/ui/input-height';

import type { Point } from './chat-logic';
import { Icon } from './Icon';
import { blurWhenKeyboardHides } from './keyboard-focus';
import type { ChatTheme } from './theme';
import { startTimes } from '@/engine/start-times';
import { ListenOrb } from './ListenOrb';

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

/** Where the finger is, from a press event (0, 0 when the event has none: tests, screen readers). */
const touchAt = (e?: GestureResponderEvent): Point => ({
  x: e?.nativeEvent?.pageX ?? 0,
  y: e?.nativeEvent?.pageY ?? 0,
});

/**
 * A press on the mic stays its press wherever the finger goes (it is never cut off by leaving the
 * button, which moves once listening starts): letting go far from where it began is the slide to
 * cancel (chat-logic.ts slidOff), judged from where it began.
 */
const HOLD_ANYWHERE = { top: 2000, bottom: 2000, left: 2000, right: 2000 };

/**
 * After an answer stops (Stop tapped, or it finished), the Stop button stays this long, greyed
 * and doing nothing, so repeated taps don't land on the paperclip that would take its place.
 */
export const STOP_LINGER_MS = 800;

/**
 * The Stop button: shown while answering and for STOP_LINGER_MS after; live only while answering
 * and not yet tapped (a tap hides it at once in the parent, so it stays greyed in place). Each
 * tap on the greyed button starts its time again: it goes only once the taps have stopped, as a
 * fixed time ran out under a run of fast taps and the next one opened the file picker (phone,
 * vc16).
 */
export function useStopButton(answering: boolean, ms = STOP_LINGER_MS) {
  const [prev, setPrev] = useState(answering);
  const [lingering, setLingering] = useState(false);
  const [tapped, setTapped] = useState(false);
  const [taps, setTaps] = useState(0);
  if (prev !== answering) {
    setPrev(answering);
    setLingering(!answering);
    // The next answer gets a live Stop again.
    if (answering) setTapped(false);
  }
  useEffect(() => {
    if (!lingering) return;
    const t = setTimeout(() => setLingering(false), ms);
    return () => clearTimeout(t);
  }, [lingering, ms, taps]);
  const live = answering && !tapped;
  return {
    shown: answering || lingering,
    live,
    /** A tap: true when it stops the answer; on the greyed button it only keeps it there. */
    tap: () => {
      setTaps((n) => n + 1);
      if (!live) return false;
      setTapped(true);
      return true;
    },
  };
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
    <View
      style={styles.listening}
      accessible
      accessibilityLabel={t('Listening. {hint}', { hint: t(hint) })}
    >
      <ListenOrb active color={theme.danger} />
      <AppText variant="bodySmall" style={{ color: theme.text }}>
        {t('Listening {time}', { time: listeningClock(now - (since || shownAt)) })}
      </AppText>
      <AppText variant="bodySmall" style={[styles.hint, { color: theme.faint }]}>
        {t(hint)}
      </AppText>
    </View>
  );
}

/**
 * "Ask Sidekick": camera, the field (with the paperclip), then the round buttons: Stop while
 * answering, the mic, and Send once there is text or an attachment. The mic is the main button
 * until there is something to send. Dictating (like ChatGPT and WhatsApp), the words appear in the
 * field as they are heard and the mic turns into the Send arrow in the same place: tap it to stop
 * and send at once, or tap Stop dictating (just left of it) to keep the words in the field to edit.
 * Held and let go, the mic sends too; slide the finger away before letting go to keep the words
 * instead. In hands-free (driving / walking) the mic turns red while listening and a tap on it
 * ends it (what was said is asked). Return is a new line; only Send sends.
 * What is sent while answering waits its turn (send-queue.ts) and never stops the answer; only
 * Stop (or Send now on a queued message) does: it is outlined in the accent colour, and Stop
 * dictating is a filled circle with a red square. To keep room for the words, the camera hides
 * while there is text and the paperclip while listening. The paperclip attaches a file to ask
 * about (any kind; not in hands-free); what it picks, and a photo from the camera's shutter,
 * waits above the field until Send. `large`: hands-free (driving / walking) sizes.
 */
export function Composer({
  theme,
  value,
  onChange,
  onFieldFocus,
  placeholder,
  onSend,
  answering,
  onStop,
  micOn,
  dictating = false,
  micSince,
  micHint = tx('Tap the mic when done'),
  onMicIn,
  onMicOut,
  onMicActivate,
  onStopDictating,
  onCamera,
  voiceChat = false,
  onVoiceChat,
  onAttach,
  attached = false,
  large = false,
}: {
  theme: ChatTheme;
  value: string;
  onChange: (t: string) => void;
  /** The field took focus (a tap into it). */
  onFieldFocus?: () => void;
  placeholder: string;
  onSend: () => void;
  answering: boolean;
  onStop: () => void;
  micOn: boolean;
  /** The mic is dictating into the field: it shows as the Send arrow, with Stop dictating. */
  dictating?: boolean;
  /** When the mic opened (ms): the line above the field counts from it. */
  micSince?: number | null;
  /** How this listening ends ("Tap the mic when done", "Let go when done"). */
  micHint?: string;
  /** The mic pressed and let go, with where the finger was (for the slide to cancel). */
  onMicIn: (at: Point) => void;
  onMicOut: (at: Point) => void;
  /** A screen reader's double tap on the mic (no press and release): start, or end and send. */
  onMicActivate?: () => void;
  onStopDictating?: () => void;
  /** The camera button: opens the full-screen camera for one photo. */
  onCamera: () => void;
  /** Voice chat (continuous talk, answers spoken) is running: its button becomes Stop. */
  voiceChat?: boolean;
  onVoiceChat?: () => void;
  onAttach?: () => void;
  /** A photo or file waits above the field (ComposerAttachments): Send shows, even with no words. */
  attached?: boolean;
  large?: boolean;
}) {
  const hasText = value.trim().length > 0 || attached;
  const stop = useStopButton(answering);
  const stopLive = stop.live;
  // No blinking caret without a keyboard: it redraws the whole window twice a second (idle drain).
  const input = useRef<ComponentRef<typeof TextInput>>(null);
  useEffect(() => blurWhenKeyboardHides(Keyboard, () => input.current), []);
  const size = composerSizes(large);
  // The field grows with the text up to six lines at the phone's font size, then scrolls.
  const grow = useGrowingInput({
    lines: 6,
    lineHeight: typeScale.chat.lineHeight,
    padding: space.sm * 2,
  });
  const multi = grow.multi;
  const circle = (d: number) => ({ width: d, height: d, borderRadius: d / 2 });
  const button = [styles.button, circle(size.button)];
  const primary = [styles.button, circle(size.primary)];
  const canSend = hasText && !micOn;
  // The mic is the main action until there is something to send.
  const micMain = !canSend;
  return (
    <View>
      {micOn && !voiceChat ? <ListeningLine theme={theme} since={micSince} hint={micHint} /> : null}
      <View style={styles.fieldRow}>
        <View
          style={[
            styles.field,
            {
              backgroundColor: theme.field,
              minHeight: size.button,
              // A pill for one line; rounded corners once it grows, so no text is cut at the ends.
              borderRadius: multi ? radius.xl : size.button / 2,
            },
          ]}
        >
          <TextInput
            // The emulator flows find the box and its Send by these ids, never by their words.
            testID="ask-box"
            ref={input}
            // The box is drawn and takes typing: the model is not needed for it (start-times.ts).
            onLayout={() => startTimes.mark('input ready')}
            style={[styles.input, { color: theme.text }, grow.style]}
            value={value}
            onChangeText={onChange}
            onFocus={onFieldFocus}
            onContentSizeChange={grow.onContentSizeChange}
            scrollEnabled={grow.scrollEnabled}
            placeholder={placeholder}
            placeholderTextColor={theme.faint}
            multiline
          />
        </View>
      </View>
      <View style={[styles.row, { gap: size.gap }]}>
        <Tappable
          feedback="dim"
          hitSlop={0}
          onPress={onCamera}
          style={[button, { backgroundColor: theme.field }]}
          accessibilityRole="button"
          accessibilityLabel={t('Camera')}
          accessibilityHint={t('Opens the camera full screen to take one photo')}
        >
          <Icon name="camera" size={size.icon} color={theme.icon} />
        </Tappable>
        {onAttach ? (
          <Tappable
            feedback="dim"
            hitSlop={0}
            onPress={onAttach}
            style={button}
            accessibilityRole="button"
            accessibilityLabel={t('Attach a file')}
            accessibilityHint={t(
              'A document, spreadsheet, picture, recording, video or any file to ask about',
            )}
          >
            <Icon name="attach" size={size.icon} color={theme.icon} />
          </Tappable>
        ) : null}
        <View style={styles.flex} />
        {stop.shown ? (
          <Tappable
            feedback={stopLive ? 'dim' : 'none'}
            hitSlop={0}
            onPress={() => {
              if (stop.tap()) onStop();
            }}
            style={[button, { borderColor: stopLive ? theme.accent : theme.border }, styles.stop]}
            accessibilityRole="button"
            accessibilityState={{ disabled: !stopLive }}
            accessibilityLabel={t('Stop')}
            accessibilityHint={stopLive ? t('Stops the answer being written') : undefined}
          >
            <Icon name="stop" size={size.icon - 4} color={stopLive ? theme.accent : theme.faint} />
          </Tappable>
        ) : null}
        {dictating ? (
          <Tappable
            feedback="dim"
            hitSlop={0}
            onPress={onStopDictating}
            style={[button, { backgroundColor: theme.field }]}
            accessibilityRole="button"
            accessibilityLabel={t('Stop dictating')}
            accessibilityHint={t('Stops listening. Your words stay in the box to edit or send.')}
          >
            <Icon name="stop" size={size.icon} color={theme.danger} />
          </Tappable>
        ) : null}
        <Tappable
          feedback="dim"
          hitSlop={0}
          pressRetentionOffset={HOLD_ANYWHERE}
          cancelable={false}
          onPressIn={(e) => onMicIn(touchAt(e))}
          onPressOut={(e) => onMicOut(touchAt(e))}
          accessibilityActions={[{ name: 'activate' }]}
          onAccessibilityAction={(e) => {
            if (e.nativeEvent.actionName === 'activate') onMicActivate?.();
          }}
          style={[
            micMain ? primary : button,
            {
              backgroundColor: dictating
                ? theme.accent
                : micOn
                  ? theme.danger
                  : micMain
                    ? theme.accent
                    : theme.field,
            },
          ]}
          accessibilityRole="button"
          accessibilityState={{ selected: micOn }}
          accessibilityLabel={
            dictating ? t('Send') : micOn ? t('Listening, tap when done') : t('Talk')
          }
          accessibilityHint={
            dictating
              ? answering
                ? t(
                    'Stops listening and sends what you said. It waits until this answer is finished.',
                  )
                : t('Stops listening and sends what you said')
              : micOn
                ? t('Stops listening and asks what you said')
                : t('Tap to talk, then tap Send. Or hold to talk and let go to send.')
          }
        >
          <Icon
            name={dictating ? 'send' : 'mic'}
            size={size.icon}
            color={micOn || micMain ? theme.bg : theme.icon}
          />
        </Tappable>
        {onVoiceChat ? (
          <Tappable
            feedback="dim"
            hitSlop={0}
            onPress={onVoiceChat}
            style={[button, { backgroundColor: voiceChat ? theme.danger : theme.field }]}
            accessibilityRole="button"
            accessibilityState={{ selected: voiceChat }}
            accessibilityLabel={voiceChat ? t('Stop voice chat') : t('Voice chat')}
            accessibilityHint={
              voiceChat
                ? undefined
                : t('Talk back and forth: I listen, answer out loud and listen again')
            }
          >
            <Icon
              name={voiceChat ? 'stop' : 'voiceChat'}
              size={size.icon}
              color={voiceChat ? theme.bg : theme.icon}
            />
          </Tappable>
        ) : null}
        {canSend ? (
          <Tappable
            feedback="dim"
            hitSlop={0}
            onPress={onSend}
            testID="ask-send"
            style={[primary, { backgroundColor: theme.accent }]}
            accessibilityRole="button"
            accessibilityLabel={t('Send')}
            accessibilityHint={answering ? t('It waits until this answer is finished') : undefined}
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
  fieldRow: { paddingHorizontal: space.md, paddingTop: space.sm },
  row: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    paddingHorizontal: space.md,
    paddingVertical: space.sm,
    justifyContent: 'flex-start',
  },
  button: { alignItems: 'center', justifyContent: 'center' },
  // Not flex: 1: this is a child of a column, and a flex basis of 0 there made the field exactly
  // its minimum height however much text it held (the text then drew above it).
  field: {
    alignSelf: 'stretch',
    flexDirection: 'row',
    alignItems: 'flex-end',
    paddingStart: space.lg,
  },
  input: { flex: 1, ...typeScale.chat, paddingVertical: space.sm },
  stop: { borderWidth: 2 },
  // At a large font the hint drops to its own line instead of being squeezed to nothing.
  hint: { flexGrow: 1, flexShrink: 1, flexBasis: 160 },
  listening: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: space.sm,
    paddingHorizontal: space.lg,
    paddingTop: space.sm,
  },
  dot: { width: 10, height: 10, borderRadius: radius.full },
});
