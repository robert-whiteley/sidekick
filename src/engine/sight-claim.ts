/**
 * An answer in words that leaves a question about something seen unanswered, while the camera's
 * memory holds pictures ("I cannot see anything, so I do not know how many sheep you saw", with 28 pictures
 * stored; main emulator runs, 21 to 23 Dec). Whether there are pictures is the app's own state, so
 * the app decides when an answer is read for this, looks through the pictures itself and puts what it
 * found in the answer's place: nothing false is left standing (putRight). A request sorted to memory, a lookup or a finding tool is
 * sent to the pictures before that (look-gate-logic.ts SEEN_MISSED); this is the second line, and the
 * only one for a plain answer, which waits for no such reading. No words of any
 * language are matched here. Pure but for the model call it is given.
 * Tested in __tests__/sight-claim-test.ts.
 */
import { t } from '@/i18n';

import {
  parseSight,
  SEEN_SYSTEM,
  seenPrompt,
  SIGHT_SYSTEM,
  SIGHT_TOKENS,
  sightPrompt,
} from './look-gate-logic';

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

/** Shown in place of such an answer when the pictures could not be looked through now. */
export const picturesKept = () =>
  t(
    'Correction: your camera’s memory has pictures, and I didn’t look at them for this answer. Ask what the camera saw and I will.',
  );

/** How often a reading cut short by the next question is asked again (each waits for that answer). */
export const READ_AGAIN = 6;

/**
 * [read] until it says something: a pass behind an answer is stopped by the person's next question and
 * then gives nothing. Null when it never did, or when [gone] says nobody waits for it (a new chat).
 */
async function readFully(read: () => Promise<string>, gone: () => boolean): Promise<string | null> {
  for (let i = 0; i < READ_AGAIN && !gone(); i++) {
    const text = await read().catch(() => '');
    if (text.trim()) return gone() ? null : text;
  }
  return null;
}

/** What putRight shows ([text], the whole bubble) and says aloud ([line], never the denial again). */
export type PutRight<T> = { text: string; line: string; looked: T | null };

/**
 * What becomes of [reply], given in words while pictures are kept and none that could answer was
 * looked at: a question about something seen never ends as a flat denial. First whether it leaves the
 * question open; most answers do not, and cost one pass. Then whether the question is about
 * something seen:
 *  - SEEN_SYSTEM's yes (54 of 59 made-up ones): the pictures are looked through ([look]) and what
 *    they gave takes the denial's place, also when that is that nothing was found;
 *  - only the wider SIGHT_SYSTEM's yes (with it, 59 of 59; it takes some ordinary questions too): the
 *    same, but only what was found and answers the question; else the answer stands.
 * The look could not be made (cut short each time): the app's words say that there are pictures.
 * [keep]: the answer has something of its own to keep (web sources): never replaced.
 * [surely]: only SEEN_SYSTEM's yes counts (a picture was looked at for the answer already).
 */
export async function putRight<T extends { text: string; found: boolean }>(
  question: string,
  reply: string,
  ask: Ask,
  o: {
    look: () => Promise<T | null>;
    keep?: boolean;
    surely?: boolean;
    gone?: () => boolean;
  },
): Promise<PutRight<T> | null> {
  const gone = o.gone ?? (() => false);
  const yes = async (prompt: string, system: string) =>
    parseSight((await readFully(() => ask(prompt, system, SIGHT_TOKENS), gone)) ?? '');
  if (!(await yes(noAnswerPrompt(question, reply), NO_ANSWER_SYSTEM))) return null;
  const seen = await yes(seenPrompt(question), SEEN_SYSTEM);
  if (!seen && (o.surely || !(await yes(sightPrompt(question), SIGHT_SYSTEM)))) return null;
  const looked = await o.look().catch(() => null);
  if (gone()) return null;
  const under = (line: string) => `${reply.trimEnd()}\n\n${line}`;
  if (!looked) {
    const line = picturesKept();
    return { text: seen && !o.keep ? line : under(line), line, looked: null };
  }
  const line = looked.text.trim();
  // An ordinary question, or an answer with sources: only a real answer is worth changing it for.
  if (
    (!seen || o.keep) &&
    (!looked.found || (await yes(noAnswerPrompt(question, line), NO_ANSWER_SYSTEM)))
  )
    return null;
  return { text: o.keep ? under(line) : line, line, looked };
}
