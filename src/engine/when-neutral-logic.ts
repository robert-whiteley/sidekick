/**
 * A reminder's, to-do's or event's time when the argument pass left it in the person's own
 * language ("morgen um 9 Uhr", "demain à 18h30", "明日の午後3時"). The time reader
 * (followup-logic.ts parseWhen) reads English words only, so such a time was asked for again "as
 * English words" (one more argument pass, 3.5 s and more on a Pixel 5) and, when the model did
 * not translate it, the card showed the words and the reminder had no time
 * (docs/ENGLISH-ONLY-AUDIT.md M1).
 *
 * Here the words are read with the platform's locale data (memory/moment-words.ts: the day, the
 * clock in digits, a length of time in digits with its unit), with no word list in the code, and
 * written back as words the time reader reads ("23 December 2026 at 4:30pm", "in 20 minutes"), so
 * the card, the handlers and the benches all go on as for an English time:
 * - a clock time must be one the request says in digits (clock-half-logic.ts clockAtOdds);
 * - an hour that does not say its half of the day ("um 7") is asked of the model, one letter
 *   (long-input.ts HALF_SYSTEM, the pass a list's reminders use); with no clear answer it is read
 *   as the English reader reads a bare hour (1 to 6 the afternoon, the rest as a clock reads it);
 * - a time with no day that has passed today is tomorrow's, as the English reader has it.
 * - a number with a word that is both the hour of the clock and a length of time (Dutch "16 uur")
 *   is that day's hour beside a day, and asked of the model (one letter) with none;
 * Only a time the English reader could not read comes here, so an English request takes the path
 * it always did. A time said in words with no digit ("halb acht") is not read here: the argument
 * pass is asked once more, as before.
 *
 * Pure but for the model call it is given; tested in __tests__/english-only-medium-test.ts.
 */
import {
  dayOfMark,
  hourIn,
  hourOrLength,
  marksIn,
  momentOf,
  momentsIn,
  plainText,
  spanIn,
  type Half,
} from '@/memory/moment-words';

import { clockAtOdds } from './clock-half-logic';

/** From this hour a bare hour is the morning's and not asked about (as long-input.ts has it). */
const LATE_MORNING_HOUR = 10;

/** The half-of-day pass: its system prompt, its prompt and its reply's reader (long-input.ts). */
export type HalfPass = {
  system: string;
  prompt: (question: string, thing: string) => string;
  parse: (reply: string) => Half | null;
};

export type WhenAsk = (prompt: string, system: string, maxTokens: number) => Promise<string>;

const MONTHS = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

const two = (n: number) => String(n).padStart(2, '0');

/**
 * A number said with a word that is both the hour of the clock and a length of time in its
 * language, with no day beside it ("om 16 uur", "over 2 uur": moment-words.ts hourOrLength):
 * which it is, is in the request's other words, so the model says it with one letter. The length
 * is the first answer: it is how such words were read before this was asked.
 */
export const HOUR_OR_LENGTH_SYSTEM =
  'You read whether a request names a clock time or a length of time. Reply with one letter.';

export const HOUR_OR_LENGTH_TOKENS = 2;

export const hourOrLengthPrompt = (question: string, n: number) =>
  `Request: ${JSON.stringify(question.slice(0, 300))}
What is the ${n} in it?
A: a length of time from now (after ${n} hours)
B: a clock time (at ${n} o'clock)
The letter:`;

/** True for the clock, false for the length, null when the reply gave neither letter. */
export function parseHourOrLength(reply: string): boolean | null {
  const m = /^[\s"'`*([]*([AB])(?![a-z])/i.exec(reply.normalize('NFKC'));
  return m ? m[1].toUpperCase() === 'B' : null;
}

/** A day as words the time reader reads: "23 December 2026". */
const dayWords = (at: number) => {
  const d = new Date(at);
  return `${d.getDate()} ${MONTHS[d.getMonth()]} ${d.getFullYear()}`;
};

/** What a when's words say, before the half of the day is settled. */
export type WhenRead =
  | { kind: 'span'; minutes: number }
  | {
      kind: 'moment';
      /** The start of the day, or null when only a clock time is written. */
      day: number | null;
      clock: { h: number; m: number } | null;
      half: Half | null;
      /** Words are left that the reading does not account for (a part of the day it did not know). */
      whole: boolean;
    };

/** Whether what is left of [t] outside [ranges] holds a word of its own (over three letters). */
function wordsLeft(t: string, ranges: { a: number; b: number }[]): boolean {
  let rest = '';
  let at = 0;
  for (const r of [...ranges].sort((x, y) => x.a - y.a)) {
    rest += `${t.slice(at, Math.max(at, r.a))} `;
    at = Math.max(at, r.b);
  }
  rest += t.slice(at);
  // In writing without spaces a word cannot be told from a particle by its length: two
  // characters or more of that script left over count.
  const unspaced = rest.match(/[\u0e00-\u0e7f\u3040-\u30ff\u3400-\u9fff\uac00-\ud7af]+/g) ?? [];
  if (unspaced.some((w) => [...w].length >= 3)) return true;
  return (rest.match(/[\p{L}\p{M}]+/gu) ?? []).some(
    (w) => !/[\u0e00-\u0e7f\u3040-\u30ff\u3400-\u9fff\uac00-\ud7af]/.test(w) && [...w].length > 3,
  );
}

/**
 * The one time [when] names, as moment-words.ts reads it; null when it names none, or two.
 * [whole]: nothing else of weight is written there (the reading accounts for the words).
 */
export function readWhenWords(when: string, now: Date, extra?: string[]): WhenRead | null {
  const text = when.trim();
  if (!text || text.length > 80) return null;
  const t = plainText(text);
  const marks = marksIn(text, extra);
  const span = spanIn(text, extra);
  if (span && !marks.some((m) => m.kind !== 'period' && m.a < span.b && span.a < m.b)) {
    const others = marks.filter((m) => m.kind !== 'period');
    // A length alone is from now.
    if (!others.length) return { kind: 'span', minutes: span.minutes };
    // In days or weeks with a clock time beside it, that day's time.
    const clocks = others.flatMap((m) => (m.kind === 'clock' ? [m.clock] : []));
    if (span.minutes % 1440 === 0 && clocks.length === 1 && others.length === 1) {
      const day = new Date(
        now.getFullYear(),
        now.getMonth(),
        now.getDate() + span.minutes / 1440,
      ).getTime();
      const m = momentOf(text.slice(0, span.a) + text.slice(span.b), now, extra);
      return { kind: 'moment', day, clock: clocks[0], half: m?.half ?? null, whole: true };
    }
    // Beside a day, a number with the word for hours is the hour of that day ("om 13 uur").
  }
  const m = momentOf(text, now, extra);
  if (!m) return null;
  return {
    kind: 'moment',
    day: m.day,
    clock: m.clock ? { h: m.clock.h, m: m.clock.m } : null,
    half: m.half,
    whole: !!m.clock || !wordsLeft(t, marks),
  };
}

/**
 * [read] as words the time reader reads, with [half] for an hour that does not say its own.
 * A bare hour with no half given is read as the English reader reads one: 1 to 6 the afternoon.
 */
export function whenWords(read: WhenRead, now: Date, half: Half | null): string {
  if (read.kind === 'span') {
    const n = read.minutes;
    if (n % 10080 === 0) return `in ${n / 10080} week${n === 10080 ? '' : 's'}`;
    if (n % 1440 === 0) return `in ${n / 1440} day${n === 1440 ? '' : 's'}`;
    if (n % 60 === 0) return `in ${n / 60} hour${n === 60 ? '' : 's'}`;
    return `in ${n} minute${n === 1 ? '' : 's'}`;
  }
  if (!read.clock) return read.day === null ? '' : dayWords(read.day);
  const c = { ...read.clock, half: null };
  const in24 = c.h > 12 || c.h === 0;
  const h = in24
    ? c.h
    : hourIn(c, read.half ?? half ?? (c.h >= 1 && c.h <= 6 ? 'pm' : c.h === 12 ? 'pm' : 'am'));
  let day = read.day;
  if (day === null) {
    // No day said: today, or tomorrow once that time has passed.
    const today = new Date(now.getFullYear(), now.getMonth(), now.getDate(), h, c.m).getTime();
    day = new Date(
      now.getFullYear(),
      now.getMonth(),
      now.getDate() + (today <= now.getTime() ? 1 : 0),
    ).getTime();
  }
  // With am or pm written: the time reader takes a bare hour of 1 to 6 for the afternoon.
  return `${dayWords(day)} at ${h % 12 || 12}:${two(c.m)}${h < 12 ? 'am' : 'pm'}`;
}

/** Whether [read]'s hour needs its half of the day asked: a bare hour under ten, nothing said. */
export function halfUnsaid(read: WhenRead): boolean {
  if (read.kind !== 'moment' || !read.clock || read.half) return false;
  const h = read.clock.h;
  return h >= 1 && h < LATE_MORNING_HOUR;
}

/**
 * The time of a reminder, to-do or event whose `when` the English reader could not read, as
 * words it reads; null when these words cannot be read here either. With [strict], only a
 * reading that accounts for the words written (a clock time in digits, a length of time, or a
 * day with nothing else of weight beside it): anything less is left for the argument pass to
 * write again. Without it (after that retry), a day alone is taken from words that say more
 * ("übermorgen früh" is that day, with no time), and a `when` that names nothing is read from
 * the request when it names exactly one time.
 */
export async function neutralWhen(
  args: Record<string, unknown>,
  question: string,
  now: Date,
  ask: WhenAsk,
  half: HalfPass,
  strict: boolean,
): Promise<string | null> {
  const when = typeof args.when === 'string' ? args.when : '';
  let read = readWhenWords(when, now);
  if (!read && !strict) {
    const said = momentsIn(question, now);
    // Positions are in the plain text (moment-words.ts plainText).
    if (said.length === 1)
      read = readWhenWords(plainText(question).slice(said[0].a, said[0].b), now);
  }
  if (!read) return null;
  // A length of time in hours that may be the hour of the clock: asked, and read as the clock
  // only on a clear answer.
  if (read.kind === 'span') {
    const h = hourOrLength(when);
    if (h !== null && h * 60 === read.minutes) {
      const reply = await ask(hourOrLengthPrompt(question, h), HOUR_OR_LENGTH_SYSTEM, HOUR_OR_LENGTH_TOKENS).catch(() => ''); // prettier-ignore
      if (parseHourOrLength(reply))
        read = { kind: 'moment', day: null, clock: { h: h === 24 ? 0 : h, m: 0 }, half: null, whole: true }; // prettier-ignore
    }
  }
  if (strict && read.kind === 'moment' && !read.whole) return null;
  // The clock must be one the request says: an hour made up, or the prompt's own, is no reading.
  if (read.kind === 'moment' && read.clock && clockAtOdds(read.clock.h, read.clock.m, question))
    return null;
  let said: Half | null = null;
  if (halfUnsaid(read)) {
    const thing = [when.trim(), typeof args.what === 'string' ? args.what : args.title]
      .filter((x) => typeof x === 'string' && x.trim())
      .join(': ');
    said = half.parse(await ask(half.prompt(question, thing), half.system, 2).catch(() => ''));
  }
  return whenWords(read, now, said) || null;
}

/**
 * Whether the English reader's reading of a `when` ([english]: its time, and whether it is a day
 * with no time) leaves out what the locale data reads in the same words: a clock time in digits
 * it took for no time ("tomorrow 9 Uhr", "Saturday at 10h": a day only), or the day itself
 * ("domani alle 19:15", "amanhã às 14h30": read as today, the word for the day not being
 * English). The model writes such mixed words for a request in another language, and the card
 * then showed a wrong day or no time (neutral bench, 22 Dec). Words both read the same way, and
 * words only the English reader reads ("tonight", "next week"), are left as they are.
 */
export function englishMisses(
  when: string,
  english: { at: number; allDay: boolean },
  now: Date,
  /** The English reader, for a day's own words ([parseWhen]). */
  reads: (words: string) => unknown,
): boolean {
  const marks = marksIn(when);
  // A clock written with its mark or its minutes ("9 Uhr", "10h", "19:15") that was read as no time.
  if (english.allDay && marks.some((m) => m.kind === 'clock')) return true;
  // A day whose own word the English reader does not read, and another day read in its place.
  const t = plainText(when);
  const d = new Date(english.at);
  const day = new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  return marks.some(
    (m) =>
      (m.kind === 'relative' || m.kind === 'weekday' || m.kind === 'date') &&
      !reads(t.slice(m.a, m.b)) &&
      dayOfMark(m, now) !== day,
  );
}

/**
 * The one time a request names, for a reminder filled with no time at all, when the English
 * reader finds none in the request either: its day, or its clock time in digits, as words the
 * time reader reads. Null when the request names no time, or more than one.
 * [onDay]: for a reminder filled with a day and no time ("Friday" for "am Freitag um 17:30 Uhr":
 * neutral bench, 22 Dec), the start of that day: the request's one moment is taken only when it
 * has a clock time and is on that day, or names no day.
 */
export async function saidWhen(
  args: Record<string, unknown>,
  question: string,
  now: Date,
  ask: WhenAsk,
  half: HalfPass,
  onDay?: number,
): Promise<string | null> {
  const said = momentsIn(question, now);
  if (said.length !== 1) return null;
  if (onDay !== undefined && (!said[0].clock || (said[0].day != null && said[0].day !== onDay)))
    return null;
  const words = plainText(question).slice(said[0].a, said[0].b);
  return neutralWhen({ ...args, when: words }, question, now, ask, half, false);
}

/**
 * The clock time for a `when` the English reader read as a length of time from now ("in 17
 * hours") when the request says that number with a word that is both the hour of the clock and
 * a length of time, and no day beside it ("om 17 uur": the model wrote the length in English,
 * and the reminder was set seventeen hours on: neutral bench, 22 Dec). The model says which it
 * is with one letter ([hourOrLengthPrompt]); the clock only on a clear answer. Null when the
 * request has no such number, the `when` is not that many hours from now, or it is a length.
 */
export async function hourSaidAsLength(
  english: { at: number; allDay: boolean },
  question: string,
  now: Date,
  ask: WhenAsk,
): Promise<string | null> {
  const h = hourOrLength(question);
  if (h === null || h < 1 || english.allDay) return null;
  if (Math.abs(english.at - now.getTime() - h * 3_600_000) > 90_000) return null;
  const reply = await ask(hourOrLengthPrompt(question, h), HOUR_OR_LENGTH_SYSTEM, HOUR_OR_LENGTH_TOKENS).catch(() => ''); // prettier-ignore
  if (!parseHourOrLength(reply)) return null;
  return whenWords({ kind: 'moment', day: null, clock: { h: h === 24 ? 0 : h, m: 0 }, half: null, whole: true }, now, null) || null; // prettier-ignore
}

/**
 * The request's own day for a `when` filled with the right clock on another day: the request
 * names exactly one moment, a day with a clock time, in words the English reader does not read
 * ("zaterdag om 11 uur"), and the `when` has that clock on a day the request does not name
 * (today's date written out: neutral bench, 22 Dec). The half of the day is the `when`'s own.
 * Null when the days agree, the clocks differ, or the request's words are English.
 */
export function saidDayFor(
  english: { at: number; allDay: boolean },
  question: string,
  now: Date,
  /** The English reader, for the request's own words ([parseWhen]). */
  reads: (words: string) => unknown,
): string | null {
  if (english.allDay) return null;
  const said = momentsIn(question, now);
  if (said.length !== 1 || said[0].day === null || !said[0].clock) return null;
  if (reads(plainText(question).slice(said[0].a, said[0].b))) return null;
  const at = new Date(english.at);
  const c = said[0].clock;
  if (at.getMinutes() !== c.m || at.getHours() % 12 !== c.h % 12) return null;
  if (new Date(at.getFullYear(), at.getMonth(), at.getDate()).getTime() === said[0].day)
    return null;
  return whenWords({ kind: 'moment', day: said[0].day, clock: { h: c.h, m: c.m }, half: said[0].half ?? (at.getHours() < 12 ? 'am' : 'pm'), whole: true }, now, null) || null; // prettier-ignore
}
