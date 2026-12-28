/**
 * Recurring reminders: "every Monday at 9", "every day at 8", "every weekday", "daily". Stored on
 * the follow-up as a short rule ('daily', 'weekdays', 'weekly:1' with 0 = Sunday … 6 = Saturday).
 * Pure; tested in __tests__/repeat-logic-test.ts.
 */
export type Repeat =
  | 'daily'
  | 'weekdays'
  | `weekly:${number}`
  /** Every month on that day (1 to 31; a short month uses its last day). */
  | `monthly:${number}`
  /** Every month on the day of the first time, every year on its date. */
  | 'monthly'
  | 'yearly';

const DAYS = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];
const DAY_NAME = /\b(sunday|monday|tuesday|wednesday|thursday|friday|saturday)\b/i;

/**
 * A repeat as said: a rule, or 'weekly' when the words say "every week" and name no day (the day
 * is then the first time's own: `onDayOf`).
 */
export type SaidRepeat = Repeat | 'weekly';

/** The rule for [r] with a first time at [at]: "every week" repeats on that day of the week. */
export function onDayOf(r: SaidRepeat, at: number): Repeat {
  return r === 'weekly' ? `weekly:${new Date(at).getDay()}` : r;
}

/**
 * The day of a monthly rule, as English says or writes it: the argument step writes time words in
 * English whatever the request's language (clarify-logic.ts WHEN_ERROR), sometimes with the day as
 * it was said ("on the first of every month"). Read as every month with no day, that began
 * tomorrow (Pixel 5, 22 Dec).
 */
const ONES = 'first second third fourth fifth sixth seventh eighth ninth tenth eleventh twelfth thirteenth fourteenth fifteenth sixteenth seventeenth eighteenth nineteenth twentieth'.split(' '); // prettier-ignore
const DAY_SAID = `\\d{1,2}(?:st|nd|rd|th)?|last(?: day)?|(?:twenty|thirty)[- ](?:${ONES.slice(0, 9).join('|')})|thirtieth|${ONES.join('|')}`;
const MONTH_DAY = new RegExp(
  `\\b(?:on )?(?:the )?(${DAY_SAID})(?: day)? of (?:every|each) month\\b` +
    `|\\b(?:every|each) month(?: on)?(?: the)? (${DAY_SAID})\\b(?!:)` +
    `|\\bmonthly(?: on)?(?: the)? (${DAY_SAID})\\b(?!:)`,
  'i',
);

/** That day as a number: a last day is the 31st, which a short month has as its last; else 0. */
function monthDayOf(said: string): number {
  const s = said.toLowerCase();
  if (s.startsWith('last')) return 31;
  if (/^\d/.test(s)) return parseInt(s, 10) <= 31 ? parseInt(s, 10) : 0;
  if (s === 'thirtieth') return 30;
  const [tens, one] = s.split(/[- ]/);
  if (one) {
    const day = (tens === 'thirty' ? 30 : 20) + ONES.indexOf(one) + 1;
    return day <= 31 ? day : 0;
  }
  return ONES.indexOf(s) + 1;
}

/**
 * The repeat words in [q] and the rule, or null. "Every week" (also "weekly", "once a week") is
 * weekly on the day the request names, wherever it names it ("every week on Thursday", "Thursday
 * at 6, weekly"), or with no day named on the first time's day; never every weekday (blind round
 * 14 Dec: a weekly reminder came out as weekdays, starting on the wrong day). Monday to Friday and
 * working days are weekdays.
 */
export function parseRepeat(q: string): { repeat: SaidRepeat; words: string } | null {
  const n = MONTH_DAY.exec(q);
  if (n) {
    const day = monthDayOf(n[1] ?? n[2] ?? n[3]);
    if (day) return { repeat: `monthly:${day}`, words: n[0] };
  }
  let m: RegExpExecArray | null;
  if (
    (m =
      /\b(every (single )?day|each day|daily|(?:every|each) (?:morning|afternoon|evening|night))\b/i.exec(
        q,
      ))
  )
    return { repeat: 'daily', words: m[0] };
  if (
    (m =
      /\b(every (week ?day)|on weekdays|weekdays|each weekday|(?:every|each|on) (?:work(?:ing)? ?days?|business days?)|(?:from )?monday (?:to|through|thru|till|until|-|–) friday)\b/i.exec(
        q,
      ))
  )
    return { repeat: 'weekdays', words: m[0] };
  if (
    (m = /\b(?:every|each) (sunday|monday|tuesday|wednesday|thursday|friday|saturday)s?\b/i.exec(
      q,
    )) ||
    (m =
      /\b(?:(?:every week|each week|once a week|weekly),? )?(?:on )?(sunday|monday|tuesday|wednesday|thursday|friday|saturday)s\b/i.exec(
        q,
      ))
  )
    return { repeat: `weekly:${DAYS.indexOf(m[1].toLowerCase())}`, words: m[0] };
  if ((m = /\b(every month|each month|monthly)\b/i.exec(q)))
    return { repeat: 'monthly', words: m[0] };
  if ((m = /\b(every year|each year|yearly|annually)\b/i.exec(q)))
    return { repeat: 'yearly', words: m[0] };
  if ((m = /\b(every single week|every week|each week|once a week|weekly)\b/i.exec(q))) {
    const day = DAY_NAME.exec(q);
    return day
      ? { repeat: `weekly:${DAYS.indexOf(day[1].toLowerCase())}`, words: m[0] }
      : { repeat: 'weekly', words: m[0] };
  }
  return null;
}

/** Whether English words of [q] may say a repeat, one [parseRepeat] reads or not. */
export const namesEvery = (q: string): boolean =>
  /\b(?:every|each|daily|weekly|biweekly|fortnightly|monthly|yearly|annually|(?:once|twice|times) an? \w+)\b/i.test(q); // prettier-ignore

export function isRepeat(s: unknown): s is Repeat {
  return (
    s === 'daily' ||
    s === 'weekdays' ||
    s === 'monthly' ||
    s === 'yearly' ||
    (typeof s === 'string' &&
      (/^weekly:[0-6]$/.test(s) ||
        (/^monthly:\d{1,2}$/.test(s) && +s.slice(8) >= 1 && +s.slice(8) <= 31)))
  );
}

/** The first time after [after] that matches [repeat], at [first]'s time of day. */
export function nextOccurrence(repeat: Repeat, first: number, after: number): number {
  const base = new Date(first);
  const h = base.getHours();
  const min = base.getMinutes();
  const a = new Date(after);
  if (repeat === 'yearly') {
    for (let y = a.getFullYear(); y <= a.getFullYear() + 8; y++) {
      // 29 Feb falls on 28 Feb in other years.
      const last = new Date(y, base.getMonth() + 1, 0).getDate();
      const d = new Date(y, base.getMonth(), Math.min(base.getDate(), last), h, min);
      if (d.getTime() > after) return d.getTime();
    }
  }
  if (repeat === 'monthly' || repeat.startsWith('monthly:')) {
    const want = repeat === 'monthly' ? base.getDate() : Number(repeat.slice(8));
    for (let i = 0; i <= 14; i++) {
      const last = new Date(a.getFullYear(), a.getMonth() + i + 1, 0).getDate();
      const d = new Date(a.getFullYear(), a.getMonth() + i, Math.min(want, last), h, min);
      if (d.getTime() > after) return d.getTime();
    }
  }
  for (let i = 0; i <= 8; i++) {
    const d = new Date(a.getFullYear(), a.getMonth(), a.getDate() + i, h, min);
    if (d.getTime() <= after) continue;
    const wd = d.getDay();
    if (repeat === 'daily') return d.getTime();
    if (repeat === 'weekdays' && wd >= 1 && wd <= 5) return d.getTime();
    if (repeat.startsWith('weekly:') && wd === Number(repeat.slice(7))) return d.getTime();
  }
  return after + 86_400_000; // unreachable for valid rules
}

/**
 * Whether a repeat that ends at [until] (ms, inclusive; null: never) still has a time at [at].
 */
export function beforeEnd(at: number, until: number | null | undefined): boolean {
  return until == null || at <= until;
}

/**
 * The next times of [repeat] after [after] (at [first]'s time of day), at most [max], none after
 * [until]: a repeat with an end is scheduled as dated alerts, since a repeating alert never stops.
 */
export function repeatDates(
  repeat: Repeat,
  first: number,
  after: number,
  until: number | null | undefined,
  max: number,
): number[] {
  const out: number[] = [];
  let t = after;
  while (out.length < max) {
    t = nextOccurrence(repeat, first, t);
    if (!beforeEnd(t, until)) break;
    out.push(t);
  }
  return out;
}

/** "every day", "every weekday", "every Monday" for the reminder list and spoken replies. */
export function repeatLabel(r: Repeat): string {
  if (r === 'daily') return 'every day';
  if (r === 'weekdays') return 'every weekday';
  if (r === 'monthly') return 'every month';
  if (r === 'yearly') return 'every year';
  if (r.startsWith('monthly:')) return `on day ${r.slice(8)} of every month`;
  const d = DAYS[Number(r.slice(7))];
  return `every ${d.charAt(0).toUpperCase()}${d.slice(1)}`;
}

/**
 * expo-notifications repeating triggers: DAILY for 'daily', one WEEKLY per day otherwise
 * (weekday 1 = Sunday there).
 */
export function repeatTriggers(
  r: Repeat,
  at: number,
): (
  | { type: 'daily'; hour: number; minute: number }
  | { type: 'weekly'; weekday: number; hour: number; minute: number }
  | { type: 'monthly'; day: number; hour: number; minute: number }
  | { type: 'yearly'; day: number; month: number; hour: number; minute: number }
  | { type: 'date'; at: number }
)[] {
  const d = new Date(at);
  const hour = d.getHours();
  const minute = d.getMinutes();
  if (r === 'yearly') {
    // 29 Feb: only a leap year has it, so the next one is scheduled once.
    if (d.getMonth() === 1 && d.getDate() === 29) return [{ type: 'date', at }];
    return [{ type: 'yearly', day: d.getDate(), month: d.getMonth(), hour, minute }];
  }
  if (r === 'monthly' || r.startsWith('monthly:')) {
    const day = r === 'monthly' ? d.getDate() : Number(r.slice(8));
    // The 29th to 31st are missing in some months: one dated alert, renewed when it has gone.
    if (day > 28) return [{ type: 'date', at }];
    return [{ type: 'monthly', day, hour, minute }];
  }
  if (r === 'daily') return [{ type: 'daily', hour, minute }];
  const days = r === 'weekdays' ? [1, 2, 3, 4, 5] : [Number(r.slice(7))];
  return days.map((wd) => ({ type: 'weekly', weekday: wd + 1, hour, minute }));
}
