/**
 * Deep research as a background task, through a thin seam: the task system (tasks.ts, the
 * background task work) registers [setDeepHandoff] once, at the place it sets its host. Until it
 * does, deep research runs in the chat, with its progress as the status line. The task's step
 * runs the research tool again in place (inTask), so the report is made by the same code either
 * way: one task step that reports its parts (planning, searching 2/3, reading 4/9, taking notes,
 * writing) through [DeepHooks.onStep], and whose result is the report.
 *
 * Registering, in the task system's own words (a few lines beside setTaskHost in assistant.ts):
 *   const deepTasks = new Set<string>();
 *   setDeepHandoff({
 *     inTask: () => taskContext() !== null,
 *     mine: () => { const c = taskContext(); return !!c && deepTasks.has(c.id); },
 *     start: async ({ question, topic, offTheRecord }) => {
 *       const task = await startTask({
 *         request: question,
 *         plan: [{ tool: 'research', do: topic }],
 *         single: true,
 *         offRecord: offTheRecord,
 *       });
 *       deepTasks.add(task.id);
 *       return { id: task.id, name: task.name, estimateMs: DEEP_ESTIMATE_MS };
 *     },
 *   });
 * and the step's progress (planning, searching 2/3, reading 4/9, taking notes, writing the report)
 * to the task's checklist: setDeepStepSink((label, at, of) => ...). The task's result is the
 * report text the step returns; the note it was saved as is linked from it.
 */
export type DeepHandoff = {
  /** The research tool is being run by a task's step now: run in place. */
  inTask: () => boolean;
  /** That step belongs to a task this seam started: it is a deep research, whatever the model set. */
  mine?: () => boolean;
  /** Hands the request to a task (queued); its name and a time estimate, or null for not now. */
  start: (o: {
    question: string;
    topic: string;
    news: boolean;
    offTheRecord: boolean;
  }) => Promise<{ id: string; name: string; estimateMs: number } | null>;
};

let handoff: DeepHandoff | null = null;
export const setDeepHandoff = (h: DeepHandoff | null) => {
  handoff = h;
};
export const deepHandoff = () => handoff;

/** The step reports of a running deep research, for the task's checklist (set by whoever runs it). */
let stepSink: ((label: string, at?: number, of?: number) => void) | null = null;
export const setDeepStepSink = (f: typeof stepSink) => {
  stepSink = f;
};
export const deepStep = (label: string, at?: number, of?: number) => stepSink?.(label, at, of);
