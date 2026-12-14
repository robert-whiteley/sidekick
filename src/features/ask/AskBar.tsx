// ui-exception-file: the docked ask bar is the chat composer's small twin (a rounded field with a send button)
import { router } from 'expo-router';
import { type ComponentRef, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import {
  Keyboard,
  ScrollView,
  StyleSheet,
  TextInput,
  useWindowDimensions,
  View,
} from 'react-native';

import {
  AppText,
  IconButton,
  plainText,
  makeStyles,
  radius,
  space,
  Tappable,
  TextButton,
  TOUCH,
  type as typeScale,
  useBottomInset,
  useColors,
  useInsets,
  useScheme,
} from '@/ui';

import { t } from '@/i18n';
import { type ChatBridge, chatBridge, DEFAULT_ABOUT_QUESTION } from './chat-bridge';
import { Icon } from './Icon';
import { focusWhenSheetGone } from './keyboard-focus';
import { MessageBubble } from './MessageBubble';
import type { Notice } from '@/engine/notices';
import { ASSISTANT_OFFER } from '@/features/onboarding/assistant-offer';
import { NoticeItem, useNotices } from './NoticeLines';
import { DARK, LIGHT } from './theme';

let barInput: { current: ComponentRef<typeof TextInput> | null } | null = null;
/** A touch on the page above puts the bar's keyboard away (only the bar's own field: other fields stay). */
export function dismissBarKeyboard() {
  const i = barInput?.current;
  if (i?.isFocused()) i.blur();
}

/** A notice the bar shows: a card waiting for a tap, or a short line of what was just done. */
export const isBarCard = (n: Notice): boolean =>
  // The "make Sidekick your assistant" offer waits in the chat: on a page it filled half the
  // screen at large text sizes and was cut off by the bar's height (emulator, 360 dp, font 1.3).
  n.key !== ASSISTANT_OFFER &&
  (n.kind === 'decision' || (n.kind === 'info' && (!!n.actions?.length || !!n.fadeMs)));

/**
 * "Ask Sidekick", docked at the bottom of every page that isn't the chat. It is the main chat,
 * not a second one: what is sent here goes into the same thread and queue (chat-bridge.ts), and
 * the bar opens to a compact view of that chat's latest exchange, so the answer is read without
 * leaving the page. "Open chat" shows the same messages in full.
 */
export function AskBar({ bridge = chatBridge }: { bridge?: ChatBridge }) {
  const st = useStyles();
  const insets = useInsets();
  const bottom = useBottomInset();
  // A card or answer never takes more than a third of the page above it (small screens, big text).
  const { height: screenHeight } = useWindowDimensions();
  const c = useColors();
  const theme = useScheme() === 'dark' ? DARK : LIGHT;
  // Re-read on every change of the bridge (a new tail, subject or sender).
  useSyncExternalStore(bridge.subscribe, () => snapshot(bridge));
  const subject = bridge.subject;
  const tail = bridge.tail;
  // A card asking to allow a tool call shows here too: asked from this bar, it was only in the
  // full chat, so nobody saw it (7 Dec 2026, Pixel 5).
  // Every card that waits for a tap shows here: a tool approval, an Approve / "Just this once"
  // consent card, an Allow card for a permission, a draft's Not now. So do the short status lines
  // of an action just done (Undo) and the "looked up online once" line.
  const cards = useNotices().filter(isBarCard);
  // The answer shows as a line or two; a tap opens it in full (it covered the page's own button,
  // 7 Dec 2026, Pixel 5). A card waiting for a tap is always shown in full.
  const [expanded, setExpanded] = useState(false);
  const [open, setOpen] = useState(false);
  const [text, setText] = useState('');
  const input = useRef<ComponentRef<typeof TextInput>>(null);
  useEffect(() => {
    barInput = input;
    return () => {
      if (barInput === input) barInput = null;
    };
  }, []);
  // "Ask about this" on a setting opens the bar with that setting as the subject, ready to type
  // (an empty field with a hint, and the usual question as a chip to tap, like ChatGPT's).
  const shown = open || !!subject || cards.length > 0;
  // The keyboard opens by itself, once the setting's sheet has gone (focus asked for while it
  // was still closing opened nothing: phone, vc16).
  useEffect(
    () =>
      subject
        ? focusWhenSheetGone(
            () => input.current,
            () => Keyboard.isVisible?.() ?? false,
          )
        : undefined,
    [subject],
  );
  const send = (words = text) => {
    if (!bridge.send(words)) return;
    setText('');
    setOpen(true);
    setExpanded(false);
    // A page is not a conversation: the keyboard goes once the question is sent.
    input.current?.blur();
    Keyboard.dismiss();
    // The page was opened by a link and the chat screen isn't there: the message waits in the
    // bridge, and opening the chat delivers it.
    if (!bridge.available) router.dismissTo('/');
  };
  const canSend = text.trim().length > 0;
  return (
    <View
      testID="ask-dock"
      style={[
        st.dock,
        // Home indicator / navigation bar below, cut-outs beside it in landscape.
        {
          paddingBottom: space.sm + bottom,
          paddingLeft: space.md + insets.left,
          paddingRight: space.md + insets.right,
        },
      ]}
    >
      {shown ? (
        <View>
          <View style={styles.head}>
            <AppText variant="label" tone="muted" style={styles.flex}>
              Sidekick
            </AppText>
            <TextButton title={t('Open chat')} onPress={() => router.dismissTo('/')} />
            <IconButton
              name="close"
              size={18}
              accessibilityLabel={t('Close the answer')}
              onPress={() => {
                bridge.askAbout(null);
                setOpen(false);
              }}
            />
          </View>
          {tail.question || tail.reply || cards.length ? (
            !expanded && tail.reply && !tail.reply.pending && tail.reply.text && !cards.length ? (
              <Tappable
                feedback="dim"
                style={styles.compact}
                onPress={() => setExpanded(true)}
                accessibilityRole="button"
                accessibilityLabel={t('Show the whole answer')}
                accessibilityHint={plainText(tail.reply.text)}
              >
                <AppText variant="bodySmall" numberOfLines={2} style={styles.flex}>
                  {plainText(tail.reply.text)}
                </AppText>
                <Icon name="chevron" size={18} color={theme.faint} />
              </Tappable>
            ) : (
              <ScrollView
                style={[styles.tail, { maxHeight: Math.min(220, screenHeight * 0.33) }]}
                contentContainerStyle={styles.tailBody}
              >
                {tail.question ? <MessageBubble m={tail.question} theme={theme} /> : null}
                {tail.reply ? (
                  <MessageBubble m={tail.reply} theme={theme} progress={tail.progress} />
                ) : null}
                {cards.map((n) => (
                  <NoticeItem key={n.key} n={n} theme={theme} />
                ))}
              </ScrollView>
            )
          ) : null}
          {tail.queued ? (
            <AppText variant="bodySmall" tone="muted">
              {tail.queued === 1
                ? '1 message is waiting its turn.'
                : `${tail.queued} messages are waiting their turn.`}
            </AppText>
          ) : null}
          {subject ? (
            <View style={styles.about}>
              <AppText variant="bodySmall" tone="muted" accessibilityLiveRegion="polite">
                {`About “${subject}”`}
              </AppText>
              {text.trim() ? null : (
                <Tappable
                  feedback="dim"
                  style={[styles.chip, { borderColor: c.border }]}
                  onPress={() => send(DEFAULT_ABOUT_QUESTION)}
                  accessibilityRole="button"
                >
                  <AppText variant="bodySmall">{DEFAULT_ABOUT_QUESTION}</AppText>
                </Tappable>
              )}
            </View>
          ) : null}
        </View>
      ) : null}
      <View style={styles.row}>
        <View style={[styles.field, { backgroundColor: c.surface }]}>
          {/* Enter sends (a short question from a page); long text still wraps. */}
          <TextInput
            ref={input}
            style={[styles.input, { color: c.text }]}
            value={text}
            onChangeText={setText}
            onFocus={() => setOpen(true)}
            placeholder={subject ? t('Ask about “{subject}”', { subject }) : t('Ask Sidekick')}
            placeholderTextColor={c.faint}
            accessibilityLabel={t('Ask Sidekick')}
            multiline
            submitBehavior="blurAndSubmit"
            returnKeyType="send"
            onSubmitEditing={() => send()}
          />
        </View>
        {canSend ? (
          <Tappable
            feedback="dim"
            hitSlop={0}
            onPress={() => send()}
            style={[styles.send, { backgroundColor: theme.accent }]}
            accessibilityRole="button"
            accessibilityLabel={t('Send')}
          >
            <Icon name="send" size={24} color={theme.bg} />
          </Tappable>
        ) : null}
      </View>
    </View>
  );
}

let counter = 0;
const seen = new WeakMap<
  ChatBridge,
  { tail: unknown; subject: unknown; available: boolean; waiting: number; v: number }
>();
/** A number that changes whenever the bridge's tail, subject or sender does. */
function snapshot(bridge: ChatBridge): number {
  const was = seen.get(bridge);
  if (
    was &&
    was.tail === bridge.tail &&
    was.subject === bridge.subject &&
    was.available === bridge.available &&
    was.waiting === bridge.undelivered
  )
    return was.v;
  const v = ++counter;
  seen.set(bridge, {
    tail: bridge.tail,
    subject: bridge.subject,
    available: bridge.available,
    waiting: bridge.undelivered,
    v,
  });
  return v;
}

const useStyles = makeStyles((c) => ({
  dock: {
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: c.border,
    backgroundColor: c.bg,
    paddingTop: space.sm,
    gap: space.xs,
  },
}));

const styles = StyleSheet.create({
  flex: { flex: 1 },
  head: { flexDirection: 'row', alignItems: 'center' },
  tail: { maxHeight: 220 },
  compact: { flexDirection: 'row', alignItems: 'center', gap: space.sm, paddingVertical: space.xs },
  tailBody: { gap: space.sm, paddingBottom: space.sm },
  about: { gap: space.sm, alignItems: 'flex-start' },
  chip: {
    borderWidth: 1,
    borderRadius: radius.full,
    paddingHorizontal: space.md,
    paddingVertical: space.sm,
  },
  row: { flexDirection: 'row', alignItems: 'flex-end', gap: space.sm },
  field: {
    flex: 1,
    minHeight: TOUCH,
    borderRadius: radius.xl,
    paddingHorizontal: space.lg,
    justifyContent: 'center',
  },
  input: { ...typeScale.chat, maxHeight: 96, paddingVertical: space.sm },
  send: {
    width: TOUCH,
    height: TOUCH,
    borderRadius: TOUCH / 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
