import { router } from 'expo-router';
import { StyleSheet } from 'react-native';

import { Icon } from './Icon';
import type { ChatTheme } from './theme';
import { AppText, radius, space, Tappable } from '@/ui';

export type TaskDone = {
  id: string;
  name: string;
  line: string;
  state: 'done' | 'needs' | 'failed';
};

/**
 * A task that ended or needs the user, in the chat: the same compact element as a row of the
 * Tasks page ("✓ Send valve serials to manager — Draft ready"). Tap it to open the Tasks page.
 * It is the record in the chat: no toast goes with it.
 */
export function TaskLine({ d, theme }: { d: TaskDone; theme: ChatTheme }) {
  const icon = d.state === 'failed' ? 'warning' : d.state === 'needs' ? 'info' : 'check';
  return (
    <Tappable
      feedback="dim"
      onPress={() => router.push('/tasks')}
      style={[styles.row, { borderColor: theme.border }]}
      accessibilityRole="button"
      accessibilityLabel={`${d.name}, ${d.line}`}
    >
      <Icon name={icon} size={18} color={d.state === 'failed' ? theme.danger : theme.icon} />
      <AppText variant="bodySmall" style={[styles.text, { color: theme.text }]} numberOfLines={2}>
        <AppText variant="label" style={{ color: theme.text }}>
          {d.name}
        </AppText>
        {` — ${d.line}`}
      </AppText>
    </Tappable>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    borderWidth: 1,
    borderRadius: radius.md,
    paddingHorizontal: space.md,
    paddingVertical: space.sm,
    alignSelf: 'flex-start',
    maxWidth: '100%',
  },
  text: { flexShrink: 1 },
});
