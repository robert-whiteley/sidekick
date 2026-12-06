/**
 * A whole video, not four stills: a picture every few seconds, read for the words on screen
 * (signs, slides, titles), as a timeline the model answers from like the speech. Pure parts
 * here; the phone's picture reader and the frame extraction are in engine/shared-doc.ts.
 */
import { clockMs } from './captions';

export const TIMELINE = {
  /** A picture this often (ms) when the video is short. */
  everyMs: 5_000,
  /** At most this many pictures read for one video (each takes about a second). */
  maxFrames: 48,
  /** Pictures are cut at this size: large enough to read a sign. */
  edge: 1024,
};

/**
 * When to take the pictures: every [everyMs], spread wider when that would be more than
 * [maxFrames] (never the very first moment, which is often a black frame).
 */
export function sampleTimes(
  durationMs: number,
  everyMs = TIMELINE.everyMs,
  maxFrames = TIMELINE.maxFrames,
): number[] {
  if (!(durationMs > 0)) return [];
  const n = Math.min(maxFrames, Math.max(1, Math.floor(durationMs / everyMs)));
  const step = durationMs / n;
  return Array.from({ length: n }, (_, i) => Math.round(step * i + step / 2));
}

const same = (a: string, b: string) =>
  a.toLowerCase().replace(/\W+/g, '') === b.toLowerCase().replace(/\W+/g, '');

/**
 * "[0:38] PERMIT HOLDERS ONLY 8AM - 6PM MON - SAT": the text read from each picture with the time
 * it was taken, a sign still on screen in the next pictures only once.
 */
export function screenTextLines(reads: { atMs: number; text: string | null }[]): string {
  const out: string[] = [];
  let last = '';
  for (const r of [...reads].sort((a, b) => a.atMs - b.atMs)) {
    const text = (r.text ?? '').replace(/\s+/g, ' ').trim();
    if (!text) {
      last = '';
      continue;
    }
    if (last && same(text, last)) continue;
    last = text;
    out.push(`[${clockMs(r.atMs)}] ${text}`);
  }
  return out.join('\n');
}
