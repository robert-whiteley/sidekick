/** Progress lines shown while an answer is prepared (pure, so it can be tested). */
import { t, tx } from '@/i18n';

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

/**
 * Shown while a request sent soon after the app opened waits for the model to finish its start
 * (the sorter's prompt being read in, once per start). The seconds count beside it.
 */
export const GETTING_READY = tx('Getting ready…');

/**
 * [GETTING_READY] with about how long is left, when that is known and worth saying (10 s or
 * more, to the nearest 5 s): "Getting ready, about 40 s…". The wait is a prompt being read in
 * once after an install or an update, which can't be cut short; the time is this phone's own
 * reading speed over what is left, an estimate, and the seconds beside it count what has passed.
 */
export function gettingReady(leftMs?: number): string {
  if (leftMs == null || !Number.isFinite(leftMs) || leftMs < 10_000) return GETTING_READY;
  const s = Math.min(180, Math.round(leftMs / 5000) * 5);
  return t('Getting ready, about {n} s…', { n: s });
}

/** The plain line of an answer with no step of its own yet. */
export const THINKING = tx('Thinking…');

/** What memory search found, said as soon as it is known (before the model starts). */
export function memoryStatus(notes: number, frames: number, matches: number): string {
  if (frames) return `Looking at ${plural(frames, 'frame')} from the camera…`;
  if (matches) return `Found ${plural(matches, 'moment')}, thinking…`;
  if (notes) return `Found ${plural(notes, 'memory', 'memories')}, thinking…`;
  return THINKING;
}
