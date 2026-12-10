/**
 * A video attached in the chat (paperclip or shared in), pure parts: how much of it is looked at
 * on a phone of 6 GB, how long it is said to be, the thumbnail's moment, and the short summary
 * kept per video so follow-ups ("and when does the dog appear?") and later chats keep their
 * context. The reading itself is shared-doc.ts; the speech runs in the background with progress
 * (Recordings.kt). Tested in __tests__/video-attach-test.ts.
 */
import { clockOf } from './shared-doc-logic';

/** A video this long (ms) or longer is "long": fewer pictures, taken while it is read. */
export const LONG_VIDEO_MS = 20 * 60_000;
/** Longer than this, only a handful of pictures are taken (the speech still is read). */
export const VERY_LONG_VIDEO_MS = 60 * 60_000;

export type VideoPlan = {
  /** Pictures read for the text on screen, at most. */
  screenMax: number;
  /** Small pictures for the picture search, at most (0: none). */
  pictureMax: number;
  /** A long video: said to the user, who is told the answers are less exact. */
  long: boolean;
};

/**
 * What to take from a video of this length. A Pixel 5 takes about a second a picture, and holds
 * about 1.5 GB for the chat model, so a long video gets fewer: 48 / 90 pictures up to 20 minutes,
 * 24 and none after that, and only the speech's own reading beyond an hour.
 */
export function videoPlan(durationMs: number): VideoPlan {
  if (durationMs >= VERY_LONG_VIDEO_MS) return { screenMax: 8, pictureMax: 0, long: true };
  if (durationMs >= LONG_VIDEO_MS) return { screenMax: 24, pictureMax: 0, long: true };
  return { screenMax: 48, pictureMax: 90, long: false };
}

/** "2:05" or "1:02:05" (shared-doc-logic.ts clockOf). */
export const durationLabel = clockOf;

/** Where the thumbnail is taken: a moment in, not the first (often black) frame. */
export const thumbnailAt = (durationMs: number): number =>
  durationMs > 0 ? Math.min(1_000, Math.round(durationMs / 2)) : 0;

/** The chat's note under a long video's first answer. */
export const LONG_VIDEO_NOTE =
  'This is a long video, so I looked at only some of it. Its speech is read all the way through in the background.';

const clip = (s: string, n: number) => {
  const t = s.replace(/\s+/g, ' ').trim();
  return t.length <= n ? t : `${t.slice(0, n).replace(/\s+\S*$/, '')}…`;
};

/**
 * A short summary of a video kept with it (in memory, and in the attachment): its length, what
 * its pictures show, the text seen on screen and how its speech starts and ends, with times. Not
 * written by the model: it is what was already read, cut to a size that always fits, so keeping
 * it costs nothing and a follow-up has the gist even when the question matches nothing.
 */
export function videoSummary(v: {
  name: string;
  durationMs?: number;
  frameNotes?: string;
  screenText?: string;
  text?: string;
}): string {
  const parts: string[] = [
    `Video "${v.name}"${v.durationMs ? ` (${durationLabel(v.durationMs)} long)` : ''}.`,
  ];
  if (v.frameNotes) parts.push(`Seen: ${clip(v.frameNotes, 500)}`);
  if (v.screenText) parts.push(`Text on screen: ${clip(v.screenText, 300)}`);
  if (v.text) {
    const lines = v.text.split('\n').filter((l) => l.trim());
    const first = lines.slice(0, 3).join(' ');
    const last = lines.length > 6 ? lines.slice(-2).join(' ') : '';
    parts.push(`Said: ${clip(first, 400)}${last ? ` … ${clip(last, 200)}` : ''}`);
  } else parts.push('Nobody speaks in it, or its speech could not be read.');
  return parts.join('\n');
}
