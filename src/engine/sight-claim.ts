/**
 * An answer in words that leaves a question about something seen unanswered, while the camera's
 * memory holds pictures ("I cannot see anything, so I do not know how many sheep you saw", with 28 pictures
 * stored; main emulator runs, 21 to 23 Dec). Whether there are pictures is the app's own state, so
 * the app decides when an answer is read for this, and shows its own words in place of the answer:
 * nothing false is left standing. It is read only for a question that was itself taken for one about
 * something seen (Decided.askedSeen): any other answer is left as it is. The request itself is sent to the pictures before that (look-gate-logic.ts SEEN_MISSED);
 * this is the second line, for one that was not read as about something seen. No words of any
 * language are matched here. Pure but for the model call it is given.
 * Tested in __tests__/sight-claim-test.ts.
 */
import { t } from '@/i18n';

import { parseSight } from './look-gate-logic';

const cut = (t: string, n: number) => JSON.stringify(t.trim().slice(0, n));
export const noAnswerPrompt = (question: string, reply: string) =>
  `Question: ${cut(question, 300)}\nReply: ${cut(reply, 400)}\nLetter:`;

/**
 * Read with the question: from the reply alone "I do not have any information about a car stopping
 * for you" passed for an answer and "A cello has four strings" for none (docs/BENCH.md).
 */
export const NO_ANSWER_SYSTEM =
  'You read a question and the reply a phone assistant gave to it, and say with one letter what the reply does. Both may be in any language.\n' +
  'A: it does not answer: it says it does not know, has no information, no access, cannot see or cannot tell, or it only asks for more details\n' +
  'B: it answers the question: it gives the thing, place, number, colour, name or explanation asked for, even if it may be wrong or adds a warning';

export const NO_ANSWER_TOKENS = 2;

type Ask = (prompt: string, system: string, maxTokens: number) => Promise<string>;

/** Whether [reply] leaves [question] unanswered; false when the check could not tell. */
export const leavesUnanswered = async (
  question: string,
  reply: string,
  ask: Ask,
): Promise<boolean> =>
  parseSight(
    await ask(noAnswerPrompt(question, reply), NO_ANSWER_SYSTEM, NO_ANSWER_TOKENS).catch(() => ''),
  );

/** Shown in place of such an answer. */
export const picturesKept = () =>
  t(
    'Correction: your camera’s memory has pictures, and I didn’t look at them for this answer. Ask what the camera saw and I will.',
  );
