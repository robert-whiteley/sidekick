/**
 * The text being read aloud in parts now (read-aloud.ts, started by the chat screen), so a spoken
 * or typed "pause", "next part", "go back" or "stop reading" reaches it through the `reading`
 * tool. The tool is offered to the sorter only while something is being read or is paused
 * (device-tools-logic.ts OFFERED_IN), so the words are the model's to understand, in any
 * language; nothing here reads them.
 */
import type { ReadAction, ReadState } from './read-aloud-logic';

/** What the tool can ask of the reading (the buttons' actions, and the same part again). */
export const READING_DOS = ['pause', 'resume', 'next', 'back', 'again', 'stop'] as const;
export type ReadingDo = (typeof READING_DOS)[number];

export type ReadingControl = { readonly state: ReadState; readonly pausedAt?: number } & Record<
  Exclude<ReadAction, 'finished'> | 'again',
  () => void
>;

let active: ReadingControl | null = null;

/** The chat screen's reader (null when it is gone). */
export function setReading(c: ReadingControl | null) {
  active = c;
}

/**
 * How long after a pause a message can still be about the reading. Asking anything pauses it, and
 * an answer can take a minute, so several questions about the text and their answers fit; much
 * later, a bare "stop" or "carry on" is more likely about something else. The bar under the chat
 * goes on working however long it has been paused.
 */
export const PAUSED_READING_MS = 10 * 60_000;

const going = (c: ReadingControl | null): c is ReadingControl =>
  !!c && (c.state.status === 'playing' || c.state.status === 'paused');

/** A text is being read aloud, or was paused part-way a few minutes ago at most. */
export const readingNow = (now = Date.now()): boolean =>
  going(active) &&
  (active.state.status === 'playing' || now - (active.pausedAt ?? now) <= PAUSED_READING_MS);

/** Pauses the reading (a question or the microphone started): it can go on from the same part. */
export function pauseReading() {
  if (active?.state.status === 'playing') active.pause();
}

export const NOT_READING = 'Nothing is being read aloud now.';

/**
 * Does [what] to the reading. '' when done (the bar under the chat shows where it is, and the
 * voice goes on by itself); a line to say when there is nothing to act on.
 */
export function readingDo(what: string): string {
  const r = active;
  if (!going(r)) return NOT_READING;
  switch (what as ReadingDo) {
    case 'pause':
      r.pause();
      return '';
    case 'resume':
      r.resume();
      return '';
    case 'next':
      r.next();
      return '';
    case 'back':
      r.back();
      return '';
    case 'again':
      r.again();
      return '';
    case 'stop':
      r.stop();
      return '';
    default:
      // No action named: as the play button would, go on from where it stopped.
      if (r.state.status === 'paused') r.resume();
      return '';
  }
}
