/**
 * Tells the chat when a tool that does something (not a plain read) has started for the question
 * being asked. The chat keeps that question for the next open until its answer begins; once an
 * action has started, asking it again could repeat it (a message sent twice, a second event or
 * alarm), so it is not asked again (AskScreen, send-queue.ts interrupted).
 */
import { riskOf, type ToolRisk } from './approval-logic';

type Listener = () => void;
const listeners = new Set<Listener>();

export const onActionStarted = (l: Listener) => {
  listeners.add(l);
  return () => void listeners.delete(l);
};

/** Whether a tool call does something beyond reading (fails closed: an unknown tool does). */
export const isAction = (tool: string, args: Record<string, unknown>, declared?: ToolRisk) =>
  riskOf(tool, args, declared).risk !== 'read';

/** A tool is about to run: tell the listeners when it is an action. */
export function noteToolStarting(tool: string, args: Record<string, unknown>, declared?: ToolRisk) {
  if (isAction(tool, args, declared)) listeners.forEach((l) => l());
}
