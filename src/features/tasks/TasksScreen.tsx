import { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';

import { t } from '@/i18n';
import { markSeen, resumeTask, stopTask } from '@/engine/tasks';
import {
  groupOf,
  isActive,
  estimateHint,
  statusLine,
  stepText,
  taskName,
  type Group,
  type Task,
  type TaskStep,
} from '@/engine/tasks-logic';
import { Page } from '@/features/settings/Page';
import { AppText, Button, ButtonRow, Card, Icon, Section, space, useColors } from '@/ui';
import { useTasks } from './useTasks';

/**
 * Oldest at the top, newest at the bottom, like the chat; it opens at the bottom. What is still
 * running is a small group pinned last, nearest the end of the page where the eye is.
 */
export const GROUPS: Group[] = ['done', 'failed', 'waiting', 'running'];

/** One step of the checklist: ticked when done, greyed when it has not begun or was skipped. */
function StepRow({ step }: { step: TaskStep }) {
  const c = useColors();
  const done = step.state === 'done';
  const dim = step.state === 'todo' || step.state === 'skipped';
  return (
    <View style={styles.step}>
      <View style={styles.tick}>
        {done ? <Icon name="check" size={18} color={c.primary} /> : null}
        {step.state === 'doing' ? <Icon name="clock" size={18} color={c.primary} /> : null}
        {step.state === 'waiting' ? <Icon name="info" size={18} color={c.primary} /> : null}
        {step.state === 'failed' ? <Icon name="warning" size={18} color={c.danger} /> : null}
      </View>
      <AppText
        variant="bodySmall"
        tone={dim ? 'faint' : 'default'}
        style={step.state === 'skipped' ? styles.skipped : undefined}
      >
        {stepText(step)}
      </AppText>
    </View>
  );
}

function TaskCard({ task, now }: { task: Task; now: number }) {
  const active = isActive(task.state);
  return (
    <Card tone={task.state === 'failed' ? 'danger' : undefined}>
      <AppText variant="bodyStrong">{taskName(task.name)}</AppText>
      <AppText variant="bodySmall" tone="muted" accessibilityLiveRegion="polite">
        {statusLine(task, now)}
      </AppText>
      {active ? (
        <AppText variant="caption" tone="muted">
          {estimateHint(task.estimateMs)}
        </AppText>
      ) : null}
      <View style={styles.steps}>
        {task.steps.map((s) => (
          <StepRow key={s.n} step={s} />
        ))}
      </View>
      <ButtonRow>
        {active ? (
          <Button title={t('Stop')} variant="outlined" onPress={() => stopTask(task.id)} />
        ) : null}
        {task.state === 'failed' || task.state === 'interrupted' || task.blocked ? (
          <Button title={t('Run again')} variant="tonal" onPress={() => resumeTask(task.id)} />
        ) : null}
      </ButtonRow>
    </Card>
  );
}

/** The tasks of a group, oldest first. */
export const inGroup = (list: Task[], g: Group) =>
  list.filter((x) => groupOf(x.state) === g).sort((a, b) => a.createdAt - b.createdAt);

/** Tasks: what was handed to the background, by state, oldest first (newest at the bottom). */
export function TasksScreen() {
  const { list, now } = useTasks();
  // Looked at: the button on the chat's bar stops showing the dot for what has ended.
  useEffect(() => {
    markSeen();
  }, [list.length]);
  const by = (g: Group) => inGroup(list, g);
  return (
    <Page title="Tasks" bar={false} startAtEnd>
      {list.length === 0 ? (
        <AppText tone="muted">
          {t('Nothing running. Ask for something with several steps and it runs here.')}
        </AppText>
      ) : null}
      {GROUPS.map((g) =>
        by(g).length ? (
          <GroupSection key={g} group={g}>
            {by(g).map((x) => (
              <TaskCard key={x.id} task={x} now={now} />
            ))}
          </GroupSection>
        ) : null,
      )}
    </Page>
  );
}

function GroupSection({ group, children }: { group: Group; children: React.ReactNode }) {
  switch (group) {
    case 'running':
      return <Section title="Running">{children}</Section>;
    case 'waiting':
      return <Section title="Needs you">{children}</Section>;
    case 'done':
      return <Section title="Done">{children}</Section>;
    default:
      return <Section title="Failed">{children}</Section>;
  }
}

const styles = StyleSheet.create({
  steps: { marginTop: space.sm, gap: space.xs },
  step: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  tick: { width: 20, alignItems: 'center' },
  skipped: { textDecorationLine: 'line-through' },
});
