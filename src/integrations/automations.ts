/**
 * Runs one of the user's own automations by name (the run_automation tool): an Apple Shortcut on
 * iPhone, a Tasker task on Android. Sidekick drives those apps; it does not rebuild them. The
 * links, names and replies are in automations-logic.ts.
 */
import { Linking, PermissionsAndroid, Platform } from 'react-native';

import { pickFromList, type Ask } from '@/engine/data-answer';

import {
  exactTask,
  noTaskReply,
  shortcutReply,
  shortcutUrl,
  taskerReply,
  type TaskerStatus,
} from './automations-logic';
import { integrationsNative } from './native';
import { whileAsking } from '@/engine/permission-guard';
import { isOn } from './prefs';
import type { PlannedAction } from './types';

const TASKER_PERMISSION = 'net.dinglisch.android.tasker.PERMISSION_RUN_TASKS';

/** A reply; `done` is added by a path that acted (activity-logic.ts). */
type Reply = Extract<PlannedAction, { kind: 'reply' }>;
const reply = (text: string): Reply => ({ kind: 'reply', text });

/** Tasker's named tasks, or null when Tasker doesn't give its list. */
function taskerTasks(): string[] | null {
  try {
    const raw = integrationsNative()?.taskerTasks?.();
    return raw ? (JSON.parse(raw) as string[]) : null;
  } catch {
    return null;
  }
}

async function runTasker(name: string, input: string, question: string, ask: Ask) {
  const n = integrationsNative();
  if (!n?.taskerRun) return reply("Running Tasker tasks isn't possible on this phone yet.");
  // The name as said against Tasker's own list: the same name in other capitals is that task;
  // anything else the model matches to the real names, or says there is none.
  const tasks = taskerTasks();
  let task = name;
  if (tasks) {
    const exact = exactTask(name, tasks);
    if (exact) task = exact;
    else if (tasks.length) {
      const picked = await pickFromList(ask, question, "The user's Tasker tasks", tasks);
      if (picked?.length !== 1) return reply(noTaskReply(name, tasks));
      task = tasks[picked[0]];
    }
  }
  let status = n.taskerRun(task, input) as TaskerStatus;
  if (status === 'no_permission') {
    // Tasker's own permission, asked in place the first time; then the task runs.
    const tasker = TASKER_PERMISSION as Parameters<typeof PermissionsAndroid.request>[0];
    const r = (await PermissionsAndroid.check(tasker).catch(() => false))
      ? PermissionsAndroid.RESULTS.GRANTED
      : await whileAsking(() => PermissionsAndroid.request(tasker)).catch(() => null);
    if (r === PermissionsAndroid.RESULTS.GRANTED) status = n.taskerRun(task, input) as TaskerStatus;
  }
  return { ...reply(taskerReply(task, status)), done: status === 'ok' };
}

/** "Run my Bedtime shortcut": [name] as said, [input] any text to hand it. */
export async function runAutomation(
  name: string,
  input: string,
  question: string,
  ask: Ask,
): Promise<PlannedAction> {
  if (!isOn('automations', 'run'))
    return reply('Running your automations is off in Settings → Connections → Your automations.');
  if (!name.trim()) return reply('Which one should I run? Say its name.');
  if (Platform.OS === 'ios') {
    const opened = await Linking.openURL(shortcutUrl(name, input)).then(
      () => true,
      () => false,
    );
    return { ...reply(shortcutReply(name.trim(), opened)), done: opened };
  }
  if (Platform.OS === 'android') return runTasker(name.trim(), input.trim(), question, ask);
  return reply("Running automations isn't possible on this device.");
}
