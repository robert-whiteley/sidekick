/**
 * The user's own automations, run by name: an Apple Shortcut on iPhone, a Tasker task on Android
 * (automations.ts). The pure part: the link Apple documents for running a shortcut, the name
 * matched against Tasker's own task list, and what to say for each outcome.
 *
 * iPhone: `shortcuts://run-shortcut?name=…&input=text&text=…` (Apple's Shortcuts User Guide,
 * "Run a shortcut from a URL"). Apps can't read the list of shortcuts, so the name goes as said
 * and the Shortcuts app itself says when there is none by that name. The x-callback form
 * (x-success / x-error back into Sidekick) is not used: on iOS 26.5 a developer report says
 * Shortcuts calls x-error with errorCode=4 even when the shortcut ran, so a callback would
 * report failures that did not happen. Without it the user comes back to Sidekick themselves.
 *
 * Android: Tasker's documented intent for other apps (TaskerIntent: action
 * net.dinglisch.android.tasker.ACTION_TASK, extras task_name / version_number / params; needs
 * Tasker's own permission and "Allow External Access" in Tasker → Preferences → Misc). Samsung's
 * Modes and Routines has no public way for another app to start a routine, so it is not offered.
 *
 * Tested in __tests__/automations-test.ts.
 */

const enc = encodeURIComponent;

/** Apple's link that runs the shortcut called [name], with [input] as its text input if given. */
export function shortcutUrl(name: string, input = ''): string {
  const text = input.trim();
  return `shortcuts://run-shortcut?name=${enc(name.trim())}${text ? `&input=text&text=${enc(text)}` : ''}`;
}

/** What the Tasker bridge reports (IntegrationsModule.kt taskerRun). */
export type TaskerStatus =
  'ok' | 'not_installed' | 'disabled' | 'no_external' | 'no_permission' | 'failed';

const fold = (s: string) => s.trim().replace(/\s+/g, ' ').toLowerCase();

/**
 * The task of Tasker's list that is the name as said, ignoring capitals and extra spaces (Tasker
 * itself needs the exact name). Null when there is no such task.
 */
export function exactTask(said: string, tasks: string[]): string | null {
  const want = fold(said);
  return tasks.find((t) => fold(t) === want) ?? null;
}

export function shortcutReply(name: string, opened: boolean): string {
  return opened
    ? `Running your "${name}" shortcut in the Shortcuts app. If no shortcut has exactly that name, Shortcuts says so.`
    : 'I couldn’t open the Shortcuts app. It may have been removed from this iPhone: it is free in the App Store.';
}

export function taskerReply(name: string, status: TaskerStatus): string {
  switch (status) {
    case 'ok':
      return `Asked Tasker to run "${name}".`;
    case 'not_installed':
      return 'Tasker isn’t installed on this phone, so there are no tasks to run.';
    case 'disabled':
      return 'Tasker is switched off. Turn it on in Tasker, then ask again.';
    case 'no_external':
      return 'Tasker doesn’t let other apps run tasks yet. In Tasker, open Preferences → Misc and turn on Allow External Access, then ask again.';
    case 'no_permission':
      return 'Sidekick isn’t allowed to run Tasker tasks. Allow "Run Tasker tasks" for Sidekick in the phone’s app permissions, then ask again.';
    case 'failed':
      return `Tasker didn’t take the request to run "${name}".`;
  }
}

/** No task by that name: said with the tasks there are (a few), so the user can pick. */
export function noTaskReply(name: string, tasks: string[]): string {
  if (!tasks.length) return 'Tasker has no named tasks yet.';
  const shown = tasks.slice(0, 8).map((t) => `"${t}"`);
  const more = tasks.length - shown.length;
  return `Tasker has no task called "${name}". It has ${shown.join(', ')}${more > 0 ? ` and ${more} more` : ''}.`;
}
