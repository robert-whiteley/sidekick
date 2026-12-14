import { Image, StyleSheet, View } from 'react-native';

import { t } from '@/i18n';
import { AppText, radius, space, Tappable } from '@/ui';

import type { QueuedMessage } from './send-queue';
import type { ChatTheme } from './theme';

/**
 * Messages sent while Sidekick is answering, in the order they will be answered: faded bubbles
 * with Send now (stops the answer and asks this one next), Edit and Remove.
 * [gettingReady]: sent while the app was still starting (the model loading). They say so, and
 * are sent by themselves once it is ready; there is no answer to stop, so no Send now.
 */
export function QueuedMessages({
  queue,
  theme,
  editingId,
  gettingReady = false,
  onSendNow,
  onEdit,
  onRemove,
}: {
  queue: QueuedMessage[];
  theme: ChatTheme;
  editingId: string | null;
  gettingReady?: boolean;
  onSendNow: (id: string) => void;
  onEdit: (id: string) => void;
  onRemove: (id: string) => void;
}) {
  return queue.map((m, i) => (
    <View key={m.id} style={styles.row}>
      {m.photo ? (
        <Image
          source={{ uri: `file://${m.photo.path}` }}
          style={styles.thumb}
          // Decoded at thumbnail size: a full photo kept as a bitmap is re-uploaded on redraws.
          resizeMethod="resize"
          accessibilityLabel={t('Photo')}
        />
      ) : null}
      {m.file ? (
        <AppText variant="bodySmall" style={{ color: theme.faint }} numberOfLines={1}>
          {m.file.label}
        </AppText>
      ) : null}
      {m.text ? (
        <View style={[styles.bubble, { backgroundColor: theme.userBubble }]}>
          <AppText variant="chat" style={{ color: theme.userText }}>
            {m.label ?? m.text}
          </AppText>
        </View>
      ) : null}
      <View style={styles.actions}>
        <AppText variant="bodySmall" style={{ color: theme.faint }}>
          {queuedLabel(i, editingId === m.id, gettingReady)}
        </AppText>
        {gettingReady ? null : <Action label={t('Send now')} onPress={() => onSendNow(m.id)} />}
        <Action label={t('Edit')} onPress={() => onEdit(m.id)} />
        <Action label={t('Remove')} onPress={() => onRemove(m.id)} />
      </View>
    </View>
  ));
}

/** What a waiting message says about itself. */
export const queuedLabel = (index: number, editing: boolean, gettingReady: boolean) =>
  editing
    ? t('Editing')
    : gettingReady
      ? t('Getting ready, sends by itself')
      : index === 0
        ? t('Next')
        : t('Queued');

function Action({ label, onPress }: { label: string; onPress: () => void }) {
  return (
    <Tappable
      target
      feedback="dim"
      onPress={onPress}
      accessibilityRole="button"
      style={styles.action}
    >
      <AppText variant="bodySmall" tone="primary">
        {label}
      </AppText>
    </Tappable>
  );
}

const styles = StyleSheet.create({
  row: { alignItems: 'flex-end', gap: space.xs },
  bubble: {
    maxWidth: '85%',
    borderRadius: radius.xl,
    paddingHorizontal: space.lg,
    paddingVertical: space.sm,
    opacity: 0.6,
  },
  thumb: { width: 96, height: 96, borderRadius: radius.md, opacity: 0.6 },
  // Wraps at a large font instead of running off the screen; each action keeps a 48 dp target.
  actions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'flex-end',
    columnGap: space.sm,
  },
  action: { paddingHorizontal: space.xs },
});
