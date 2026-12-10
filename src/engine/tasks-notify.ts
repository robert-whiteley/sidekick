/**
 * A notification when a task ends or needs the user, only while the app is not in front (the chat
 * has it otherwise; no toast on top). On by default (Settings, "Notify me about tasks"); a task
 * the person asked to be told about ("tell me when the valve email is done") notifies whatever
 * the setting says. The words are the task's name and "Done" / "Needs you": nothing of what it
 * found. Made on the phone by the system; nothing is sent anywhere.
 */
import { t } from '@/i18n';
import { taskName, type Task } from './tasks-logic';

let appFront: () => boolean = () => true;
let setting: () => boolean = () => true;
let send: (title: string, body: string) => Promise<void> = async () => {};

/** Tests, and the app at start (assistant.ts wires the real ones). */
export function setNotifyDeps(d: {
  front?: () => boolean;
  on?: () => boolean;
  send?: (title: string, body: string) => Promise<void>;
}) {
  if (d.front) appFront = d.front;
  if (d.on) setting = d.on;
  if (d.send) send = d.send;
}

export async function notifyTask(task: Task, kind: 'needs' | 'result', failed: boolean) {
  if (appFront()) return;
  if (!task.notify && !setting()) return;
  const body = failed ? t('Could not finish') : kind === 'needs' ? t('Needs you') : t('Done');
  try {
    await send(taskName(task.name), body);
  } catch {
    // A notification that cannot be shown is not a reason to fail the task.
  }
}
