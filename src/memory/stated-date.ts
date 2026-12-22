/**
 * The calendar date a phrase states ("Friday 14 May", "14/05 at 3pm", "Freitag, 14. Mai",
 * "Friday the 14th"), for the time reader (followup-logic.ts parseWhen): a stated date is the day
 * meant, whatever weekday is named beside it. Before this the weekday was read first, so "Friday
 * 14 May at 3pm" was the coming Friday. Dates and weekday names come from moment-words.ts (the
 * platform's own locale data); English short names ("14 Jan", "Fri") as the time reader has them.
 *
 * Pure; tested in __tests__/weekday-date-test.ts.
 */
import { type Mark, marksIn, plainText } from './moment-words';

const SHORT_MONTH =
  '(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sept?(?:ember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)';
const MONTHS = 'jan feb mar apr may jun jul aug sep oct nov dec'.split(' ');
const DAYS = 'sun mon tue wed thu fri sat'.split(' ');
const ORDINAL = '(\\d{1,2})(?:st|nd|rd|th)?';

type Named = { a: number; b: number; date: number; month: number; year?: number };
type Weekday = { a: number; b: number; weekday: number };

export type StatedDate = {
  /** The start of the day; null for a date that does not exist (30 February). */
  day: Date | null;
  /** The weekday named beside the date, when one is (0 = Sunday). */
  weekday: number | null;
  /** The date's own place in plainText(phrase). */
  a: number;
  b: number;
};

/** Whether the phone's language writes 3/4 month first, as its own locale data does. */
export function monthFirst(locale?: string): boolean {
  try {
    const order = new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'numeric' })
      .formatToParts(new Date(2026, 4, 14))
      .map((p) => p.type);
    return order.indexOf('month') < order.indexOf('day') && order.indexOf('month') >= 0;
  } catch {
    return false;
  }
}

const real = (y: number, m: number, d: number): Date | null => {
  const at = new Date(y, m, d);
  return m >= 0 && m < 12 && at.getMonth() === m && at.getDate() === d ? at : null;
};

/** [n]'s day: in the year said, else the next time that date comes (29 February: a leap year). */
function nextDate(n: Named, today: Date): Date | null {
  if (n.year != null) return real(n.year, n.month, n.date);
  for (let y = today.getFullYear(); y <= today.getFullYear() + 8; y++) {
    const d = real(y, n.month, n.date);
    if (d && d >= today) return d;
  }
  return null;
}

/** The next [date]th of a month from [today], and with [weekday] the next that falls on it. */
function nextDayOfMonth(date: number, weekday: number | null, today: Date): Date | null {
  for (let i = 0; i < 60; i++) {
    const first = new Date(today.getFullYear(), today.getMonth() + i, 1);
    const d = real(first.getFullYear(), first.getMonth(), date);
    if (d && d >= today && (weekday === null || d.getDay() === weekday)) return d;
  }
  return null;
}

/** Whether what stands between two places in [t] is only marks, digits and short joining words. */
function beside(
  t: string,
  x: { a: number; b: number },
  y: { a: number; b: number },
  marks: Mark[],
) {
  const [from, to] = x.a < y.a ? [x.b, y.a] : [y.b, x.a];
  if (from >= to) return true;
  let gap = '';
  for (let i = from; i < to; i++) gap += marks.some((m) => i >= m.a && i < m.b) ? ' ' : t[i];
  return /^[\s\d:,.()（）、，-]*(?:\p{L}{1,3}[\s\d:,.()-]*){0,2}$/u.test(gap);
}

/** Dates with a month: the marks', and the English short names' beside a number. */
function datesIn(t: string, marks: Mark[], weekdays: Weekday[]): Named[] {
  const out: Named[] = [];
  for (const m of marks) {
    if (m.kind !== 'date') continue;
    const slash = /^(\d{1,2})\/(\d{1,2})(\/\d{4})?$/.exec(t.slice(m.a, m.b));
    if (!slash) {
      out.push(m);
      continue;
    }
    // "1/2" is also a half: with no year it is a date beside a weekday, or where a time starts.
    if (
      !slash[3] &&
      !/(?:^\s*|\b(?:on|by|until) )$/.test(t.slice(0, m.a)) &&
      !weekdays.some((w) => beside(t, w, m, marks) && t.slice(w.b, m.a).trim().length <= 3)
    )
      continue;
    const [x, y] = [+slash[1], +slash[2]];
    out.push(x <= 12 && y <= 12 && monthFirst() ? { ...m, month: x - 1, date: y } : m);
  }
  const add = (index: number, length: number, date: string, month: string, year?: string) => {
    const [a, b] = [index, index + length];
    if (out.some((d) => a < d.b && d.a < b)) return;
    out.push({ a, b, date: +date, month: MONTHS.indexOf(month.slice(0, 3)), ...(year ? { year: +year } : {}) }); // prettier-ignore
  };
  for (const m of t.matchAll(new RegExp(`\\b${ORDINAL} (?:of )?${SHORT_MONTH}\\b\\.?(?:,? (\\d{4})\\b)?`, 'g'))) add(m.index, m[0].length, m[1], m[2], m[3]); // prettier-ignore
  for (const m of t.matchAll(new RegExp(`\\b${SHORT_MONTH}\\.? (?:the )?${ORDINAL}\\b(?![:/])(?:,? (\\d{4})\\b)?`, 'g'))) add(m.index, m[0].length, m[2], m[1], m[3]); // prettier-ignore
  return out.sort((x, y) => x.a - y.a);
}

/** The weekdays named: the platform's names, and the English short ones the time reader knows. */
function weekdaysIn(t: string, marks: Mark[]): Weekday[] {
  const out: Weekday[] = marks.flatMap((m) => (m.kind === 'weekday' ? [m] : []));
  for (const m of t.matchAll(/\b(sun|mon|tues?|wed|thur?s?|fri|sat)\b/g))
    if (!out.some((w) => m.index < w.b && w.a < m.index + m[0].length))
      out.push({ a: m.index, b: m.index + m[0].length, weekday: DAYS.indexOf(m[1].slice(0, 3)) });
  return out.sort((x, y) => x.a - y.a);
}

/**
 * The calendar date [phrase] states, or null when it states none, or when a weekday it names
 * apart from the date comes first ("on Friday to buy the tickets for 14 May": two days, and the
 * first is the one asked for). A day of the month with no month is the next one; beside a weekday,
 * the next that falls on it, so both words hold.
 */
export function statedDate(phrase: string, ref: Date): StatedDate | null {
  if (!/\d/.test(phrase)) return null;
  const t = plainText(phrase);
  const marks = marksIn(phrase);
  const today = new Date(ref.getFullYear(), ref.getMonth(), ref.getDate());
  const weekdays = weekdaysIn(t, marks);
  const named = datesIn(t, marks, weekdays)[0];
  if (named) {
    const near = weekdays.find((w) => beside(t, w, named, marks));
    if (!near && weekdays.length && weekdays[0].a < named.a) return null;
    return { day: nextDate(named, today), weekday: near?.weekday ?? null, a: named.a, b: named.b };
  }
  const clock = marks.some((m) => m.kind === 'clock');
  for (const w of weekdays) {
    // "Friday the 14th", "viernes 14", "金曜日14日"; not an hour ("Friday 3pm", "Friday 9:30").
    const after = /^[\s,]*(?:\p{L}{1,3} )?(\d{1,2})(st|nd|rd|th|日|일)?(?![\p{L}\d:/])/u.exec(t.slice(w.b)); // prettier-ignore
    const before = /(?<![\d:/.])(\d{1,2})(st|nd|rd|th)[\s,]+(?:\p{L}{1,3} )?$/u.exec(t.slice(0, w.a)); // prettier-ignore
    const m = after ?? before;
    if (!m) continue;
    const digits = m[0].indexOf(m[1]);
    const a = after ? w.b + digits : w.a - m[0].length + digits;
    const b = a + m[1].length + (m[2]?.length ?? 0);
    const date = +m[1];
    if (date < 1 || date > 31 || marks.some((x) => x.kind !== 'weekday' && a < x.b && x.a < b))
      continue;
    // A bare number is the day of the month only when it can be no hour: another time is written
    // beside it and no word stands between, or it is above 24.
    const bare = !m[2];
    const word = /\p{L}/u.test(m[0].slice(0, digits));
    if (bare && date <= 24 && (word || !clock)) continue;
    // A number that counts what follows it is no date ("Friday 7 people at 8pm"): after a bare one
    // comes the end, a comma, or a time with one short word before it at most.
    const next = t.slice(b);
    const time = marks.find((x) => x.a >= b)?.a ?? b;
    if (bare && !/^\s*(?:$|[,.()])/.test(next) && !/^\s*(?:\p{L}{1,3}\s*)?$/u.test(t.slice(b, time) || 'none')) continue; // prettier-ignore
    return { day: nextDayOfMonth(date, w.weekday, today), weekday: w.weekday, a, b };
  }
  if (weekdays.length) return null;
  const the = /\bthe (\d{1,2})(?:st|nd|rd|th)\b/.exec(t);
  if (!the) return null;
  const date = +the[1];
  if (date < 1 || date > 31) return null;
  return { day: nextDayOfMonth(date, null, today), weekday: null, a: the.index, b: the.index + the[0].length }; // prettier-ignore
}

/**
 * The moment of a phrase whose day the platform's locale data names and the English time reader
 * does not ("Freitag, 14. Mai um 15 Uhr"): the clock its marks give. [unread]: a number is left
 * that nothing here reads, so the phrase must not be taken as half of what it says.
 */
export function clockBeside(
  phrase: string,
  stated: { a: number; b: number },
): { h: number; m: number; half: 'am' | 'pm' | null; hours: Set<number> | null } | 'unread' | null {
  const t = plainText(phrase);
  const marks = marksIn(phrase);
  const clock = marks.find((m) => m.kind === 'clock' && (m.b <= stated.a || m.a >= stated.b));
  const period = marks.find((m) => m.kind === 'period');
  if (clock?.kind === 'clock')
    return { ...clock.clock, hours: period?.kind === 'period' ? period.hours : null };
  for (const m of t.matchAll(/\d+/g))
    if (!(m.index >= stated.a && m.index < stated.b) && !marks.some((x) => m.index >= x.a && m.index < x.b)) return 'unread'; // prettier-ignore
  return null;
}

/** Whether [phrase]'s date falls on another weekday than the one named beside it. */
export function weekdayDisagrees(phrase: string, ref: Date): boolean {
  const s = statedDate(phrase, ref);
  return !!s?.day && s.weekday !== null && s.day.getDay() !== s.weekday;
}

/** [t] (plain) with the date's own characters taken out, so its number is never read as an hour. */
export const withoutDate = (t: string, s: { a: number; b: number }) =>
  `${t.slice(0, s.a)} ${t.slice(s.b)}`;
