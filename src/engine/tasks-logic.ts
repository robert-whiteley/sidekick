/**
 * Background tasks, the pure part: what a task is, how long one will take (from this phone's own
 * measured step times), what its checklist and status line say, and what a restart does to one
 * that was running. The model decides what becomes a task (the plan it writes has several steps,
 * or the tool is one that measured slow here); no word or phrase picks one. Run by tasks.ts,
 * stored by tasks-store.ts; tested in __tests__/tasks-test.ts.
 *
 * A task is the compound request of agent.ts handed to the background: the main chat stays free
 * and keeps its small context, because every step runs in its own scratch chat (agent-run.ts).
 */
import { t } from '@/i18n';
import type { Item, PlanStep } from './agent-logic';

export type TaskState =
  /** Waiting its turn behind other tasks. */
  | 'queued'
  | 'running'
  /** Finished its steps and something needs the user's tap (a Send card, a permission). */
  | 'waiting'
  | 'done'
  | 'failed'
  /** The app was closed or killed while it ran; it can be resumed. */
  | 'interrupted';

export type StepMark = 'todo' | 'doing' | 'done' | 'skipped' | 'failed' | 'waiting';

export type TaskStep = {
  n: number;
  tool: string;
  state: StepMark;
  /** Items finished and items in all, for a step that runs once for each photo or file. */
  at?: number;
  of?: number;
  /** What the step says it is doing now, when it knows better than its tool's label (deep research). */
  label?: string;
  ms?: number;
};

/** What a finished step handed on: kept so a resumed task does not run it again. */
export type KeptStep = {
  n: number;
  step: PlanStep;
  state: 'done' | 'waiting' | 'skipped';
  text: string;
  items: Item[];
};

export type Task = {
  id: string;
  /**
   * Short, written by the model for this task in a pass of its own, right after the handoff. Empty
   * until it exists: the chat's element then says just "Task" (never the request's first words).
   */
  name: string;
  request: string;
  /** What came with the request, for the planner. */
  sent: 'photo' | 'file' | null;
  photo: string | null;
  guess: string[];
  offRecord: boolean;
  createdAt: number;
  startedAt?: number;
  endedAt?: number;
  state: TaskState;
  /** Estimated at the handoff from this phone's measured times, ms. */
  estimateMs: number;
  plan: PlanStep[];
  steps: TaskStep[];
  kept: KeptStep[];
  /** The words the task ended with (shown in the chat as its result). */
  result?: string;
  error?: string;
  /** What is waiting for the user, in words ("Send the email to Dave"). */
  needs?: string;
  /** A step stopped at a card that is no draft (a permission): run the task again after the tap. */
  blocked?: boolean;
  /** One tool, no planner passes after it (a single step that measured slow). */
  single?: boolean;
  /** A notification when it ends or needs the user, whatever the setting (the model set it). */
  notify?: boolean;
  /** Sources of a report result (a lookup or research): title and link, shown under the answer. */
  sources?: { title: string; url: string }[];
  /** The result was put in the main chat. */
  posted?: boolean;
  /** Seen in the Tasks list since it ended. */
  seen?: boolean;
};

// ---------- timings ----------

/** Step kind -> the last few measured times in ms (a rolling window, newest last). */
export type Timings = Record<string, number[]>;

export const TIMING_WINDOW = 9;
/** The planner's pass between steps is timed as its own kind. */
export const PLAN_KIND = '_plan';
/** How many steps a task has, measured: the median of the last few. */
export const STEPS_KIND = '_steps';

/** What a step takes before this phone has measured one (Pixel 5, docs/BENCH.md "Compound tasks"). */
export const DEFAULT_STEP_MS = 14_000;
export const DEFAULT_PLAN_MS = 7_000;
export const DEFAULT_STEPS = 3;
/** A request whose estimate is over this goes to the background. */
export const HANDOFF_MS = 10_000;
/** Phone actions that only start something on the phone (an intent, a setting, a draft). */
const QUICK_ACTIONS = new Set([
  'alarm',
  'timer',
  'reminder',
  'phone_setting',
  'open_app',
  'call',
  'message',
  'email',
  'draft',
  'navigate',
  'play',
  'media',
  'todo_list',
  'note',
  'remember',
  'add_contact',
  'change_contact',
  'find_phone',
]);
/** A kind needs this many samples before it counts as measured. */
export const MIN_SAMPLES = 3;
/** Photos or files an each-step is expected to go through, before one is known. */
const EACH_GUESS = 3;

export function addTiming(t: Timings, kind: string, ms: number): Timings {
  if (!Number.isFinite(ms) || ms < 0) return t;
  const w = [...(t[kind] ?? []), Math.round(ms)].slice(-TIMING_WINDOW);
  return { ...t, [kind]: w };
}

export function median(xs: number[]): number | null {
  if (!xs.length) return null;
  const s = [...xs].sort((a, b) => a - b);
  const m = s.length >> 1;
  return s.length % 2 ? s[m] : Math.round((s[m - 1] + s[m]) / 2);
}

/** The measured median of a kind, or null until it has [MIN_SAMPLES]. */
export const measured = (t: Timings, kind: string): number | null =>
  (t[kind]?.length ?? 0) >= MIN_SAMPLES ? median(t[kind]) : null;

/** The mean of the kinds measured so far: the guess for a kind not seen yet. */
function anyStep(t: Timings): number {
  const ms = Object.keys(t)
    .filter((k) => !k.startsWith('_'))
    .map((k) => measured(t, k))
    .filter((x): x is number => x !== null);
  return ms.length ? Math.round(ms.reduce((a, b) => a + b, 0) / ms.length) : DEFAULT_STEP_MS;
}

/**
 * How long the task will take: the steps already planned, each at its tool's measured median
 * (an each-step for a few items), and for the steps the model has not written yet, the typical
 * number of steps a task has had on this phone, each at the average step plus a planner pass.
 */
export function estimateMs(plan: PlanStep[], t: Timings): number {
  const plannerMs = measured(t, PLAN_KIND) ?? DEFAULT_PLAN_MS;
  const typical = Math.round(measured(t, STEPS_KIND) ?? DEFAULT_STEPS);
  let total = 0;
  for (const s of plan) {
    const one = measured(t, s.tool) ?? anyStep(t);
    total += (s.each !== undefined ? one * EACH_GUESS : one) + plannerMs;
  }
  for (let i = plan.length; i < typical; i++) total += anyStep(t) + plannerMs;
  return total;
}

/**
 * Whether a request is handed to the background. [compound]: the model began a plan (said the
 * request is a first step of several, agent.ts): that is more than one model call and one tool.
 * A single tool is, only once this phone has
 * measured it to take longer than [HANDOFF_MS] (the model made that choice by picking the tool;
 * the phone knows what it costs). Quick single actions stay in the chat: the handoff would cost
 * more than it saves.
 */
export function handOff(compound: boolean, tool: string | null, t: Timings): boolean {
  // A question about the app or the chat itself (help) is answered in the chat, never a task.
  if (tool === 'help') return false;
  if (compound) return true;
  if (!tool) return false;
  // Quick phone actions end when the other app is in front: that wait is not work to hand over,
  // and on a slow phone it measured over the line, so every later alarm became a 65 s task with
  // its own approval card (emulator h2h D09, "make it 7:30").
  if (QUICK_ACTIONS.has(tool)) return false;
  const ms = measured(t, tool);
  return ms !== null && ms > HANDOFF_MS;
}

/** "40 s", "2 min": about, rounded to what a person reads off. */
export function aboutTime(ms: number): string {
  const s = Math.max(5, Math.round(ms / 1000 / 5) * 5);
  if (s < 90) return t('{n} s', { n: String(s) });
  return t('{n} min', { n: String(Math.round(s / 60)) });
}

// ---------- what it says ----------

/**
 * The handoff line in the chat. The task's name is in the element beside it (it appears there
 * once it is written), so the line only says how long: no name is repeated in two places.
 */
export const handoffLine = (_name: string, estimateMs: number) =>
  t('Handing this to a task, about {time}.', { time: aboutTime(estimateMs) });

/** The estimate, as the small muted text in the Tasks list. */
export const estimateHint = (estimateMs: number) =>
  t('About {time}', { time: aboutTime(estimateMs) });

/** "Task" before the task has a name, "Task: Christmas markets" after (the chat's element). */
export const taskTitle = (name: string) =>
  name.trim() ? t('Task: {name}', { name: name.trim() }) : t('Task');

/** The name alone, for lists and notifications: "Task" until there is one. */
export const taskName = (name: string) => name.trim() || t('Task');

/** The words for a step, by the tool's job (the tool itself is the plan's, never the person's words). */
export function stepLabel(tool: string): string {
  switch (tool) {
    case 'find_on_phone':
    case 'last_photo':
      return t('Finding it on your phone');
    case 'ask':
      return t('Reading');
    case 'message':
    case 'email':
    case 'save_as':
    case 'note':
      return t('Writing');
    case 'memory_search':
    case 'recap':
    case 'texts':
    case 'calendar':
    case 'contact_number':
    case 'clipboard':
    case 'research':
    case 'app_search':
      return t('Looking it up');
    case 'calculate':
    case 'convert':
    case 'run_js':
    case 'date':
    case 'weather':
      return t('Working it out');
    case 'reminder':
    case 'event':
    case 'alarm':
    case 'file_action':
      return t('Setting it up');
    default:
      return t('Working on it');
  }
}

/** "Reading (3/17)": the label, with the quantity where the step goes through several. */
export function stepText(s: TaskStep): string {
  const label = s.label ?? stepLabel(s.tool);
  return s.of && s.of > 1 ? `${label} (${s.at ?? 0}/${s.of})` : label;
}

export const seconds = (ms: number) => Math.max(0, Math.round(ms / 1000));

/** The one status sentence of the Tasks list: "Finding it on your phone – 23 s". */
export function statusLine(task: Task, now: number): string {
  const since = (from?: number) => t('{n} s', { n: String(seconds(now - (from ?? now))) });
  switch (task.state) {
    case 'queued':
      return t('Waiting for its turn');
    case 'running': {
      const cur =
        task.steps.find((s) => s.state === 'doing') ?? task.steps.find((s) => s.state === 'todo');
      return `${cur ? stepText(cur) : t('Working on it')} – ${since(task.startedAt)}`;
    }
    case 'waiting':
      return task.needs ?? t('Needs you');
    case 'done':
      return t('Done in {time}', {
        time: aboutTime((task.endedAt ?? now) - (task.startedAt ?? now)),
      });
    case 'interrupted':
      return t('Stopped when the app closed');
    default:
      return task.error ?? t('Could not finish');
  }
}

/** What the chat's one task element shows: its state, and how far a running task has got. */
export type ChipView = {
  state: 'running' | 'needs' | 'done' | 'failed';
  /** Steps finished of steps planned ("2/3"), for a running task; empty otherwise. */
  progress: string;
};

export function chipView(task: Task): ChipView {
  const total = Math.max(task.plan.length, task.steps.length, 1);
  const done = task.steps.filter((x) => x.state === 'done' || x.state === 'skipped').length;
  switch (task.state) {
    case 'queued':
    case 'running':
      return { state: 'running', progress: done > 0 ? `${Math.min(done, total)}/${total}` : '' };
    case 'waiting':
      return { state: 'needs', progress: '' };
    case 'done':
      return { state: 'done', progress: '' };
    default:
      return { state: 'failed', progress: '' };
  }
}

/** Which of the list's four groups a task is in. */
export type Group = 'running' | 'waiting' | 'done' | 'failed';
export function groupOf(s: TaskState): Group {
  if (s === 'running' || s === 'queued') return 'running';
  if (s === 'waiting') return 'waiting';
  if (s === 'done') return 'done';
  return 'failed';
}

export const isActive = (s: TaskState) => s === 'queued' || s === 'running';

// ---------- the model's name for it ----------

export const NAME_SYSTEM =
  'Name a task with a noun phrase of 2 to 6 words, not a command (Best-selling guitars, last decade), in the language of the request, with no quotes or full stop. ' +
  'Reply with the name. Add a second line, NOTIFY, only if the request asks to be told or ' +
  'notified when it is done.';

/** The model asked for a notification for this task (a second line, NOTIFY). */
export const wantsNotify = (reply: string) =>
  reply
    .split('\n')
    .slice(1)
    .some((l) => /^\W*notify\b/i.test(l));

export const namePrompt = (request: string) => `Request: ${request.slice(0, 300)}\nName:`;

/**
 * The model's name, tidied. A reply of no use gives '' (the task stays "Task"): the request's
 * own words, cut short, make a poor title and are never used as one.
 */
export function cleanName(reply: string): string {
  const one = reply
    .split('\n')[0]
    .replace(/^\W*(name|task)\s*:\s*/i, '')
    .replace(/["“”`*]/g, '')
    .replace(/[.。]+$/, '')
    .trim();
  if (one.length < 3 || one.length > 48) return '';
  return one.charAt(0).toUpperCase() + one.slice(1);
}

// ---------- steps ----------

export function stepsFor(plan: PlanStep[], from: TaskStep[] = []): TaskStep[] {
  return plan.map((s, i) => from[i] ?? { n: i + 1, tool: s.tool, state: 'todo' as const });
}

/** A task found in storage after a start: what was running was cut off. */
export function afterRestart(t: Task): Task {
  // Its drafts do not survive a restart (the chat keeps them as they were): nothing waits on it.
  if (t.state === 'waiting') return { ...t, state: 'done', needs: undefined };
  if (t.state !== 'running' && t.state !== 'queued') return t;
  return {
    ...t,
    state: 'interrupted',
    steps: t.steps.map((s) => (s.state === 'doing' ? { ...s, state: 'todo' as const } : s)),
  };
}

/** The result text a task ends with: the steps' own words, in order. */
export function resultText(parts: string[], stopLine: string): string {
  return [...parts.map((p) => p.trim()), stopLine].filter(Boolean).join('\n');
}

/** Oldest first out when more than [max] tasks are kept; unfinished ones are never dropped. */
export function trimTasks(list: Task[], max = 40): Task[] {
  if (list.length <= max) return list;
  const drop = new Set(
    list
      .filter((x) => !isActive(x.state) && x.state !== 'waiting')
      .sort((a, b) => (a.endedAt ?? a.createdAt) - (b.endedAt ?? b.createdAt))
      .slice(0, list.length - max)
      .map((x) => x.id),
  );
  return list.filter((x) => !drop.has(x.id));
}

/**
 * How far along the tasks that are running or waiting are, 0 to 1, for the ring on the Tasks
 * button: steps done over the steps planned (at least the typical number a task has), summed.
 */
export function tasksProgress(list: Task[], typical = DEFAULT_STEPS): number {
  let done = 0;
  let all = 0;
  for (const x of list) {
    if (!isActive(x.state) && x.state !== 'waiting') continue;
    all += Math.max(x.plan.length, typical);
    done += x.steps.filter(
      (s) => s.state === 'done' || s.state === 'skipped' || s.state === 'waiting',
    ).length;
  }
  return all ? Math.min(1, done / all) : 0;
}

/** How many tasks are running, queued or waiting (the badge on the Tasks button). */
export const openCount = (list: Task[]) =>
  list.filter((x) => isActive(x.state) || x.state === 'waiting').length;

/** What the main chat shows for a task that ended or needs the user. */
export type Ending = {
  /** The compact line's words after the name: "draft ready", what the last action said. */
  line: string;
  /** The answer or report to show under it; empty when the line says it all. */
  content: string;
};

/**
 * Words for the chat's element. A task whose last step was an action (a message drafted, an
 * alarm set) has nothing to add to what that step said: its first line is the line. One whose
 * last step gave words (an answer, a report) shows them under the element. [isAction] says
 * which tools act (the tool catalog's kind).
 */
export function endingOf(
  last: { tool: string; text: string } | null,
  isAction: (tool: string) => boolean,
  draftWaiting: boolean,
): Ending {
  if (draftWaiting) return { line: t('Draft ready'), content: '' };
  if (!last || !last.text.trim()) return { line: t('Done'), content: '' };
  if (isAction(last.tool))
    return { line: last.text.trim().split('\n')[0].slice(0, 90), content: '' };
  return { line: t('Done'), content: last.text.trim() };
}
