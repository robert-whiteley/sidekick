/**
 * Screens that another app shows (the phone's new-contact form, the share sheet) are opened by a
 * promise that settles only when the screen is closed again. A failure to open shows within
 * moments, so a short wait tells "it opened" from "it didn't" and the reply says only what
 * happened.
 */

/** How long a screen has to fail before it counts as open. */
export const LAUNCH_MS = 1200;

export type Launch<T> =
  { state: 'open' } | { state: 'closed'; value: T } | { state: 'failed'; error: unknown };

export function launchOutcome<T>(p: Promise<T>, ms = LAUNCH_MS): Promise<Launch<T>> {
  return new Promise((resolve) => {
    const timer = setTimeout(() => resolve({ state: 'open' }), ms);
    p.then(
      (value) => {
        clearTimeout(timer);
        resolve({ state: 'closed', value });
      },
      (error: unknown) => {
        clearTimeout(timer);
        resolve({ state: 'failed', error });
      },
    );
  });
}
