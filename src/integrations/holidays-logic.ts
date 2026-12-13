/**
 * Public holidays worked out on the phone: the national days of a few countries, from rules (a
 * fixed date, the Nth weekday of a month, a day counted from Easter), never a downloaded list and
 * never a network call. Rules are facts about the calendar, written here from each government's
 * own published list. Regional and one-off days (a state's, a royal event, a day moved to a
 * Monday) are not included: the answer says so. Pure; tested in __tests__/holidays-test.ts.
 */
import { easter } from './date-words';

type Rule =
  | { fixed: [month: number, day: number] }
  /** The [n]th [weekday] (0 Sunday) of a month; n -1 is the last one. */
  | { nth: [month: number, weekday: number, n: number] }
  /** The first [weekday] on or after a date (Victoria Day: the Monday before 25 May is nth -1 style). */
  | { before: [month: number, day: number, weekday: number] }
  /** Days from Easter Sunday. */
  | { easter: number };

type Entry = [name: string, rule: Rule];

const F = (m: number, d: number): Rule => ({ fixed: [m, d] });
const N = (m: number, w: number, n: number): Rule => ({ nth: [m, w, n] });
const E = (n: number): Rule => ({ easter: n });
const MON = 1;
const THU = 4;

const NEW_YEAR: Entry = ["New Year's Day", F(1, 1)];
const GOOD_FRIDAY: Entry = ['Good Friday', E(-2)];
const EASTER: Entry = ['Easter Sunday', E(0)];
const EASTER_MON: Entry = ['Easter Monday', E(1)];
const ASCENSION: Entry = ['Ascension Day', E(39)];
const WHIT_MON: Entry = ['Whit Monday', E(50)];
const CHRISTMAS: Entry = ['Christmas Day', F(12, 25)];
const BOXING: Entry = ['Boxing Day', F(12, 26)];
const LABOUR_MAY: Entry = ['Labour Day', F(5, 1)];

export type Country = { code: string; name: string; note?: string; days: Entry[] };

/** The countries covered. Names a person may say for each are matched in countryFor. */
export const COUNTRIES: Country[] = [
  {
    code: 'US',
    name: 'the United States',
    note: 'federal holidays',
    days: [
      NEW_YEAR,
      ['Martin Luther King Jr. Day', N(1, MON, 3)],
      ["Presidents' Day", N(2, MON, 3)],
      EASTER,
      ['Memorial Day', N(5, MON, -1)],
      ['Juneteenth', F(6, 19)],
      ['Independence Day', F(7, 4)],
      ['Labor Day', N(9, MON, 1)],
      ['Columbus Day', N(10, MON, 2)],
      ['Veterans Day', F(11, 11)],
      ['Thanksgiving', N(11, THU, 4)],
      CHRISTMAS,
    ],
  },
  {
    code: 'GB',
    name: 'the United Kingdom',
    note: 'England and Wales; Scotland and Northern Ireland differ',
    days: [
      NEW_YEAR,
      GOOD_FRIDAY,
      EASTER,
      EASTER_MON,
      ['Early May bank holiday', N(5, MON, 1)],
      ['Spring bank holiday', N(5, MON, -1)],
      ['Summer bank holiday', N(8, MON, -1)],
      CHRISTMAS,
      BOXING,
    ],
  },
  {
    code: 'IE',
    name: 'Ireland',
    days: [
      NEW_YEAR,
      ["St Brigid's Day", N(2, MON, 1)],
      ["St Patrick's Day", F(3, 17)],
      EASTER,
      EASTER_MON,
      ['May bank holiday', N(5, MON, 1)],
      ['June bank holiday', N(6, MON, 1)],
      ['August bank holiday', N(8, MON, 1)],
      ['October bank holiday', N(10, MON, -1)],
      CHRISTMAS,
      ["St Stephen's Day", F(12, 26)],
    ],
  },
  {
    code: 'CA',
    name: 'Canada',
    note: 'federal holidays; provinces add their own',
    days: [
      NEW_YEAR,
      GOOD_FRIDAY,
      EASTER,
      ['Victoria Day', { before: [5, 25, MON] }],
      ['Canada Day', F(7, 1)],
      ['Labour Day', N(9, MON, 1)],
      ['National Day for Truth and Reconciliation', F(9, 30)],
      ['Thanksgiving', N(10, MON, 2)],
      ['Remembrance Day', F(11, 11)],
      CHRISTMAS,
      BOXING,
    ],
  },
  {
    code: 'AU',
    name: 'Australia',
    note: 'national days; states add their own',
    days: [
      NEW_YEAR,
      ['Australia Day', F(1, 26)],
      GOOD_FRIDAY,
      EASTER,
      EASTER_MON,
      ['Anzac Day', F(4, 25)],
      CHRISTMAS,
      BOXING,
    ],
  },
  {
    code: 'NZ',
    name: 'New Zealand',
    note: 'without Matariki, whose date is set each year',
    days: [
      NEW_YEAR,
      ['Day after New Year', F(1, 2)],
      ['Waitangi Day', F(2, 6)],
      GOOD_FRIDAY,
      EASTER,
      EASTER_MON,
      ['Anzac Day', F(4, 25)],
      ["King's Birthday", N(6, MON, 1)],
      ['Labour Day', N(10, MON, 4)],
      CHRISTMAS,
      BOXING,
    ],
  },
  {
    code: 'DE',
    name: 'Germany',
    note: 'national days; states add their own',
    days: [
      NEW_YEAR,
      GOOD_FRIDAY,
      EASTER,
      EASTER_MON,
      LABOUR_MAY,
      ASCENSION,
      WHIT_MON,
      ['German Unity Day', F(10, 3)],
      CHRISTMAS,
      ['Second Day of Christmas', F(12, 26)],
    ],
  },
  {
    code: 'FR',
    name: 'France',
    days: [
      NEW_YEAR,
      EASTER,
      EASTER_MON,
      ['Labour Day', F(5, 1)],
      ['Victory in Europe Day', F(5, 8)],
      ASCENSION,
      WHIT_MON,
      ['Bastille Day', F(7, 14)],
      ['Assumption', F(8, 15)],
      ["All Saints' Day", F(11, 1)],
      ['Armistice Day', F(11, 11)],
      CHRISTMAS,
    ],
  },
  {
    code: 'ES',
    name: 'Spain',
    note: 'national days; regions add their own',
    days: [
      NEW_YEAR,
      ['Epiphany', F(1, 6)],
      GOOD_FRIDAY,
      EASTER,
      LABOUR_MAY,
      ['Assumption', F(8, 15)],
      ['National Day', F(10, 12)],
      ["All Saints' Day", F(11, 1)],
      ['Constitution Day', F(12, 6)],
      ['Immaculate Conception', F(12, 8)],
      CHRISTMAS,
    ],
  },
  {
    code: 'IT',
    name: 'Italy',
    days: [
      NEW_YEAR,
      ['Epiphany', F(1, 6)],
      EASTER,
      EASTER_MON,
      ['Liberation Day', F(4, 25)],
      LABOUR_MAY,
      ['Republic Day', F(6, 2)],
      ['Assumption', F(8, 15)],
      ["All Saints' Day", F(11, 1)],
      ['Immaculate Conception', F(12, 8)],
      CHRISTMAS,
      ["St Stephen's Day", F(12, 26)],
    ],
  },
  {
    code: 'NL',
    name: 'the Netherlands',
    days: [
      NEW_YEAR,
      EASTER,
      EASTER_MON,
      ["King's Day", F(4, 27)],
      ASCENSION,
      WHIT_MON,
      CHRISTMAS,
      ['Second Day of Christmas', F(12, 26)],
    ],
  },
];

/** Names and codes a country is said by, to its code. */
const ALIASES: Record<string, string> = {
  us: 'US',
  usa: 'US',
  america: 'US',
  'united states': 'US',
  'united states of america': 'US',
  uk: 'GB',
  gb: 'GB',
  britain: 'GB',
  'great britain': 'GB',
  england: 'GB',
  wales: 'GB',
  'united kingdom': 'GB',
  ireland: 'IE',
  canada: 'CA',
  australia: 'AU',
  'new zealand': 'NZ',
  germany: 'DE',
  deutschland: 'DE',
  france: 'FR',
  spain: 'ES',
  italy: 'IT',
  netherlands: 'NL',
  holland: 'NL',
  'the netherlands': 'NL',
};

/** The country meant by [said] (a name or a two-letter code), or null when none is covered. */
export function countryFor(said: string): Country | null {
  const k = said
    .toLowerCase()
    .replace(/^the\s+/, '')
    .replace(/[^a-z ]/g, '')
    .trim();
  const code = ALIASES[k] ?? ALIASES[`the ${k}`] ?? k.toUpperCase();
  return COUNTRIES.find((c) => c.code === code) ?? null;
}

const day = (y: number, m: number, d: number) => new Date(y, m, d);

/** The day [rule] falls on in [year]. */
export function ruleDate(rule: Rule, year: number): Date {
  if ('fixed' in rule) return day(year, rule.fixed[0] - 1, rule.fixed[1]);
  if ('easter' in rule) {
    const e = easter(year);
    return day(year, e.getMonth(), e.getDate() + rule.easter);
  }
  if ('before' in rule) {
    const [m, d, w] = rule.before;
    // The last [weekday] before the date: Victoria Day is the Monday before 25 May.
    const at = day(year, m - 1, d);
    return day(year, m - 1, d - ((at.getDay() - w + 7) % 7 || 7));
  }
  const [m, w, n] = rule.nth;
  if (n > 0)
    return day(year, m - 1, 1 + ((w - day(year, m - 1, 1).getDay() + 7) % 7) + 7 * (n - 1));
  const last = day(year, m, 0);
  return day(year, m - 1, last.getDate() - ((last.getDay() - w + 7) % 7));
}

export type Holiday = { name: string; date: Date };

/** The country's holidays in [year], in date order. */
export function holidaysIn(country: Country, year: number): Holiday[] {
  return country.days
    .map(([name, rule]) => ({ name, date: ruleDate(rule, year) }))
    .sort((a, b) => a.date.getTime() - b.date.getTime());
}

const startOf = (d: Date) => day(d.getFullYear(), d.getMonth(), d.getDate()).getTime();

/** The next [n] holidays on or after [now] (running into next year when this one is over). */
export function upcoming(country: Country, now: Date, n: number): Holiday[] {
  const from = startOf(now);
  const all = [
    ...holidaysIn(country, now.getFullYear()),
    ...holidaysIn(country, now.getFullYear() + 1),
  ];
  return all.filter((h) => h.date.getTime() >= from).slice(0, n);
}

const norm = (s: string) =>
  s
    .toLowerCase()
    .replace(/[’']/g, '')
    .replace(/[^a-z ]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

/** The holiday called [said] (any words of its name, either way round), next time it falls. */
export function findHoliday(
  country: Country,
  said: string,
  now: Date,
  year?: number,
): Holiday | null {
  const q = norm(said);
  if (!q) return null;
  const years = year ? [year] : [now.getFullYear(), now.getFullYear() + 1];
  const from = year ? -Infinity : startOf(now);
  const hits = years
    .flatMap((y) => holidaysIn(country, y))
    .filter((h) => h.date.getTime() >= from)
    .filter((h) => {
      const n = norm(h.name);
      return n.includes(q) || q.includes(n);
    });
  return hits[0] ?? null;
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

export const dayText = (d: Date) =>
  `${WEEKDAYS[d.getDay()]} ${d.getDate()} ${MONTHS[d.getMonth()]}`;

/** The holiday on [date], if any. */
export function holidayOn(country: Country, date: Date): Holiday | null {
  return (
    holidaysIn(country, date.getFullYear()).find((h) => startOf(h.date) === startOf(date)) ?? null
  );
}

/** Words for a list of holidays, one per line. */
export function holidayLines(list: Holiday[], withYear = false): string {
  return list
    .map((h) => `${h.name}: ${dayText(h.date)}${withYear ? ` ${h.date.getFullYear()}` : ''}`)
    .join('\n');
}

export const HOLIDAY_CAVEAT = 'Days a region adds, and days moved to a Monday, are not counted.';
