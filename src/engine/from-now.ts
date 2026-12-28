/**
 * A reminder for a length of time from now ("in 20 minutes", "tra due ore"). It has no repeat and
 * no time on the clock, yet the readings of both (repeat-parts-logic.ts, spoken-when.ts) took its
 * number for one, or its unit for how often, and the person was asked for a time already given
 * (blind round, f-034: 26 of 35 such reminders in the asktime bench).
 *
 * Its length is read twice: as the argument step wrote it or the locale data reads its digits, and
 * as the model says it here, which also tells it from "every 20 minutes" and "20 minutes before".
 * Two readings that agree are the start. Any other request goes on to the readings it had.
 * Tested in __tests__/from-now-test.ts, scored by the asktime bench.
 */
import { namesSeveralDays, parseWhen, splitWhen } from '@/memory/followup-logic';
import { marksIn, namesLengthOfTime, spanIn } from '@/memory/moment-words';
import { parseRepeat } from '@/memory/repeat-logic';

import { SPACING_SYSTEM, SPACING_TOKENS, spacingPrompt } from './repeat-parts-logic';

type Args = Record<string, unknown>;
type Ask = (prompt: string, system: string, maxTokens: number) => Promise<string>;

const MAX_CHARS = 300;
/** Two readings of one length: the clock may have moved on a little between them. */
const SAME_MS = 90_000;

export const fromNowPrompt = (question: string) =>
  `Request: ${JSON.stringify(question.slice(0, MAX_CHARS))}\nLength:`;

export const FROM_NOW_SYSTEM =
  'A request for a reminder names a length of time. Say in English what it is, in digits. in: the reminder comes once, that long from now. every: it comes again each time that long has gone by. other: anything else, such as how long something lasts, or how long before something.\n\n' +
  [
    ['Remind me in 10 minutes to stretch', 'in 10 minutes'],
    ['Remind me every 10 minutes to stretch', 'every 10 minutes'],
    ['Remind me 10 minutes before the match', 'other'],
    ['Erinnere mich in anderthalb Stunden an den Tee', 'in 90 minutes'],
    ['Erinnere mich alle zwei Stunden ans Lüften', 'every 2 hours'],
    ['Rappelle-moi dans trois quarts d’heure de partir', 'in 45 minutes'],
    ['Rappelle-moi une demi-heure avant le film', 'other'],
    ['Recuérdame en 5 minutos cerrar la puerta', 'in 5 minutes'],
    ['Recuérdame cada tres horas beber agua', 'every 3 hours'],
    ['Ricordami tra un quarto d’ora di uscire', 'in 15 minutes'],
    ['Me lembra daqui a 3 dias de ligar para a Ana', 'in 3 days'],
    ['Herinner me over vijf minuten aan de rijst', 'in 5 minutes'],
    ['Herinner me om de vijf minuten aan de rijst', 'every 5 minutes'],
    ['Przypomnij mi za trzy godziny o spacerze', 'in 3 hours'],
    ['Przypominaj mi co godzinę o wodzie', 'every 1 hour'],
    ['10分後に窓を閉めるよう教えて', 'in 10 minutes'],
    ['10分ごとに水を飲むよう教えて', 'every 10 minutes'],
    ['Remind me at 6 that the film lasts two hours', 'other'],
  ]
    .map(([q, x]) => `${fromNowPrompt(q)} ${x}`)
    .join('\n\n');

export const FROM_NOW_TOKENS = 10;

/** The pass's reply as a start from now ("in 45 minutes"); null when it says it is none. */
export function parseFromNow(reply: string): string | null {
  const m = /^\W*(?:length:\s*)?in (\d{1,3}) (minute|hour|day|week)s?\b/i.exec(reply.trim());
  return m && +m[1] ? `in ${+m[1]} ${m[2].toLowerCase()}s` : null;
}

/**
 * The start of a reminder that is a length of time from now, as the time reader has it, or
 * 'unsure' when its readings are not of the same length; null when the request is not one.
 */
export async function fromNow(
  question: string,
  args: Args,
  now: Date,
  ask: Ask,
): Promise<{ when: string } | 'unsure' | null> {
  if (question.length > MAX_CHARS || args.repeat || args.until || args.unsure) return null;
  const when = String(args.when ?? '').trim();
  if (parseRepeat(question) || parseRepeat(when) || namesSeveralDays(question, now)) return null;
  const read = (w: string): number | null => parseWhen(w, now)?.at ?? null;
  // As the argument step wrote it, with the "in" it may have left out ("two hours").
  const isSpan = /^in\b(?! the\b)/i.test(when);
  const wrote = isSpan ? read(when) : namesLengthOfTime(when) ? read(`in ${when}`) : null;
  if (wrote === null && !namesLengthOfTime(question)) return null;
  // A day or a clock time beside it is another start, or a second one.
  if (marksIn(question).some((m) => m.kind !== 'period')) return null;
  const span = spanIn(question);
  const digits = span && now.getTime() + span.minutes * 60_000;
  const agree = (a: number | null, b: number | null) =>
    a !== null && b !== null && Math.abs(a - b) <= SAME_MS;
  // English with its number in digits is read whole by the time reader itself: no pass.
  const english = splitWhen(question).whenText;
  if (/^in\b/i.test(english) && agree(read(english), digits)) return { when: english };
  const get = (system: string, prompt: string, max: number) =>
    ask(prompt, system, max).catch(() => '');
  const said = parseFromNow(await get(FROM_NOW_SYSTEM, fromNowPrompt(question), FROM_NOW_TOKENS));
  if (!said) return null;
  if (digits !== null) return agree(read(said), digits) || agree(wrote, digits) ? { when: `in ${span!.minutes} minutes` } : 'unsure'; // prettier-ignore
  // Its number in words, and none written: said in English once more.
  const other = wrote ?? read((await get(SPACING_SYSTEM, spacingPrompt(question), SPACING_TOKENS)).trim()); // prettier-ignore
  return agree(read(said), other) ? { when: said } : 'unsure';
}
