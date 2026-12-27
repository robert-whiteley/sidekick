/**
 * No answer may sit on one line with no sign of life. While a step is slow (the model loading or
 * reading a picture on the iPhone's CPU), its status line counts the seconds; when nothing at all
 * has happened for STALL_MS (no new step, no words), the chat stops waiting and says so plainly.
 * Pure logic; AskScreen runs the clock. Tested in __tests__/answer-watch-test.ts.
 */
import { t, tx } from '@/i18n';

/** A step's line shows its seconds once it has taken this long. */
export const SHOW_SECONDS_AFTER_MS = 3_000;
/** Nothing new for this long (no step, no words): stop waiting. */
export const STALL_MS = 120_000;

export const STALLED_TEXT = tx(
  'Sorry, that took too long on this phone, so I stopped. Please try again.',
);
export const STALLED_PHOTO_TEXT = tx(
  'Sorry, looking at the picture took too long on this phone, so I stopped. Please try again, or ask about the text in it.',
);

/**
 * Longest a question waits for the background passes it stops (facts, names, notes…) to end
 * before it goes on anyway: the queue puts a question ahead of them in any case, so waiting is
 * only tidiness, and a pass that never ended held a question on "Thinking…" for minutes with no
 * [decide] (phone, vc17).
 */
export const STOP_WAIT_MS = 5_000;

/** Waits for [work] at most [ms]: true if it ended (either way) in time, false if not. */
export function endsWithin(work: Promise<unknown>, ms: number): Promise<boolean> {
  return new Promise((resolve) => {
    const timer = setTimeout(() => resolve(false), ms);
    const end = () => {
      clearTimeout(timer);
      resolve(true);
    };
    work.then(end, end);
  });
}

/** An answer given up on, with the model silent for this long: the next question goes on anyway. */
export const WIND_DOWN_MS = 30_000;

/**
 * Waits for an answer that was given up on ([work], already told to stop) to end: until then it
 * must stay stopped, or it goes on beside the next question (emulator, 23 Dec: "I stopped" on the
 * screen, and its lookup went online after it). It ends as soon as the pass or the prompt read it
 * is in ends, which can't be cut short; [life]: when the model last did something. False: neither
 * it nor the model did anything for WIND_DOWN_MS.
 */
export function woundDown(work: Promise<unknown>, life: () => number): Promise<boolean> {
  return new Promise((resolve) => {
    const from = Date.now();
    const tick = setInterval(() => {
      if (Date.now() - Math.max(from, life()) >= WIND_DOWN_MS) end(false);
    }, 1000);
    const end = (ended: boolean) => {
      clearInterval(tick);
      resolve(ended);
    };
    work.then(
      () => end(true),
      () => end(true),
    );
  });
}

/** "Reading the picture · 12 s" once a step is slow (3 s); the plain line before that. In the
 * person's language where the step's line has a translation. */
export function progressLine(status: string, stepMs: number): string {
  const line = status && t(status);
  if (!line || stepMs < SHOW_SECONDS_AFTER_MS) return line;
  return t('{status} · {n} s', {
    status: line.replace(/[….]+$/, ''),
    n: Math.floor(stepMs / 1000),
  });
}

/** The clock of one answer: when its current step began and when anything last happened. */
export class AnswerWatch {
  status = '';
  private stepAt: number;
  private lastAt: number;
  private done = false;

  constructor(now: number) {
    this.stepAt = now;
    this.lastAt = now;
  }

  /** A new step's line ("Searching memory…"). */
  step(status: string, now: number) {
    if (status !== this.status) this.stepAt = now;
    this.status = status;
    this.lastAt = now;
  }

  /** Words of the answer arrived (or a picture step moved on). */
  alive(now: number) {
    this.lastAt = now;
  }

  /** The answer finished or was stopped: the clock no longer matters. */
  finish() {
    this.done = true;
  }

  line(now: number): string {
    return progressLine(this.status, now - this.stepAt);
  }

  /**
   * Nothing new for STALL_MS. [waitingOnUser]: a card waits for the user's tap, which is not the
   * phone being slow: the clock starts again from now, and the card's own expiry decides.
   * [modelAt]: when the model last did something (llm.ts lastSignOfLife): a prompt still being
   * read in, or a check that has just ended, is progress though no line says so.
   */
  stalled(now: number, waitingOnUser = false, modelAt = 0): boolean {
    this.lastAt = Math.max(this.lastAt, waitingOnUser ? now : modelAt);
    return !this.done && now - this.lastAt >= STALL_MS;
  }
}
