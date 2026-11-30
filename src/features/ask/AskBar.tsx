// ui-exception-file: the docked ask bar is the chat composer's small twin (a rounded field with a send button)
import { router } from 'expo-router';
import { useState, useSyncExternalStore } from 'react';
import { ScrollView, StyleSheet, TextInput, View } from 'react-native';

import {
  AppText,
  IconButton,
  makeStyles,
  radius,
  space,
  Tappable,
  TextButton,
  TOUCH,
  type as typeScale,
  useColors,
  useScheme,
} from '@/ui';

import { type ChatBridge, chatBridge, DEFAULT_ABOUT_QUESTION } from './chat-bridge';
import { Icon } from './Icon';
import { MessageBubble } from './MessageBubble';
import { DARK, LIGHT } from './theme';

/**
 * "Ask Sidekick", docked at the bottom of every page that isn't the chat. It is the main chat,
 * not a second one: what is sent here goes into the same thread and queue (chat-bridge.ts), and
 * the bar opens to a compact view of that chat's latest exchange, so the answer is read without
 * leaving the page. "Open chat" shows the same messages in full.
 */
export function AskBar({ bridge = chatBridge }: { bridge?: ChatBridge }) {
  const st = useStyles();
  const c = useColors();
  const theme = useScheme() === 'dark' ? DARK : LIGHT;
  // Re-read on every change of the bridge (a new tail, subject or sender).
  useSyncExternalStore(bridge.subscribe, () => snapshot(bridge));
  const subject = bridge.subject;
  const tail = bridge.tail;
  const [open, setOpen] = useState(false);
  const [text, setText] = useState('');
  // "Ask about this" on a setting opens the bar with that setting as the subject.
  const shown = open || !!subject;
  const send = () => {
    if (!bridge.send(text)) return;
    setText('');
    setOpen(true);
    // The page was opened by a link and the chat screen isn't there: the message waits in the
    // bridge, and opening the chat delivers it.
    if (!bridge.available) router.dismissTo('/');
  };
  const canSend = text.trim().length > 0 || !!subject;
  return (
    <View style={st.dock}>
      {shown ? (
        <View>
          <View style={styles.head}>
            <AppText variant="label" tone="muted" style={styles.flex}>
              Sidekick
            </AppText>
            <TextButton title="Open chat" onPress={() => router.dismissTo('/')} />
            <IconButton
              name="close"
              size={18}
              accessibilityLabel="Close the answer"
              onPress={() => {
                bridge.askAbout(null);
                setOpen(false);
              }}
            />
          </View>
          {tail.question || tail.reply ? (
            <ScrollView style={styles.tail} contentContainerStyle={styles.tailBody}>
              {tail.question ? <MessageBubble m={tail.question} theme={theme} /> : null}
              {tail.reply ? (
                <MessageBubble m={tail.reply} theme={theme} progress={tail.progress} />
              ) : null}
            </ScrollView>
          ) : null}
          {tail.queued ? (
            <AppText variant="bodySmall" tone="muted">
              {tail.queued === 1
                ? '1 message is waiting its turn.'
                : `${tail.queued} messages are waiting their turn.`}
            </AppText>
          ) : null}
          {subject ? (
            <AppText variant="bodySmall" tone="muted" accessibilityLiveRegion="polite">
              {`About “${subject}”`}
            </AppText>
          ) : null}
        </View>
      ) : null}
      <View style={styles.row}>
        <View style={[styles.field, { backgroundColor: c.surface }]}>
          <TextInput
            style={[styles.input, { color: c.text }]}
            value={text}
            onChangeText={setText}
            onFocus={() => setOpen(true)}
            placeholder={subject ? DEFAULT_ABOUT_QUESTION : 'Ask Sidekick'}
            placeholderTextColor={c.faint}
            accessibilityLabel="Ask Sidekick"
            multiline
          />
        </View>
        {canSend ? (
          <Tappable
            feedback="dim"
            hitSlop={0}
            onPress={send}
            style={[styles.send, { backgroundColor: theme.accent }]}
            accessibilityRole="button"
            accessibilityLabel="Send"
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
    paddingHorizontal: space.md,
    paddingVertical: space.sm,
    gap: space.xs,
  },
}));

const styles = StyleSheet.create({
  flex: { flex: 1 },
  head: { flexDirection: 'row', alignItems: 'center' },
  tail: { maxHeight: 220 },
  tailBody: { gap: space.sm, paddingBottom: space.sm },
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
