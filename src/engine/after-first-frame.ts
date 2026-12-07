/**
 * Work that nothing on screen needs yet runs after the first frame and the first touches
 * (React Native's requestIdleCallback; InteractionManager is gone from RN 0.88), a step at a time, so typing, the camera button and the
 * microphone are never held up behind a service's start-up. Each step has a short wait of its own
 * so no step starts in the same frame as the one before. Pure but for the scheduler it is given;
 * tested in __tests__/after-first-frame-test.ts.
 */
import { errorLabel } from './log';

type Scheduler = {
  afterInteractions: (run: () => void) => { cancel: () => void };
  later: (run: () => void, ms: number) => () => void;
};

/** Runs [run] when the JS thread has nothing queued (at most [timeoutMs] later); returns its cancel. */
export function whenIdle(run: () => void, timeoutMs = 1000): () => void {
  const g = globalThis as {
    requestIdleCallback?: (cb: () => void, o?: { timeout: number }) => number;
    cancelIdleCallback?: (id: number) => void;
  };
  if (typeof g.requestIdleCallback !== 'function') {
    const t = setTimeout(run, 0);
    return () => clearTimeout(t);
  }
  const id = g.requestIdleCallback(run, { timeout: timeoutMs });
  return () => g.cancelIdleCallback?.(id);
}

const real: Scheduler = {
  afterInteractions: (run) => ({ cancel: whenIdle(run) }),
  later: (run, ms) => {
    const t = setTimeout(run, ms);
    return () => clearTimeout(t);
  },
};

/**
 * Runs [steps] one after another once the app is idle; each returns what stops it (or nothing).
 * The returned function cancels steps not yet run and stops those that have. [done] is called
 * after the last step.
 */
export function runAfterFirstFrame(
  steps: (() => (() => void) | void)[],
  done?: () => void,
  gapMs = 40,
  scheduler: Scheduler = real,
): () => void {
  const stops: (() => void)[] = [];
  let cancelled = false;
  let cancelNext: () => void = () => {};
  const step = (i: number) => {
    if (cancelled) return;
    if (i >= steps.length) return done?.();
    try {
      const stop = steps[i]();
      if (typeof stop === 'function') stops.push(stop);
    } catch (e) {
      console.log(`[start] a deferred step failed: ${errorLabel(e)}`);
    }
    cancelNext = scheduler.later(() => step(i + 1), gapMs);
  };
  const task = scheduler.afterInteractions(() => step(0));
  return () => {
    cancelled = true;
    task.cancel();
    cancelNext();
    stops.forEach((s) => s());
  };
}
