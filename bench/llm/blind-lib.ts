/**
 * Pure helpers of the blind round's runner (blind.ts); tested in __tests__/blind-lib-test.ts.
 */
import { emptyRecapText, spanLabel } from '@/memory/recap-logic';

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

/**
 * What a stand-in phone holds for the read tools whose answer is the person's own data (the
 * runner has no phone, and a "simulated" line gave the judge no value to see: f-001). The reply
 * is then written by the app's own answer prompt from these rows, as it is from a real reading.
 * The rows are made up for the bench and say so; a tool not listed stays simulated.
 */
export const STAND_IN_READS: Record<string, string> = {
  phone_info:
    '(stand-in phone) Battery: 63%, not charging. Storage: 21.4 GB free of 64 GB. Wi-Fi: on.\n',
  calendar:
    '(stand-in phone) Today: 09:30 Dentist; 14:00 Call with the landlord. Tomorrow: nothing.\n',
  health:
    '(stand-in phone) Steps today: 4,210. Sleep last night: 6 h 40 min. Resting heart rate: 62 bpm.\n',
  calls: '(stand-in phone) Missed calls: Mum at 18:02 yesterday; unknown number at 08:15 today.\n',
};

export const standInRead = (tool: string): string | null => STAND_IN_READS[tool] ?? null;

/**
 * The recap on the runner's phone: nothing is kept there (a fresh install), so the answer is the
 * app's own for a span with nothing in it (recap-logic.ts emptyRecapText), for the span the
 * arguments name (a time range, a topic) or the last hours when none is named.
 */
export function emptyStoreRecap(args: Record<string, unknown> | undefined, now: Date): string {
  const from = typeof args?.from === 'number' ? args.from : undefined;
  const to = typeof args?.to === 'number' ? args.to : now.getTime();
  const topic = typeof args?.topic === 'string' && args.topic.trim() ? args.topic.trim() : '';
  const label =
    from !== undefined && from < to
      ? spanLabel(from, to, now.getTime())
      : topic
        ? 'the last twelve hours'
        : 'today';
  return emptyRecapText(label, topic ? ` about ${topic}` : '', null, now.getTime());
}
