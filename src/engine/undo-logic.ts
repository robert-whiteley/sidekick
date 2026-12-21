/**
 * What can be undone, and what the chat is told about actions. Pure.
 *
 * Every action the phone carried out is kept in the chat's recent list under the tool's own name
 * (assistant.ts noteAction), with the way back when the tool has one: "timer, just now: ... (undo:
 * timer cancel)". So "cancel that" or "never mind" is read by the sorter against a list that says
 * what was done and how it is undone, and the tool does it (a card where the tool asks first).
 * When a request ran no tool, the reply is the model's words only; if something was done lately it
 * is told so ([noActionNote]), because a reply that sounds like an action ("The timer has been
 * cancelled") is then the only way left for it to claim one. The state decides, never the request's
 * words.
 */

/** The tool's own call that reverses its latest instance, for the tools that have one. */
export const UNDO: Record<string, { tool: string; args: Record<string, string>; says: string }> = {
  timer: { tool: 'timer', args: { do: 'cancel' }, says: 'timer cancel' },
  alarm: { tool: 'alarm', args: { do: 'cancel' }, says: 'alarm cancel' },
  routine: { tool: 'routine', args: { do: 'delete' }, says: 'routine delete' },
  reminder: { tool: 'todo_list', args: { do: 'delete' }, says: 'todo_list delete' },
  event: { tool: 'delete_event', args: {}, says: 'delete_event' },
};

/** The way back for a tool, if it has one. */
export const undoFor = (tool: string) => UNDO[tool] ?? null;

/** The recent list's gist for an action: what was asked and said, and the way back. */
export function actionGist(tool: string, gist: string): string {
  const u = undoFor(tool);
  return u ? `${gist} (undo: ${u.says})` : gist;
}

/** A tool name that is a phone action (it did something), as the recent list keeps it. */
export const isAction = (kind: string): boolean => kind in UNDO || ACTIONS.has(kind);
const ACTIONS = new Set([
  'message',
  'email',
  'call',
  'note',
  'remember',
  'edit_photo',
  'phone_setting',
  'smart_home',
]);

/** How long an action stays "lately" for [noActionNote]. */
export const ACTION_LATELY_MS = 10 * 60_000;

/**
 * Said with a model-written answer when an action was carried out lately in this chat: this
 * request ran none. Empty when no action is in the list, so ordinary answers cost nothing.
 */
export function noActionNote(
  list: { kind: string; at: number }[],
  now: number,
  ranTool: boolean,
  /**
   * A tool that acts was picked for this request and did not run (its argument pass declined it,
   * or it could not act): the request asked for an action, so the answer is the one place left to
   * claim it: a call back whose pick did not run was answered with a promise to make the call, and
   * none was made (expect bench, 20 Dec). Said then whatever the list holds.
   */
  pickedAction = false,
): string {
  if (ranTool) return '';
  const lately =
    pickedAction || list.some((x) => isAction(x.kind) && now - x.at <= ACTION_LATELY_MS);
  return lately
    ? 'No action on the phone was carried out for this request: a tool does that, never this answer. Do not say anything was done, set, sent or cancelled.\n'
    : '';
}

/**
 * Said with the rows a tool only read (assistant.ts, an answer drawn from `data`): reading changed
 * nothing, so the answer never says it deleted, sent, set or changed anything. A request to do that
 * which landed on a read-only tool is answered with what was read and a plain "I only looked".
 */
export const READ_ONLY_NOTE =
  'The rows above were only read. Nothing was deleted, changed, sent or set, so never say it was; if the request asked for that, say in one sentence that you only looked, and answer from the rows.\n';
