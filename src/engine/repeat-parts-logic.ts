/**
 * A repeat as said, taken apart by the model and put together by code, as an alarm's time in words
 * is (clock-half-logic.ts). The argument step wrote the whole rule in one go and nothing checked
 * it: French "chaque dimanche" became Tuesday, "every night at 8" was 08:00, and an alarm "for 3
 * days" lost its end (local model, 22 Dec). Now each part needs two sources that agree:
 * - the rhythm (every day, every week ...): the English reader, or the argument step, against the
 *   parts pass ([REPEAT_PARTS_SYSTEM]);
 * - the weekday: the platform's locale data (moment-words.ts), which has every weekday of every
 *   language of the app, against the pass; a short or joined form it does not have ("Samstagabend",
 *   "toda segunda") needs the pass and the argument step to agree;
 * - the clock: the request's digits; a time in words goes through the clock's own parts;
 * - the half of the day: the words for the part of the day, in the request or by the pass.
 * What does not agree, and a rhythm the app cannot keep (every two weeks, the first Monday), is
 * asked about: the arguments are marked `unsure` and askBeforeCall (clarify-logic.ts) asks before
 * any card. An end said as a length ("for 3 days") is counted from the first time.
 * Pure but for the model calls it is given. Tested in __tests__/repeat-parts-test.ts.
 */
import { parseDays } from '@/integrations/alarm-logic';
import { parseWhen, readUntil, splitWhen } from '@/memory/followup-logic';
import {
  dayOfMark,
  marksIn,
  mayNameTime,
  namesDays,
  namesWeeks,
  partWeekdays,
  plainText,
  spanIn,
  vocabulary,
  type Mark,
} from '@/memory/moment-words';
import { namesEvery, nextOccurrence, parseRepeat, type Repeat } from '@/memory/repeat-logic';

import { settledClock } from './clock-half-logic';
import { clockWords, hoursByMarks, timeAnswered } from './spoken-when';
import { endLookedFor, isThing, parseRepeatEnd, REPEAT_END_SYSTEM, REPEAT_END_TOKENS, repeatEndPrompt, withEnd, wordsLeftOut } from './repeat-end-logic'; // prettier-ignore

type Args = Record<string, unknown>;
type Ask = (prompt: string, system: string, maxTokens: number) => Promise<string>;

const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']; // prettier-ignore

type Part = 'morning' | 'noon' | 'afternoon' | 'evening' | 'night';
const PARTS: Part[] = ['morning', 'noon', 'afternoon', 'evening', 'night'];
type Often = 'once' | 'day' | 'workdays' | 'weekend' | 'week' | 'month' | 'year' | 'other';
export type RepeatParts = {
  often: Often;
  days: number[];
  /** The day of the month; 31 for the last. */
  date: number | null;
  part: Part | null;
  /** A clock time is said. */
  clock: boolean;
  /** No rhythm found ("0", the line's own word for nothing), where once was asked for. */
  none?: true;
};

const partsCase = (request: string) => `Request: ${JSON.stringify(request)}\nParts:`;
export const repeatPartsPrompt = (question: string) => partsCase(question.slice(0, 300));

/** The worked requests are made up, in several languages; one short line each. */
export const REPEAT_PARTS_SYSTEM =
  'You take apart how often a request is to happen. You do not answer it. Reply on one line with three words, a semicolon between them.\n' +
  'First what it repeats on: day, workdays, weekend, the English names of its weekdays, month and its day, or year; once if it does not repeat; other for any other rhythm (every two weeks, every few hours, twice a day, every day but one, one Monday of the month).\n' +
  'Then the part of the day the request has a word for: morning, noon, afternoon, evening, night, or 0.\n' +
  'Then clock if it says a clock time, or 0.\n\n' +
  [
    ['Remind me to feed the cat every evening at 6', 'day; evening; clock'],
    ['Erinnere mich jeden Mittwoch um 17 Uhr ans Training', 'Wednesday; 0; clock'],
    ['Rappelle-moi demain matin d’appeler Luc', 'once; morning; 0'],
    ['Every other week on Friday remind me to back up', 'other; 0; 0'],
    ['Recuérdame cada noche cerrar la puerta', 'day; night; 0'],
    ['Lembra-me toda terça às 11h da reunião', 'Tuesday; 0; clock'],
    ['Tell me the news on workdays at half past seven', 'workdays; 0; clock'],
    ['Herinner me elke dinsdagochtend aan de vuilnis', 'Tuesday; morning; 0'],
    ['Przypomnij mi w każdy wtorek i piątek o 9 o lekach', 'Tuesday, Friday; 0; clock'],
    ['Ricordami il 5 di ogni mese di pagare la luce', 'month 5; 0; 0'],
    ['毎週木曜の夜9時にゴミ出しをリマインドして', 'Thursday; night; clock'],
    ['Remind me on Friday at 4 to call Sam', 'once; 0; clock'],
    ['Rappelle-moi chaque samedi à 15h de passer chez Léa', 'Saturday; 0; clock'],
    ['On the last day of each month tell me my balance', 'month last; 0; 0'],
    ['Jeden zweiten Tag um 8 Uhr Blumen gießen', 'other; 0; clock'],
    ['Przypominaj mi codziennie o 16:00 o spacerze', 'day; 0; clock'],
    ['Every day except Tuesday remind me to stretch', 'other; 0; 0'],
    ['On the first Monday of every month at 10 read me my goals', 'other; 0; clock'],
    ['Wake me every Saturday and Sunday at 9', 'weekend; 0; clock'],
    ['Ricordami ogni domenica alle 9 di chiamare la nonna', 'Sunday; 0; clock'],
    ['Remind me to renew the insurance every year on 4 May', 'year; 0; 0'],
  ]
    .map(([q, x]) => `${partsCase(q)} ${x}`)
    .join('\n\n');

export const REPEAT_PARTS_TOKENS = 20;

const NAMED: Record<string, Often> = { once: 'once', day: 'day', workdays: 'workdays', weekend: 'weekend', year: 'year', other: 'other' }; // prettier-ignore

/** The pass's line; null when it is not one of the forms asked for. */
export function parseRepeatParts(reply: string): RepeatParts | null {
  const line = reply.trim().split('\n')[0].toLowerCase().replace(/^parts:\s*/, '').replace(/[.\s]+$/, ''); // prettier-ignore
  const [first, second, clock] = line.split(';').map((x) => x.trim());
  if (second === undefined) return null;
  let on = first.replace(/^every (?!other|second|two|few)/, '').trim();
  let part = second;
  // The part of the day written as the rhythm ("every night; 0"): every day, at that part of it.
  if ((PARTS as string[]).includes(on)) [on, part] = ['day', part === '0' ? on : part];
  if (/^(?:today|tomorrow|tonight)$/.test(on)) on = 'once';
  // The line's own 0, for a rhythm the request has no word for: "0; 0; clock" is how most requests
  // for a time in words came back (alarms on the hour and a half, 28 Dec), and was no reading.
  const none = /^(?:0|none)$/.test(on);
  if (none) on = 'once';
  const words = on.split(/[\s,]+|\band\b/).filter(Boolean);
  const days = words.map((w) => DAYS.findIndex((d) => d.toLowerCase() === w.replace(/s$/, '')));
  let often: Often | undefined;
  let date: number | null = null;
  if (NAMED[on]) often = NAMED[on];
  else if (words.length && days.every((d) => d >= 0)) often = 'week';
  else if (words[0] === 'month' && words.length <= 2) {
    often = 'month';
    const n = parseInt(words[1] ?? '', 10);
    date = words[1] === 'last' ? 31 : n >= 1 && n <= 31 ? n : null;
    if (words[1] && date === null) return null;
  }
  if (!often) return null;
  const named = (PARTS as string[]).includes(part);
  const set = often === 'week' ? [...new Set(days)].sort() : [];
  // Saturday and Sunday are the weekend, whichever way it was written.
  if (same(set, [0, 6])) return { often: 'weekend', days: [], date, part: named ? (part as Part) : null, clock: clock === 'clock' }; // prettier-ignore
  return { often, days: set, date, part: named ? (part as Part) : null, clock: clock === 'clock', ...(none ? { none } : {}) }; // prettier-ignore
}

const spacingCase = (request: string) => `Request: ${JSON.stringify(request)}\nEnglish:`;
export const spacingPrompt = (question: string) => spacingCase(question.slice(0, 300));

/**
 * A second look at the rhythm alone: said again in English, which code then reads (parseSpacing).
 * Asked for one word instead (every one, or some left out), it called "ogni sabato" and "toda
 * sexta" something else 3 times of 3; said in English, both were right 3 times of 3 (23 Dec).
 */
export const SPACING_SYSTEM =
  'You say in English how often a request is to happen, word for word, and nothing else: its days, and every, every other, every second, every third, once or twice, first or last as it says them. Leave out the clock time and what to do.\n\n' +
  [
    ['Erinnere mich jeden Mittwoch um 17 Uhr ans Training', 'every Wednesday'],
    ['Alle zwei Wochen freitags um 8 das Altpapier rausstellen', 'every two weeks on Fridays'],
    ['Rappelle-moi demain matin d’appeler Luc', 'tomorrow morning'],
    ['Rappelle-moi une semaine sur trois d’appeler Luc', 'one week in three'],
    ['Rappelle-moi tous les samedis à 15h de passer chez Léa', 'every Saturday'],
    ['Recuérdame cada noche cerrar la puerta', 'every night'],
    ['Me lembra terça sim, terça não de ligar para a Ana', 'every other Tuesday'],
    ['Herinner me om de dag aan mijn oefeningen', 'every other day'],
    ['Zet om de week donderdags de kliko buiten', 'every other week on Thursdays'],
    ['Przypominaj mi codziennie o 16:00 o spacerze', 'every day'],
    ['Ricordami il venerdì alle 4 di chiamare Sara', 'on Fridays'],
    [
      'Ricordami ogni primo sabato del mese di pulire il forno',
      'every first Saturday of the month',
    ],
    ['Am 12. jeden Monats das Konto prüfen', 'on the 12th of every month'],
    ['毎週木曜の夜9時にゴミ出しをリマインドして', 'every Thursday night'],
    ['一日おきに10時に走るようリマインドして', 'every other day'],
  ]
    .map(([q, x]) => `${spacingCase(q)} ${x}`)
    .join('\n\n');

export const SPACING_TOKENS = 20;

const ORDINALS = 'first|second|third|(?:four|fif|six|seven|eigh|nin|ten|eleven|twelf|(?:thir|four|fif|six|seven|eigh|nine)teen|twentie|thirtie)th|(?:twenty|thirty)[- ](?:first|second|third|(?:four|fif|six|seven|eigh|nin)th)'; // prettier-ignore

/** The words of a rhythm that leaves none out; any other word in the reply is one that may. */
const PLAIN = new RegExp(
  `^(?:every|each|on|in|at|the|of|and|to|from|through|until|daily|weekly|monthly|yearly|(?:day|night|evening|morning|afternoon|noon|midday|week|month|year|weekday|workday|weekend|${DAYS.join('|')})s?|${MONTHS.join('|')}|\\d{1,2}(?:st|nd|rd|th)?)$`,
  'i',
);

/**
 * What the English of the second look says: each one, a plural day alone (HABIT_SYSTEM), some left
 * out, or once; null for nothing.
 */
export function parseSpacing(reply: string): 'every' | 'habit' | 'skips' | 'once' | null {
  const said = reply.trim().split('\n')[0].toLowerCase().replace(/^english:\s*/, '').replace(/[."”“]+/g, ''); // prettier-ignore
  const words = said.split(/[\s,]+/).filter(Boolean);
  if (!words.length) return null;
  const again = /\b(?:every|each|daily|weekly|monthly|yearly|(?:mon|tues|wednes|thurs|fri|satur|sun|week|work)days|(?:weekend|morning|evening|night|afternoon)s)\b/; // prettier-ignore
  // The day of the month, in words too: "the first of every month" leaves no month out.
  const dated = said.replace(
    new RegExp(`\\b(?:last|${ORDINALS})(?: day)?(?= of (?:every|each|the) month\\b)`),
    '1st',
  );
  // "every 2nd day", "every 3 weeks": a number that counts, not a day of the month.
  if (new RegExp(`\\d+(?:st|nd|rd|th)? (?!of\\b|${MONTHS.join('|')})`, 'i').test(dated)) return 'skips'; // prettier-ignore
  if (dated.split(/[\s,]+/).every((w) => PLAIN.test(w))) {
    if (/\b(?:every|each|to|daily|weekly|monthly|yearly)\b/.test(said)) return 'every';
    return again.test(said) ? 'habit' : 'once';
  }
  return again.test(said) || /\b(?:other|second|third|once|twice|one|two)\b/.test(said) ? 'skips' : 'once'; // prettier-ignore
}

const habitCase = (request: string) => `Request: ${JSON.stringify(request)}\nRepeats:`;
export const habitPrompt = (question: string) => habitCase(question.slice(0, 300));

/**
 * A third look, only where the English of the second is a plural day alone ("on Fridays"): so it
 * said a habit ("los domingos") and one Friday ("w piątek") alike.
 */
export const HABIT_SYSTEM =
  'You read whether a request repeats. Reply with one word.\n' +
  'every: each time the day comes round, a habit.\n' +
  'once: only the next one.\n\n' +
  [
    ['Erinnere mich mittwochs um 17 Uhr ans Training', 'every'],
    ['Erinnere mich am Mittwoch um 17 Uhr ans Training', 'once'],
    ['Rappelle-moi le samedi à 9h le marché', 'every'],
    ['Rappelle-moi samedi à 9h le marché', 'once'],
    ['Los martes a las 8 avísame de la basura', 'every'],
    ['El martes a las 8 avísame de la basura', 'once'],
    ['Ricordami venerdì alle 4 di chiamare Sara', 'once'],
    ['Às quintas às 10h me lembra da feira', 'every'],
    ['Na quinta às 10h me lembra da feira', 'once'],
    ['We wtorki o 10 przypomnij mi o raporcie', 'every'],
    ['We wtorek o 10 przypomnij mi o raporcie', 'once'],
    ['Zaterdag om 11 uur de markt niet vergeten', 'once'],
    ['Avísame a las cinco menos cuarto', 'once'],
    ['Um acht wecken, bitte', 'once'],
    ['Avísame todos los días a las cinco', 'every'],
    ['Codziennie o 8 budź mnie', 'every'],
    ['水曜日はいつも8時に知らせて', 'every'],
    ['水曜日の8時に知らせて', 'once'],
  ]
    .map(([q, x]) => `${habitCase(q)} ${x}`)
    .join('\n\n');

/** A repeat rule, whoever read it. */
type Rule = { often: Exclude<Often, 'once' | 'other'>; days: number[]; date: number | null };

const WORKDAYS = [1, 2, 3, 4, 5];
const same = (a: number[], b: number[]) => a.length === b.length && a.every((d) => b.includes(d));

function ruleOf(r: string): Rule {
  const [kind, n] = r.split(':');
  if (kind === 'weekly') return { often: 'week', days: n ? [+n] : [], date: null };
  if (kind === 'monthly') return { often: 'month', days: [], date: n ? +n : null };
  if (kind === 'weekdays') return { often: 'workdays', days: [], date: null };
  return { often: kind === 'yearly' ? 'year' : 'day', days: [], date: null };
}

/** The rule in the days an alarm repeats on. */
function ruleOfDays(d: number[]): Rule | null {
  if (!d.length) return null;
  if (d.length === 7) return { often: 'day', days: [], date: null };
  if (same(d, WORKDAYS)) return { often: 'workdays', days: [], date: null };
  if (same(d, [0, 6])) return { often: 'weekend', days: [], date: null };
  return { often: 'week', days: d, date: null };
}

/** What the argument step wrote as the rule. */
function writtenRule(tool: string, args: Args): Rule | null {
  const str = (k: string) => (typeof args[k] === 'string' ? (args[k] as string) : '');
  if (tool === 'alarm') return ruleOfDays(parseDays(str('days')));
  const said = parseRepeat(str('when'));
  if (tool === 'reminder') {
    // Its rule in the start's words alone ("every morning at 7", no repeat) is one it wrote too.
    if (!str('repeat') && !said) return null;
    const own = ruleOf(str('repeat') || said!.repeat);
    if (own.often === 'week') own.days = parseDays(str('when'));
    if (own.often === 'month' && said) own.date = ruleOf(said.repeat).date;
    return own;
  }
  if (/\bweek ?ends?\b/i.test(str('when'))) return { often: 'weekend', days: [], date: null };
  if (!said) return null;
  const rule = ruleOf(said.repeat);
  if (rule.often === 'week') rule.days = parseDays(str('when'));
  return rule;
}

/** The half of the day of hour [h] (1 to 12) in a part of the day; null when that does not say it. */
export function hourInPart(h: number, part: Part): number | null {
  // "12 de la mañana" and "11 de la tarde" say no other half than the clock itself.
  if (part === 'morning') return h;
  if (part === 'noon') return h >= 11 ? h : h <= 2 ? h + 12 : null;
  if (part === 'afternoon') return h === 12 || h === 11 ? h : h <= 7 ? h + 12 : null;
  if (part === 'evening') return h === 12 ? 0 : h >= 4 ? h + 12 : null;
  return h === 12 ? 0 : h <= 4 ? h : h >= 7 ? h + 12 : null;
}

const two = (n: number) => String(n).padStart(2, '0');

/** The hour a part of the day stands for when no clock is said, as the English reader has it. */
const PART_HOUR: Record<Part, number> = { morning: 9, noon: 12, afternoon: 15, evening: 19, night: 20 }; // prettier-ignore

const listed = (days: number[]) => days.map((d) => DAYS[d]).join(' and ');
const nth = (n: number) => {
  const end = n % 100 >= 11 && n % 100 <= 13 ? 'th' : (['th', 'st', 'nd', 'rd'][n % 10] ?? 'th');
  return `${n}${end}`;
};
const dateWords = (n: number) => `on the ${n === 31 ? 'last day' : nth(n)} of every month`;

/** [question] without the first place it says [words]. */
function without(question: string, words: string): string {
  const i = words ? question.toLowerCase().indexOf(words.toLowerCase()) : -1;
  return i < 0 ? question : `${question.slice(0, i)} ${question.slice(i + words.length)}`;
}

/** The clock times written in digits, each once, and whether no other word may belong to them. */
function digitClock(
  text: string,
  english: boolean,
): { at: number[]; plain: boolean; half: boolean } {
  const t = plainText(text);
  const marks = marksIn(text).filter((m) => m.kind === 'clock');
  const at = new Map<number, boolean>();
  let plain = true;
  for (const m of marks) {
    const c = m.clock;
    const words = t.slice(m.a, m.b);
    const whole = /\d\s?[:.h]\s?\d{2}/.test(words) || !!c.half || c.h > 12;
    const h = c.half === 'pm' && c.h < 12 ? c.h + 12 : c.half === 'am' && c.h === 12 ? 0 : c.h;
    at.set(h * 60 + c.m, !!c.half || c.h > 12 || c.h === 0);
    // "half 8 uur", "8 Uhr dreißig", "8時半": a bare hour's neighbours may change it.
    if (!whole && !english) plain = false;
  }
  if (!marks.length && english) {
    const m = /\bat (\d{1,2})(?! ?(?:\d|:|(?:minutes? )?(?:past|to) (?:\d|(?:one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve)\b))|[- ]?(?:thirty|fifteen|twenty|forty|fifty))/.exec(t); // prettier-ignore
    if (m && +m[1] <= 23) at.set(+m[1] * 60, +m[1] > 12 || m[1] === '0');
  }
  return { at: [...at.keys()], plain, half: [...at.values()].every(Boolean) && at.size > 0 };
}

/** Whether [text] has the number [n] in digits. */
const namesNumber = (text: string, n: number) => new RegExp(`(?<!\\d)0?${n}(?!\\d)`).test(plainText(text)); // prettier-ignore

const minutesOf = (at: number) => {
  const d = new Date(at);
  return d.getHours() * 60 + d.getMinutes();
};

/**
 * The end [words] say, as a day the time reader reads: a length counted from the [first] time ("for
 * 3 days": the first day and the two after it), or a weekday, a date or a month in any language of
 * the app. Null: they say no day, so the person is asked.
 */
export function endWords(words: string, first: number, now: Date): string | null {
  const day = (d: Date) => `${d.getDate()} ${MONTHS[d.getMonth()]} ${d.getFullYear()}`;
  const from = new Date(first);
  const on = (y: number, m: number, d: number) => day(new Date(y, m, d));
  const [y, m, d] = [from.getFullYear(), from.getMonth(), from.getDate()];
  const said = /^\W*(?:for |during |over )?(?:the )?(?:next |coming )?(\d{1,3}|an?|one|two|three|four|five|six|seven|eight|nine|ten|twelve|fourteen|thirty) (day|week|month)s?\W*$/i.exec(words.trim()); // prettier-ignore
  if (said) {
    const w = 'zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen'.split(' '); // prettier-ignore
    const s = said[1].toLowerCase();
    const n = /^\d/.test(s) ? +s : s.startsWith('a') ? 1 : s === 'thirty' ? 30 : w.indexOf(s);
    if (n < 1) return null;
    if (said[2].toLowerCase() === 'month') return on(y, m + n, d - 1);
    return on(y, m, d + n * (said[2].toLowerCase() === 'week' ? 7 : 1) - 1);
  }
  // Any other length in English words is no end day ("in three days" is read as a moment).
  if (/\b(?:for|times)\b/i.test(words)) return null;
  const span = spanIn(words);
  const marks = marksIn(words).filter((k) => k.kind !== 'clock' && k.kind !== 'period');
  if (span) {
    if (marks.length || span.minutes % 1440) return null;
    return on(y, m, d + span.minutes / 1440 - 1);
  }
  const until = readUntil(words, now);
  // Only a part of a day ("ten in the evening") is no day to stop on: asked.
  if (!marks.length && marksIn(words).length) return null;
  if (marks.length > 1) return null;
  if (marks.length === 1) {
    const at = new Date(dayOfMark(marks[0] as Parameters<typeof dayOfMark>[0], now));
    // Both readers read a day, and not the same one: asked.
    if (until !== null && new Date(until).toDateString() !== at.toDateString()) return null;
    return day(at);
  }
  if (until !== null) return words;
  // A number nobody read is part of the end ("bis zum 5."): asked.
  if (/\d/.test(words.replace(/(?<!\d)\d{4}(?!\d)/, ''))) return null;
  const t = ` ${plainText(words)} `;
  const months = new Set(
    vocabulary().months.flatMap(
      ([w, i]) =>
      w.length >= 3 && new RegExp(`[^\\p{L}]${w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}[^\\p{L}]`, 'u').test(t) ? [i] : [], // prettier-ignore
    ),
  );
  const year = /(?<!\d)\d{4}(?!\d)/.exec(t)?.[0];
  // A month alone is counted to its last day ("bis Juni"): one word before it at most, since
  // "Anfang Juni" or "mid-June" is another day.
  const others = (t.match(/[\p{L}\p{M}]+/gu) ?? []).length;
  if (months.size !== 1 || others > 2) return null;
  return `${MONTHS[[...months][0]]}${year ? ` ${year}` : ''}`;
}

const HOURS = 'one two three four five six seven eight nine ten eleven twelve'.split(' ');

/** English hours in words where a clock is said ("ten in the evening", "at seven") in digits. */
export function hoursInDigits(text: string): string {
  const n = (w: string) => String(HOURS.indexOf(w.toLowerCase()) + 1);
  const h = HOURS.join('|');
  return text
    .replace(new RegExp(`\\b(${h})[ -](thirty|fifteen|forty[ -]five)\\b`, 'gi'), (_m, w, x) => `${n(w)}:${/^t/i.test(x) ? 30 : /^fi/i.test(x) ? 15 : 45}`) // prettier-ignore
    .replace(new RegExp(`(?<!\\b(?:past|to|half) )\\b(${h})(?= (?:in the (?:morning|afternoon|evening)|at night|o.?clock|[ap]\\.?m)\\b)`, 'gi'), (_m, w) => n(w)) // prettier-ignore
    .replace(new RegExp(`\\bat (${h})\\b(?! (?:past|to|minutes?|[a-z]+ (?:past|to))\\b)`, 'gi'), (_m, w) => `at ${n(w)}`); // prettier-ignore
}

/** What is left open, for askBeforeCall. */
export type Unsure = 'time' | 'repeat' | 'rhythm' | 'day' | 'until' | 'alarm_end' | 'alarm_day';

/** The clock in a when's words as this file writes it, or '' when they have none. */
const clockIn = (when: string, now: Date): string => {
  const said = parseRepeat(when);
  const w = parseWhen(said ? when.replace(said.words, ' ') : when, now);
  return w && !w.allDay ? clockWords(minutesOf(w.at)) : '';
};

/**
 * What the reply to a question about a repeat gives ([got], the argument step on the reply), put
 * with what was settled before ([kept]): the time asked for goes with the day kept, and the day or
 * rhythm asked for with the time kept. Null: the reply gives nothing for what was asked.
 */
export function repeatAnswered(
  tool: string,
  field: 'clock' | 'repeat',
  kept: Args,
  got: Args,
  now = new Date(),
): Args | null {
  const str = (a: Args, k: string) => (typeof a[k] === 'string' ? (a[k] as string).trim() : '');
  const had = str(kept, 'when');
  const says = str(got, 'when');
  if (field === 'clock') return timeAnswered(kept, got, now);
  if (got.unsure) return null;
  // "Just once": the time that was given stands, with no repeat.
  if (got.once) {
    const { repeat: _repeat, unsure: _unsure, ...rest } = kept;
    const w = parseWhen(had, now);
    return w && !parseRepeat(had) ? rest : null;
  }
  const rule = writtenRule(tool, got);
  if (!rule || (rule.often === 'week' && !rule.days.length)) return null;
  const clock = clockIn(says, now) || clockIn(had, now);
  const m = /(\d+):(\d+)(am|pm)/.exec(clock);
  const at = m ? ((+m[1] % 12) + (m[3] === 'pm' ? 12 : 0)) * 60 + +m[2] : null;
  const out: Args = { ...kept, when: whenOf(tool, rule, at, says) };
  if (tool === 'reminder') out.repeat = REPEAT_OF[rule.often];
  return out;
}

/** The reminder tool's word for each rhythm. */
const REPEAT_OF = { day: 'daily', workdays: 'weekdays', week: 'weekly', month: 'monthly', year: 'yearly', weekend: 'weekly' }; // prettier-ignore

/** [args] checked part by part (file head), or marked `unsure` with what is to be asked. */
export async function settledRepeat(
  tool: string,
  question: string,
  args: Args,
  now: Date,
  ask: Ask,
  o: { repeatDropped?: boolean; reply?: boolean } = {},
): Promise<Args> {
  const str = (k: string) => (typeof args[k] === 'string' ? (args[k] as string).trim() : '');
  const doing = str('do');
  if (!['reminder', 'routine', 'alarm'].includes(tool) || question.length > 300) return args;
  if (tool === 'routine' && doing && doing !== 'add') return args;
  if (tool === 'alarm' && ((doing && doing !== 'set') || !str('time'))) return args;
  // Each look is asked once for a request, whoever needs its answer again.
  const had = new Map<string, Promise<string>>();
  const get = (system: string, prompt: string, max: number) => {
    const key = `${system}\n${prompt}`;
    if (!had.has(key))
      had.set(
        key,
        ask(prompt, system, max).catch(() => ''),
      );
    return had.get(key)!;
  };
  const unsure = (what: Unsure, more: Args = {}): Args => ({ ...args, ...more, unsure: what });

  const written = writtenRule(tool, args);
  // Written in the start's words alone, a rule is looked at once more (habit, below).
  const loose = tool === 'reminder' && !str('repeat');
  let until = str('until');
  // The Clock app's alarms have no end: one that is said is told, never dropped.
  const every = !!written || !!parseRepeat(question) || namesEvery(question);
  if (tool === 'alarm' && every && wordsLeftOut(question, written ? args : { ...args, days: '' })) {
    const reply = await get(REPEAT_END_SYSTEM, repeatEndPrompt(question), REPEAT_END_TOKENS);
    until = parseRepeatEnd(reply, question) ?? '';
    if (until) return unsure('alarm_end');
  }
  // How often is read without the end: "for 3 days" was said again as every three days.
  const going = without(question, until).replace(/\s+/g, ' ').trim();
  const start = hoursInDigits(without(question, until));
  const en = parseRepeat(start);
  const rest = en && en.repeat === 'weekdays' ? without(start, en.words) : start;
  const marks = marksIn(rest);
  const named = [...new Set(marks.flatMap((m) => (m.kind === 'weekday' ? [m.weekday] : [])))];
  const english = !!en || !!splitWhen(start).whenText;
  const enRule = en ? ruleOf(en.repeat) : null;
  const fits = !!enRule && (enRule.often === 'week' ? named.length <= 1 : named.length === 0);

  // An English request that names no rhythm, filled with none: a one-off, as before.
  if (!every && english && tool === 'routine' && named.length < 2) return args;

  let parts: RepeatParts | null = null;
  let rule: Rule | null = null;
  if (fits) {
    rule = { ...enRule!, days: enRule!.often === 'week' ? named : [] };
  } else if (every || !english || named.length > 1) {
    parts = parseRepeatParts(
      await get(REPEAT_PARTS_SYSTEM, repeatPartsPrompt(going), REPEAT_PARTS_TOKENS),
    );
    const habit = async () => {
      const one = /^\W*(every|once)\b/i.exec(await get(HABIT_SYSTEM, habitPrompt(going), 4));
      return one ? (one[1].toLowerCase() as 'every' | 'once') : null;
    };
    const spacing = async () => {
      const said = parseSpacing(await get(SPACING_SYSTEM, spacingPrompt(going), SPACING_TOKENS));
      return said === 'habit' ? habit() : said;
    };
    // A repeat only the passes see: the argument step wrote none, and the request has no weekday
    // and no word for days or weeks. "I must be up at half past six" was read as every day by both
    // (Portuguese, held-out set, 23 Dec). Once when two looks say so; asked otherwise.
    // A part of the day named, or the day of the month in digits, is seen: the looks below settle it.
    const dayInDigits =
      parts?.often === 'month' && parts.date !== null && namesNumber(start, parts.date);
    const seen = dayInDigits || marks.some((m) => m.kind === 'period');
    const unseen = !seen && !written && !enRule && !namesDays(rest) && !namesWeeks(rest) && !named.length && !partWeekdays(rest).joined.length; // prettier-ignore
    // A time at the half hour draws the pass to a rhythm nobody said, or to a line that is none
    // ("every two weeks", "daily", "clock" for a bare "halb sieben", 28 Dec): the same two looks.
    if (unseen && parts?.often !== 'once') {
      if ((await spacing()) === 'every' || (await habit()) !== 'once') return unsure('repeat');
      parts = { part: null, clock: true, ...(parts ?? { none: true }), often: 'once', days: [], date: null }; // prettier-ignore
    }
    if (!parts) return unsure('repeat');
    // One day named and no word for each one: the parts pass and the English both write a rule for
    // it ("samedi": Saturday, every Saturday; 27 Dec, 48 of 56 one-offs asked about). The argument
    // step wrote no repeat; with the look made for this reading none either, it is that day alone.
    // A rhythm that may leave some out needs the English to read none as well.
    // A week named beside the day ("om de week op maandag") is never that day alone unasked.
    if (!every && parts.often !== 'once' && (await habit()) === 'once' && !namesWeeks(rest))
      if (parts.often !== 'other' || (await spacing()) === 'once')
        parts = { ...parts, often: 'once', days: [], date: null };
    // Said to be one the app cannot keep only when both readings leave some out; else asked.
    if (parts.often === 'other') return unsure((await spacing()) === 'skips' ? 'rhythm' : 'repeat');
    if (parts.often === 'once') {
      if (written || en) return unsure('repeat');
      // No rhythm found is less than once said: a second look must read it as once too.
      if (parts.none && (await habit()) !== 'once' && (await spacing()) !== 'once')
        return unsure('repeat');
      // A reminder with no start that can be read, although the request may name one ("over 2
      // uur"): asked when. No rhythm found is no answer "just once" either.
      if (
        parts.none &&
        tool === 'reminder' &&
        !parseWhen(str('when'), now) &&
        mayNameTime(question)
      )
        // prettier-ignore
        return { ...args, when: '', unsure: 'when' };
      // The argument step wrote a repeat that the check then took out: a third reading settles it.
      if (o.repeatDropped && (await spacing()) !== 'once') return unsure('repeat');
      if (o.reply && !named.length && !parts.none) return { ...args, once: true };
    } else {
      const other = written ?? enRule;
      // The days named: whole, or in a form the locale data has a part of.
      const part = partWeekdays(rest);
      const days = [...new Set([...named, ...part.joined])];
      if (!days.length && parts.often === 'week') days.push(...part.short);
      // A second reading of the rhythm: the argument step's; the weekday the request names; or,
      // for a day's or a month's in a request that names no weekday, the look at the spacing.
      const byName = parts.often === 'week' && days.length > 0 && same(days, parts.days);
      const may = other?.often === parts.often || byName || (parts.often === 'day' && !days.length) || (parts.often === 'month' && !days.length && !written); // prettier-ignore
      if (!may) return unsure('repeat');
      // A week named beside the day ("om de week op maandag", every other one) that neither
      // reading speaks of, both of which are the model's.
      if (parts.often === 'week' && !english && namesWeeks(rest)) return unsure('repeat');
      if ((await spacing()) !== 'every') return unsure('repeat');
      // A weekday named and no repeat written: one Friday or each one is looked at once more.
      if ((!written || loose) && !enRule && (await habit()) !== 'every') return unsure('repeat');
      rule = { often: parts.often, days: [], date: null };
      if (parts.often === 'week') {
        const ref = days.length ? days : (written?.days ?? []);
        if (!same(ref, parts.days)) return unsure('day');
        rule.days = parts.days;
      } else if (parts.often === 'month') {
        if (days.length) return unsure('repeat');
        if (parts.date !== (other?.date ?? null) && !dayInDigits) return unsure('day');
        rule.date = parts.date;
      } else if (parts.often === 'workdays' && same(days, [1, 5])) {
        // "De lunes a viernes": the two ends of the working week, with two readings that say so.
        if (written?.often !== 'workdays') return unsure('repeat');
      } else if (parts.often === 'weekend' ? !days.every((d) => d % 6 === 0) : days.length) {
        return unsure('repeat');
      }
    }
  }
  // The day it repeats on, said once, is its start and not its end ("ogni lunedì": "lunedì").
  const isStart = (words: string) => {
    const daysOf = (s: string) => marksIn(s).flatMap((m) => (m.kind === 'weekday' ? [m.weekday] : [])); // prettier-ignore
    return rule?.often === 'week' && daysOf(words).length > 0 && !daysOf(without(question, words)).length; // prettier-ignore
  };
  // The end was looked for only when the argument step wrote a repeat and left words out; a
  // sentence copied whole into the thing leaves none out.
  if (rule && !until && tool !== 'alarm' && !endLookedFor(tool, question, args)) {
    const what = str('what') || str('instruction');
    if (!fits || spanIn(what) || marksIn(what).length) {
      const reply = await get(REPEAT_END_SYSTEM, repeatEndPrompt(question), REPEAT_END_TOKENS);
      until = parseRepeatEnd(reply, question) ?? '';
      if (until && (isThing(args, until) || isStart(until))) until = '';
      // With an end, its words are left out of the start, which is read again without them.
      if (until) return settledRepeat(tool, question, withEnd(args, until), now, ask, o);
    }
  }
  if (rule?.often === 'week' && !rule.days.length && tool !== 'reminder') return unsure('day');
  // A reminder repeats by one rule; more than one weekday is not one.
  if (tool === 'reminder' && rule && (rule.often === 'weekend' || rule.days.length > 1))
    return unsure('day');
  if (tool === 'routine' && rule?.often === 'year') return unsure('repeat');
  if (tool === 'alarm' && rule && (rule.often === 'month' || rule.often === 'year'))
    return unsure('alarm_day');

  // --- The clock ---
  // A one-off reminder's time in words is settled by its own readings (spoken-when.ts).
  if (tool === 'reminder' && !rule && !/\p{Nd}/u.test(question)) return args;
  const bare = rule?.date ? start.replace(new RegExp(`(?<!\\d)0?${rule.date}(?!\\d)`), ' ') : start;
  const digits = digitClock(bare, english);
  if (digits.at.length > 1 && rule) return unsure('time');
  const whenOnly = parseRepeat(str('when'));
  const own =
    tool === 'alarm'
      ? null
      : parseWhen(whenOnly ? str('when').replace(whenOnly.words, ' ') : str('when'), now);
  const filled =
    tool === 'alarm'
      ? +str('time').slice(0, 2) * 60 + +str('time').slice(3)
      : own && !own.allDay
        ? minutesOf(own.at)
        : null;
  const enText = splitWhen(en ? without(start, en.words) : start).whenText;
  const enWhen = english && enText ? parseWhen(enText, now) : null;
  const enSure = !!enWhen && !enWhen.allDay && /\b(?:noon|midday|midnight)\b|\b(?:past|to) \w+/i.test(enText); // prettier-ignore
  // A clock in digits that the argument step left out is the one to settle.
  let reread = false;
  let at: number | null = filled ?? (digits.at.length === 1 ? digits.at[0] : null);
  // The one number of a request that says a clock ("jeden Abend um 8"), which no reader took for
  // one: the clock's own parts read it below, or it is asked for.
  const numbers = plainText(bare).match(/\d+/g) ?? [];
  if (at === null && rule && parts?.clock && numbers.length === 1 && +numbers[0] <= 23)
    at = +numbers[0] * 60;
  if (digits.at.length === 1 && digits.plain) {
    // The digits said are the clock, whatever was written.
    if (at === null || at % 720 !== digits.at[0] % 720) reread = true;
    if (at === null || at % 720 !== digits.at[0] % 720 || digits.half) at = digits.at[0];
  } else if (enSure) {
    at = minutesOf(enWhen!.at);
    // "Quarter past six" with no half said: the reader takes the evening, an alarm the clock as
    // said, like one in digits (clock-half-logic.ts).
    const half = /\b(?:noon|midday|midnight|[ap]\.?m)\b/i.test(enText) || marks.some((m) => m.kind === 'period' || (m.kind === 'relative' && !!m.hours)); // prettier-ignore
    if (tool === 'alarm' && !half) at %= 720;
  } else if (tool !== 'alarm') {
    const said = digits.at.length === 1 || !!parts?.clock;
    // With no repeat, a clock written that the pass did not see is a part of the day's own hour
    // ("tomorrow morning"), or is read again.
    const stands = !said && !rule && !!parts?.part && at !== null && hourInPart(Math.floor(at / 60) % 12 || 12, parts.part) === Math.floor(at / 60); // prettier-ignore
    if (stands) return args;
    if (at !== null && (said || !parts || !rule)) {
      const words = !english || !digits.at.length;
      // A when with a clock no word of an English request says is left to the readers before.
      if (words) {
        const time = await settledClock({ hour: Math.floor(at / 60) }, `${two(Math.floor(at / 60))}:${two(at % 60)}`, bare, ask); // prettier-ignore
        if (time === null) return unsure('time', open(tool, args, rule));
        at = +time.slice(0, 2) * 60 + +time.slice(3);
      }
    } else if (at !== null && !said) {
      // The pass sees no clock time: only the part of the day, or nothing, was said.
      at = null;
    } else if (said) return unsure('time', open(tool, args, rule));
  }

  // --- The half of the day ---
  const oneOff = !rule;
  if (at !== null && !digits.half && (!oneOff || reread)) {
    const h = Math.floor(at / 60) % 12 || 12;
    const found = hoursByMarks(h, marks);
    const byPart = parts?.part ? hourInPart(h, parts.part) : null;
    if (parts?.part && byPart === null) return unsure('time', open(tool, args, rule));
    if (byPart !== null) found.add(byPart);
    if (en && /\bnight$/i.test(en.words)) found.add(hourInPart(h, 'night') ?? h);
    if (found.size > 1) return unsure('time', open(tool, args, rule));
    if (found.size === 1) at = [...found][0] * 60 + (at % 60);
  } else if (at === null && rule) {
    const part = parts?.part ?? partOfMarks(marks, en?.words);
    if (part) at = PART_HOUR[part] * 60;
  }

  if (tool === 'alarm') {
    const out: Args = { ...args, time: `${two(Math.floor(at! / 60))}:${two(at! % 60)}` };
    if (rule)
      out.days = rule.often === 'day' ? 'every day' : rule.often === 'workdays' ? 'weekdays' : rule.often === 'weekend' ? 'weekend' : listed(rule.days); // prettier-ignore
    else if (!alarmDayFits(marks, at!, now)) return unsure('alarm_day');
    return out;
  }
  if (oneOff) {
    if (at === null || filled === null || at === filled || !own) return args;
    const d = new Date(own.at);
    d.setHours(Math.floor(at / 60), at % 60);
    return { ...args, when: `${DAYS[d.getDay()]} ${d.getDate()} ${MONTHS[d.getMonth()]} ${d.getFullYear()} ${clockWords(at)}` }; // prettier-ignore
  }
  const out: Args = { ...args, when: whenOf(tool, rule!, at, str('when')) };
  if (tool === 'reminder') out.repeat = REPEAT_OF[rule!.often];
  if (until) {
    const end = endWords(until, firstTime(rule!, at, now), now);
    if (end === null) return { ...out, unsure: 'until' };
    out.until = end;
  }
  return out;
}

/** The part of the day the marks name, when it is one. */
function partOfMarks(marks: Mark[], words = ''): Part | null {
  if (/\bnight\b/i.test(words)) return 'night';
  const mid = marks.flatMap((m) => {
    if (m.kind !== 'period') return [];
    const h = [...m.hours];
    if (h.some((x) => x >= 22)) return [h.some((x) => x === 18 || x === 19) ? 'evening' : 'night'];
    if (h.every((x) => x <= 11)) return [h.some((x) => x >= 7) ? 'morning' : 'night'];
    return [h.every((x) => x >= 16) ? 'evening' : 'afternoon'];
  });
  return new Set(mid).size === 1 ? (mid[0] as Part) : null;
}

/** The start's words, as every reader after this reads them. */
function whenOf(tool: string, rule: Rule, at: number | null, was: string): string {
  const clock = at === null ? '' : clockWords(at);
  if (rule.often === 'year') return was;
  if (tool === 'routine') {
    const every = rule.often === 'day' ? 'every day' : rule.often === 'workdays' ? 'every weekday' : rule.often === 'weekend' ? 'every weekend' : rule.often === 'month' ? (rule.date ? dateWords(rule.date) : 'every month') : `every ${listed(rule.days)}`; // prettier-ignore
    return `${every} ${clock}`.trim();
  }
  if (rule.often === 'week') {
    // "Every week" with no day named: on the day the when has, else the first time's.
    return `${rule.days.length ? DAYS[rule.days[0]] : was.replace(/\bat .*$/i, '').trim()} ${clock}`.trim(); // prettier-ignore
  }
  if (rule.often === 'month')
    return `${rule.date ? dateWords(rule.date) : was.replace(/\bat .*$/i, '').trim()} ${clock}`.trim();
  return clock;
}

/** The arguments with what is settled kept beside a time still to be asked for. */
function open(tool: string, args: Args, rule: Rule | null): Args {
  if (!rule) return { when: String(args.when ?? '').replace(/\s*\b(?:at|by|around) .*$/i, '') };
  return { when: whenOf(tool, rule, null, '') };
}

function firstTime(rule: Rule, at: number | null, now: Date): number {
  const t = new Date(now).setHours(Math.floor((at ?? 540) / 60), (at ?? 540) % 60, 0, 0);
  const repeat: Repeat =
    rule.often === 'workdays' ? 'weekdays'
    : rule.often === 'week' && rule.days.length ? `weekly:${rule.days[0]}`
    : rule.often === 'weekend' ? 'weekly:6'
    : rule.often === 'month' ? (rule.date ? `monthly:${rule.date}` : 'monthly')
    : rule.often === 'year' ? 'yearly'
    : 'daily'; // prettier-ignore
  return nextOccurrence(repeat, t, now.getTime());
}

/** Whether a one-off alarm at [at], which rings within a day, rings on the day the request names. */
function alarmDayFits(marks: Mark[], at: number, now: Date): boolean {
  const days = marks.filter((m) => m.kind === 'weekday' || m.kind === 'date' || (m.kind === 'relative' && !m.hours)); // prettier-ignore
  if (days.length !== 1) return true;
  const ring = new Date(now);
  ring.setHours(Math.floor(at / 60), at % 60, 0, 0);
  if (ring.getTime() <= now.getTime()) ring.setDate(ring.getDate() + 1);
  const day = dayOfMark(days[0] as Parameters<typeof dayOfMark>[0], now);
  return new Date(day).toDateString() === ring.toDateString();
}
