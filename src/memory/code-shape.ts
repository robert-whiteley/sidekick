/**
 * A one-time code by its shape, in any language. The words for one ("code", "OTP",
 * "verification") were read in English only, so a sign-in code in a German or Japanese
 * notification was kept in memory (docs/ENGLISH-ONLY-AUDIT.md M4). No words are read here.
 *
 * A code is a group of 4 to 8 digits standing alone (or two groups of three: "123 456",
 * "123-456"). It is not one when its place in the text says it is something else:
 * - part of a longer number, a date, a clock time or a decimal (a digit, or a digit and one
 *   separator, on either side: a phone number, "22.12.2026", "14:30", "1,250.00");
 * - an amount: a currency sign or code beside it, a currency's name after it as the platform
 *   writes it, or a percent sign;
 * - a count with its unit or a date's part after it (the platform's words for hours, minutes,
 *   days, weeks, months and the hour, moment-words.ts, and for its units of measure), or letters
 *   of a spaced script joined on ("5000mAh", "A1234");
 * - a reference marked as one by a sign ("#48213", "№ 48213"), unless it follows a web
 *   domain, which is how a code bound to a site is written ("@example.com #123456");
 * - a year near this one, or a round number (1500, 10000).
 * Letters and digits mixed through each other ("KX7P2Q") are taken for a code too. Every group of
 * such a shape is left out of what is kept: which one is the code cannot be told without words
 * ("order 48213, your code is 739204"), and until 23 Dec 2026 a text with two of them, or with
 * four digits beside a price, was kept whole. The rest of the text stays, so an order number
 * hidden by mistake costs the number and nothing else.
 *
 * Pure; tested in __tests__/code-shape-test.ts, with the rate of numbers hidden by mistake.
 */
import { LANGUAGES } from '@/i18n/language-logic';

import { plainText, vocabulary } from './moment-words';
import { currencyCodes, measureWords } from './phone-words';

/** What stands in for a code left out of a text. */
export const CODE_MARK = '•••';

/** A text longer than this is no code message (a code comes in a line or two). */
export const CODE_TEXT_CHARS = 320;

/** Any script's decimal digits as 0 to 9, one for one (positions stay). */
export function plainDigits(text: string): string {
  return text.replace(/[^\x00-\x7f]/gu, (c) => {
    if (!/\p{Nd}/u.test(c)) return c;
    const cp = c.codePointAt(0)!;
    // A script's ten digits are in a row: the digit is how far this one is from the row's start.
    let v = 0;
    while (v < 9 && /\p{Nd}/u.test(String.fromCodePoint(cp - v - 1))) v += 1;
    return String(v);
  });
}

function tryOr<T>(f: () => T, or: T): T {
  try {
    return f();
  } catch {
    return or;
  }
}

let currencies: { codes: Set<string>; names: string[] } | null = null;

/** Currency codes and their names in the app's languages, from the platform (asked for once). */
function currencyWords(): { codes: Set<string>; names: string[] } {
  if (currencies) return currencies;
  const codes = new Set(currencyCodes());
  const names = new Set<string>();
  for (const l of LANGUAGES)
    for (const code of codes) {
      const f = tryOr(
        () =>
          new Intl.NumberFormat(l.code, { style: 'currency', currency: code, currencyDisplay: 'name' }), // prettier-ignore
        null,
      );
      for (const n of [1, 5]) {
        // The number taken out by hand: the iPhone's engine cannot say a number in parts.
        const name = plainText(tryOr(() => f?.format(n) ?? '', ''))
          .replace(/(?:\p{Nd}|[.,](?=\p{Nd}))+/gu, '')
          .trim();
        if (!name || /\d/.test(name)) continue;
        names.add(name);
        // "US dollars" is said "dollars".
        const last = name.split(' ').pop() ?? '';
        if (last.length >= 3) names.add(last);
      }
    }
  currencies = { codes, names: [...names].sort((a, b) => b.length - a.length) };
  return currencies;
}

let measures: string[] | null = null;

/** The platform's words for its units of measure in the app's languages (asked for once). */
function unitWords(): string[] {
  if (measures) return measures;
  const words = new Set<string>();
  // The long form only: a short one ("in", "to", "m") is also an everyday word.
  for (const l of LANGUAGES)
    for (const said of measureWords(l.code)) {
      const word = plainText(said).trim();
      if (word.length >= 3 && !/\d/.test(word)) words.add(word);
    }
  measures = [...words].sort((a, b) => b.length - a.length);
  return measures;
}

const UNSPACED = /[\u0e00-\u0e7f\u3040-\u30ff\u3400-\u9fff\uac00-\ud7af]/;
const LETTER = /[\p{L}\p{M}]/u;

/** Whether [rest] (plain text) starts with [word] as a word of its own. */
function startsWord(rest: string, word: string): boolean {
  if (!rest.startsWith(word)) return false;
  return UNSPACED.test(word) || !LETTER.test(rest[word.length] ?? ' ');
}

/** Whether what follows a number says it is an amount, a count with a unit, or part of a date. */
function unitAfter(after: string): boolean {
  if (/^\s?[\p{Sc}%‰]/u.test(after)) return true;
  // A unit's symbol that has a capital in it is no word of any language ("2048 MB", "48213 kWh").
  if (/^\s?(?:[kKMGT]i?B|[kMG]?Hz|[kMG]?Wh?|mAh|[kMG]bps)(?![\p{L}\p{N}])/u.test(after))
    return true;
  const code = /^\s?([A-Z]{3})(?![\p{L}\p{N}])/u.exec(after);
  const money = currencyWords();
  if (code && (money.codes.size ? money.codes.has(code[1]) : true)) return true;
  const rest = plainText(after).replace(/^ /, '');
  if (!rest) return false;
  const v = vocabulary();
  const units = [
    ...v.hours,
    ...v.minutes,
    ...v.days,
    ...v.weeks,
    ...v.hourMarks,
    ...v.months.map(([w]) => w),
    ...v.halves.map(([w]) => w),
  ];
  return (
    units.some((w) => startsWord(rest, w)) ||
    money.names.some((w) => startsWord(rest, w)) ||
    unitWords().some((w) => startsWord(rest, w))
  );
}

/** A year as messages name one: a little back, a little ahead. Any other four digits may be a code. */
const isYear = (n: number) => Math.abs(n - new Date().getFullYear() + 4) <= 10;

/**
 * The places of the groups in [text] that have the shape of a one-time code (see the header), in
 * the order written.
 */
export function codeGroups(text: string): { a: number; b: number }[] {
  const t = plainDigits(text);
  const v = vocabulary();
  const times = [...v.minutes, ...v.hours, ...v.days, ...v.hourMarks];
  const out: { a: number; b: number }[] = [];
  // Digits with one space or hyphen between them are one run, cut where a length of time or a
  // clock begins ("482913 10 min", "4821 14:30").
  for (const run of t.matchAll(/\d+(?:[ -]\d+)*/g)) {
    const parts: { a: number; b: number }[] = [];
    for (const m of run[0].matchAll(/\d+/g)) {
      const a = run.index + m.index;
      parts.push({ a, b: a + m[0].length });
    }
    while (parts.length > 1) {
      const last = parts[parts.length - 1];
      const rest = t.slice(last.b, last.b + 24);
      const plain = plainText(rest).replace(/^ /, '');
      if (!/^[:.,]\d/.test(rest) && !times.some((w) => startsWord(plain, w)) && !/^\s?[\p{Sc}%‰]/u.test(rest)) break; // prettier-ignore
      parts.pop();
    }
    const { a } = parts[0];
    const { b } = parts[parts.length - 1];
    const said = t.slice(a, b);
    const digits = said.replace(/\D/g, '');
    if (digits.length < 4 || digits.length > 8) continue;
    // A date in digits ("22-12-2026").
    if (/^(?:\d{4}[ -]\d{1,2}[ -]\d{1,2}|\d{1,2}[ -]\d{1,2}[ -]\d{4})$/.test(said)) continue;
    const before = t.slice(Math.max(0, a - 24), a);
    const after = t.slice(b, b + 24);
    // Part of a longer number, a date, a clock or a decimal.
    if (/\d[.,:/'’]$|[/+*=]$|[.,:]\d*$/u.test(before) && !/[^\d][.,:]$/u.test(before)) continue;
    if (/^[.,:/'’]\d|^[/=*]/u.test(after)) continue;
    // Letters of a spaced script joined on: a model, a unit, an id.
    const left = before.slice(-1);
    const right = after.slice(0, 1);
    if (left && LETTER.test(left) && !UNSPACED.test(left)) continue;
    if (right && LETTER.test(right) && !UNSPACED.test(right)) continue;
    // An amount on the left ("€ 4500", "EUR 4500").
    if (/[\p{Sc}]\s?$/u.test(before)) continue;
    const codeBefore = /(?<![\p{L}\p{N}])([A-Z]{3})\s?$/u.exec(before);
    if (codeBefore && currencyWords().codes.has(codeBefore[1])) continue;
    if (unitAfter(after)) continue;
    // A reference marked by a sign, unless it follows a web domain (a code bound to a site).
    if (/[#№]\s?$/u.test(before) && !/@[\w-]+(?:\.[\w-]+)+\s+#$/u.test(before)) continue;
    if (/^\d{4}$/.test(said) && isYear(+said)) continue;
    // A round number (one or two digits, then noughts): a count or an amount.
    if (/^\d{1,2}0+$/.test(said)) continue;
    out.push({ a, b });
  }
  // Letters and digits mixed through each other ("KX7P2Q", "4F-T9B2"): a word, a model with one
  // number at its end or a flight ("A4174", "LX318") changes from one to the other once.
  for (const m of t.matchAll(
    /(?<![\p{N}A-Za-z#№@/.-])[A-Za-z\d]+(?:-[A-Za-z\d]+)?(?![\p{N}A-Za-z@/-]|\.\p{L})/gu,
  )) {
    const beside = [t[m.index - 1], t[m.index + m[0].length]];
    if (beside.some((c) => c && LETTER.test(c) && !UNSPACED.test(c))) continue;
    const said = m[0].replace('-', '');
    const letters = said.replace(/\d/g, '').length;
    const changes = said.replace(/\d+/g, '0').replace(/[A-Za-z]+/g, 'a').length - 1;
    if (said.length < 5 || said.length > 8 || letters < 1 || said.length - letters < 1) continue;
    // A length or a clock ("1h20m", "14h30"), or a size ("30x40").
    if (/^(?:\d+[a-z]{1,3})+\d*$/i.test(said) && letters < 3 && /[hmsdx]/i.test(said)) continue;
    const money = /^([A-Z]{3})\d+$/.exec(said);
    if (money && currencyWords().codes.has(money[1])) continue;
    if (changes < 2 && !(letters >= 3 && said.length - letters >= 3 && said === said.toUpperCase())) continue; // prettier-ignore
    out.push({ a: m.index, b: m.index + m[0].length });
  }
  return out.sort((x, y) => x.a - y.a);
}

/**
 * [text] with every number and mix of letters and digits that may be a one-time code left out
 * ([CODE_MARK] in its place). Which of two is the code cannot be told without words, so both go:
 * a number lost costs that number, a code kept is what a thief needs. [minDigits]: the fewest
 * digits a group must have (a screen's lines hold more bare numbers than a notification). A text
 * longer than [maxChars] is no code message and comes back as it is ([withoutCodes] reads it by
 * its sentences).
 */
export function withoutCode(text: string, minDigits = 4, maxChars = CODE_TEXT_CHARS): string {
  if (text.length > maxChars || !/\p{Nd}/u.test(text)) return text;
  const digits = (g: { a: number; b: number }) => plainDigits(text.slice(g.a, g.b));
  let out = text;
  for (const g of codeGroups(text).reverse()) {
    const said = digits(g);
    if (/^[\d -]+$/.test(said) && said.replace(/\D/g, '').length < minDigits) continue;
    out = `${out.slice(0, g.a)}${CODE_MARK}${out.slice(g.b)}`;
  }
  return out;
}

/** [withoutCode] of a text of any length: a long one sentence by sentence. */
export function withoutCodes(text: string): string {
  if (text.length <= CODE_TEXT_CHARS) return withoutCode(text);
  return text
    .split(/((?<=[.!?;:。！？：\n])\s*)/)
    .map((x) => withoutCode(x, 4, Infinity))
    .join('');
}
