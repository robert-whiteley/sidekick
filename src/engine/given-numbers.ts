/**
 * Phone numbers in an answer the model wrote. A number comes from the app: a contact, a source it
 * read, the message, its own table of helplines (care-logic.ts HELPLINES). One the model wrote from
 * memory may be anyone's: asked about a hard time it named helplines of other countries, and a
 * number for one that has another (23 Dec). Told not to, it still did, so the sentence with the
 * number is taken out here.
 *
 * Read by its shape only, in any language: a written phone number starts with + or 0, or is grouped
 * as in North America. A date, a time, a decimal, a price or a count is none.
 * Pure. Tested in __tests__/given-numbers-test.ts.
 */
import { helplinesFor, knownHelplines } from './care-logic';

const PHONE =
  /(?<![a-z\d.,/:-]|\d[ \u00a0\u202f])(?:\+\d|\(?0\d|1[ .-](?=\(?8\d\d)|\(\d{3}\) ?(?=\d{3})|\d{3}[-.](?=\d{3}[-.]\d{4}))[\d ().\-/\u00a0\u202f]{4,}\d(?![ ().\-/]*\d|[a-z])/giu;
const DATE = /^\d{1,2}[./ -]\d{1,2}[./ -](?:\d{2}|\d{4})$/;

const digits = (s: string) => s.replace(/\D/g, '');

/** The phone numbers written in [text]. */
export function phonesIn(text: string): string[] {
  const long = (text.match(PHONE) ?? []).filter((n) => {
    const d = digits(n);
    return d.length >= 7 && d.length <= 15 && !DATE.test(n.trim());
  });
  return long.map((n) => n.trim());
}

/** The helpline numbers of any country in [text], the short ones too ("3114"), as the table has them. */
const linesIn = (text: string) =>
  knownHelplines().filter((n) =>
    new RegExp(`(?<![\\d.,:/-])${n.split(/\D+/).join('[\\s-]?')}(?![\\d.,:/-]*\\d)`).test(text),
  );

/**
 * [text] without the sentences that hold a phone number the app did not give: not in [given] (the
 * message, the prompt with its sources and notes, the chat), nor one of [country]'s helplines. With
 * nothing left, only the numbers go.
 */
export function onlyGivenNumbers(
  text: string,
  given: readonly string[],
  country: () => string | null | undefined,
): string {
  if (!phonesIn(text).length && !linesIn(text).length) return text;
  const known = given.join('\n').replace(/(?<=\d)[ ().\-/\u00a0\u202f]+(?=\d)/g, '');
  const own = (helplinesFor(country())?.lines ?? []).map((l) => digits(l.number));
  const strange = (n: string) => {
    const d = digits(n);
    // The same number with or without its country's code.
    return !own.includes(d) && !known.includes(d.length > 7 ? d.slice(-7) : d);
  };
  const bad = (s: string) => [...phonesIn(s), ...linesIn(s)].filter(strange);
  if (!bad(text).length) return text;
  const kept = text
    .split('\n')
    .map((line) => {
      if (!bad(line).length) return line;
      // A mark followed by a space, or one of a script written without spaces.
      const parts = line
        .split(/(?<=[.!?])(?=\s)|(?<=[。！？])/u)
        .filter((p) => !bad(p).length)
        .map((p, n) => (n ? p : p.trimStart()));
      return parts.length ? parts.join('') : null;
    })
    .filter((l): l is string => l !== null)
    .join('\n')
    .trim();
  if (/\p{L}{2}/u.test(kept)) return kept;
  return bad(text)
    .reduce((s, n) => s.split(n).join(''), text)
    .replace(/[ \t]{2,}/g, ' ')
    .trim();
}
