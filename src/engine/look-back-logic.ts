/**
 * NOT USED (22 Dec 2026): kept because files are not deleted here; nothing imports it.
 *
 * A one-letter reading tried for a request about what has been, written in a language other than
 * English, that the sorter gave to a tool that looks back (a recap, what came in, the activity
 * list, a memory search) or to an answer from memory: told what I did, told what came in while I
 * was away, or asked to forget a stretch of time. The repairs for these read English words
 * (decide-logic.ts catchUpIsNotifications, forgetSpanIsSetting; docs/ENGLISH-ONLY-AUDIT.md M13).
 *
 * On the neutral bench (22 Dec) it made things worse: "what did I miss during the meeting" in
 * German and French was read as a stretch of time to forget (letter C) and went to the delete
 * setting, and no case was gained (catch-up 1/6, forget 1/6, as before). It was taken out of
 * decide.ts the same day. A reading that works has to be found before this is used again.
 */

export const LOOK_BACK_SYSTEM =
  'You read a request to a phone assistant that keeps a memory of the day. Reply with one letter.';

export const LOOK_BACK_TOKENS = 2;

/** The picks the pass is asked for (an answer from memory besides). */
export const LOOK_BACK_TOOLS: ReadonlySet<string> = new Set([
  'recap',
  'missed',
  'activity',
  'memory_search',
]);

export const lookBackPrompt = (question: string) =>
  `Request: ${JSON.stringify(question.slice(0, 400))}
A: tell me or sum up what I did, said, saw or talked about
B: tell me what came in or what I missed while I was away or busy (calls, messages, notifications)
C: forget, erase or delete what was kept from a stretch of time (the last minutes, the last hour, today)
D: something else
The letter:`;

export type LookBack = 'told' | 'missed' | 'forget';

/** What the reply's letter says; null for "something else" or no clear letter. */
export function parseLookBack(reply: string): LookBack | null {
  const m = /^[\s"'`*([]*([A-D])(?![a-z])/i.exec(reply.normalize('NFKC'));
  const l = m?.[1].toUpperCase();
  return l === 'A' ? 'told' : l === 'B' ? 'missed' : l === 'C' ? 'forget' : null;
}
