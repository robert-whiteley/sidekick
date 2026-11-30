/**
 * Exact work handed off by the model (tools-logic.ts: calculate, convert, date, time_in): the
 * model reads the request in any wording and passes structured arguments; code computes. Only
 * a cooking conversion looks in the request, for the ingredient (cooking.ts). Pure; tested in __tests__/compute-test.ts.
 */
import { daysInMonth, isLeapYear, longDate } from './date-answers';
import { readDate } from './date-words';
import { convertIngredient } from './cooking';
import {
  convertAmount,
  evaluateExpression,
  formatNumber,
  timeInZone,
  ZONES,
} from './quick-answers';

/** "17*23" → "17 × 23 is 391." Null when the expression isn't a sum. */
export function calculateTool(expression: string): string | null {
  const e = expression
    .replace(/×/g, '*')
    .replace(/÷/g, '/')
    .replace(/(\d),(\d{3})/g, '$1$2')
    .replace(/\*\*/g, '^')
    .trim();
  const v = evaluateExpression(e);
  if (v === null) return null;
  const shown = e.replace(/\*/g, ' × ').replace(/\//g, ' ÷ ').replace(/\s+/g, ' ');
  return `${shown} is ${formatNumber(v)}.`;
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
  year?: number;
  month?: number;
};

/**
 * Calendar facts from structured arguments, relative to [now]. The date may be written as the
 * model likes (2026-12-25, Christmas, next Friday, the end of the month: date-words.ts); one that
 * does not exist (29 February 2025) is said so. Null when arguments are missing.
 */
export function dateTool(a: DateArgs, now: Date): string | null {
  const said = typeof a.date === 'string' ? a.date.trim() : '';
  const read = said ? readDate(said, now, a.ask === 'days_since' ? 'past' : 'future') : null;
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
      if (a.days === undefined || !Number.isInteger(a.days)) return null;
      const from = date ?? midnight(now);
      const d = new Date(from.getFullYear(), from.getMonth(), from.getDate() + a.days);
      if (!a.days) return `That's ${longDate(d)}.`;
      const start = date ? longDate(from) : 'today';
      return a.days > 0
        ? `${days(a.days)} after ${start} is ${longDate(d)}.`
        : `${days(-a.days)} before ${start} is ${longDate(d)}.`;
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
