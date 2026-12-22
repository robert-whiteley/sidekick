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
 * - a year (four digits from 1900 to 2099), or a round number (1500, 10000).
 * Four digits are taken for a code only when the text has no other number but a length of time
 * ("valid for 10 minutes"): beside a price or a count they are the message's own number.
 * A short text with exactly one such group is taken for a code message and the group is left out
 * of what is kept; the rest of the text stays, so an order number hidden by mistake costs the
 * number and nothing else. A text with two or more such groups is a list of numbers, not a code.
 *
 * Pure; tested in __tests__/code-shape-test.ts, with the rate of numbers hidden by mistake.
 */
import { LANGUAGES } from '@/i18n/language-logic';

import { plainText, vocabulary } from './moment-words';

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
  const supported = (Intl as unknown as { supportedValuesOf?: (k: string) => string[] })
    .supportedValuesOf;
  const codes = new Set(tryOr(() => supported?.('currency') ?? [], [] as string[]));
  const names = new Set<string>();
  for (const l of LANGUAGES)
    for (const code of codes) {
      const f = tryOr(
        () =>
          new Intl.NumberFormat(l.code, { style: 'currency', currency: code, currencyDisplay: 'name' }), // prettier-ignore
        null,
      );
      for (const n of [1, 5]) {
        const name = plainText(
          tryOr(() => f?.formatToParts(n) ?? [], [])
            .filter((p) => p.type === 'currency')
            .map((p) => p.value)
            .join(' '),
        ).trim();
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
  const supported = (Intl as unknown as { supportedValuesOf?: (k: string) => string[] })
    .supportedValuesOf;
  const words = new Set<string>();
  for (const unit of tryOr(() => supported?.('unit') ?? [], [] as string[]))
    for (const l of LANGUAGES) {
      // The long form only: a short one ("in", "to", "m") is also an everyday word.
      const f = tryOr(() => new Intl.NumberFormat(l.code, { style: 'unit', unit, unitDisplay: 'long' }), null); // prettier-ignore
      for (const n of [1, 5]) {
        const word = plainText(
          tryOr(() => f?.formatToParts(n) ?? [], [])
            .filter((p) => p.type === 'unit')
            .map((p) => p.value)
            .join(' '),
        ).trim();
        if (word.length >= 3 && !/\d/.test(word)) words.add(word);
      }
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

/**
 * The places of the digit groups in [text] that have the shape of a one-time code (see the
 * header), in the order written.
 */
export function codeGroups(text: string): { a: number; b: number }[] {
  const t = plainDigits(text);
  const out: { a: number; b: number }[] = [];
  for (const m of t.matchAll(/\d{3}[ -]\d{3}(?!\d)|\d{4,8}/g)) {
    const a = m.index;
    const b = a + m[0].length;
    const before = t.slice(Math.max(0, a - 24), a);
    const after = t.slice(b, b + 24);
    // Part of a longer number, a date, a clock or a decimal.
    if (/\d$|\d[\s\-.,:/'’]$|[.,:/+*=]$/u.test(before)) continue;
    if (/^\d|^[\s\-.,:/'’]\d|^[:/=*]/u.test(after)) continue;
    // Letters of a spaced script joined on: a model, a unit, an id.
    const left = before.slice(-1);
    const right = after.slice(0, 1);
    if (left && LETTER.test(left) && !UNSPACED.test(left)) continue;
    if (right && LETTER.test(right) && !UNSPACED.test(right)) continue;
    // An amount on the left ("€ 4500", "EUR 4500").
    if (/[\p{Sc}]\s?$/u.test(before)) continue;
    const codeBefore = /(?<![\p{L}\p{N}])([A-Z]{3})\s?$/u.exec(before);
    const money = currencyWords();
    if (codeBefore && money.codes.has(codeBefore[1])) continue;
    if (unitAfter(after)) continue;
    // A reference marked by a sign, unless it follows a web domain (a code bound to a site).
    if (/[#№]\s?$/u.test(before) && !/@[\w-]+(?:\.[\w-]+)+\s+#$/u.test(before)) continue;
    // A year.
    if (m[0].length === 4 && +m[0] >= 1900 && +m[0] <= 2099) continue;
    // A round number (one or two digits, then noughts): a count or an amount.
    if (/^\d{1,2}0+$/.test(m[0])) continue;
    out.push({ a, b });
  }
  return out;
}

/**
 * Whether [t] (digits plain) holds a number outside [group] that is no length of time: a price,
 * a count, a clock. Beside one, four digits are as likely a number of the message's own (a
 * train, the end of a card) as a code; "valid for 10 minutes" beside a code is a length of time.
 */
function otherNumber(t: string, group: { a: number; b: number }): boolean {
  const v = vocabulary();
  const times = [...v.minutes, ...v.hours, ...v.days];
  for (const m of t.matchAll(/\d+/g)) {
    if (m.index >= group.a && m.index < group.b) continue;
    const rest = plainText(t.slice(m.index + m[0].length, m.index + m[0].length + 24)).replace(/^ /, ''); // prettier-ignore
    if (!times.some((w) => startsWord(rest, w))) return true;
  }
  return false;
}

/**
 * [text] with its one-time code left out ([CODE_MARK] in its place), when it is a short text with
 * exactly one group of that shape; any other text comes back as it is. [minDigits]: the fewest
 * digits a group must have (a screen's lines hold more bare numbers than a notification).
 */
export function withoutCode(text: string, minDigits = 4, maxChars = CODE_TEXT_CHARS): string {
  if (text.length > maxChars || !/\p{Nd}{3}/u.test(text)) return text;
  const groups = codeGroups(text);
  if (groups.length !== 1) return text;
  const { a, b } = groups[0];
  const digits = plainDigits(text.slice(a, b)).replace(/\D/g, '').length;
  if (digits < minDigits) return text;
  if (digits === 4 && otherNumber(plainDigits(text), groups[0])) return text;
  return `${text.slice(0, a)}${CODE_MARK}${text.slice(b)}`;
}
