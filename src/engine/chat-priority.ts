/**
 * One model, and the chat comes first. A task step (tasks.ts) runs only while no chat answer is
 * being written. A chat answer that arrives while a step is running first asks tasks.ts to stop
 * that step (setStepPreempt: it does, and runs the step again afterwards, unless the step is an
 * action or nearly done); otherwise it waits for the step to end (a step is one model pass or a
 * few). The wait says so only when it is longer than [SHOW_WAIT_MS].
 *
 * A step that waits for the user's tap (a permission, a Send card) does not hold the chat: it
 * is waiting for the person, not using the model. Pure state with injected time; tested in
 * __tests__/tasks-test.ts.
 */
export const SHOW_WAIT_MS = 1000;

let chats = 0;
let steps = 0;
/** How many task steps may use the model at once: one, unless the engine can do more (tasks.ts). */
let slots = 1;
export function setStepSlots(n: number) {
  slots = Math.max(1, n);
  poke();
}
let blocked: () => boolean = () => false;
const waiters = new Set<() => void>();
const listeners = new Set<(waiting: boolean, switching: boolean) => void>();
let preempt: (() => boolean) | null = null;
/** tasks.ts: stops the steps that may be stopped for a chat answer; true when it stopped any. */
export function setStepPreempt(f: (() => boolean) | null) {
  preempt = f;
}

/** Tests and the app: whether the step running now is only waiting on the user. */
export function setStepBlockedProbe(f: (() => boolean) | null) {
  blocked = f ?? (() => false);
}

const poke = () => [...waiters].forEach((w) => w());

/** A task step ends (taken by [stepAcquire]). */
export function stepEnd() {
  steps = Math.max(0, steps - 1);
  poke();
}
export const stepRunning = () => steps > 0 && !blocked();

/** A chat answer starts / ends (never one made for a task step). */
export function chatBegin() {
  chats++;
}
export function chatEnd() {
  chats = Math.max(0, chats - 1);
  poke();
}
export const chatBusy = () => chats > 0;

/** Called for a user question's wait: true while "Finishing a task step, then answering…" shows. */
export function onChatWait(l: (waiting: boolean, switching: boolean) => void): () => void {
  listeners.add(l);
  return () => listeners.delete(l);
}

/** Resolves when [ok] is true (checked whenever a step or a chat ends). */
function until(ok: () => boolean, poll = 200): Promise<void> {
  if (ok()) return Promise.resolve();
  return new Promise((res) => {
    const check = () => {
      if (!ok()) return;
      waiters.delete(check);
      clearInterval(timer);
      res();
    };
    // The probe (a card waiting on the user) can change without any call here: looked at again.
    const timer = setInterval(check, poll);
    waiters.add(check);
  });
}

/**
 * A chat answer starts: waits for the step running now. Returns how long it waited (ms). The
 * listeners hear "waiting" once the wait passes [SHOW_WAIT_MS], and "not waiting" when it ends.
 */
export async function chatEntry(): Promise<number> {
  chatBegin();
  if (!stepRunning()) return 0;
  const t0 = Date.now();
  const switching = preempt?.() ?? false;
  let shown = false;
  const timer = setTimeout(() => {
    shown = true;
    listeners.forEach((l) => l(true, switching));
  }, SHOW_WAIT_MS);
  try {
    await until(() => !stepRunning());
  } finally {
    clearTimeout(timer);
    if (shown) listeners.forEach((l) => l(false, switching));
  }
  return Date.now() - t0;
}

/**
 * A task step (or the planner's pass between steps) starts: when no chat answer is being written.
 * Checked and taken in the same turn of the event loop, so a chat cannot slip in between.
 */
export async function stepAcquire(): Promise<void> {
  await until(() => chats === 0 && steps < slots);
  steps++;
}
export function resetChatPriority() {
  chats = 0;
  steps = 0;
  slots = 1;
  blocked = () => false;
  waiters.clear();
  listeners.clear();
}
