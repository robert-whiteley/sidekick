/**
 * Pure helpers of the blind round's runner (blind.ts); tested in __tests__/blind-lib-test.ts.
 */

/**
 * The clock of a round: 10:00 on the day the round is named for (`YYYY-MM-DD`, or
 * `YYYY-MM-DD-2` for a second one), so a question about the date is answered with the day the
 * cases were written, not a day fixed in the bench; [fallback] for any other name.
 * The runner's replies are kept by prompt, so the clock never moves within a run.
 */
export function roundClock(round: string, fallback: Date): Date {
  const m = /^(\d{4})-(\d{2})-(\d{2})(?:-\d+)?$/.exec(round);
  if (!m) return fallback;
  const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]), 10, 0);
  return Number.isNaN(d.getTime()) || d.getMonth() !== Number(m[2]) - 1 ? fallback : d;
}

/**
 * What the transcript holds for a turn that went to a tool: the bench has no phone, so the tool is
 * not run and its result line is not made up. Said as such, so a judge never reads it as the
 * app's own reply (a bare "Done." was read as an acknowledgement with no result).
 */
export const simulatedReply = (tool: string) =>
  `(simulated: ${tool} would run on the phone; this bench does not run it, so no result line is written)`;

/** What the runner records of a turn (the parts of a request in several are turns of their own). */
export type PartLike = { route: string; reply: string; simulated?: boolean };

/**
 * One turn that held several things, from the records of its parts: the route lists each part's,
 * the reply is each part's in order, and the chat's text (what later turns see as the answer)
 * holds each part's own words, a tool's as the app's plain "Done." since the tool did not run.
 */
export function joinParts<T extends PartLike>(
  parts: T[],
): { route: string; reply: string; text: string; simulated: boolean } {
  return {
    route: `several: ${parts.map((p) => p.route).join(', ')}`,
    reply: parts.map((p) => p.reply).join('\n'),
    text: parts.map((p) => (p.simulated ? 'Done.' : p.reply)).join('\n'),
    simulated: parts.some((p) => p.simulated),
  };
}
