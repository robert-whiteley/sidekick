/**
 * The camera's last view, kept for a follow-up: "no, it's next to a train track, try again" after
 * the feed was stopped. Pure; the files and the clock are in recent-view.ts, the tests in
 * __tests__/recent-view-test.ts. The code picks by time and by what the last answer used, never
 * by what the words say.
 */

import { pictureProblem, type PictureProblem } from '@/memory/frame-index-logic';

/** A picture the recorder had, with how sharp and dark it is where that was measured (Android). */
export type FeedFrame = { at: number; path: string; sharp?: number; dark?: number };

/** One kept picture: a copy in the app's own storage, so camera clean-up can't take it away. */
export type ViewFrame = {
  /** When it was taken (ms). */
  at: number;
  /** The copy (app-private storage). */
  path: string;
  /** 'answer': the picture the last answer was about; 'feed': the last seconds of the live feed. */
  role: 'answer' | 'feed';
  sharp?: number;
  dark?: number;
};

/** The last seconds of the feed that are kept when it stops. */
export const FEED_TAIL_MS = 10_000;
/** At most this many feed frames are kept at a stop (the model reads one picture at a time). */
export const FEED_TAIL_FRAMES = 4;
/** A kept view is forgotten after this long (the camera's own stills are kept longer than this). */
export const VIEW_LIFE_MS = 2 * 3_600_000;
/**
 * How long after its picture a view still is "now" with no camera open: a question just after the
 * feed stopped, or about the photo just taken. Later, a request about now is told the camera is
 * off, never answered from the older picture (a reply to an exchange about it still is).
 */
export const VIEW_NOW_MS = 5 * 60_000;
/** Newest pictures kept in all (the answer's and the feed's tail). */
export const VIEW_MAX = 6;

/**
 * What stays: the frames not older than [lifeMs] (and than the retention setting when one is set;
 * 0 = no limit), newest [VIEW_MAX]. Oldest first.
 */
export function keptView(
  frames: ViewFrame[],
  now: number,
  retentionDays = 0,
  lifeMs = VIEW_LIFE_MS,
): ViewFrame[] {
  const life = retentionDays > 0 ? Math.min(lifeMs, retentionDays * 86_400_000) : lifeMs;
  const seen = new Set<string>();
  return frames
    .filter((f) => now - f.at <= life && (seen.has(f.path) ? false : (seen.add(f.path), true)))
    .sort((a, b) => a.at - b.at)
    .slice(-VIEW_MAX);
}

/** What is wrong with a measured picture; null when nothing is, or it was not measured. */
const problem = (f: FeedFrame): PictureProblem =>
  f.sharp == null ? null : pictureProblem({ sharp: f.sharp, dark: f.dark ?? 0, motion: 0 });

/** Clear pictures before dark or blurred ones, then the sharpest, then the newest. */
const clearest = (a: FeedFrame, b: FeedFrame) =>
  Number(!!problem(a)) - Number(!!problem(b)) || (b.sharp ?? 0) - (a.sharp ?? 0) || b.at - a.at;

/** The [FEED_TAIL_FRAMES] clearest frames from the last [FEED_TAIL_MS] before [stoppedAt], oldest first. */
export function feedTail(frames: FeedFrame[], stoppedAt: number): FeedFrame[] {
  return frames
    .filter((f) => stoppedAt - f.at <= FEED_TAIL_MS)
    .sort(clearest)
    .slice(0, FEED_TAIL_FRAMES)
    .sort((a, b) => a.at - b.at);
}

/**
 * The picture a follow-up is about: the one the last answer used (it is what the owner means
 * with "it"), else the clearest of the feed's last seconds (the
 * newest where none was measured): the camera is often lowered as it is switched off. Null when nothing is kept.
 */
export function pickViewImage(frames: ViewFrame[]): ViewFrame | null {
  const answered = frames.filter((f) => f.role === 'answer').at(-1);
  return answered ?? [...frames].sort(clearest)[0] ?? null;
}

// Not toLocaleTimeString: on Hermes it can print "1:0" (clockText in recall-logic.ts).
const hhmm = (at: number) => {
  const d = new Date(at);
  const two = (n: number) => String(n).padStart(2, '0');
  return `${two(d.getHours())}:${two(d.getMinutes())}`;
};

/**
 * The prompt line for the picture a follow-up looks at again. The feed's last picture is said to be
 * what was in front of the person: called only "the camera's last view", it was read as no evidence
 * of that, and "What was in front of me?" just after the camera was off got "I cannot determine what
 * was in front of you based on the image alone" (Pixel 5, 22 Dec; the same here with a made-up
 * room, in three languages).
 */
export function viewLine(f: ViewFrame): string {
  if (f.role === 'answer')
    return `The attached image is the camera's last view, from ${hhmm(f.at)}, the one you answered about before. Look at it again with what I say now.\n`;
  const seen = `The attached image is what the live camera saw at ${hhmm(f.at)}, just before it was switched off. `;
  const bad = problem(f);
  // Even the clearest one was no good: what can be made out, else said plainly. (Told only to say
  // it was too blurred, the model said so of a picture it could describe.)
  return bad
    ? `${seen}It is what was in front of me then, and it is ${bad === 'dark' ? 'very dark' : 'a little blurred'}: say what can be made out. If nothing can, say the camera's last view was too ${bad} to tell.\n`
    : `${seen}It is what was in front of me then: answer from it, whether I ask what is or what was there.\n`;
}
