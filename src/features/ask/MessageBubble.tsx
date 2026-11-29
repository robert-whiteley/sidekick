import { router } from 'expo-router';
import { memo, useState } from 'react';
import {
  AccessibilityInfo,
  type AccessibilityActionEvent,
  Share,
  StyleSheet,
  View,
} from 'react-native';

import { openOriginal } from '@/memory/gallery';
import {
  AppText,
  IconButton,
  Markdown,
  radius,
  showDialog,
  space,
  Tappable,
  TextButton,
  useCopied,
} from '@/ui';

import type { ChatMessage } from './chat-logic';
import { copyText } from './copy';
import { Icon } from './Icon';
import { MediaMoment } from './MediaMoment';
import { reportPicture } from './picture-report';
import { ReplyError, ReplyProgress } from './ReplyState';
import type { ChatTheme } from './theme';
import { WebSearchLink, WebSources } from './WebLookupUi';

/** What a long-press can ask the chat to do with a message. */
export type MessageAction = 'edit' | 'retry' | 'read';

const share = (text: string) => void Share.share({ message: text }).catch(() => {});

/**
 * Long-press a message: copy or share it; an answer can be read aloud or its text selected. On
 * the last exchange, your question can be edited and the answer tried again (chat-logic.ts
 * lastExchange).
 */
export function messageActions(
  m: ChatMessage,
  redo: boolean,
  onAction?: (m: ChatMessage, action: MessageAction) => void,
  onSelect?: () => void,
) {
  const user = m.role === 'user';
  const act = (a: MessageAction) => () => onAction?.(m, a);
  showDialog(user ? 'Your question' : 'Answer', undefined, [
    ...(redo && onAction
      ? [{ text: user ? 'Edit' : 'Try again', onPress: act(user ? 'edit' : 'retry') }]
      : []),
    ...(!user && onAction ? [{ text: 'Read aloud', onPress: act('read') }] : []),
    { text: 'Copy', onPress: () => copyText(m.text) },
    ...(!user && onSelect ? [{ text: 'Select text', onPress: onSelect }] : []),
    { text: 'Share', onPress: () => share(m.text) },
    { text: 'Cancel', style: 'cancel' as const },
  ]);
}

/**
 * The icon row under a finished answer, as in other chat apps: Copy (a tick shows it worked),
 * Try again (last exchange only), Read aloud (Stop while it is being read) and Share.
 */
function AnswerActions({
  m,
  theme,
  redo,
  speaking,
  onMute,
  onAction,
}: {
  m: ChatMessage;
  theme: ChatTheme;
  redo: boolean;
  speaking?: boolean;
  onMute?: () => void;
  onAction?: (m: ChatMessage, action: MessageAction) => void;
}) {
  const { copied, copy } = useCopied(copyText);
  return (
    <View style={styles.actions}>
      <IconButton
        name={copied ? 'check' : 'copy'}
        size={18}
        color={theme.faint}
        onPress={() => copy(m.text)}
        accessibilityLabel={copied ? 'Copied' : 'Copy'}
      />
      {redo && onAction ? (
        <IconButton
          name="retry"
          size={18}
          color={theme.faint}
          onPress={() => onAction(m, 'retry')}
          accessibilityLabel="Try again"
        />
      ) : null}
      {speaking && onMute ? (
        <IconButton
          name="mute"
          size={18}
          color={theme.faint}
          onPress={onMute}
          accessibilityLabel="Stop reading aloud"
        />
      ) : onAction ? (
        <IconButton
          name="readAloud"
          size={18}
          color={theme.faint}
          onPress={() => onAction(m, 'read')}
          accessibilityLabel="Read aloud"
        />
      ) : null}
      <IconButton
        name="share"
        size={18}
        color={theme.faint}
        onPress={() => share(m.text)}
        accessibilityLabel="Share"
      />
    </View>
  );
}

/**
 * One chat message. Memoised: while an answer streams only its own bubble re-renders, so a long
 * chat doesn't slow every new word (each word used to re-render every bubble on screen).
 */
export const MessageBubble = memo(function MessageBubble({
  m,
  theme,
  speaking,
  onMute,
  redo = false,
  onAction,
  progress,
}: {
  m: ChatMessage;
  theme: ChatTheme;
  /** This answer is being read out: show a mute button. */
  speaking?: boolean;
  onMute?: () => void;
  /** Part of the last exchange: Edit (question) / Try again (answer) on long-press. */
  redo?: boolean;
  /** Stable (memo): Edit, Try again or Read aloud chosen on this message. */
  onAction?: (m: ChatMessage, action: MessageAction) => void;
  /** The answer being written has no words yet: what Sidekick is doing ("Thinking…"). */
  progress?: string;
}) {
  const user = m.role === 'user';
  const text = m.text;
  // "Select text" (long-press): the answer's text can be dragged over to copy part of it.
  const [selecting, setSelecting] = useState(false);
  // A finished answer gets the icon row (an answer about selected text has its own buttons).
  const actions = !user && !m.pending && !!m.text && !m.textResult && !m.failed;
  const a11yActions = actions
    ? [
        { name: 'copy', label: 'Copy' },
        ...(redo && onAction ? [{ name: 'retry', label: 'Try again' }] : []),
        ...(onAction ? [{ name: 'read', label: 'Read aloud' }] : []),
        { name: 'share', label: 'Share' },
      ]
    : undefined;
  const onA11yAction = (e: AccessibilityActionEvent) => {
    const a = e.nativeEvent.actionName;
    if (a === 'copy') {
      copyText(m.text);
      AccessibilityInfo.announceForAccessibility?.('Copied');
    } else if (a === 'share') share(m.text);
    else if (a === 'retry' || a === 'read') onAction?.(m, a);
  };
  return (
    <View style={[styles.row, user && styles.rowUser]}>
      {m.media?.map((media) => (
        <MediaMoment key={`${media.kind}${media.momentAt}${media.path ?? ''}`} media={media} />
      ))}
      {user && m.file ? (
        <View
          style={[styles.file, { borderColor: theme.border }]}
          accessible
          accessibilityLabel={`Attached: ${m.file.label}`}
        >
          <Icon name="attach" size={18} color={theme.icon} />
          <AppText
            variant="bodySmall"
            style={[styles.fileName, { color: theme.text }]}
            numberOfLines={1}
          >
            {m.file.label}
          </AppText>
        </View>
      ) : null}
      {text ? (
        <Tappable
          feedback="none"
          hitSlop={0}
          onLongPress={
            selecting
              ? undefined
              : () =>
                  m.text &&
                  !m.pending &&
                  messageActions(m, redo, onAction, user ? undefined : () => setSelecting(true))
          }
          accessibilityActions={a11yActions}
          onAccessibilityAction={a11yActions ? onA11yAction : undefined}
          accessibilityHint={
            redo
              ? user
                ? 'Long-press to edit, copy or share'
                : 'Long-press to try again, read aloud, copy or share'
              : 'Long-press to copy or share'
          }
          style={user ? [styles.user, { backgroundColor: theme.userBubble }] : styles.assistant}
        >
          {user ? (
            <AppText variant="chat" style={{ color: theme.userText }}>
              {text}
            </AppText>
          ) : (
            // Typed answers may have lists, steps, bold or a small table (prompts.ts).
            <Markdown
              text={text}
              color={theme.text}
              surface={theme.card}
              border={theme.border}
              faint={theme.faint}
              selectable={selecting}
              onCopy={copyText}
            />
          )}
        </Tappable>
      ) : null}
      {!user && m.pending && !m.text ? (
        <ReplyProgress line={progress || 'Thinking…'} theme={theme} />
      ) : null}
      {!user && m.failed && !m.pending ? (
        <ReplyError
          message={m.failed.message}
          theme={theme}
          details={m.failed.details}
          onRetry={redo && onAction ? () => onAction(m, 'retry') : undefined}
        />
      ) : null}
      {selecting && !user ? (
        <TextButton title="Done selecting" onPress={() => setSelecting(false)} />
      ) : null}
      {actions ? (
        <AnswerActions
          m={m}
          theme={theme}
          redo={redo}
          speaking={speaking}
          onMute={onMute}
          onAction={onAction}
        />
      ) : null}
      {!user && m.stopped && !m.pending ? (
        <AppText variant="bodySmall" style={{ color: theme.faint }}>
          Stopped
        </AppText>
      ) : null}
      {!user && m.picture ? (
        <Tappable
          feedback="dim"
          onPress={() => reportPicture(m.picture!.prompt)}
          accessibilityRole="button"
          accessibilityHint="Tell the developer this picture is harmful or wrong"
        >
          <AppText variant="bodySmall" style={{ color: theme.faint }}>
            Report this picture
          </AppText>
        </Tappable>
      ) : null}
      {!user && !m.pending && m.link ? (
        <Tappable
          feedback="dim"
          onPress={() => {
            // A found photo or file opens in the phone's own app; else (or if it can't) the screen.
            const l = m.link!;
            if (!l.open || !openOriginal(l.open)) router.push(l.href as never);
          }}
          style={[styles.linkButton, { borderColor: theme.border }]}
          accessibilityRole="button"
        >
          <AppText variant="bodySmall" tone="primary">
            {m.link.label}
          </AppText>
        </Tappable>
      ) : null}
      {!user && m.web?.length ? <WebSources sources={m.web} /> : null}
      {!user && !m.pending && m.webAsk?.question ? (
        <WebSearchLink question={m.webAsk.question} query={m.webAsk.query} />
      ) : null}
      {speaking && !actions ? (
        <Tappable
          onPress={onMute}
          style={[styles.mute, { borderColor: theme.border }]}
          accessibilityRole="button"
          accessibilityLabel="Mute this answer"
        >
          <Icon name="mute" size={18} color={theme.faint} />
        </Tappable>
      ) : null}
    </View>
  );
});

const styles = StyleSheet.create({
  row: { alignItems: 'flex-start', gap: space.sm },
  rowUser: { alignItems: 'flex-end' },
  user: {
    maxWidth: '85%',
    borderRadius: radius.xl,
    paddingHorizontal: space.lg,
    paddingVertical: space.sm,
  },
  assistant: { maxWidth: '100%' },
  file: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.xs,
    maxWidth: '85%',
    borderWidth: 1,
    borderRadius: radius.lg,
    paddingHorizontal: space.md,
    paddingVertical: space.xs,
  },
  fileName: { flexShrink: 1 },
  // The icons line up with the answer's text (each keeps its 48 pt target).
  actions: { flexDirection: 'row', marginLeft: -space.md, marginTop: -space.sm },
  mute: { borderWidth: 1, borderRadius: radius.lg, padding: space.xs },
  linkButton: {
    borderWidth: 1,
    borderRadius: radius.lg,
    paddingHorizontal: space.md,
    paddingVertical: space.xs,
  },
});
