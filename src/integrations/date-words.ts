/**
 * The date tool's date argument as the model wrote it, read into a day by code: an exact date
 * (2026-12-25, 25 December, Dec 25th 2026), a holiday (Christmas, Easter, Bonfire Night), a day
 * near now (tomorrow, next Friday, in 3 weeks, the end of the month), or a date that does not
 * exist (29 February 2025), which is said plainly rather than moved to the next day. The model
 * only passes the words; this reads them. Pure; tested in __tests__/date-words-test.ts.
 */
import { daysInMonth, isLeapYear } from './date-answers';

export type DateRead =
  /** yearGiven: false when the year was worked out (the next or last time it falls). */
  | { kind: 'date'; date: Date; yearGiven: boolean }
  /** A date that does not exist; text says why. */
  | { kind: 'invalid'; text: string };

/** Which way a date without a year falls: the next time (days until) or the last (days since). */
export type Lean = 'future' | 'past';

const MONTHS = [
  'january',
  'february',
  'march',
  'april',
  'may',
  'june',
  'july',
  'august',
  'september',
  'october',
  'november',
  'december',
];
const WEEKDAYS = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];
const title = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

const day = (y: number, m: number, d: number) => new Date(y, m, d);
const midnight = (d: Date) => day(d.getFullYear(), d.getMonth(), d.getDate());
const plusDays = (d: Date, n: number) => day(d.getFullYear(), d.getMonth(), d.getDate() + n);

/** Easter Sunday (Gregorian, the anonymous algorithm). */
export function easter(y: number): Date {
  const a = y % 19;
  const b = Math.floor(y / 100);
  const c = y % 100;
  const d = Math.floor(b / 4);
  const e = b % 4;
  const f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4);
  const k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const month = Math.floor((h + l - 7 * m + 114) / 31);
  return day(y, month - 1, ((h + l - 7 * m + 114) % 31) + 1);
}

/** The [n]th [weekday] of a month (US Thanksgiving: the 4th Thursday of November). */
const nthWeekday = (y: number, m: number, weekday: number, n: number) =>
  day(y, m, 1 + ((weekday - day(y, m, 1).getDay() + 7) % 7) + 7 * (n - 1));

/** Holidays by the names people use, each the day it falls in a given year. */
const HOLIDAYS: [string[], (y: number) => Date][] = [
  [['christmas eve'], (y) => day(y, 11, 24)],
  [['christmas', 'christmas day', 'xmas', 'xmas day'], (y) => day(y, 11, 25)],
  [['boxing day', 'st stephens day'], (y) => day(y, 11, 26)],
  [['new years eve', 'hogmanay'], (y) => day(y, 11, 31)],
  [['new year', 'new years', 'new years day', 'new year day'], (y) => day(y, 0, 1)],
  [['valentines day', 'valentines', 'st valentines day'], (y) => day(y, 1, 14)],
  [['st patricks day', 'paddys day', 'st paddys day'], (y) => day(y, 2, 17)],
  [['april fools day', 'april fools'], (y) => day(y, 3, 1)],
  [['halloween', 'hallowe en', 'hallowe’en'], (y) => day(y, 9, 31)],
  [['bonfire night', 'guy fawkes night', 'guy fawkes day'], (y) => day(y, 10, 5)],
  [['remembrance day', 'armistice day', 'veterans day'], (y) => day(y, 10, 11)],
  [['independence day', 'fourth of july', '4th of july'], (y) => day(y, 6, 4)],
  [['thanksgiving', 'thanksgiving day'], (y) => nthWeekday(y, 10, 4, 4)],
  [['easter', 'easter sunday', 'easter day'], (y) => easter(y)],
  [['good friday'], (y) => plusDays(easter(y), -2)],
  [['easter monday'], (y) => plusDays(easter(y), 1)],
  [['palm sunday'], (y) => plusDays(easter(y), -7)],
  [['pancake day', 'shrove tuesday', 'mardi gras'], (y) => plusDays(easter(y), -47)],
  [['ash wednesday'], (y) => plusDays(easter(y), -46)],
];

/** The day a yearly date falls next (or last) from [now]: today counts as the next. */
function yearly(at: (y: number) => Date | null, now: Date, lean: Lean): Date | null {
  const today = midnight(now);
  const y0 = now.getFullYear();
  if (lean === 'future') {
    for (let y = y0; y <= y0 + 8; y++) {
      const d = at(y);
      if (d && d >= today) return d;
    }
  } else {
    for (let y = y0; y >= y0 - 8; y--) {
      const d = at(y);
      if (d && d <= today) return d;
    }
  }
  return null;
}

function monthIndex(word: string): number {
  const w = word.replace(/\.$/, '');
  if (w.length < 3) return -1;
  return MONTHS.findIndex((m) => m.startsWith(w) && (w.length >= 3 || m === w));
}

/** A day and month (and maybe year) checked: a date that does not exist says so. */
function exact(y: number | null, m: number, d: number, now: Date, lean: Lean): DateRead | null {
  if (m < 0 || m > 11 || d < 1) return null;
  const month = title(MONTHS[m]);
  if (y !== null) {
    if (d > daysInMonth(y, m))
      return {
        kind: 'invalid',
        text:
          m === 1 && d === 29
            ? `29 February ${y} doesn't exist: ${y} isn't a leap year, so February has 28 days.`
            : `${d} ${month} ${y} doesn't exist: ${month} ${y} has ${daysInMonth(y, m)} days.`,
      };
    return { kind: 'date', date: day(y, m, d), yearGiven: true };
  }
  // No year: 29 February is the next (or last) leap year's; 31 April is never.
  const most = m === 1 ? 29 : daysInMonth(2001, m);
  if (d > most)
    return { kind: 'invalid', text: `${d} ${month} doesn't exist: ${month} has ${most} days.` };
  const date = yearly(
    (yy) => (m === 1 && d === 29 && !isLeapYear(yy) ? null : day(yy, m, d)),
    now,
    lean,
  );
  return date ? { kind: 'date', date, yearGiven: false } : null;
}

const NUM: Record<string, number> = {
  a: 1,
  an: 1,
  one: 1,
  two: 2,
  three: 3,
  four: 4,
  five: 5,
  six: 6,
  seven: 7,
  eight: 8,
  nine: 9,
  ten: 10,
  eleven: 11,
  twelve: 12,
};
const count = (w: string) => (/^\d+$/.test(w) ? Number(w) : (NUM[w] ?? NaN));

function shift(now: Date, n: number, unit: string): Date {
  const t = midnight(now);
  if (unit.startsWith('day')) return plusDays(t, n);
  if (unit.startsWith('week')) return plusDays(t, 7 * n);
  // A month or year on: the same day, or the month's last day when it has fewer (31 Jan → 28 Feb).
  const months = unit.startsWith('month') ? n : 12 * n;
  const y = t.getFullYear() + Math.floor((t.getMonth() + months) / 12);
  const m = (((t.getMonth() + months) % 12) + 12) % 12;
  return day(y, m, Math.min(t.getDate(), daysInMonth(y, m)));
}

/** Countries that write dates month first (3/4 is 4 March elsewhere). */
export const MONTH_FIRST_COUNTRIES = new Set(['US', 'PH', 'FM', 'MH', 'PW']);

/**
 * [text] as a day, relative to [now]; null when it can't be read. A date of numbers with the
 * year last (1/1/2027, 13.2.27) is day first, or month first with [monthFirst] (the phone's
 * region); a number above 12 settles which is the day.
 */
export function readDate(
  text: string | undefined,
  now: Date,
  lean: Lean = 'future',
  monthFirst = false,
): DateRead | null {
  if (typeof text !== 'string') return null;
  const s = text
    .toLowerCase()
    .replace(/[’']/g, '')
    .replace(/\bsaint\b/g, 'st')
    .replace(/\bst\./g, 'st')
    .replace(/[?!,]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/^(?:until|till|til|to|since|from|on|for)\s+/, '')
    .replace(/^the\s+/, '')
    // "Mon Dec 07 2026 19:21", the clock line copied as the date (emulator h2h G17): the weekday
    // in front and the time behind are not part of the day.
    .replace(/^(?:mon|tue|wed|thu|fri|sat|sun)[a-z]*\s+(?=\d|[a-z]{3,9}\.? \d)/, '')
    .replace(/\s+\d{1,2}:\d{2}(?::\d{2})?\s*(?:am|pm)?$/, '');
  if (!s) return null;
  const today = midnight(now);
  const at = (date: Date): DateRead => ({ kind: 'date', date, yearGiven: true });

  // 2026-12-25 (also with a time after it), 2026/12/25
  let m = /^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})(?:$|[t\s])/.exec(s);
  if (m) return exact(+m[1], +m[2] - 1, +m[3], now, lean);
  // 1/1/2027, 13.2.27: day and month by the region's order, unless one of them can't be a month
  m = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4}|\d{2})$/.exec(s);
  if (m) {
    const [a, b] = [+m[1], +m[2]];
    const y = m[3].length === 2 ? 2000 + +m[3] : +m[3];
    const first = a > 12 ? false : b > 12 ? true : monthFirst;
    return first ? exact(y, a - 1, b, now, lean) : exact(y, b - 1, a, now, lean);
  }
  // 12-25 or --12-25: month and day, no year
  m = /^(?:--)?(\d{1,2})-(\d{1,2})$/.exec(s);
  if (m) return exact(null, +m[1] - 1, +m[2], now, lean);

  if (/^(today|now)$/.test(s)) return at(today);
  if (/^(tomorrow|tmrw)$/.test(s)) return at(plusDays(today, 1));
  if (s === 'yesterday') return at(plusDays(today, -1));
  if (/^(the )?day after tomorrow$/.test(s)) return at(plusDays(today, 2));
  if (/^(the )?day before yesterday$/.test(s)) return at(plusDays(today, -2));

  // in 3 weeks, 10 days from now, two months ago
  m =
    /^in (\d+|[a-z]+) (days?|weeks?|months?|years?)$/.exec(s) ??
    /^(\d+|[a-z]+) (days?|weeks?|months?|years?) (?:from )?(?:now|today|time)$/.exec(s);
  if (m && Number.isFinite(count(m[1]))) return at(shift(now, count(m[1]), m[2]));
  m = /^(\d+|[a-z]+) (days?|weeks?|months?|years?) ago$/.exec(s);
  if (m && Number.isFinite(count(m[1]))) return at(shift(now, -count(m[1]), m[2]));

  // the end / start of the month or year
  m =
    /^(end|start|beginning|first day|last day) of (?:the |this )?(next |last )?(month|year)$/.exec(
      s,
    );
  if (m) {
    const step = m[2] === 'next ' ? 1 : m[2] === 'last ' ? -1 : 0;
    const end = m[1] === 'end' || m[1] === 'last day';
    if (m[3] === 'year') {
      const y = now.getFullYear() + step;
      return at(end ? day(y, 11, 31) : day(y, 0, 1));
    }
    const first = day(now.getFullYear(), now.getMonth() + step, 1);
    return at(end ? day(first.getFullYear(), first.getMonth() + 1, 0) : first);
  }
  if (/^(month end|end of month)$/.test(s))
    return at(day(now.getFullYear(), now.getMonth() + 1, 0));

  // Friday, next Friday, this Friday, last Friday, Friday after next
  m =
    /^(next |this |coming |this coming |last |a week on )?([a-z]+?)(?: week)?( after next)?$/.exec(
      s,
    );
  const wd = m ? WEEKDAYS.findIndex((w) => w === m![2] || w.slice(0, 3) === m![2]) : -1;
  if (m && wd >= 0) {
    const which = (m[1] ?? '').trim();
    const ahead = (wd - today.getDay() + 7) % 7;
    if (which === 'last' || (!which && !m[3] && lean === 'past'))
      return at(plusDays(today, -((today.getDay() - wd + 7) % 7 || 7)));
    // "This Friday" on a Friday is today; "next Friday" is the coming one, never today.
    const next = which === 'this' ? ahead : ahead || 7;
    const later = m[3] || which === 'a week on' ? 7 : 0;
    return at(plusDays(today, next + later));
  }

  // Holidays, with "next", "last" or a year: "Christmas", "next Easter", "Christmas 2027"
  m = /^(?:(next|last|this) )?(.+?)(?: (\d{4}))?$/.exec(s);
  if (m) {
    const name = m[2];
    const found =
      HOLIDAYS.find(([names]) => names.includes(name)) ??
      HOLIDAYS.flatMap(([names, f]) => names.map((n) => [n, f] as const))
        .sort((a, b) => b[0].length - a[0].length)
        .map(([n, f]) => (new RegExp(`\\b${n}\\b`).test(s) ? ([[n], f] as const) : null))
        .find((x) => x !== null);
    if (found) {
      const f = found[1];
      if (m[3]) return at(f(+m[3]));
      const date = yearly(f, now, m[1] === 'last' ? 'past' : m[1] ? 'future' : lean);
      return date ? { kind: 'date', date, yearGiven: false } : null;
    }
  }

  // 25 December, 25th of Dec 2026, December 25th, Dec 25 2026
  m = /^(\d{1,2})(?:st|nd|rd|th)? (?:of )?([a-z]+\.?)(?: (\d{4}))?$/.exec(s);
  if (m && monthIndex(m[2]) >= 0)
    return exact(m[3] ? +m[3] : null, monthIndex(m[2]), +m[1], now, lean);
  m = /^([a-z]+\.?) (?:the )?(\d{1,2})(?:st|nd|rd|th)?(?: (\d{4}))?$/.exec(s);
  if (m && monthIndex(m[1]) >= 0)
    return exact(m[3] ? +m[3] : null, monthIndex(m[1]), +m[2], now, lean);
  return null;
}
