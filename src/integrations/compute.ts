/**
 * Exact work handed off by the model (tools-logic.ts: calculate, convert, date, time_in): the
 * model reads the request in any wording and passes structured arguments; code computes. Only
 * a cooking conversion looks in the request, for the ingredient (cooking.ts). Pure; tested in __tests__/compute-test.ts.
 */
import { daysInMonth, isLeapYear, longDate } from './date-answers';
import { readDate } from './date-words';
import { convertIngredient } from './cooking';
import type { ConvertCard, MathCard, TimeCard } from '@/engine/cards';
import {
  convertAmount,
  convertParts,
  evaluateExpression,
  formatNumber,
  timeInParts,
  timeInZone,
  ZONES,
} from './quick-answers';

/** The sum as written and its value: "17*23" → "17 × 23", "391". Null when it isn't a sum. */
export function calculateParts(expression: string): { shown: string; result: string } | null {
  const e = expression
    .replace(/×/g, '*')
    .replace(/÷/g, '/')
    .replace(/(\d),(\d{3})/g, '$1$2')
    .replace(/\*\*/g, '^')
    .trim();
  const v = evaluateExpression(e);
  if (v === null) return null;
  const shown = e.replace(/\*/g, ' × ').replace(/\//g, ' ÷ ').replace(/\s+/g, ' ');
  return { shown, result: formatNumber(v) };
}

/** "17*23" → "17 × 23 is 391." Null when the expression isn't a sum. */
export function calculateTool(expression: string): string | null {
  const p = calculateParts(expression);
  return p ? `${p.shown} is ${p.result}.` : null;
}

/** The sum as a card (the same working as [calculateTool]). */
export function calculateCard(expression: string): MathCard | null {
  const p = calculateParts(expression);
  return p ? { type: 'math', expression: p.shown, result: p.result } : null;
}

/** A plain unit conversion as a card; null for the units [convertTool] needs a table for. */
export function convertCard(amount: number, from: string, to: string): ConvertCard | null {
  const c = convertParts(amount, from.trim().toLowerCase(), to.trim().toLowerCase());
  return c ? { type: 'convert', ...c } : null;
}

/**
 * A unit conversion, or null when the units are unknown or don't match. Cups to grams and back
 * for a common cooking ingredient (named in a unit, "cups of flour", or in [question]) is an
 * approximate answer from a table of densities (cooking.ts).
 */
export function convertTool(
  amount: number,
  from: string,
  to: string,
  question = '',
): string | null {
  const f = from.trim().toLowerCase();
  const t = to.trim().toLowerCase();
  return convertAmount(amount, f, t) ?? convertIngredient(amount, f, t, question);
}

/** The time now in [place] as a card, or null when the place isn't known. */
export function timeInCard(place: string, now: Date): TimeCard | null {
  const p = place.trim().toLowerCase().replace(/^the /, '');
  const t = ZONES[p] ? timeInParts(p, now) : null;
  return t ? { type: 'time', place: t.place, time: t.time, day: t.day, note: t.ahead } : null;
}

/** The time now in [place], or null when the place isn't known. */
export function timeInTool(place: string, now: Date): string | null {
  const p = place.trim().toLowerCase().replace(/^the /, '');
  return ZONES[p] ? timeInZone(p, now) : null;
}

const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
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
const midnight = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate());
const dayDiff = (a: Date, b: Date) =>
  Math.round((midnight(b).getTime() - midnight(a).getTime()) / 86_400_000);
const days = (n: number) => `${n} day${n === 1 ? '' : 's'}`;

export type DateArgs = {
  ask: string;
  date?: string;
  days?: number;
  /** Months added with the days (a notice period, a lease): the day of the month is kept, or the month's last. */
  months?: number;
  year?: number;
  month?: number;
};

/**
 * What each `ask` of the date tool works from: one of the listed arguments must be given (none
 * listed: it needs nothing). A call that names an `ask` not in this table, or gives none of its
 * arguments, is not answered by the tool: a general question about the calendar that the sorter
 * sent here with no year or date must not be answered with today's year (or with nothing); it
 * goes on to be answered in words.
 */
const DATE_ASK_NEEDS: Record<string, (keyof DateArgs)[]> = {
  today: [],
  weekday: ['date'],
  days_until: ['date'],
  days_since: ['date'],
  add_days: ['days', 'months'],
  leap_year: ['year', 'date'],
  days_in_month: ['month', 'date'],
};

/** Whether the date tool supports [a].ask and was given what that ask works from. */
export function dateCallSupported(a: DateArgs): boolean {
  const needs = Object.hasOwn(DATE_ASK_NEEDS, a.ask) ? DATE_ASK_NEEDS[a.ask] : null;
  if (!needs) return false;
  if (!needs.length) return true;
  return needs.some((k) => {
    const v = a[k];
    return typeof v === 'string' ? v.trim() !== '' : typeof v === 'number' && Number.isFinite(v);
  });
}

/**
 * Calendar facts from structured arguments, relative to [now]. The date may be written as the
 * model likes (2026-12-25, Christmas, next Friday, the end of the month: date-words.ts); one that
 * does not exist (29 February 2025) is said so. Null when arguments are missing.
 */
export function dateTool(a: DateArgs, now: Date, monthFirst = false): string | null {
  if (!dateCallSupported(a)) return null;
  const said = typeof a.date === 'string' ? a.date.trim() : '';
  const read = said
    ? readDate(said, now, a.ask === 'days_since' ? 'past' : 'future', monthFirst)
    : null;
  if (read?.kind === 'invalid') return read.text;
  if (said && !read) return `I couldn't work out which date “${said}” is.`;
  const date = read?.date ?? null;
  const year = a.year ?? date?.getFullYear() ?? now.getFullYear();
  switch (a.ask) {
    case 'today':
      return `Today is ${longDate(now)}.`;
    case 'weekday':
      return date
        ? `${longDate(date).replace(/^\w+ /, '')} is a ${WEEKDAYS[date.getDay()]}.`
        : null;
    case 'days_until': {
      if (!date) return null;
      const n = dayDiff(now, date);
      if (n === 0) return `That's today, ${longDate(now)}.`;
      if (n < 0) return `${longDate(date)} was ${days(-n)} ago.`;
      return `${days(n)} until ${longDate(date)}.`;
    }
    case 'days_since': {
      if (!date) return null;
      const n = dayDiff(date, now);
      if (n === 0) return `That's today, ${longDate(now)}.`;
      if (n < 0) return `${longDate(date)} is in ${days(-n)}.`;
      return `${days(n)} since ${longDate(date)}.`;
    }
    case 'add_days': {
      const n = a.days ?? 0;
      const m = a.months ?? 0;
      if (!Number.isInteger(n) || !Number.isInteger(m) || (a.days === undefined && !m)) return null;
      const from = date ?? midnight(now);
      // Months first, the day of the month kept or cut to the month's last (31 Dec + 2 months
      // is 28 February), then the days.
      const first = new Date(from.getFullYear(), from.getMonth() + m, 1);
      const day = Math.min(from.getDate(), daysInMonth(first.getFullYear(), first.getMonth()));
      const d = new Date(first.getFullYear(), first.getMonth(), day + n);
      if (!n && !m) return `That's ${longDate(d)}.`;
      const start = date ? longDate(from) : 'today';
      const span = [
        m ? `${Math.abs(m)} month${Math.abs(m) === 1 ? '' : 's'}` : '',
        n ? days(Math.abs(n)) : '',
      ]
        .filter(Boolean)
        .join(' and ');
      return n > 0 || (!n && m > 0)
        ? `${span} after ${start} is ${longDate(d)}.`
        : `${span} before ${start} is ${longDate(d)}.`;
    }
    case 'leap_year':
      return isLeapYear(year)
        ? `Yes, ${year} is a leap year: February has 29 days and the year 366.`
        : `No, ${year} is not a leap year: February has 28 days and the year 365.`;
    case 'days_in_month': {
      const m = a.month ? a.month - 1 : (date?.getMonth() ?? now.getMonth());
      return `${MONTHS[m]} ${year} has ${daysInMonth(year, m)} days.`;
    }
    default:
      return null;
  }
}

/**
 * Why a timer of [minutes] can't be set, or null when it can. A negative length is refused, also
 * when the request wrote it negative ("minus 5 minutes") and the model passed the number alone.
 */
export function timerRefusal(minutes: number, question = ''): string | null {
  const said = /(?:^|[^\w.])(?:minus|negative|[-−])\s*(\d+(?:\.\d+)?)/i.exec(question);
  if (minutes < 0 || (said && Number(said[1]) === Math.abs(minutes) && minutes !== 0))
    return "I can't set a timer for a negative time. Say how long it should run, like 5 minutes.";
  if (!(minutes > 0)) return 'A timer needs some time to run. Say how long, like 5 minutes.';
  return null;
}
