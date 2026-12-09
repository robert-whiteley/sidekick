/**
 * A whole video, not four stills: a picture every few seconds, read for the words on screen
 * (signs, slides, titles), as a timeline the model answers from like the speech. Pure parts
 * here; the phone's picture reader and the frame extraction are in engine/shared-doc.ts.
 */
import { confidenceThreshold, cosine } from '@/memory/recall-logic';

import { clockMs } from './captions';

export const TIMELINE = {
  /** A picture this often (ms) when the video is short. */
  everyMs: 5_000,
  /** At most this many pictures read for one video (each takes about a second). */
  maxFrames: 48,
  /** Pictures are cut at this size: large enough to read a sign. */
  edge: 1024,
  /**
   * Small pictures for the picture search, this often: a thing in view for 4 s is in two of them
   * (the five gates of SK-WALK-01 cross in 4 s each; a picture every 5 s caught three).
   */
  pictureEveryMs: 2_000,
  /** At most this many (a fraction of a second each for the fast picture model). */
  pictureMax: 90,
  /** Their size: the fast model sees 224 px. */
  pictureEdge: 256,
};

/**
 * A question that asks for nothing in particular. The picture search scores each picture by how
 * much more it looks like the question than like this: what any question about a video shares
 * ("in this video", a sign's words) drops out and the thing asked about stands out. On the six
 * SK test videos (1 picture a second, 11 questions) this found more of the right pictures and
 * fewer wrong ones than the question alone (gates 16 of 16 right against 17 of 23; sheep, the red
 * box and the palm tree found at all), 8 Dec 2026.
 */
export const NEUTRAL_QUESTION = 'What is in this video?';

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

/** A picture through a video with its fast vector (int8 numbers, fast-embed.ts). */
export type PictureVector = { atMs: number; v: number[] };

/**
 * The picture search's pieces, for the line and the log: each picture's score (its likeness to the
 * question less its likeness to [neutral], NEUTRAL_QUESTION's vector, when given), the bar a
 * picture must pass (the camera recall's threshold over the scores), the best score and the
 * moments (pictures within [gapMs] of each other are one).
 */
export function pictureMatches(
  pictures: PictureVector[],
  question: number[],
  neutral: number[] | null = null,
  gapMs = TIMELINE.pictureEveryMs * 2,
): { moments: number[]; bar: number; best: number } {
  if (pictures.length < 3 || !question.length) return { moments: [], bar: Infinity, best: 0 };
  const sims = pictures.map((p) => ({
    atMs: p.atMs,
    sim: cosine(p.v, question) - (neutral?.length ? cosine(p.v, neutral) : 0),
  }));
  const scores = sims.map((x) => x.sim);
  const bar = neutral?.length ? differenceBar(scores) : confidenceThreshold(scores);
  const hits = sims.filter((x) => x.sim >= bar).sort((a, b) => a.atMs - b.atMs);
  const moments: number[] = [];
  let last = -Infinity;
  for (const h of hits) {
    if (h.atMs - last > gapMs) moments.push(h.atMs);
    last = h.atMs;
  }
  return { moments, bar, best: Math.max(...scores) };
}

/**
 * The bar over differences of likenesses: the recall threshold (median + 3 robust deviations)
 * without its floor (made for likenesses). When most pictures score the same, the robust deviation
 * is 0 and 0.01 stands in, which can hide a weak match (W4's gates: bar 0.051, best 0.042 on the
 * emulator, 8 Dec 2026). The mean deviation instead let nearly every picture through (bar below the
 * median: the whole video one "moment"), a worse claim than none.
 */
function differenceBar(scores: number[]): number {
  const s = [...scores].sort((a, b) => a - b);
  const med = s[Math.floor(s.length / 2)];
  const devs = s.map((x) => Math.abs(x - med)).sort((a, b) => a - b);
  const mad = devs[Math.floor(devs.length / 2)];
  const spread = mad || 0.01;
  return med + 3 * 1.4826 * spread;
}

/**
 * Where through a video the pictures look most like what is asked, by the fast picture search:
 * the pictures that stand out from the rest (the camera recall's threshold), pictures within
 * [gapMs] of each other as one moment. "How many gates are in this video?" had only four still
 * pictures described and the speech, so it was answered "no gates are mentioned" (video flows,
 * 8 Dec 2026). '' when none stands out.
 */
export function pictureMatchLine(
  pictures: PictureVector[],
  question: number[],
  neutral: number[] | null = null,
  gapMs = TIMELINE.pictureEveryMs * 2,
): string {
  const { moments } = pictureMatches(pictures, question, neutral, gapMs);
  const n = moments.length;
  if (!n) return '';
  return `Pictures through the video that look most like what is asked (picture search, not certain): at ${moments
    .map(clockMs)
    .join(', ')}: ${n} separate moment${n === 1 ? '' : 's'}.`;
}

/** The most pictures Gemma counts in for one question about a video (about 3 s each on a Pixel 5). */
export const VIDEO_COUNT_LOOKS = 8;

/**
 * Which pictures Gemma counts in: one at each moment the picture search found (the picture just
 * after the moment's first, when there is one, as a thing is fully in view a moment after it
 * enters), at most [max] spread through the video.
 */
export function countPictures<T extends { atMs: number }>(
  pictures: T[],
  moments: number[],
  max = VIDEO_COUNT_LOOKS,
  everyMs = TIMELINE.pictureEveryMs,
): T[] {
  const picks: T[] = [];
  for (const at of moments) {
    const near = pictures
      .filter((p) => p.atMs >= at && p.atMs <= at + everyMs)
      .sort((a, b) => b.atMs - a.atMs)[0];
    if (near && !picks.includes(near)) picks.push(near);
  }
  if (picks.length <= max) return picks;
  const step = (picks.length - 1) / (max - 1);
  return Array.from({ length: max }, (_, i) => picks[Math.round(i * step)]);
}

/**
 * The count over a video from Gemma's number in each moment's picture: moments are separate
 * stretches (the search joins pictures a few seconds apart), so things in different moments add up,
 * where the same thing in view across pictures was already one moment. Null when no picture gave a
 * number; moments that read none add nothing.
 */
export function countAcrossMoments(counts: (number | null)[]): number | null {
  const given = counts.filter((n): n is number => n != null);
  return given.length ? given.reduce((a, b) => a + Math.max(0, b), 0) : null;
}

/**
 * The thing a question asks to find or count in a video, as the model said it (one to three
 * words): null for "none" or an unreadable reply. The picture search looks for this noun, not for
 * the whole sentence (video_files W4, "How many gates are in this video?": the sentence matched
 * no picture, best 0.042 under a bar of 0.051, and the answer was "no gates mentioned").
 */
export function parseThing(text: string): string | null {
  const t = text
    .trim()
    .split('\n')[0]
    .replace(/^["'\s]+|["'.\s]+$/g, '');
  if (!t || t.length > 40 || /^(none|no|nothing|n\/a)\b/i.test(t)) return null;
  return t;
}

/** [n] moments spread evenly over the pictures' times, for a count when no moment stood out. */
export function evenMoments(pictures: { atMs: number }[], n = VIDEO_COUNT_LOOKS): number[] {
  const sorted = [...pictures].sort((a, b) => a.atMs - b.atMs);
  if (sorted.length <= n) return sorted.map((p) => p.atMs);
  const step = (sorted.length - 1) / (n - 1);
  return Array.from({ length: n }, (_, i) => sorted[Math.round(i * step)].atMs);
}
