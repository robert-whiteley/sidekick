/**
 * Switching Online to Offline while something online is still running would cut it off without
 * a word. This asks first, and on "Go offline" stops what needed the internet. Nothing running:
 * it just switches (no question for a harmless tap). Used by the header's Online pill and by the
 * Settings switch, so both ask the same thing.
 */
import { showDialog } from '@/ui';
import { t } from '@/i18n';
import { onlineWorkRunning, stopOnlineWork } from '@/engine/online-work';
import { getSettings, updateSettings } from '@/engine/settings';
import { stopTask, tasks } from '@/engine/tasks';
import { isActive, type Task } from '@/engine/tasks-logic';

/** Tools whose step needs the internet. */
const ONLINE_TOOLS = new Set(['research', 'weather', 'navigate', 'ride']);

/** Running or queued tasks with a step that needs the internet. */
export const onlineTasks = (list: Task[]): Task[] =>
  list.filter((x) => isActive(x.state) && x.plan.some((s) => ONLINE_TOOLS.has(s.tool)));

/** Whether something online is running now (an online task, research, a download). */
export function onlineRunning(list: Task[] = tasks()): boolean {
  const w = onlineWorkRunning();
  return w.research || w.download || onlineTasks(list).length > 0;
}

/** What "Go offline" stops. */
function stopOnline() {
  stopOnlineWork();
  for (const x of onlineTasks(tasks())) stopTask(x.id);
}

/**
 * Sets Online lookup. Going offline with online work running asks "Online tasks are still
 * running. Go offline and stop them?" (Cancel / Go offline); [onDone] runs once it is decided.
 */
export function setOnlineLookup(on: boolean, ask: typeof showDialog = showDialog) {
  if (on || !getSettings().webLookup || !onlineRunning())
    return void updateSettings({ webLookup: on });
  ask(t('Online tasks are still running. Go offline and stop them?'), undefined, [
    { text: t('Cancel'), style: 'cancel' },
    {
      text: t('Go offline'),
      style: 'destructive',
      onPress: () => {
        stopOnline();
        updateSettings({ webLookup: false });
      },
    },
  ]);
}
