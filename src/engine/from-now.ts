/**
 * A reminder for a length of time from now ("in 20 minutes", "tra due ore"). It has no repeat and
 * no time on the clock, yet the readings of both (repeat-parts-logic.ts, spoken-when.ts) took its
 * number for one, or its unit for how often, and the person was asked for a time already given
 * (blind round, f-034: 44 of 59 such reminders in the asktime bench).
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
  'A request for a reminder names a length of time. Write it in English with digits, minutes for a part of an hour, then a semicolon and one word for how the request uses it.\n' +
  'now: the reminder comes when that long has gone by from now.\n' +
  'every: the reminder comes again each time that long has gone by.\n' +
  'before: the reminder comes that long before or after another thing.\n' +
  'lasts: it only says how long a thing takes.\n' +
  'clock: it names an hour of the day, not a length.\n\n' +
  [
    ['Remind me in 10 minutes to stretch', '10 minutes; now'],
    ['Remind me 10 minutes before the match to stretch', '10 minutes; before'],
    ['Remind me every 10 minutes to stretch', '10 minutes; every'],
    ['Remind me that the match lasts 90 minutes', '90 minutes; lasts'],
    ['Erinnere mich in anderthalb Stunden an den Tee', '90 minutes; now'],
    ['Erinnere mich eine halbe Stunde vor dem Tee an den Kuchen', '30 minutes; before'],
    ['Erinnere mich alle zwei Stunden ans Lüften', '2 hours; every'],
    ['Rappelle-moi dans trois quarts d’heure de partir', '45 minutes; now'],
    ['Rappelle-moi une demi-heure avant le film de partir', '30 minutes; before'],
    ['Rappelle-moi à neuf heures de partir', '9 hours; clock'],
    ['Recuérdame en 5 minutos cerrar la puerta', '5 minutes; now'],
    ['Recuérdame 5 minutos antes de la cena cerrar la puerta', '5 minutes; before'],
    ['Recuérdame cada tres horas beber agua', '3 hours; every'],
    ['Ricordami tra un quarto d’ora di uscire', '15 minutes; now'],
    ['Ricordami un quarto d’ora prima del treno di uscire', '15 minutes; before'],
    ['Me lembra daqui a 3 dias de ligar para a Ana', '3 days; now'],
    ['Me lembra às nove horas de ligar para a Ana', '9 hours; clock'],
    ['Me lembra 3 horas antes da festa de ligar para a Ana', '3 hours; before'],
    ['Herinner me over vijf minuten aan de rijst', '5 minutes; now'],
    ['Herinner me om de vijf minuten aan de rijst', '5 minutes; every'],
    ['Herinner me vijf minuten voor de film aan de rijst', '5 minutes; before'],
    ['Przypomnij mi za trzy godziny o spacerze', '3 hours; now'],
    ['Przypominaj mi co trzy godziny o spacerze', '3 hours; every'],
    ['Przypomnij mi trzy godziny przed koncertem o biletach', '3 hours; before'],
    ['10分後に窓を閉めるよう教えて', '10 minutes; now'],
    ['10分ごとに水を飲むよう教えて', '10 minutes; every'],
    ['映画の10分前に窓を閉めるよう教えて', '10 minutes; before'],
  ]
    .map(([q, x]) => `${fromNowPrompt(q)} ${x}`)
    .join('\n\n');

export const FROM_NOW_TOKENS = 14;

const MINUTES: Record<string, number> = { minute: 1, hour: 60, day: 1440, week: 10080 };

/** The pass's reply as a start from now ("45 minutes; now": "in 45 minutes"); null when it is none. */
export function parseFromNow(reply: string): string | null {
  const m = /^\W*(?:length:\s*)?([^;\n]+); *now\b/i.exec(reply.trim());
  if (!m) return null;
  let sum = 0;
  const rest = m[1].replace(/(\d{1,3}(?:\.\d+)?) (minute|hour|day|week)s?/gi, (_all, n, unit) => {
    sum += +n * MINUTES[String(unit).toLowerCase()];
    return '';
  });
  if (!sum || !Number.isInteger(sum) || /\d/.test(rest)) return null;
  return inWords(sum);
}

/** [minutes] from now in the reader's words; whole days as days, which name no clock time. */
const inWords = (minutes: number): string =>
  minutes % 1440 ? `in ${minutes} minutes` : `in ${minutes / 1440} days`;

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
  if (marksIn(question).length) return null;
  const span = spanIn(question);
  const digits = span && read(inWords(span.minutes));
  const agree = (a: number | null, b: number | null) =>
    a !== null && b !== null && Math.abs(a - b) <= SAME_MS;
  // English with its number in digits is read whole by the time reader itself: no pass.
  const english = splitWhen(question).whenText;
  if (/^in\b/i.test(english) && agree(read(english), digits)) return { when: english };
  const get = (system: string, prompt: string, max: number) =>
    ask(prompt, system, max).catch(() => '');
  const said = parseFromNow(await get(FROM_NOW_SYSTEM, fromNowPrompt(question), FROM_NOW_TOKENS));
  if (!said) return null;
  if (span && agree(wrote, digits)) return { when: inWords(span.minutes) };
  if (agree(read(said), wrote)) return digits === null ? { when: said } : 'unsure';
  if (wrote !== null || (span && !agree(read(said), digits))) return 'unsure';
  // None written by the argument step: the request is said in English once more. In words, a unit
  // may be an hour of the clock ("à dix heures"): with no second reading, not taken for a length.
  const again = await get(SPACING_SYSTEM, spacingPrompt(question), SPACING_TOKENS);
  return agree(read(said), read(again.trim())) ? { when: said } : span ? 'unsure' : null;
}
