/**
 * Two requests about what has been, read in any language after the sorter's pick: to be caught
 * up on what was missed (the notifications tool), and to have a stretch of time forgotten (the
 * app's own setting). The repairs for these read English words (decide-logic.ts
 * catchUpIsNotifications, forgetSpanIsSetting; docs/ENGLISH-ONLY-AUDIT.md M13), and outside
 * English the sorter's pick stood: a recap, a to-do, an answer (neutral bench, 22 Dec: 1 of 6
 * each, the English one).
 *
 * Each is one question to the model with a yes or a no for an answer. What was tried before, and
 * why this shape:
 * - a line on the recap saying what it cannot do, for the pick check's C: the check said A;
 * - one letter among three (told, what came in, forget): "what did I miss during the meeting"
 *   in German and French was read as a stretch of time to forget;
 * - one letter between two answers (also for a reminder's repeat): the model gave the first
 *   letter whatever the request said, in either order (16 of 16);
 * - a yes or no about the request itself: on the local model, 22 Dec, the forget question said
 *   yes to 8 of 9 forget requests in nine languages and to none of 26 others (catch-ups, recaps,
 *   deletes of one thing, timers); the catch-up question to 6 of 9 catch-ups and to none of 26
 *   others, but also to 3 of 6 catch-ups on a named topic, which the English repair leaves with
 *   the recap. A question about the topic did not tell them apart, so that is as it is.
 * Only a yes changes the pick; anything else leaves it as the sorter and the pick check had it.
 *
 * Neither is asked of an English request (the English repairs read those at no cost), nor of a
 * pick these requests do not stray to: a reminder or a plain answer takes the passes it always
 * did. A timer outside English takes the forget question: "forget the last ten minutes" in German
 * set one (emulator, 23 Dec, 3 of 3), and a timer starts with no tap.
 *
 * Pure; the model call is decide.ts's. Tested in __tests__/english-only-rest-test.ts.
 */
import { marksIn, namesLengthOfTime } from '@/memory/moment-words';
import { parseTimeRangeRules } from '@/memory/time-range';

import { isCareWord } from './care-logic';
import type { Decision } from './decide-logic';
import { plainlyEnglish } from './language-logic';

export const LOOK_BACK_SYSTEM = 'You read requests to a phone assistant. Reply with yes or no.';

export const LOOK_BACK_TOKENS = 3;

export const forgetPrompt = (question: string) =>
  `Request: ${JSON.stringify(question.slice(0, 300))}
Does the request tell the assistant to forget, erase or delete a stretch of time (the last minutes, the last hour, today)? yes or no:`;

export const catchUpPrompt = (question: string) =>
  `Request: ${JSON.stringify(question.slice(0, 300))}
Is the person asking "what did I miss?" or to be caught up? yes or no:`;

/** True for a yes, false for a no, null when the reply is neither. */
export function parseYesNo(reply: string): boolean | null {
  const m = /^[\s"'`*([]*(yes|no)(?![a-z])/i.exec(reply.normalize('NFKC'));
  return m ? m[1].toLowerCase() === 'yes' : null;
}

/** Plainly English: its short words are English's more than any other language's. */
const english = plainlyEnglish;

/** The longest request that can be nothing but a forget of a stretch of time. */
const FORGET_WORDS = 12;
const FORGET_CHARS = 100;

/** The picks a forget of a stretch of time strays to (neutral bench, 22 Dec; emulator, 23 Dec). */
const FORGET_STRAYS: ReadonlySet<string> = new Set([
  'recap',
  'missed',
  'activity',
  'memory_search',
  'todo_list',
  'delete_event',
  'timer',
]);

/** An answer that is no card and no care answer: from memory, or the honest "cannot". */
const looseAnswer = (d: Decision) =>
  d.kind === 'answer' && (!!d.cannot || !!d.memory) && !(d.care && isCareWord(d.care));

/**
 * Whether the forget question is worth asking: the pick is one such a request strays to; the
 * request is short, is not English, names a length of time or today in words the platform's
 * locale data knows ("Minuten", "hora", "分", "heute") and no clock time; and the English reader
 * reads no span in it (where it does, the English repair has already had its say).
 */
export function mayBeForget(d: Decision, question: string, now: Date): boolean {
  const strayed = looseAnswer(d) || (d.kind === 'do' && !d.args && FORGET_STRAYS.has(d.tool));
  if (!strayed) return false;
  const q = question.trim();
  if (!q || q.length > FORGET_CHARS || q.split(/\s+/).length > FORGET_WORDS) return false;
  if (english(q) || parseTimeRangeRules(q, now)) return false;
  const marks = marksIn(q);
  if (marks.some((m) => m.kind === 'clock')) return false;
  return namesLengthOfTime(q) || marks.some((m) => m.kind === 'relative' && m.days === 0);
}

/**
 * Whether the catch-up question is worth asking: the pick is a recap, or the honest "cannot"
 * (the notifications tool picked and its check's C: "did anything come in during the meeting"
 * in Japanese); the request is not English; and the chat has no exchange a recap could be
 * about (the English repair also takes a request that says the person was away, which is in
 * words not read here).
 */
export function mayBeCatchUp(d: Decision, question: string, chat: boolean): boolean {
  if (chat) return false;
  const picked = (d.kind === 'do' && !d.args && d.tool === 'recap') || (d.kind === 'answer' && !!d.cannot); // prettier-ignore
  return picked && !!question.trim() && !english(question);
}
