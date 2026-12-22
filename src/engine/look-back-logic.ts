/**
 * A request about what has been, written in a language other than English, that the sorter gave
 * to a tool that looks back (a recap, what came in, the activity list, a memory search) or to an
 * answer from memory: which of three things is it? Told what I did or said, told what came in
 * while I was away, or asked to forget a stretch of time. The sorter mixes the three ("what did I
 * miss during the meeting" went to a recap of the chat, "forget the last ten minutes" to a recap
 * or to what came in), and the repairs read English words (decide-logic.ts
 * catchUpIsNotifications, forgetSpanIsSetting), so outside English a catch-up was answered from
 * the chat and a forget erased nothing (docs/ENGLISH-ONLY-AUDIT.md M13; neutral bench, 22 Dec:
 * 1 of 6 each, the English one).
 *
 * The model reads the request, one letter. Asked only for a request the app can tell is not in
 * English (written-language.ts): an English request has the patterns, and pays no pass. It takes
 * the place of the pick check for these picks (a letter here says the request asks for that), so
 * a request in another language costs no more passes than before. No clear letter, or "something
 * else": the pick and its check stand as they were.
 *
 * Pure; tested in __tests__/english-only-medium-test.ts.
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
