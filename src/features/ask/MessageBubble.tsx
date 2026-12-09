import { router } from 'expo-router';
import { type ComponentProps, memo, useState, useSyncExternalStore } from 'react';
import {
  AccessibilityInfo,
  type AccessibilityActionEvent,
  Share,
  StyleSheet,
  View,
} from 'react-native';

import { t, useLanguage } from '@/i18n';
import { openOriginal } from '@/memory/gallery';
import { goneSnapshot, hrefOf, isGone, onGone, openItem } from '@/integrations/open-item';
import {
  AppText,
  IconButton,
  Markdown,
  plainText,
  radius,
  showDialog,
  space,
  Tappable,
  TextButton,
  useCopied,
} from '@/ui';

import { timingLine, type ChatMessage } from './chat-logic';
import { haptic } from '@/engine/hands-free';
import { copyText } from './copy';
import { Icon } from './Icon';
import { MediaMoment } from './MediaMoment';
import { reportPicture } from './picture-report';
import { ReplyError, ReplyProgress } from './ReplyState';
import { shareAsPdf } from './share-chat';
import type { ChatTheme } from './theme';
import { ResultCardView } from './ResultCard';
import { LookupOffer } from './SourceLine';
import { SourcesChip } from './SourcesChip';
import { TaskLine } from './TaskLine';
import { WebSearchLink } from './WebLookupUi';

/** What a long-press can ask the chat to do with a message. */
export type MessageAction =
  'edit' | 'retry' | 'read' | 'previous' | 'next' | 'lookup' | 'shareFrom' | 'delete';

const share = (text: string) => void Share.share({ message: text }).catch(() => {});

/**
 * Long-press a message: copy or share it (an answer also as a PDF; the chat from that message on
 * as text or a PDF); an answer can be read aloud or its text selected. On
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
  haptic('tap');
  showDialog(user ? 'Your question' : 'Answer', user ? undefined : timingLine(m.timing), [
    ...(redo && onAction
      ? [{ text: user ? 'Edit' : 'Try again', onPress: act(user ? 'edit' : 'retry') }]
      : []),
    ...(!user && onAction ? [{ text: 'Read aloud', onPress: act('read') }] : []),
    { text: 'Copy', onPress: () => copyText(m.text) },
    ...(!user && onSelect ? [{ text: 'Select text', onPress: onSelect }] : []),
    { text: 'Share', onPress: () => share(m.text) },
    ...(!user
      ? [{ text: 'Share as PDF', onPress: () => void shareAsPdf(m.text, 'Sidekick answer') }]
      : []),
    // Any exchange: chat, memory and the model's chat drop it (AskScreen asks, forgetExchange).
    ...(onAction
      ? [{ text: 'Delete', style: 'destructive' as const, onPress: act('delete') }]
      : []),
    // From this message to the end of the chat, as text or a PDF (AskScreen asks which).
    ...(onAction ? [{ text: 'Share chat from here…', onPress: act('shareFrom') }] : []),
    { text: 'Cancel', style: 'cancel' as const },
  ]);
}

/**
 * ‹ 2/3 › after Try again: flips between the versions of an answer (the one shown is the one the
 * chat and memory keep, AskScreen). The ends are greyed out, not hidden, so the row stays put.
 */
function VersionSwitch({
  m,
  theme,
  onAction,
}: {
  m: ChatMessage;
  theme: ChatTheme;
  onAction?: (m: ChatMessage, action: MessageAction) => void;
}) {
  const n = m.versions?.length ?? 1;
  const i = m.version ?? n - 1;
  return (
    <View style={styles.versions}>
      <IconButton
        name="chevronLeft"
        size={18}
        color={theme.faint}
        disabled={i <= 0 || !onAction}
        onPress={() => onAction?.(m, 'previous')}
        accessibilityLabel={t('Previous version')}
      />
      <AppText
        variant="bodySmall"
        style={{ color: theme.muted }}
        accessibilityLabel={`Version ${i + 1} of ${n}`}
      >
        {`${i + 1}/${n}`}
      </AppText>
      <IconButton
        name="chevron"
        size={18}
        color={theme.faint}
        disabled={i >= n - 1 || !onAction}
        onPress={() => onAction?.(m, 'next')}
        accessibilityLabel={t('Next version')}
      />
    </View>
  );
}

/** The answer has more than one version (Try again kept the earlier ones). */
const hasVersions = (m: ChatMessage) => m.role === 'assistant' && (m.versions?.length ?? 0) > 1;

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
      {hasVersions(m) ? <VersionSwitch m={m} theme={theme} onAction={onAction} /> : null}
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
          accessibilityLabel={t('Try again')}
        />
      ) : null}
      {speaking && onMute ? (
        <IconButton
          name="mute"
          size={18}
          color={theme.faint}
          onPress={onMute}
          accessibilityLabel={t('Stop reading aloud')}
        />
      ) : onAction ? (
        <IconButton
          name="readAloud"
          size={18}
          color={theme.faint}
          onPress={() => onAction(m, 'read')}
          accessibilityLabel={t('Read aloud')}
        />
      ) : null}
      <IconButton
        name="share"
        size={18}
        color={theme.faint}
        onPress={() => share(m.text)}
        accessibilityLabel={t('Share')}
      />
    </View>
  );
}

/**
 * One chat message. Memoised: while an answer streams only its own bubble re-renders, so a long
 * chat doesn't slow every new word (each word used to re-render every bubble on screen).
 */
const Bubble = memo(function Bubble({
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
  /**
   * The answer being written has no words yet: what Sidekick is doing ("Thinking…"). Undefined
   * while nothing is being answered.
   */
  progress?: string;
}) {
  const user = m.role === 'user';
  const text = m.text;
  useLanguage();
  // An event or contact deleted since: its button would open nothing, so it goes.
  useSyncExternalStore(onGone, goneSnapshot);
  // The card's rows open their own items: no second button for the same thing below it.
  const inCard = new Set(m.card?.type === 'events' ? m.card.rows.map((r) => r.open) : []);
  const links = (m.links ?? []).filter((l) => !isGone(l.open) && !inCard.has(l.open));
  // "Select text" (long-press): the answer's text can be dragged over to copy part of it.
  const [selecting, setSelecting] = useState(false);
  // A finished answer gets the icon row (an answer about selected text has its own buttons).
  const actions = !user && !m.pending && !!m.text && !m.textResult && !m.failed;
  // A failed Try again still flips back to the earlier answers (its row has no other icons).
  const versionsOnly = !user && !m.pending && !actions && hasVersions(m);
  const n = m.versions?.length ?? 1;
  const shown = m.version ?? n - 1;
  const versionActions =
    hasVersions(m) && onAction
      ? [
          ...(shown > 0 ? [{ name: 'previous', label: 'Previous version' }] : []),
          ...(shown < n - 1 ? [{ name: 'next', label: 'Next version' }] : []),
        ]
      : [];
  const a11yActions = actions
    ? [
        ...versionActions,
        { name: 'copy', label: 'Copy' },
        ...(redo && onAction ? [{ name: 'retry', label: 'Try again' }] : []),
        ...(onAction ? [{ name: 'read', label: 'Read aloud' }] : []),
        { name: 'share', label: 'Share' },
        { name: 'sharePdf', label: 'Share as PDF' },
      ]
    : undefined;
  const onA11yAction = (e: AccessibilityActionEvent) => {
    const a = e.nativeEvent.actionName;
    if (a === 'copy') {
      copyText(m.text);
      AccessibilityInfo.announceForAccessibility?.('Copied');
    } else if (a === 'share') share(m.text);
    else if (a === 'sharePdf') void shareAsPdf(m.text, 'Sidekick answer');
    else if (a === 'retry' || a === 'read' || a === 'previous' || a === 'next') onAction?.(m, a);
  };
  return (
    <View style={[styles.row, user && styles.rowUser]}>
      {m.media?.map((media) => (
        <MediaMoment
          key={`${media.kind}${media.momentAt}${media.path ?? ''}${media.link?.url ?? ''}`}
          media={media}
          plain={user}
        />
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
      {!user && m.part && m.part.of > 1 ? (
        // One of several things asked at once: which part this reply is for (nothing for one).
        <AppText variant="bodySmall" numberOfLines={1} style={{ color: theme.muted }}>
          {`${m.part.index + 1} of ${m.part.of} · ${m.part.question}`}
        </AppText>
      ) : null}
      {!user && m.taskDone ? <TaskLine d={m.taskDone} theme={theme} /> : null}
      {text ? (
        <Tappable
          feedback="none"
          hitSlop={0}
          // While this answer is read out, tapping it stops the voice (the speaker button in the
          // header and the mute icon do too).
          onPress={!user && speaking && onMute ? onMute : undefined}
          onLongPress={
            selecting
              ? undefined
              : () =>
                  m.text &&
                  !m.pending &&
                  messageActions(m, redo, onAction, user ? undefined : () => setSelecting(true))
          }
          // The bubble's words as its accessible name: screen readers and UI dumps always get
          // the text, however it is drawn inside (lists, tables, code, links).
          accessibilityLabel={user ? text : plainText(text)}
          accessibilityActions={a11yActions}
          onAccessibilityAction={a11yActions ? onA11yAction : undefined}
          accessibilityHint={
            !user && speaking && onMute
              ? 'Tap to stop reading aloud. Long-press for more'
              : redo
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
          ) : m.card ? (
            // A tool's structured answer: its card in place of the words (the bubble's name,
            // copy, share and voice all keep the words).
            <ResultCardView
              card={m.card}
              theme={theme}
              onOpen={(open) => {
                const href = hrefOf(open);
                if (href) router.push(href as never);
                else void openItem(open);
              }}
            />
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
        // Its dot pulses only while an answer is being written (no [progress] otherwise).
        <ReplyProgress
          line={progress || 'Thinking…'}
          theme={theme}
          still={progress === undefined}
        />
      ) : null}
      {!user && m.failed && !m.pending ? (
        <ReplyError
          message={m.failed.message}
          theme={theme}
          details={m.failed.details}
          onRetry={redo && onAction ? () => onAction(m, 'retry') : undefined}
        />
      ) : null}
      {versionsOnly ? (
        <View style={styles.actions}>
          <VersionSwitch m={m} theme={theme} onAction={onAction} />
        </View>
      ) : null}
      {selecting && !user ? (
        <TextButton title={t('Done selecting')} onPress={() => setSelecting(false)} />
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
        <AppText variant="bodySmall" style={{ color: theme.muted }}>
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
          <AppText variant="bodySmall" style={{ color: theme.muted }}>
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
      {!user && !m.pending && links.length ? (
        <View style={styles.itemLinks}>
          {links.map((l) => (
            <Tappable
              key={l.open}
              feedback="dim"
              onPress={() => {
                // The event, contact or alarm list opens in its own app; a Sidekick screen here.
                const href = hrefOf(l.open);
                if (href) router.push(href as never);
                else void openItem(l.open);
              }}
              style={[styles.linkButton, { borderColor: theme.border }]}
              accessibilityRole="button"
            >
              <AppText variant="bodySmall" tone="primary">
                {l.label}
              </AppText>
            </Tappable>
          ))}
        </View>
      ) : null}
      {!user && !m.pending && (m.source || m.web?.length) ? (
        <SourcesChip web={m.web} memory={m.source} theme={theme} />
      ) : null}
      {!user && !m.pending && m.lookupOffer && redo && onAction ? (
        <LookupOffer onPress={() => onAction(m, 'lookup')} />
      ) : null}
      {!user && !m.pending && m.webAsk?.question ? (
        <WebSearchLink question={m.webAsk.question} query={m.webAsk.query} />
      ) : null}
      {speaking && !actions ? (
        <Tappable
          onPress={onMute}
          style={[styles.mute, { borderColor: theme.border }]}
          accessibilityRole="button"
          accessibilityLabel={t('Mute this answer')}
        >
          <Icon name="mute" size={18} color={theme.faint} />
        </Tappable>
      ) : null}
    </View>
  );
});

/** A quiet tool reply drawn again after a restart: a faint small line, no bubble. */
export const MessageBubble = memo(function MessageBubble(props: ComponentProps<typeof Bubble>) {
  const { m, theme } = props;
  if (!m.info) return <Bubble {...props} />;
  return (
    <View style={styles.info}>
      <AppText variant="caption" style={{ color: theme.faint }}>
        {m.text}
      </AppText>
    </View>
  );
});

const styles = StyleSheet.create({
  info: { alignSelf: 'center', paddingVertical: space.xxs },
  row: { alignItems: 'flex-start', gap: space.sm },
  rowUser: { alignItems: 'flex-end' },
  user: {
    maxWidth: '85%',
    borderRadius: radius.xl,
    paddingHorizontal: space.lg,
    paddingVertical: space.sm,
  },
  // The answer takes the row's whole width (the row aligns its children to the start, which
  // would size it to its content): a definite width for the flex: 1 cells of lists and tables.
  assistant: { alignSelf: 'stretch', maxWidth: '100%' },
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
  versions: { flexDirection: 'row', alignItems: 'center' },
  mute: { borderWidth: 1, borderRadius: radius.lg, padding: space.xs },
  itemLinks: { flexDirection: 'row', flexWrap: 'wrap', gap: space.xs },
  linkButton: {
    borderWidth: 1,
    borderRadius: radius.lg,
    paddingHorizontal: space.md,
    paddingVertical: space.xs,
  },
});
