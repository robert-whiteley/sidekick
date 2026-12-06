/**
 * What a question asked of the live camera is about: the pictures from when it was asked (not
 * from when the answer starts), and the words said around then. Pure; tested in
 * __tests__/live-context-test.ts. The code picks by time only, never by what the words say.
 */

export type TimedFrame = { at: number; path: string };

export type HeardLine = { at: number; speaker: string | null; text: string };

/** A frame this far after the mark still counts as "then" (the camera's clock is not exact). */
export const AFTER_MARK_MS = 1_500;
/** A mark older than this is not a question being asked any more. */
export const MARK_LIFE_MS = 90_000;
/** Words said this long before and after the mark go with the question. */
export const HEARD_WINDOW_MS = 30_000;
/** The words handed to the model are cut to this many characters (short prompts). */
export const HEARD_MAX_CHARS = 600;

/**
 * The `n` frames for a question asked at `markAt`: the newest ones from the moment of asking or
 * just before, oldest first. When none are from before it (the camera started after), the
 * nearest in time stand in. Duplicates by path are dropped.
 */
export function pickWakeFrames(frames: TimedFrame[], markAt: number, n: number): TimedFrame[] {
  if (n <= 0 || !frames.length) return [];
  const seen = new Set<string>();
  const unique = frames
    .filter((f) => (seen.has(f.path) ? false : (seen.add(f.path), true)))
    .sort((a, b) => a.at - b.at);
  const before = unique.filter((f) => f.at <= markAt + AFTER_MARK_MS);
  if (before.length) return before.slice(-n);
  return [...unique]
    .sort((a, b) => Math.abs(a.at - markAt) - Math.abs(b.at - markAt))
    .slice(0, n)
    .sort((a, b) => a.at - b.at);
}

/** The lines said within the window of a time, oldest first (only those that may be used). */
export function linesAround(
  lines: { at: number; text: string; saved: boolean; isOwner: boolean; speakerId: number | null }[],
  at: number,
  name: (l: { isOwner: boolean; speakerId: number | null }) => string | null,
  windowMs = HEARD_WINDOW_MS,
): HeardLine[] {
  return lines
    .filter((l) => l.saved && l.text.trim() && Math.abs(l.at - at) <= windowMs)
    .sort((a, b) => a.at - b.at)
    .map((l) => ({ at: l.at, speaker: name(l), text: l.text.trim() }));
}

/**
 * The words said around the question as a few lines for the prompt, with how long before the
 * question each was said ("12 s before"). The oldest go first when it is too long. Empty when
 * nothing was said.
 */
export function heardAround(lines: HeardLine[], markAt: number, max = HEARD_MAX_CHARS): string {
  const row = (l: HeardLine) => {
    const d = Math.round((markAt - l.at) / 1000);
    const when = d > 1 ? `${d} s before` : d < -1 ? `${-d} s after` : 'then';
    return `- ${when}${l.speaker ? `, ${l.speaker}` : ''}: ${l.text}`;
  };
  const rows = lines.map(row);
  while (rows.length > 1 && rows.join('\n').length > max) rows.shift();
  const out = rows.join('\n');
  return out.length > max ? `${out.slice(0, max - 1)}…` : out;
}

/** Whether a mark is still a question being asked. */
export const markAlive = (markAt: number, now: number) => now - markAt <= MARK_LIFE_MS;
