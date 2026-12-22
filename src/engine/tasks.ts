/**
 * Background tasks: a compound request (agent.ts) handed off so the main chat stays free and
 * small. The task runs the same step loop (agent-run.ts), each step in its own scratch chat on
 * the one loaded model, one step at a time unless the phone can do more (agent-concurrency.ts
 * says; today one). The chat has priority (chat-priority.ts): a step starts only while no chat
 * answer is being written, and a chat answer waits for the step running, so a task is paused at
 * its next step boundary by the user asking something and goes on after.
 *
 * What a step does is the app's own: it goes through the normal answer path (tool gating, draft
 * cards, permission cards), so sending, emailing and deleting still wait for the user's tap; a
 * card a task needs is posted in the main chat with the task's name in front. [TaskHost.runStep]
 * is the seam a different model can run steps through later. The host (the model and the app's
 * tools) is set by assistant.ts, so this file imports nothing of them: tested with a fake host
 * in __tests__/tasks-test.ts.
 */
import { t } from '@/i18n';
import { type Done, type Item, type PlanStep, type StepResult } from './agent-logic';
import { haltedText, runPlan, type StepInput, type StepOutcome } from './agent-run';
import { setStepPreempt, setStepSlots, stepAcquire, stepEnd } from './chat-priority';
import { errorLabel } from './log';
import { setTaskContext } from './task-context';
import {
  addTiming,
  cleanName,
  endingOf,
  estimateMs,
  stepKind,
  isActive,
  measured,
  wantsNotify,
  PLAN_KIND,
  resultText,
  STEPS_KIND,
  stepsFor,
  type KeptStep,
  type Task,
  type TaskStep,
  type Timings,
} from './tasks-logic';
import { holdForTasks, releaseTasks } from './tasks-hold';
import { notifyTask } from './tasks-notify';
import { PART_TOOL, requestParts } from './agent-logic';
import { toolByName } from './tools-logic';
import { loadTasks, loadTimings, saveTasks, saveTimings } from './tasks-store';

/**
 * Runs one step (or one item of it). [model] is for a different model to run steps through later
 * (docs/BENCH.md, "Background tasks"): none today, the loaded one answers.
 */
export type RunStep = (
  step: PlanStep,
  request: string,
  input: StepInput,
  model?: string,
) => Promise<{ result: StepResult; raw?: unknown }>;

export type TaskHost = {
  runStep: RunStep;
  /** The planner's next step given what the steps so far gave (null: done). */
  next: (task: Task, done: Done[]) => Promise<PlanStep | null>;
  judge: (text: string, condition: string) => Promise<boolean>;
  /** A short name for the request. */
  name: (request: string) => Promise<string>;
  /** How many tasks may run at once, from the phone's state now. */
  width: () => number | Promise<number>;
  /** Cards asked for so far (continue-request.ts). */
  cards: () => number;
  /** Approval cards shown so far (approvals.ts): a step that waited on one is not timed. */
  approvals?: () => number;
  /** An approval card waits for the person's tap now (approvals.ts approvalWaiting). */
  waitingOnTap?: () => boolean;
  /** The draft with this id still waits for the user's tap. */
  draftOpen: (id: string) => boolean;
  /** Called when any draft changes (sent, cancelled); returns how to stop listening. */
  onDrafts?: (cb: () => void) => () => void;
  /**
   * A step ended with a result (once per step, never per attempt: a step stopped for the chat and
   * run again ends once): the app keeps it like any answer, so "that" and "how did you know"
   * after the task work.
   */
  kept?: (task: Task, o: StepOutcome<unknown>, request: string) => void;
  /** Stops the model pass running now (a chat answer is waiting for it). */
  cancel?: () => void;
  /** Which model runs steps, for the log. */
  model?: string;
  now?: () => number;
};

/** Something the main chat shows: a card that needs the user, or the result. */
export type TaskPost = {
  id: string;
  taskId: string;
  name: string;
  kind: 'needs' | 'result';
  /** The compact line after the name ("Draft ready", what the last action said, "Done"). */
  line: string;
  /** The task did not finish. */
  failed?: boolean;
  /** An answer or report to show with the line ('' when the line says it all). */
  text: string;
  /** Where a report's facts came from. */
  sources?: { title: string; url: string }[];
  /** The step's own answer (its draft or card), for the chat to draw as it would any answer. */
  answer?: unknown;
  at: number;
};

let host: TaskHost | null = null;
export function setTaskHost(h: TaskHost | null) {
  host = h;
}
export const taskHost = () => host;

const listeners = new Set<(tasks: Task[]) => void>();
const posters = new Set<(p: TaskPost) => void>();
const stops = new Set<string>();
const running = new Set<string>();
/** Open drafts of a waiting task, by task. */
const drafts = new Map<string, string[]>();
let seq = 0;
let unsubscribeDrafts: (() => void) | null = null;

const clock = () => host?.now?.() ?? Date.now();

export const tasks = (): Task[] => loadTasks();
export const taskById = (id: string) => loadTasks().find((x) => x.id === id);

export function onTasks(l: (tasks: Task[]) => void): () => void {
  listeners.add(l);
  return () => listeners.delete(l);
}

/** What the main chat shows from tasks (cards that need the user, results). */
export function onTaskPost(l: (p: TaskPost) => void): () => void {
  posters.add(l);
  return () => posters.delete(l);
}

const emit = () => {
  const all = loadTasks();
  listeners.forEach((l) => l(all));
};

function update(id: string, patch: Partial<Task> | ((x: Task) => Partial<Task>)) {
  const all = loadTasks();
  const next = all.map((x) =>
    x.id === id ? { ...x, ...(typeof patch === 'function' ? patch(x) : patch) } : x,
  );
  saveTasks(next);
  emit();
}

function post(
  task: Task,
  kind: TaskPost['kind'],
  line: string,
  text: string,
  extra: {
    answer?: unknown;
    failed?: boolean;
    sources?: TaskPost['sources'];
    /** No notification for this post (one part's result: the task's end notifies). */
    quiet?: boolean;
  } = {},
) {
  const { quiet, ...shown } = extra;
  const p: TaskPost = {
    id: `${task.id}:${kind}:${++seq}`,
    taskId: task.id,
    name: task.name,
    kind,
    line,
    text,
    ...shown,
    at: clock(),
  };
  posters.forEach((l) => l(p));
  // Away from the app: a notification, if asked for (tasks-notify.ts). Never while it is open.
  if (!quiet) void notifyTask(task, kind, !!extra.failed);
}

/** The measured times, recorded as steps end (the Pixel's own, never sent anywhere). */
function record(kind: string, ms: number) {
  saveTimings(addTiming(loadTimings(), kind, ms));
}
export const timings = (): Timings => loadTimings();

/** A step running now, for [preemptSteps]. */
type Running = { tool: string; kind: string; s0: number; aborts: number; aborted: boolean };
const active = new Set<Running>();
let preemptOn = true;
let preemptTimer: ReturnType<typeof setInterval> | null = null;
/** A step is stopped for a chat answer at most this many times, then it is let finish. */
const MAX_ABORTS = 3;
/** A step this far through its usual time is let finish: stopping it would waste more than it saves. */
const NEARLY_DONE = 0.7;
const MIN_USUAL_MS = 2000;
/** How often a running step is looked at for a card that now waits on the person (exec). */
const PARK_POLL_MS = 250;

/** Tests and the bench: the chat stops a running step (on), or waits for it to end (off). */
export function setPreempt(on: boolean) {
  preemptOn = on;
}

function mayStop(r: Running): boolean {
  // An action (a message, a call, a change) may already have started its effect: never stopped.
  if (r.tool === PART_TOOL || toolByName(r.tool)?.kind === 'action' || r.aborts >= MAX_ABORTS)
    return false;
  // A step's usual time counts only when it is a model pass long.
  const usual = measured(loadTimings(), r.kind);
  return usual === null || usual < MIN_USUAL_MS || clock() - r.s0 < usual * NEARLY_DONE;
}

/** A chat answer is waiting: stop the steps that may be stopped (they run again afterwards). */
function preemptSteps(): boolean {
  if (!preemptOn) return false;
  const stop = [...active].filter(mayStop);
  if (!stop.length) {
    console.log(
      `[task] chat first: nothing to stop (${active.size} running, ${[...active].map((r) => r.tool).join(', ') || 'none'})`,
    );
    return false;
  }
  stop.forEach((r) => (r.aborted = true));
  console.log(`[task] chat first: stopped ${stop.map((r) => r.tool).join(', ')} to run again`);
  // Asked again until the step has ended: a stop sent before the pass reached the model is lost.
  host?.cancel?.();
  if (!preemptTimer)
    preemptTimer = setInterval(() => {
      if (![...active].some((r) => r.aborted)) {
        clearInterval(preemptTimer!);
        preemptTimer = null;
      } else host?.cancel?.();
    }, 250);
  return true;
}
setStepPreempt(preemptSteps);

/**
 * A model pass the task's planner and namer share (one at a time, behind the chat). A chat answer
 * that arrives stops it and it runs again after: it only reads, so nothing is lost but the time.
 */
async function guarded<T>(fn: () => Promise<T>): Promise<T> {
  let aborts = 0;
  for (;;) {
    await stepAcquire();
    const run: Running = { tool: PLAN_KIND, kind: PLAN_KIND, s0: clock(), aborts, aborted: false };
    active.add(run);
    try {
      const r = await fn();
      if (run.aborted) {
        aborts++;
        continue;
      }
      return r;
    } catch (e) {
      if (!run.aborted) throw e;
      aborts++;
    } finally {
      active.delete(run);
      stepEnd();
    }
  }
}

const naming = new Set<Promise<void>>();

/** Writes the task's name as early as possible, without holding the task (or the handoff) up. */
function nameInBackground(id: string, request: string) {
  const p: Promise<void> = Promise.resolve(host?.name(request) ?? '')
    .catch(() => '')
    .then((said) => {
      const name = cleanName(said);
      if (!taskById(id)) return;
      update(id, (x) => ({
        ...(name && !x.name ? { name } : {}),
        ...(wantsNotify(said) ? { notify: true } : {}),
      }));
    })
    .finally(() => void naming.delete(p));
  naming.add(p);
}

/** Resolves when every name being written is done (tests, and the background service). */
export const namesWritten = (): Promise<void> => Promise.all([...naming]).then(() => undefined);

/** Hands a request to the background. Returns the task, queued; the caller says the handoff line. */
export async function startTask(o: {
  request: string;
  plan: PlanStep[];
  sent?: 'photo' | 'file' | null;
  photo?: string | null;
  guess?: string[];
  offRecord?: boolean;
  /** One tool, no planner passes after it (a job that is long by itself). */
  single?: boolean;
  /** Notify when it ends or needs the user, even with the setting off. */
  notify?: boolean;
}): Promise<Task> {
  const task: Task = {
    id: `task-${clock().toString(36)}-${++seq}`,
    // Written by a pass of its own started below, not waited for: the handoff is not slowed by it.
    name: '',
    request: o.request,
    sent: o.sent ?? null,
    photo: o.photo ?? null,
    guess: o.guess ?? [],
    offRecord: !!o.offRecord,
    createdAt: clock(),
    state: 'queued',
    estimateMs: estimateMs(o.plan, loadTimings(), o.single),
    plan: o.plan,
    steps: stepsFor(o.plan),
    kept: [],
    ...(o.single ? { single: true } : {}),
    ...(o.notify ? { notify: true } : {}),
  };
  saveTasks([...loadTasks(), task]);
  emit();
  nameInBackground(task.id, o.request);
  holdForTasks();
  void pump();
  return task;
}

export function stopTask(id: string) {
  const x = taskById(id);
  if (!x) return;
  if (running.has(id)) stops.add(id);
  else if (isActive(x.state) || x.state === 'waiting')
    update(id, { state: 'failed', error: t('Stopped'), endedAt: clock() });
}

/** Runs again from the first step not done (an interrupted or failed task). */
export function resumeTask(id: string) {
  const x = taskById(id);
  if (!x || isActive(x.state) || (x.state === 'done' && !x.blocked)) return;
  update(id, {
    state: 'queued',
    error: undefined,
    needs: undefined,
    blocked: false,
    endedAt: undefined,
    posted: false,
  });
  holdForTasks();
  void pump();
}

export function removeTask(id: string) {
  stopTask(id);
  saveTasks(loadTasks().filter((x) => x.id !== id));
  emit();
}

export function markSeen() {
  const all = loadTasks();
  if (all.some((x) => !x.seen && !isActive(x.state)))
    saveTasks(all.map((x) => (isActive(x.state) ? x : { ...x, seen: true })));
  emit();
}

/** Tasks that ended and have not been looked at (the Tasks button's dot). */
export const unseen = () => loadTasks().filter((x) => !x.seen && !isActive(x.state)).length;

/** Starts queued tasks while the phone can run more. */
let pumping = false;
let again = false;
export async function pump(): Promise<void> {
  if (!host) return;
  // One pump at a time: asking the phone how wide it can go waits, and two would both start.
  if (pumping) {
    again = true;
    return;
  }
  pumping = true;
  try {
    do {
      again = false;
      await fill();
    } while (again);
  } finally {
    pumping = false;
  }
}

async function fill(): Promise<void> {
  if (!host) return;
  const width = Math.max(1, await host.width());
  // Tasks in flight at once, and steps on the model at once: the same number.
  setStepSlots(width);
  for (;;) {
    if (running.size >= width) return;
    const next = loadTasks()
      .filter((x) => x.state === 'queued' && !running.has(x.id))
      .sort((a, b) => a.createdAt - b.createdAt)[0];
    if (!next) return;
    running.add(next.id);
    void runTask(next.id).finally(() => {
      running.delete(next.id);
      stops.delete(next.id);
      if (!anyActive()) releaseTasks();
      void pump();
    });
  }
}

/** Resolves when no task is queued or running (the background service holds the app until then). */
export function drained(): Promise<void> {
  const busy = () => loadTasks().some((x) => isActive(x.state));
  if (!busy()) return Promise.resolve();
  return new Promise((res) => {
    const off = onTasks(() => {
      if (busy()) return;
      off();
      res();
    });
  });
}

export const anyActive = () => loadTasks().some((x) => isActive(x.state));

function stepPatch(x: Task, n: number, patch: Partial<TaskStep>): TaskStep[] {
  return x.steps.map((s) => (s.n === n ? { ...s, ...patch } : s));
}

/** A running step says what it is doing now ("Read pages", 4 of 8): the Tasks list shows it. */
export function setStepLabel(id: string, n: number, label: string, at?: number, of?: number) {
  update(id, (x) => ({
    steps: stepPatch(x, n, { label, at: at === undefined ? undefined : at - 1, of }),
  }));
}

async function runTask(id: string): Promise<void> {
  const h = host;
  const first = taskById(id);
  if (!h || !first) return;
  const t0 = clock();
  update(id, (x) => ({ state: 'running', startedAt: x.startedAt ?? t0, error: undefined }));
  console.log(`[task] start, ${first.plan.length} step(s) planned, ${first.kept.length} kept`);
  const sent: Item | null = first.photo
    ? { kind: 'photo', text: 'the photo sent with the request', path: first.photo, name: 'photo' }
    : null;
  const requests: string[] = [];
  const lastBegin = { at: 0 };
  let plannerMs = 0;
  let needsPosted = false;
  /** Steps whose own result is already in the chat (a card, or one part's result). */
  const shownSteps = new Set<number>();
  const cur = () => taskById(id)!;
  const outcomes = await runPlan<unknown>(first.plan, {
    sent,
    parts: Math.max(first.guess.length, requestParts(first.request)),
    now: clock,
    stopped: () => stops.has(id),
    cards: h.cards,
    prior: first.kept.map((k) => ({
      n: k.n,
      state: k.state,
      result: { text: k.text, items: k.items },
    })),
    judge: (text, cond) => guarded(() => h.judge(text, cond)),
    next: cur().single
      ? undefined
      : async (done, plan) => {
          const p0 = clock();
          const step = await guarded(() =>
            h.next(
              cur(),
              done.map((d) => ({
                step: d.step,
                text: d.result?.text ?? '',
                items: d.result?.items ?? [],
                state: d.state,
              })),
            ),
          );
          plannerMs = clock() - p0;
          record(PLAN_KIND, plannerMs);
          if (step)
            update(id, (x) => ({
              plan: [...plan, step],
              steps: stepsFor([...plan, step], x.steps),
            }));
          return step;
        },
    begin: (n, _of, _step, request) => {
      requests[n] = request;
      lastBegin.at = clock();
      update(id, (x) => ({ steps: stepPatch(x, n, { state: 'doing' }) }));
    },
    // The count is known once the step before it has found its items; "done so far" goes up as each ends.
    total: (n, of) => update(id, (x) => ({ steps: stepPatch(x, n, { at: 0, of }) })),
    progress: (n, at, of) => update(id, (x) => ({ steps: stepPatch(x, n, { at: at - 1, of }) })),
    failed: (_s, e) => console.log(`[task] a step failed: ${errorLabel(e)}`),
    end: (o: StepOutcome<unknown>) => {
      const ms = clock() - lastBegin.at;
      // A draft the step wrote (a message, an email, an event) waits for the user's tap as a
      // card does: the count of cards asked for rises only for a permission card
      // (continue-request.ts), so a step that drafted read as done, its draft was never put in
      // the chat and the task did not wait for it (Pixel 5, 15 Dec: a request in three parts
      // showed only its first part's card).
      const drafted = (o.raw?.[0] as { draftId?: string } | undefined)?.draftId;
      if (o.state === 'done' && drafted && h.draftOpen(drafted)) o.state = 'waiting';
      const mark: TaskStep['state'] =
        o.state === 'done'
          ? 'done'
          : o.state === 'waiting'
            ? 'waiting'
            : o.state === 'skipped'
              ? 'skipped'
              : o.state === 'failed'
                ? 'failed'
                : 'todo';
      update(id, (x) => ({
        steps: stepPatch(x, o.n, {
          state: mark,
          ms,
          ...(mark === 'done' && x.steps.find((s) => s.n === o.n)?.of
            ? { at: x.steps.find((s) => s.n === o.n)!.of }
            : {}),
        }),
      }));
      const raw0 = o.raw?.[0] as { draftId?: string } | undefined;
      // A card that is no draft (a permission): the step did nothing yet, so it runs again.
      if (o.state === 'waiting' && !raw0?.draftId) update(id, { blocked: true });
      else if (o.state === 'done' || o.state === 'waiting' || o.state === 'skipped') {
        const k: KeptStep = {
          n: o.n,
          step: o.step,
          state: o.state,
          text: o.result?.text ?? '',
          items: (o.result?.items ?? []).slice(0, 12),
        };
        update(id, (x) => ({ kept: [...x.kept.filter((y) => y.n !== o.n), k] }));
      }
      if (o.state === 'done' || o.state === 'waiting')
        h.kept?.(cur(), o, requests[o.n] ?? o.step.do);
      if (o.state === 'waiting') {
        const raw = o.raw?.[0] as { draftId?: string; text?: string } | undefined;
        if (raw?.draftId) drafts.set(id, [...(drafts.get(id) ?? []), raw.draftId]);
        const text = (raw?.text || o.result?.text || '').trim();
        update(id, { needs: text.split('\n')[0].slice(0, 120) });
        // A draft is drawn by its own card under the line; a permission is the card (tagged) itself.
        needsPosted = true;
        shownSteps.add(o.n);
        post(
          cur(),
          'needs',
          raw?.draftId ? endingOf(null, () => false, true).line : t('Needs you'),
          raw?.draftId ? '' : text,
          {
            answer: raw,
          },
        );
      }
      // One part of a request that held several things (multi.ts): its result goes in the chat
      // as it ends, as if it had been asked alone, so a question's answer is neither held back
      // until the last part nor lost behind a draft still waiting (the task's line said only
      // "Draft ready", and the answer to the question after the message was never shown).
      const said = (o.result?.text ?? '').trim();
      if (o.step.tool === PART_TOOL && o.state === 'done' && said) {
        shownSteps.add(o.n);
        post(cur(), 'result', t('Done'), said, { answer: o.raw?.[0], quiet: true });
      }
    },
    exec: async (step, request, input) => {
      let aborts = 0;
      for (;;) {
        await stepAcquire();
        const s0 = clock();
        const tapsThen = h.cards() + (h.approvals?.() ?? 0);
        const approvalsThen = h.approvals?.() ?? 0;
        const kind = stepKind(step.tool, cur());
        const run: Running = { tool: step.tool, kind, s0, aborts, aborted: false };
        active.add(run);
        setTaskContext({ id, name: cur().name });
        // Its own approval card came up and waits for the person: the step gives up its place on
        // the model (it only waits), and the run goes on with the steps that don't need it
        // (agent-run.ts StepInput.parked). Not while a chat answer could still stop and rerun it.
        let released = false;
        const watch =
          input.parked && h.waitingOnTap
            ? setInterval(() => {
                if (released || run.aborted) return;
                if ((h.approvals?.() ?? 0) <= approvalsThen || !h.waitingOnTap?.()) return;
                released = true;
                active.delete(run);
                // Its card is up: what the chat asks from here is not this task's, and its cards
                // do not carry the task's name (Pixel 5, 22 Dec: a routine's card did).
                setTaskContext(null);
                stepEnd();
                console.log(`[task] step ${input.n} waits for a tap: the next steps go on`);
                input.parked?.();
              }, PARK_POLL_MS)
            : null;
        try {
          const r = await h.runStep(step, request, input, h.model);
          if (run.aborted) {
            aborts++;
            continue;
          }
          // A step that goes through items is timed per item, so the estimate scales with them.
          // Not when a card waited for a tap in it: the wait is the person's, not the tool's.
          if (h.cards() + (h.approvals?.() ?? 0) === tapsThen) record(kind, clock() - s0);
          console.log(`[task] step ${input.n}.${input.at} (${step.tool}) in ${clock() - s0} ms`);
          return r;
        } catch (e) {
          if (!run.aborted) throw e;
          aborts++;
        } finally {
          if (watch) clearInterval(watch);
          if (!released) {
            active.delete(run);
            setTaskContext(null);
            stepEnd();
          }
        }
      }
    },
  }).catch((e) => {
    console.log(`[task] run failed: ${errorLabel(e)}`);
    return null;
  });
  const end = clock();
  const now = cur();
  if (!outcomes) {
    update(id, { state: 'failed', error: t('Could not finish'), endedAt: end });
    return;
  }
  if (stops.has(id)) {
    update(id, { state: 'failed', error: t('Stopped'), endedAt: end });
    return;
  }
  const failed = outcomes.length > 0 && outcomes[outcomes.length - 1].state === 'failed';
  const text = resultText(
    outcomes
      .filter((o) => o.state === 'done' || o.state === 'waiting' || o.state === 'blocked')
      .map((o) => o.result?.text ?? ''),
    haltedText(outcomes),
  );
  const open = (drafts.get(id) ?? []).filter((d) => h.draftOpen(d));
  // Steps given whole say nothing of how many the planner writes.
  if (!cur().single) record(STEPS_KIND, outcomes.length);
  console.log(`[task] ${outcomes.map((o) => o.state).join(', ')} in ${end - t0} ms`);
  const blocked = !!cur().blocked;
  const state = failed ? 'failed' : open.length || blocked ? 'waiting' : 'done';
  update(id, {
    state,
    endedAt: end,
    result: text,
    needs: open.length ? now.needs : undefined,
    error: failed ? t('A step did not work') : undefined,
    posted: true,
  });
  const lastDone = [...outcomes].reverse().find((o) => o.state === 'done' || o.state === 'waiting');
  // "Draft ready" stands for the end only when the draft is the last thing done: an answer after
  // it is still shown under the line.
  const ending = endingOf(
    lastDone ? { tool: lastDone.step.tool, text: lastDone.result?.text ?? '' } : null,
    (tool) => toolByName(tool)?.kind === 'action',
    open.length > 0 && lastDone?.state === 'waiting',
  );
  const web = (lastDone?.raw?.[0] as { web?: { title?: string; url?: string }[] } | undefined)?.web;
  const sources = web?.flatMap((w) => (w.url ? [{ title: w.title ?? w.url, url: w.url }] : []));
  if (sources?.length) update(id, { sources });
  // A draft already drawn in the chat, or a part's result already shown, is not said twice; the
  // end is still notified when nothing more is posted.
  const lastShown = !!lastDone && shownSteps.has(lastDone.n);
  const content = lastShown ? '' : ending.content;
  if (failed || (!needsPosted && !shownSteps.size) || content)
    post(
      cur(),
      'result',
      failed ? t('A step did not work') : needsPosted ? t('Done') : ending.line,
      content,
      { failed, sources },
    );
  else if (!needsPosted) void notifyTask(cur(), 'result', false);
  if (open.length) watchDrafts();
}

/** A waiting task is done when its drafts have been sent or cancelled. */
function watchDrafts() {
  if (unsubscribeDrafts || !host) return;
  unsubscribeDrafts = host.onDrafts?.(() => settleWaiting()) ?? null;
}

export function settleWaiting() {
  const h = host;
  if (!h) return;
  for (const x of loadTasks()) {
    if (x.state !== 'waiting' || x.blocked) continue;
    const open = (drafts.get(x.id) ?? []).filter((d) => h.draftOpen(d));
    if (!open.length) update(x.id, { state: 'done', needs: undefined });
  }
  if (!loadTasks().some((x) => x.state === 'waiting')) {
    unsubscribeDrafts?.();
    unsubscribeDrafts = null;
  }
}

/** Tests. */
export function resetTasksForTest() {
  host = null;
  active.clear();
  preemptOn = true;
  listeners.clear();
  posters.clear();
  stops.clear();
  running.clear();
  drafts.clear();
  unsubscribeDrafts = null;
  setTaskContext(null);
}
