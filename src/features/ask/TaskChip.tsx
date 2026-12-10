import { router } from 'expo-router';
import { ActivityIndicator, StyleSheet } from 'react-native';

import { t } from '@/i18n';
import { chipView } from '@/engine/tasks-logic';
import { taskTitle } from '@/engine/tasks-logic';
import { useTasks } from '@/features/tasks/useTasks';
import { AppText, radius, space, Tappable } from '@/ui';

import { Icon } from './Icon';
import type { ChatTheme } from './theme';

/**
 * The one element a handed-off task has in the chat, placed with the handoff words and changing
 * with the task: running (spinner, "Task: name", steps done) then done (tick, "Task: name"), or
 * "needs you" / "couldn't finish". "Task" alone until its name is written. Tap it to open the
 * task. It replaces the "See the task" button and the separate done chip.
 */
export function TaskChip({ taskId, theme }: { taskId: string; theme: ChatTheme }) {
  const task = useTasks(false).list.find((x) => x.id === taskId);
  if (!task) return null;
  const v = chipView(task);
  const title = taskTitle(task.name);
  const label =
    v.state === 'running'
      ? `${title}${v.progress ? `  ${v.progress}` : ''}`
      : v.state === 'needs'
        ? `${title} · ${t('Needs you')}`
        : v.state === 'failed'
          ? `${title} · ${t('Could not finish')}`
          : title;
  return (
    <Tappable
      feedback="dim"
      onPress={() => router.push('/tasks')}
      style={[styles.chip, { borderColor: theme.border }]}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityHint={t('Opens the task')}
    >
      {v.state === 'running' ? (
        <ActivityIndicator size="small" color={theme.icon} />
      ) : (
        <Icon
          name={v.state === 'done' ? 'check' : v.state === 'failed' ? 'warning' : 'info'}
          size={16}
          color={v.state === 'failed' ? theme.danger : theme.icon}
        />
      )}
      <AppText variant="label" style={[styles.text, { color: theme.text }]} numberOfLines={1}>
        {label}
      </AppText>
    </Tappable>
  );
}

const styles = StyleSheet.create({
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    borderWidth: 1,
    borderRadius: radius.full,
    paddingHorizontal: space.md,
    paddingVertical: space.xs,
    alignSelf: 'flex-start',
    maxWidth: '100%',
  },
  text: { flexShrink: 1 },
});
