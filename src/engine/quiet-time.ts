/**
 * Slow work on the phone's own things (photo text and vectors, vectors of old notes) never stands
 * beside a question. A photo in hand cannot be stopped (about 5 s on a Pixel 5), so it is not
 * enough to look whether a question is there: after a restore the photos were read one after the
 * other for 25 minutes, and every question met one (Pixel 5, 27 Dec: 29 to 40 s to a first word,
 * 11.7 s without). Slow work starts only once nothing was asked, typed, answered or read out for
 * [QUIET_MS]. Pure but for the clock; llm.ts gives it its gates.
 */
export const QUIET_MS = 60_000;
/** Where that work would push the chat model out of memory, which the next question then loads. */
export const QUIET_ALONE_MS = 10 * 60_000;

let near: () => boolean = () => false;
// The app has just started: most people open it to ask something.
let lastAt = Date.now();

/** [isNear]: a question is being typed, asked, answered or read out now. */
export const watchQuestions = (isNear: () => boolean) => {
  near = isNear;
};

/** Something was asked or answered, or the app was opened, just now. */
export const noteQuestion = (now = Date.now()) => {
  lastAt = now;
};

/** Whether slow work may start or go on now. */
export function quietNow(now = Date.now(), needMs = QUIET_MS): boolean {
  if (near()) {
    lastAt = now;
    return false;
  }
  return now - lastAt >= needMs || lastAt > now;
}
