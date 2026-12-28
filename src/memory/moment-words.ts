/**
 * The days and clock times a text names, read in any of the app's languages and the phone's own,
 * with no word list in the code: the words for the weekdays, the months, today and tomorrow, the
 * parts of the day, am and pm, the hour mark and the units of time all come from the platform's
 * own locale data (Intl), each asked for once and kept; digits are read by shape. A language it
 * has no data for on this phone is read by its digits alone.
 *
 * Used where code must find days and times in words the model did not write for it: a list of
 * commitments (long-input.ts) and a phone setting's end (setting-end.ts). What a request means is
 * still the model's to say; this only finds where a day or a time is written.
 *
 * Not read here (the model is asked instead, or the item is left undated): a time in words with
 * no digit ("half past four"), a weekday in a case its language's dictionary form does not show
 * beyond one changed or added last letter, a month named without its day.
 *
 * Two readings need more than the words (docs/ENGLISH-ONLY-AUDIT.md, the rest of the list):
 * - a language that says the clock with its word for hours and has no mark of its own for it
 *   (Dutch "om 16 uur", "over 2 uur"): beside a day the number is the hour; alone, the caller
 *   asks the model which it is ([hourOrLength]);
 * - the words for a stretch gone by with no day's name (yesterday, last week, last month, last
 *   year, as the platform says them: [pastSpansIn]) carry the languages they belong to, since a
 *   short one can be another language's everyday word ("hier" is French for yesterday and German
 *   for here): the caller keeps only those of the text's own language.
 *
 * Pure; tested in __tests__/moment-words-test.ts.
 */
import { LANGUAGES } from '@/i18n/language-logic';

import { localeWords } from './phone-words';

export type Half = 'am' | 'pm';

/** A language's short weekday names with their days, and the whole name of each day. */
type ShortWeekdays = { names: [string, number][]; whole: string[] };

type Vocabulary = {
  /** Weekday names, plain, with the day of the week (0 = Sunday). */
  weekdays: [string, number][];
  /**
   * The short weekday names each language's locale data has ("Mon", "Di", "mié"), plain, by
   * language: read only in a list's shape, several of one language together (shortWeekdays).
   */
  shortWeekdays: ShortWeekdays[];
  /** Month names as written beside a day, plain, with the month (0 = January). */
  months: [string, number][];
  /** Words for a day counted from today (today 0, tomorrow 1, the day after 2). */
  relative: [string, number][];
  /** Words for a part of the day, with the hours (0 to 23) that part covers. */
  periods: [string, Set<number>][];
  /** Words that are a day in one language and a part of the day in another, with those hours. */
  either: [string, Set<number>][];
  /** The marks for the two halves of the day ("am", "pm", "午後"). */
  halves: [string, Half][];
  /** What a language writes after a bare hour ("Uhr", "h", "時", "uur"). */
  hourMarks: string[];
  /** The words for hours and for minutes, as written after a number. */
  hours: string[];
  minutes: string[];
  /** The words for days and for weeks, as written after a number. */
  days: string[];
  weeks: string[];
  /** How each language says next week. */
  nextWeeks: string[];
  /**
   * Words for hours that a language also says the clock with: the same for one hour and for
   * several, in a language with no hour mark of its own ("uur").
   */
  clockHours: string[];
  /** Words for a stretch gone by, or the one under way, with the languages that say it so. */
  past: PastWords[];
};

/** [back] units ago (0: the one under way): "yesterday" is a day, 1; "this week" a week, 0. */
export type PastUnit = 'day' | 'week' | 'month' | 'year';
type PastWords = { words: string; unit: PastUnit; back: number; locales: string[] };

/** Scripts written without spaces between words: a word is found anywhere in the text. */
const UNSPACED = /[\u0e00-\u0e7f\u3040-\u30ff\u3400-\u9fff\uac00-\ud7af]/;

/**
 * A text for matching: compatibility forms folded (full-width digits), accents and case apart,
 * one kind of apostrophe, single spaces. Positions below are in this text.
 */
export function plainText(s: string): string {
  return s
    .normalize('NFKD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/[’‘`´ʼ]/g, "'")
    .replace(/[\u00a0\u202f\u2009]/g, ' ')
    .replace(/\s+/g, ' ');
}

const tidy = (s: string) =>
  plainText(s)
    .replace(/^[\s.,]+|[\s.,]+$/g, '')
    .trim();

function tryOr<T>(f: () => T, or: T): T {
  try {
    return f();
  } catch {
    return or;
  }
}

function add<T>(list: [string, T][], word: string, value: T) {
  const w = tidy(word);
  if (!w || w.length > 40) return;
  if (!list.some(([x]) => x === w)) list.push([w, value]);
}

function vocabularyOf(locale: string, v: Vocabulary) {
  // Weekdays: 4 January 2026 is a Sunday.
  const weekday = tryOr(() => new Intl.DateTimeFormat(locale, { weekday: 'long', timeZone: 'UTC' }), null); // prettier-ignore
  const long: string[] = [];
  const whole: string[] = [];
  if (weekday)
    for (let d = 0; d < 7; d++) {
      whole.push(weekday.format(new Date(Date.UTC(2026, 0, 4 + d))));
      const name = tidy(whole[d]);
      long.push(name);
      if (name && !/\d/.test(name)) add(v.weekdays, name, d);
    }
  // A name of two words is said by its first in a week's list ("terça às 9", "quinta jantar").
  if (long.some((w) => w.includes('-')))
    v.shortWeekdays.push({ whole, names: long.map((w, d): [string, number] => [w.split('-')[0], d]) }); // prettier-ignore
  // The short names, as people write them in a week's list ("Mon 9am, Tue the vet"). A script
  // that writes them as one character (日, 月) has none worth reading alone.
  const short = tryOr(() => new Intl.DateTimeFormat(locale, { weekday: 'short', timeZone: 'UTC' }), null); // prettier-ignore
  if (short) {
    const names: [string, number][] = [];
    for (let d = 0; d < 7; d++) {
      const name = tidy(short.format(new Date(Date.UTC(2026, 0, 4 + d))));
      if (name.length >= 2 && !/\d/.test(name) && !UNSPACED.test(name)) add(names, name, d);
    }
    const key = names.map(([w]) => w).join(' ');
    if (
      names.length === 7 &&
      !v.shortWeekdays.some((l) => l.names.map(([w]) => w).join(' ').startsWith(key)) // prettier-ignore
    )
      // And cut a little later than the locale data cuts them ("Tues", "Thurs").
      v.shortWeekdays.push({
        whole,
        names: [
          ...names,
          ...names.flatMap(([w, d]) =>
            long[d]?.startsWith(w)
              ? [1, 2]
                  .map((n): [string, number] => [long[d].slice(0, w.length + n), d])
                  .filter(([x]) => x.length > w.length && x.length < long[d].length)
              : [],
          ),
        ],
      });
  }
  // Months, alone and as written beside a day (a language may change the word there).
  for (const options of [
    { month: 'long', timeZone: 'UTC' },
    { month: 'long', day: 'numeric', timeZone: 'UTC' },
  ] as const) {
    const f = tryOr(() => new Intl.DateTimeFormat(locale, options), null);
    if (!f) continue;
    for (let m = 0; m < 12; m++) {
      const parts = tryOr(() => f.formatToParts(new Date(Date.UTC(2026, m, 15))), []);
      const at = parts.findIndex((p) => p.type === 'month');
      let name = tidy(parts[at]?.value ?? '');
      // A month written as a number with a mark after it ("3月") is its name; a bare number is not.
      if (/^\d+$/.test(name))
        name += /^\p{L}+/u.exec(tidy(parts[at + 1]?.type === 'literal' ? parts[at + 1].value : ''))?.[0] ?? ''; // prettier-ignore
      if (name && !/^\d+$/.test(name) && !v.months.some(([x]) => x === name))
        v.months.push([name, m]);
    }
  }
  // Today, tomorrow, the day after: a reply in numbers ("in 2 days") is no word for a day.
  const words = localeWords(locale);
  const nextWeek = tidy(words.nextWeek);
  if (nextWeek && !/\d/.test(nextWeek)) v.nextWeeks.push(nextWeek);
  words.days.forEach((said, n) => {
    const word = tidy(said);
    if (word && !/\d/.test(word)) add(v.relative, word, n);
  });
  // The parts of the day, each with the hours it is used for.
  const halves = tryOr(
    () => new Intl.DateTimeFormat(locale, { hour: 'numeric', hour12: true, timeZone: 'UTC' }),
    null,
  );
  for (let h = 0; h < 24; h++) {
    const at = new Date(Date.UTC(2026, 0, 4, h));
    const half = tidy(
      tryOr(() => halves?.formatToParts(at) ?? [], []).find((p) => p.type === 'dayPeriod')?.value ??
        '',
    ).replace(/[.\s]/g, '');
    if (half && !/\d/.test(half)) add(v.halves, half, h < 12 ? 'am' : 'pm');
    const said = tidy(words.periods[h] ?? '');
    // Where the platform has no words for the parts of the day it writes the half's mark again.
    if (!said || /\d/.test(said) || said.replace(/[.\s]/g, '') === half) continue;
    // The words as written after an hour ("in the evening", "du soir") and their last word
    // ("evening", "soir"), which is how they are said beside a day.
    const last = said.split(/[\s']/).pop() ?? '';
    for (const w of new Set([said, last.length >= 4 || UNSPACED.test(last) ? last : said])) {
      const have = v.periods.find(([x]) => x === w);
      if (have) have[1].add(h);
      else v.periods.push([w, new Set([h])]);
    }
  }
  // What follows a bare hour ("15 Uhr", "15 h", "15時").
  const hour = tryOr(
    () => new Intl.DateTimeFormat(locale, { hour: 'numeric', hour12: false, timeZone: 'UTC' }),
    null,
  );
  const mark = tidy(
    tryOr(() => hour?.formatToParts(new Date(Date.UTC(2026, 0, 4, 15))) ?? [], [])
      .filter((p) => p.type === 'literal')
      .map((p) => p.value)
      .join(''),
  );
  if (mark && !/\d/.test(mark) && !v.hourMarks.includes(mark)) v.hourMarks.push(mark);
  // A stretch gone by with no day's name, as the platform says it: yesterday and the day
  // before, last week, month and year, and the ones under way. A reply in numbers is no word.
  for (const unit of ['day', 'week', 'month', 'year'] as const)
    words.past[unit].forEach((said, i) => {
      // For a day, yesterday comes first; for the others, the one under way.
      const back = unit === 'day' ? i + 1 : i;
      const gone = tidy(said);
      if (!gone || /\d/.test(gone) || gone.length > 40) return;
      const have = v.past.find((p) => p.words === gone);
      if (have && have.unit === unit && have.back === back) have.locales.push(locale);
      else if (!have) v.past.push({ words: gone, unit, back, locales: [locale] });
    });
  // The units of a length of time, for one and for several.
  const hourWords: string[] = [];
  for (const [unit, into] of [
    ['hour', v.hours],
    ['minute', v.minutes],
    ['day', v.days],
    ['week', v.weeks],
  ] as const) {
    for (const said of words.units[unit]) {
      const word = tidy(said);
      if (word && !/\d/.test(word) && !into.includes(word)) into.push(word);
      if (unit === 'hour' && word && !/\d/.test(word) && !hourWords.includes(word))
        hourWords.push(word);
    }
  }
  // One word for one hour and for several, and no mark for the hour of the clock: the language
  // says the clock with that word ("16 uur").
  if (!mark && hourWords.length === 1 && !UNSPACED.test(hourWords[0]))
    if (!v.clockHours.includes(hourWords[0])) v.clockHours.push(hourWords[0]);
}

let kept: { key: string; v: Vocabulary } | null = null;

/** The phone's own language, beside the app's: a request may be in either. */
function phoneLocale(): string | null {
  return tryOr(() => Intl.DateTimeFormat().resolvedOptions().locale, null);
}

/**
 * The words for days and times in the app's languages and [extra] ones (the phone's own by
 * default), built once and kept. Longest first, so a word that holds another is found first.
 */
export function vocabulary(extra?: string[]): Vocabulary {
  const phone = extra ?? [phoneLocale() ?? ''];
  const locales = [...new Set([...LANGUAGES.map((l) => l.code as string), ...phone])].filter(
    Boolean,
  );
  const key = locales.join(',');
  if (kept?.key === key) return kept.v;
  const v: Vocabulary = {
    weekdays: [],
    shortWeekdays: [],
    months: [],
    relative: [],
    periods: [],
    either: [],
    halves: [],
    hourMarks: [],
    hours: [],
    minutes: [],
    days: [],
    weeks: [],
    nextWeeks: [],
    clockHours: [],
    past: [],
  };
  for (const l of locales) vocabularyOf(l, v);
  v.past.sort((a, b) => b.words.length - a.words.length);
  // A word that is a day in one language and a part of the day in another ("mañana") is read as
  // the day when it stands alone, and as the part of the day beside a day already named.
  const days = new Set([...v.relative.map(([w]) => w), ...v.weekdays.map(([w]) => w)]);
  v.either = v.periods.filter(([w]) => days.has(w));
  v.periods = v.periods.filter(([w]) => !days.has(w));
  const longest = <T>(l: [string, T][]) => l.sort((a, b) => b[0].length - a[0].length);
  longest(v.weekdays);
  longest(v.months);
  longest(v.relative);
  longest(v.periods);
  longest(v.halves);
  kept = { key, v };
  return v;
}

let leads: { key: string; words: Set<string> } | null = null;

/**
 * The words a language writes right before a clock time ("at 7:00", "um 7:00", "a las 7:00"), as
 * the platform's own long dates have them, in the app's languages and the phone's own.
 */
export function clockLeadWords(extra?: string[]): Set<string> {
  const locales = [
    ...new Set([...LANGUAGES.map((l) => l.code as string), ...(extra ?? [phoneLocale() ?? ''])]),
  ].filter(Boolean);
  const key = locales.join(',');
  if (leads?.key === key) return leads.words;
  const words = new Set<string>();
  for (const l of locales) {
    const parts = tryOr(
      () =>
        new Intl.DateTimeFormat(l, { dateStyle: 'long', timeStyle: 'short' }).formatToParts(
          new Date(2026, 0, 4, 7),
        ),
      [],
    );
    const hour = parts.findIndex((p) => p.type === 'hour');
    const before = hour > 0 && parts[hour - 1].type === 'literal' ? parts[hour - 1].value : '';
    for (const w of plainText(before).match(/\p{L}+/gu) ?? []) words.add(w);
  }
  leads = { key, words };
  return words;
}

const LETTER = /[\p{L}\p{M}]/u;
const WORD_CHAR = /[\p{L}\p{M}\p{N}]/u;

/** A vowel of the scripts whose names of days and lengths of time change their ending. */
const VOWEL = /[aeiouyаеєиіоуыэюяьαειοηυω]/u;

/**
 * Where [word] stands in [text] (both plain) as a word of its own: between characters that are
 * no letters or digits, or anywhere for a script written without spaces. With [bend], a name may
 * carry one more letter or change its last vowel (a plural, a case: "Mondays", "środę").
 */
function found(text: string, word: string, bend = false): [number, number][] {
  const out: [number, number][] = [];
  const free = UNSPACED.test(word);
  const stem = bend && !free && word.length >= 5 ? word.slice(0, -1) : word;
  for (let i = text.indexOf(stem); i >= 0; i = text.indexOf(stem, i + 1)) {
    const before = i > 0 ? text[i - 1] : ' ';
    if (free) {
      // "1月" inside "11月" is the longer month's.
      if (/\d/.test(word[0]) && /\d/.test(before)) continue;
      out.push([i, i + word.length]);
      continue;
    }
    if (WORD_CHAR.test(before)) continue;
    let j = i + stem.length;
    if (stem !== word) {
      // The last letter as written, or another in its place where it is a vowel ("środa",
      // "środę"). A consonant stays in every case of a name: Polish "o piątej" and "o czwartej"
      // (at five, at four) were read as Friday and Thursday, "piątek" and "czwartek".
      const last = word[word.length - 1];
      if (j < text.length && (text[j] === last || (VOWEL.test(last) && LETTER.test(text[j]))))
        j += 1;
      else continue;
    }
    // One more letter after the name.
    if (bend && j < text.length && LETTER.test(text[j]) && !LETTER.test(text[j + 1] ?? ' ')) j += 1;
    if (j < text.length && WORD_CHAR.test(text[j])) continue;
    out.push([i, j]);
  }
  return out;
}

/**
 * Weekdays [text] names in a form the locale data has only a part of: [joined], the whole name
 * with more letters after it ("Samstagabend", "zondagavond"); [short], the name without the part
 * all its language's weekdays share ("segunda" of "segunda-feira", "月曜" of "月曜日"). A short
 * form can be another word ("segunda" is also "second"), so neither stands without a second reading.
 */
export function partWeekdays(text: string): { joined: number[]; short: number[] } {
  const t = plainText(text);
  const joined = new Set<number>();
  const short = new Set<number>();
  for (const [name, d] of vocabulary().weekdays) {
    if (UNSPACED.test(name)) {
      const stem = name.slice(0, -1);
      if (stem.length >= 2 && t.includes(stem) && !t.includes(name)) short.add(d);
      continue;
    }
    if (
      name.length >= 6 &&
      new RegExp(`(?<![\\p{L}\\p{N}])${escaped(name)}\\p{L}{3,}`, 'u').test(t)
    )
      joined.add(d);
    const head = /^(\p{L}{5,})-\p{L}+$/u.exec(name)?.[1];
    if (head && found(t, head).concat(found(t, `${head}s`)).length) short.add(d);
  }
  return { joined: [...joined], short: [...short] };
}

/** Whether [text] names a month, in any language the platform's locale data knows. */
export const namesMonth = (text: string): boolean => {
  const t = plainText(text);
  return vocabulary().months.some(([w]) => found(t, w).length > 0);
};

export type Clock = { h: number; m: number; half: Half | null };

export type Mark = { a: number; b: number } &
  /** [name]: the whole name of a day written short, as that language's locale data has it. */
  (
    | { kind: 'weekday'; weekday: number; name?: string }
    /** [hours]: the word is also one for a part of the day in one of the languages ("mañana"). */
    | { kind: 'relative'; days: number; hours?: Set<number> }
    | { kind: 'date'; month: number; date: number; year?: number }
    | { kind: 'clock'; clock: Clock }
    | { kind: 'period'; hours: Set<number> }
  );

const escaped = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** A language's short weekday names are read from this many different ones in one text. */
export const SHORT_WEEKDAYS_TOGETHER = 3;

/**
 * Where a language's short weekday names stand in [t] (plain) as a list writes them: a word of
 * its own (a dot may follow), at the start of the text or after punctuation, or with a number, a
 * colon, a comma or a dash right after it ("Mon 9am: shift, Tue the vet", "Di. 10 Uhr"). Short
 * names are everyday words in other languages ("so", "do", "mar", "sun"), so one alone is never
 * a day: only SHORT_WEEKDAYS_TOGETHER or more different names of one language, each in that
 * shape, are read. A week's plans written with short names were not seen as a list, and none of
 * their days could be read (blind round 14 Dec, f-013).
 */
function shortWeekdays(t: string, { names }: ShortWeekdays): [number, number, number][] {
  const out: [number, number, number][] = [];
  for (const [name, weekday] of names)
    for (let i = t.indexOf(name); i >= 0; i = t.indexOf(name, i + 1)) {
      if (i > 0 && WORD_CHAR.test(t[i - 1])) continue;
      let j = i + name.length;
      if (t[j] === '.') j += 1;
      else if (j < t.length && WORD_CHAR.test(t[j])) continue;
      const before = t.slice(0, i).trimEnd().slice(-1);
      const after = t.slice(j).trimStart()[0] ?? '';
      const opens = !before || /[.,;:!?()\u2022\u2013\u2014-]/.test(before);
      const leads = /[\d:,\u2013\u2014-]/.test(after) || t[j - 1] === '.';
      if (opens || leads) out.push([i, j, weekday]);
    }
  return new Set(out.map(([, , d]) => d)).size >= SHORT_WEEKDAYS_TOGETHER ? out : [];
}

/**
 * Every day and time written in [text], in the order written, none overlapping another: the
 * longer wording wins a place two would take.
 */
export function marksIn(text: string, extra?: string[]): Mark[] {
  const v = vocabulary(extra);
  const t = plainText(text);
  const marks: Mark[] = [];
  const free = (a: number, b: number) => !marks.some((m) => a < m.b && m.a < b);
  const put = (m: Mark) => {
    if (free(m.a, m.b)) marks.push(m);
  };
  const halfMarks = v.halves.map(([w]) => escaped(w).replace(/([a-z])(?=[a-z])/g, '$1\\.? ?'));
  const halfOf = (said: string | undefined): Half | null => {
    const s = (said ?? '').replace(/[.\s]/g, '');
    return v.halves.find(([w]) => w === s)?.[1] ?? null;
  };
  const HALF = halfMarks.length ? `(${halfMarks.join('|')})\\.?` : '(\\b\\B)';
  const clock = (a: number, b: number, h: number, m: number, half: Half | null) => {
    if (h > 24 || m > 59) return;
    put({ a, b, kind: 'clock', clock: { h: h === 24 ? 0 : h, m, half } });
  };
  // A date in digits: 2026-03-05, 5.3. or 5.3.2026, 5/3.
  for (const m of t.matchAll(/(?<![\d.])(\d{4})-(\d{1,2})-(\d{1,2})(?!\d)/g))
    put({ a: m.index, b: m.index + m[0].length, kind: 'date', year: +m[1], month: +m[2] - 1, date: +m[3] }); // prettier-ignore
  for (const m of t.matchAll(/(?<![\d.:])(\d{1,2})\.\s?(\d{1,2})\.(?:\s?(\d{4}))?(?!\d)/g))
    if (+m[1] >= 1 && +m[1] <= 31 && +m[2] >= 1 && +m[2] <= 12)
      put({ a: m.index, b: m.index + m[0].length, kind: 'date', date: +m[1], month: +m[2] - 1, ...(m[3] ? { year: +m[3] } : {}) }); // prettier-ignore
  for (const m of t.matchAll(/(?<![\d/.:])(\d{1,2})\/(\d{1,2})(?:\/(\d{4}))?(?![\d/])/g)) {
    // Day first, unless only the other order is a date.
    const [x, y] = [+m[1], +m[2]];
    const [date, month] = y > 12 && x <= 12 ? [y, x] : [x, y];
    if (date >= 1 && date <= 31 && month >= 1 && month <= 12)
      put({ a: m.index, b: m.index + m[0].length, kind: 'date', date, month: month - 1, ...(m[3] ? { year: +m[3] } : {}) }); // prettier-ignore
  }
  // A clock in digits, with the half of the day written on either side of it.
  const before = new RegExp(`${HALF}\\s?(\\d{1,2})(?:\\s?[:.h時]\\s?(\\d{2}))?(?!\\d)`, 'g');
  for (const m of t.matchAll(before)) {
    if (m.index > 0 && !UNSPACED.test(m[1]) && WORD_CHAR.test(t[m.index - 1])) continue;
    clock(m.index, m.index + m[0].length, +m[2], m[3] ? +m[3] : 0, halfOf(m[1]));
  }
  const after = new RegExp(
    `(?<![\\d.:,/])(\\d{1,2})(?:\\s?[:.h]\\s?(\\d{2}))?\\s?${HALF}(?![\\p{L}\\p{N}])`,
    'gu',
  );
  for (const m of t.matchAll(after))
    clock(m.index, m.index + m[0].length, +m[1], m[2] ? +m[2] : 0, halfOf(m[3]));
  for (const m of t.matchAll(/(?<![\d.:,/])(\d{1,2})\s?[:h]\s?(\d{2})(?![\d:])/g))
    clock(m.index, m.index + m[0].length, +m[1], +m[2], null);
  // An hour with its language's mark after it ("15 Uhr", "15h", "15時30分").
  const hourMarks = v.hourMarks.map(escaped);
  if (hourMarks.length) {
    const marked = new RegExp(
      `(?<![\\d.:,/])(\\d{1,2})\\s?(?:${hourMarks.join('|')})(?:\\s?(\\d{2}))?(?![\\p{L}\\d])`,
      'gu',
    );
    for (const m of t.matchAll(marked))
      clock(m.index, m.index + m[0].length, +m[1], m[2] ? +m[2] : 0, null);
    const unspaced = v.hourMarks.filter((w) => UNSPACED.test(w)).map(escaped);
    if (unspaced.length)
      for (const m of t.matchAll(
        new RegExp(`(?<![\\d.:,/])(\\d{1,2})(?:${unspaced.join('|')})(?:(\\d{1,2})\\p{L})?`, 'gu'),
      )) {
        // The mark as the start of the word for hours is a length of time ("3時間"), no clock.
        const at = m.index + m[1].length;
        if (v.hours.some((w) => UNSPACED.test(w) && t.startsWith(w, at) && !unspaced.includes(escaped(w)))) continue; // prettier-ignore
        clock(m.index, m.index + m[0].length, +m[1], m[2] ? +m[2] : 0, null);
      }
  }
  // A day of a month: the month's name with a number of 1 to 31 on one side of it, at most one
  // short word between ("5 de mayo", "3rd of March").
  for (const [name, month] of v.months)
    for (const [a, b] of found(t, name, true)) {
      if (!free(a, b)) continue;
      if (UNSPACED.test(name)) {
        const day = /^\s?(\d{1,2})/.exec(t.slice(b));
        if (day && +day[1] >= 1 && +day[1] <= 31)
          put({ a, b: b + day[0].length + (LETTER.test(t[b + day[0].length] ?? '') ? 1 : 0), kind: 'date', month, date: +day[1] }); // prettier-ignore
        continue;
      }
      const lead =
        /(?<![\d.:,/])(\d{1,2})(?:\.|[a-z\u00aa\u00ba]{1,2})?\s(?:[\p{L}]{1,3}\s)?$/u.exec(
          t.slice(Math.max(0, a - 12), a),
        );
      const trail = /^\s(\d{1,2})(?:[a-z]{2})?(?![\d:.h])/.exec(t.slice(b, b + 8));
      const day = lead ? +lead[1] : trail ? +trail[1] : 0;
      if (day < 1 || day > 31) continue;
      const year = /^,?\s(\d{4})(?!\d)/.exec(t.slice(trail ? b + trail[0].length : b));
      put({
        a: lead ? a - lead[0].length : a,
        b: (trail && !lead ? b + trail[0].length : b) + (year ? year[0].length : 0),
        kind: 'date',
        month,
        date: day,
        ...(year ? { year: +year[1] } : {}),
      });
    }
  for (const [name, weekday] of v.weekdays)
    for (const [a, b] of found(t, name, true)) put({ a, b, kind: 'weekday', weekday });
  for (const short of v.shortWeekdays)
    for (const [a, b, weekday] of shortWeekdays(t, short))
      put({ a, b, kind: 'weekday', weekday, name: short.whole[weekday] });
  for (const [word, days] of v.relative)
    for (const [a, b] of found(t, word)) {
      const hours = v.either.find(([w]) => w === word)?.[1];
      put({ a, b, kind: 'relative', days, ...(hours ? { hours } : {}) });
    }
  for (const [word, hours] of v.periods)
    for (const [a, b] of found(t, word)) {
      if (!free(a, b)) continue;
      put({ a, b, kind: 'period', hours });
      // A number right before the words for a part of the day, one short word between at most,
      // is its hour ("9 uur 's ochtends", "8 de la tarde", "6 in the evening").
      const lead = /(?<![\d.:,/])(\d{1,2})(?:\s?[:.]\s?(\d{2}))?\s(?:\p{L}{1,4}\.?\s)?$/u.exec(
        t.slice(Math.max(0, a - 14), a),
      );
      if (lead) clock(a - lead[0].length, a - 1, +lead[1], lead[2] ? +lead[2] : 0, null);
    }
  // A number with a word for hours that the language also says the clock with ("16 uur"): beside
  // a day it is that day's hour ("vrijdag om 16 uur", "om 9 uur morgen"), since a length of time
  // does not go with a day. With no day beside it the words alone do not say which it is.
  for (const n of hourNumbers(t, v)) {
    const beside = marks.some((m) => {
      if (m.kind !== 'weekday' && m.kind !== 'relative' && m.kind !== 'date') return false;
      const gap = m.b <= n.a ? t.slice(m.b, n.a) : n.b <= m.a ? t.slice(n.b, m.a) : null;
      return gap !== null && gap.length <= JOIN_CHARS && !/[.:;!?,\n]/.test(gap);
    });
    if (beside) clock(n.a, n.b, n.h, 0, null);
  }
  return marks.sort((x, y) => x.a - y.a);
}

/** Where a number of 0 to 24 stands right before a word of [v].clockHours, in plain text. */
function hourNumbers(t: string, v: Vocabulary): { a: number; b: number; h: number }[] {
  const out: { a: number; b: number; h: number }[] = [];
  for (const w of v.clockHours)
    for (const m of t.matchAll(
      new RegExp(`(?<![\\d.:,/])(\\d{1,2})\\s?${escaped(w)}(?![\\p{L}\\p{N}])`, 'gu'),
    ))
      if (+m[1] <= 24) out.push({ a: m.index, b: m.index + m[0].length, h: +m[1] });
  return out;
}

/**
 * The hour [text] may name with a word that is also a length of time ("om 16 uur": at 16:00;
 * "over 2 uur": in two hours), when it has exactly one such number and no day beside it: what
 * the words mean is the model's to say. Null when the text has none, or more than one.
 */
export function hourOrLength(text: string, extra?: string[]): number | null {
  const t = plainText(text);
  const marks = marksIn(text, extra);
  const ns = hourNumbers(t, vocabulary(extra)).filter(
    (n) => !marks.some((m) => n.a < m.b && m.a < n.b),
  );
  return ns.length === 1 ? ns[0].h : null;
}

/**
 * The start of the day a day mark names, counted from [ref]. NaN for a date that does not exist
 * (30 February), which is never rolled over to March.
 */
export function dayOfMark(
  m: Extract<Mark, { kind: 'weekday' | 'relative' | 'date' }>,
  ref: Date,
): number {
  const y = ref.getFullYear();
  const mo = ref.getMonth();
  const d = ref.getDate();
  if (m.kind === 'relative') return new Date(y, mo, d + m.days).getTime();
  // The next such weekday, never today: "Friday" said on a Friday is next week's.
  if (m.kind === 'weekday')
    return new Date(y, mo, d + ((m.weekday - ref.getDay() + 7) % 7 || 7)).getTime();
  const on = (year: number) => {
    const at = new Date(year, m.month, m.date);
    return at.getMonth() === m.month ? at.getTime() : NaN;
  };
  if (m.year != null) return on(m.year);
  // A date with no year: this year's, or next year's once it has passed.
  return new Date(y, m.month, m.date).getTime() >= new Date(y, mo, d).getTime() ? on(y) : on(y + 1);
}

/** The half of the day a clock is in when it says so itself: its mark, or a 24-hour hour. */
export function ownHalf(c: Clock): Half | null {
  if (c.half) return c.half;
  if (c.h === 0 || c.h > 12) return c.h === 0 ? 'am' : 'pm';
  return null;
}

/** The hour of the day (0 to 23) of [c] in [half]. */
export const hourIn = (c: Clock, half: Half): number =>
  c.h > 12 || c.h === 0 ? c.h : half === 'pm' ? (c.h % 12) + 12 : c.h % 12;

/**
 * The half of the day the words for a part of the day beside a clock put it in: the reading of
 * the hour that falls in the hours that part covers ("11 at night" is 23:00, "2 at night" 02:00).
 * Null when both readings do, or neither.
 */
export function halfFromPeriod(c: Clock, hours: Set<number>): Half | null {
  const [am, pm] = [hours.has(hourIn(c, 'am')), hours.has(hourIn(c, 'pm'))];
  return am === pm ? null : am ? 'am' : 'pm';
}

/** One moment a text names: a day, a clock time, or both, as its marks say them. */
export type Moment = {
  /** The start of the day, or null when only a clock time is written. */
  day: number | null;
  clock: Clock | null;
  /** The half of the day, when the clock or the words beside it say it. */
  half: Half | null;
  a: number;
  b: number;
};

/** The longest stretch between two marks that are one moment ("Friday, at 3pm"; "明日の朝9時"). */
const JOIN_CHARS = 10;

/**
 * The moments [text] names, in the order written: a day with the clock time written beside it
 * (within a few characters, no full stop, colon or semicolon between) is one moment; a second
 * day, or a second clock time, starts another.
 */
export function momentsIn(text: string, ref: Date, extra?: string[]): Moment[] {
  const t = plainText(text);
  const out: Moment[] = [];
  let hours: Set<number> | null = null;
  const settle = (m: Moment) => {
    if (m.clock && !m.half) m.half = ownHalf(m.clock) ?? (hours ? halfFromPeriod(m.clock, hours) : null); // prettier-ignore
  };
  let cur: Moment | undefined;
  for (const found of marksIn(text, extra)) {
    const last: Moment | undefined = cur;
    const gap = last ? t.slice(last.b, found.a) : '';
    const near = !!last && gap.length <= JOIN_CHARS && !/[.:;!?。：；\n]/.test(gap);
    // A word that may be a day or a part of the day, beside a day already named, is the part.
    const mark: Mark =
      found.kind === 'relative' && found.hours && near && last?.day != null
        ? { a: found.a, b: found.b, kind: 'period', hours: found.hours }
        : found;
    const isDay = mark.kind === 'weekday' || mark.kind === 'relative' || mark.kind === 'date';
    // A day after a comma starts the next thing ("… at 8, Wednesday …"); a time after one is
    // still its day's ("Friday, 3pm").
    const fits =
      near &&
      !!last &&
      (mark.kind === 'period' ||
        (isDay ? last.day === null && !/[,،、，]/.test(gap) : last.clock === null));
    let now: Moment;
    if (fits && last) now = last;
    else {
      if (last) settle(last);
      now = { day: null, clock: null, half: null, a: mark.a, b: mark.b };
      hours = null;
      out.push(now);
    }
    now.b = mark.b;
    if (mark.kind === 'period') hours = mark.hours;
    else if (mark.kind === 'clock') now.clock = mark.clock;
    else now.day = dayOfMark(mark, ref);
    cur = now;
  }
  if (cur) settle(cur);
  // Words for a part of the day alone are no moment.
  return out.filter((m) => (m.day !== null || m.clock !== null) && !Number.isNaN(m.day));
}

/** How many different moments [text] names: each day, clock time, or day with its time, once. */
export function momentCount(text: string, ref: Date, extra?: string[]): number {
  return new Set(
    momentsIn(text, ref, extra).map(
      (m) => `${m.day ?? ''}|${m.clock ? `${m.clock.h}:${m.clock.m}:${m.half ?? ''}` : ''}`,
    ),
  ).size;
}

/**
 * Whether [text] has words or digits that may say a time or a length of time: a digit, or one of
 * the words above (a day, a part of the day, hours, minutes). A cheap look before a question is
 * put to the model; it says nothing of what the words mean.
 */
export function mayNameTime(text: string, extra?: string[]): boolean {
  const t = plainText(text);
  if (/\d/.test(t)) return true;
  const v = vocabulary(extra);
  if (marksIn(text, extra).length) return true;
  return [...v.hours, ...v.minutes].some((w) => found(t, w, true).length > 0);
}

/** Whether [text] has a word for hours or minutes, with or without a number beside it. */
export function namesHours(text: string, extra?: string[]): boolean {
  const v = vocabulary(extra);
  return [...v.hours, ...v.minutes].some((w) => found(plainText(text), w, true).length > 0);
}

/**
 * Whether [text] has a word for a length of time (minutes, hours, days, weeks) as the platform
 * writes it after a number, with or without a number before it ("die letzten zehn Minuten",
 * "la última hora", "30分").
 */
export function namesLengthOfTime(text: string, extra?: string[]): boolean {
  const t = plainText(text);
  const v = vocabulary(extra);
  return [...v.minutes, ...v.hours, ...v.days, ...v.weeks].some(
    (w) => found(t, w, true).length > 0,
  );
}

/**
 * The one moment a short piece of text is the when of ("Thursday at 9", "jeudi 18h", "木曜日の朝9時"):
 * its day, and its clock time when it has one in digits. A number of 0 to 24 standing alone beside
 * the day is the hour ("Thursday at 9", "jueves a las 9"): in such a piece there is nothing else
 * for it to be. Null when the text names no day and no clock, two different days, or two times.
 */
export function momentOf(
  text: string,
  ref: Date,
  extra?: string[],
): Omit<Moment, 'a' | 'b'> | null {
  const t = plainText(text);
  const marks = marksIn(text, extra);
  const days = [
    ...new Set(
      marks.flatMap((m) =>
        m.kind === 'weekday' || m.kind === 'date' || (m.kind === 'relative' && !m.hours)
          ? [dayOfMark(m, ref)]
          : [],
      ),
    ),
  ];
  // A word that may be a day or a part of the day is the day only when no other day is named.
  const named = days.length > 0;
  if (!named)
    for (const m of marks) if (m.kind === 'relative' && m.hours) days.push(dayOfMark(m, ref));
  if (new Set(days).size > 1 || days.some(Number.isNaN)) return null;
  const clocks = marks.flatMap((m) => (m.kind === 'clock' ? [m.clock] : []));
  if (clocks.length > 1) return null;
  let clock: Clock | null = clocks[0] ?? null;
  if (!clock) {
    const bare = [...t.matchAll(/(?<![\d.:,/-])\d{1,2}(?![\d.:,/-]\d|\d)/g)].filter(
      (n) => !marks.some((m) => n.index >= m.a && n.index < m.b) && +n[0] <= 24,
    );
    if (bare.length === 1) clock = { h: +bare[0][0] === 24 ? 0 : +bare[0][0], m: 0, half: null };
    else if (bare.length > 1) return null;
  }
  if (!days.length && !clock) return null;
  const hours = new Set<number>();
  for (const m of marks) {
    if (m.kind === 'period') m.hours.forEach((h) => hours.add(h));
    // Beside a day already named, the part of the day.
    if (m.kind === 'relative' && m.hours && named) m.hours.forEach((h) => hours.add(h));
  }
  const half = clock
    ? (ownHalf(clock) ?? (hours.size ? halfFromPeriod(clock, hours) : null))
    : null;
  return { day: days[0] ?? null, clock, half };
}

/** Whether [text] has a language's word for days ("todos os dias", "jeden Tag", "毎日"). */
export function namesDays(text: string): boolean {
  const t = plainText(text);
  return vocabulary().days.some((w) =>
    // In writing without spaces the unit is also a date's ("3日") and part of a weekday's name.
    UNSPACED.test(w)
      ? new RegExp(`(?<![\\p{N}曜明今])${w}`, 'u').test(t)
      : found(t, w, true).length > 0,
  );
}

/** Whether [text] says an hour of the clock with a language's own mark for it ("Uhr", "時"). */
export function namesHour(text: string): boolean {
  const t = plainText(text);
  const v = vocabulary();
  return [...v.hourMarks, ...v.clockHours].some(
    (w) => (w.length > 1 || UNSPACED.test(w)) && found(t, w, true).length > 0,
  );
}
/** The word for today (0) or yesterday (1) in [locale], or null. */
export const dayWordIn = (locale: string, back: 0 | 1): string | null =>
  (back ? localeWords(locale).past.day[0] : localeWords(locale).days[0]) || null;

/** Whether [text] has a language's word for weeks, by the locale data's name of the unit. */
export function namesWeeks(text: string): boolean {
  const t = plainText(text);
  const v = vocabulary();
  return [...v.weeks, ...v.nextWeeks].some((w) => found(t, w, true).length > 0);
}

/**
 * A length of time written as one number with its unit ("20 minutes", "2 Stunden", "3 jours",
 * "30分"), in minutes: the number in digits right before the unit's word, as the platform writes
 * it for that language (one more or one changed last letter allowed, for a case). Null when the
 * text has no such number, or more than one. It does not say from when the length runs: only a
 * text that is nothing but a when (a tool's argument) may be read as "from now".
 */
export function spanIn(
  text: string,
  extra?: string[],
): { minutes: number; a: number; b: number } | null {
  const t = plainText(text);
  const v = vocabulary(extra);
  const spans: { minutes: number; a: number; b: number }[] = [];
  for (const [words, each] of [
    [v.minutes, 1],
    [v.hours, 60],
    [v.days, 1440],
    [v.weeks, 10080],
  ] as const)
    for (const w of words) {
      // A day's unit in writing without spaces is also how a day of the month is written ("3日").
      if (each === 1440 && UNSPACED.test(w)) continue;
      for (const [a, b] of found(t, w, true)) {
        const n = /(?<![\d.:,/])(\d{1,3})\s?$/.exec(t.slice(Math.max(0, a - 5), a));
        if (!n || +n[1] < 1) continue;
        const at = a - n[0].length;
        if (!spans.some((s) => at < s.b && s.a < b))
          spans.push({ minutes: +n[1] * each, a: at, b });
      }
    }
  return spans.length === 1 ? spans[0] : null;
}

/** A stretch gone by that [text] names with no day's name, where it stands in the plain text. */
export type PastSpan = { a: number; b: number; unit: PastUnit; back: number; locales: string[] };

/**
 * The words for a stretch gone by, or the one under way, that [text] holds ("gestern", "la
 * semaine dernière", "先月"), longest first where two would take one place. A word of five
 * letters or more may change or add a last letter ("letzten Woche"). Each comes with the
 * languages that say it so: a caller that knows the text's language keeps only its own.
 */
export function pastSpansIn(text: string, extra?: string[]): PastSpan[] {
  const t = plainText(text);
  const out: PastSpan[] = [];
  for (const p of vocabulary(extra).past) {
    const free = UNSPACED.test(p.words);
    const re = free
      ? new RegExp(escaped(p.words), 'gu')
      : new RegExp(
          `(?<![\\p{L}\\p{M}\\p{N}])${p.words
            .split(' ')
            .map((w) =>
              w.length >= 5 && LETTER.test(w[w.length - 1])
                ? `${escaped(w.slice(0, -1))}\\p{L}\\p{L}?`
                : escaped(w),
            )
            .join(' ')}(?![\\p{L}\\p{M}\\p{N}])`,
          'gu',
        );
    for (const m of t.matchAll(re)) {
      const [a, b] = [m.index, m.index + m[0].length];
      if (!out.some((o) => a < o.b && o.a < b))
        out.push({ a, b, unit: p.unit, back: p.back, locales: p.locales });
    }
  }
  return out.sort((x, y) => x.a - y.a);
}

/**
 * The start and end of [span] counted back from [now]: a day, a week from its Monday, a month,
 * a year. One under way that began today (this week, asked on a Monday) is the one before up to
 * now, as the English reader has it (time-range.ts).
 */
export function pastSpanRange(
  span: Pick<PastSpan, 'unit' | 'back'>,
  now: Date,
): { from: number; to: number } {
  const [y, mo, d] = [now.getFullYear(), now.getMonth(), now.getDate()];
  const at = (yy: number, mm: number, dd: number) => new Date(yy, mm, dd).getTime();
  const tomorrow = at(y, mo, d + 1);
  if (span.unit === 'day') return { from: at(y, mo, d - span.back), to: at(y, mo, d - span.back + 1) }; // prettier-ignore
  if (span.unit === 'week') {
    const sinceMonday = (now.getDay() + 6) % 7;
    const back = span.back === 0 && sinceMonday === 0 ? 1 : span.back;
    const from = at(y, mo, d - sinceMonday - 7 * back);
    return { from, to: span.back === 0 ? tomorrow : at(y, mo, d - sinceMonday - 7 * (back - 1)) };
  }
  if (span.unit === 'month') {
    const back = span.back === 0 && d === 1 ? 1 : span.back;
    return { from: at(y, mo - back, 1), to: span.back === 0 ? tomorrow : at(y, mo - back + 1, 1) };
  }
  return { from: at(y - span.back, 0, 1), to: span.back === 0 ? tomorrow : at(y - span.back + 1, 0, 1) }; // prettier-ignore
}

/**
 * The past days [text] names, each with its own words and the start of that day counted back
 * from [now]: a weekday is the last one before today, a date with no year the last such date,
 * today is today. For a question about the past, where "Saturday" is the one gone by. Tomorrow
 * and the day after are not past days: nothing has been kept of them yet.
 */
export function pastDaysNamed(
  text: string,
  now: Date,
  extra?: string[],
): { words: string; day: number }[] {
  const t = plainText(text);
  const y = now.getFullYear();
  const mo = now.getMonth();
  const d = now.getDate();
  const today = new Date(y, mo, d).getTime();
  const out: { words: string; day: number }[] = [];
  for (const m of marksIn(text, extra)) {
    let day: number | null = null;
    if (m.kind === 'weekday')
      day = new Date(y, mo, d - ((now.getDay() - m.weekday + 7) % 7 || 7)).getTime();
    else if (m.kind === 'relative' && m.days <= 0 && !m.hours)
      day = new Date(y, mo, d + m.days).getTime();
    else if (m.kind === 'date') {
      const here = new Date(m.year ?? y, m.month, m.date).getTime();
      day = m.year != null || here <= today ? here : new Date(y - 1, m.month, m.date).getTime();
    }
    // The words as written, where the plain text keeps their places.
    if (day !== null && day <= today)
      out.push({ words: (t.length === text.length ? text : t).slice(m.a, m.b), day });
  }
  return out;
}

/** The days a forecast reaches: a later day named is no question for one. */
const FORECAST_DAYS = 9;

/**
 * Whether [text] names a time from today on that a forecast could be for, in any language: a day
 * from today to FORECAST_DAYS ahead, or a part of the day.
 */
export function namesDayAhead(text: string, ref: Date): boolean {
  const today = new Date(ref).setHours(0, 0, 0, 0);
  const ahead = (day: number) => Math.round((day - today) / 86_400_000);
  return (
    momentsIn(text, ref).some(
      (m) => m.day !== null && ahead(m.day) >= 0 && ahead(m.day) <= FORECAST_DAYS,
    ) || marksIn(text).some((m) => m.kind === 'period')
  );
}

/** Whether [words] are a day or a part of the day and nothing else, in any language ("zondag"). */
export const onlyTime = (words: string): boolean => {
  let rest = plainText(words);
  for (const m of marksIn(words).sort((x, y) => y.a - x.a))
    rest = rest.slice(0, m.a) + rest.slice(m.b);
  return !!words.trim() && !/[\p{L}\p{N}]/u.test(rest);
};
