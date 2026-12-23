/**
 * An answer in words that says the app cannot see, or has no pictures, while the camera's memory
 * holds some ("I cannot see anything, so I do not know how many sheep you saw", with 28 pictures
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

const denyCase = (reply: string) => `Reply: ${JSON.stringify(reply)}\nLetter:`;
export const denyPrompt = (reply: string) => denyCase(reply.trim().slice(0, 400));

/** Made-up replies, in several languages. */
export const DENY_SYSTEM =
  'You read a reply from a phone assistant and say, with one letter, what it is.\n' +
  'A: it says the assistant has no access, cannot see, has no pictures or data, or cannot know, about the person’s own surroundings, things or day, or about what happened where they were\n' +
  'B: anything else: an answer, a fact, advice, a question back, or not knowing or not finding something else (a word, a file, a number in the world)\n\n' +
  [
    ['I have no way of seeing what was on the table.', 'A'],
    ['There are nine planets if you count Pluto.', 'B'],
    ['Als KI habe ich keine Augen und weiß nicht, was du gesehen hast.', 'A'],
    ['Ich kenne dieses Restaurant nicht.', 'B'],
    ['No tengo acceso a imágenes de tu casa.', 'A'],
    ['No puedo enviar correos sin tu permiso.', 'B'],
    ['Je ne peux pas savoir où vous avez rangé vos gants.', 'A'],
    ['Je ne connais pas la population exacte de cette ville.', 'B'],
    ['I have no information about the people who came to your door.', 'A'],
    ['I do not have live data on how many boats passed. Ask the harbour office.', 'A'],
    ['I cannot look up train times while Online is off.', 'B'],
    ['Non ho informazioni visive su quella strada.', 'A'],
    ['Non trovo questo contatto.', 'B'],
    ['Nie widzę Twojego otoczenia.', 'A'],
    ['画像を見ることはできません。', 'A'],
    ['その会議は予定にありません。', 'B'],
  ]
    .map(([a, x]) => `${denyCase(a)} ${x}`)
    .join('\n\n');

export const DENY_TOKENS = 2;

type Ask = (prompt: string, system: string, maxTokens: number) => Promise<string>;

/** Whether [text] says the app cannot see or has no pictures; false when the check could not tell. */
export const deniesSight = async (text: string, ask: Ask): Promise<boolean> =>
  parseSight(await ask(denyPrompt(text), DENY_SYSTEM, DENY_TOKENS).catch(() => ''));

/** Shown in place of such an answer. */
export const picturesKept = () =>
  t(
    'Correction: your camera’s memory has pictures, and I didn’t look at them for this answer. Ask what the camera saw and I will.',
  );
