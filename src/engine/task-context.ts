/**
 * Which task's step is running now, so a card it asks for (a permission, a Send, a delete) names
 * the task in the main chat: "Send valve serials to manager: Allow Sidekick to…". One step runs
 * at a time (the engine has one model and tasks.ts steps wait for the chat), so this is state,
 * not a parameter. Pure; tested in __tests__/tasks-test.ts.
 */
let current: { id: string; name: string } | null = null;

export function setTaskContext(c: { id: string; name: string } | null) {
  current = c;
}

export const taskContext = () => current;

/** [text] as a task's request in the chat: the task's name first. */
export function taskTagged(text: string): string {
  return current?.name ? `${current.name}: ${text}` : text;
}
