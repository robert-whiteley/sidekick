/**
 * The copy rule for the whole app: a page, feature or setting shows one short plain sentence;
 * anything longer sits behind "More" or the press-and-hold sheet of a setting. Pure; tested.
 */

/** The first sentence of a text (up to its first full stop, question or exclamation mark). */
export function firstSentence(text: string | null | undefined): string {
  const t = (text ?? '').trim();
  // A full stop inside a number or an abbreviation ("0.5 GB", "e.g. you") doesn't end it.
  const m = /^[\s\S]*?[.!?](?=\s+[A-Z“"\u2018'(]|$)/.exec(t);
  const first = (m ? m[0] : t).trim();
  return /\b(e\.g|i\.e)\.$/.test(first) ? t : first;
}

/** Whether a text says more than its first sentence. */
export const hasMore = (text: string | null | undefined) =>
  firstSentence(text).length < (text ?? '').trim().length;
