/**
 * What "forget my bike lock code" must reach beyond the saved fact: the line where it was said,
 * the answers that gave it back, conversation notes (summaries), text read from frames, the
 * running chat and its summary. The fact's own text and any code in it (a word with a number of
 * four or more characters that is not a year) are looked for in each. Pure; tested in
 * __tests__/forget-scope-test.ts.
 */
import type { ChatState } from '@/engine/conversation';

const norm = (t: string) => t.toLowerCase().replace(/\s+/g, ' ').trim();

/** A year or a time of day is not a code: 2026, 1999, 10:20. */
const isYear = (w: string) => /^(1[89]|20)\d\d$/.test(w);

/**
 * The strings that identify [fact]: the whole text, and each code in it ("3307", "AB12CD").
 * A code that is only a year, or is shorter than 4, is left out so that forgetting "my
 * appointment is in 2026" does not erase everything said in 2026.
 */
export function needlesOf(fact: string): string[] {
  const whole = norm(fact).replace(/[.!?]+$/, '');
  const codes = whole
    .split(/[^\p{L}\p{N}]+/u)
    .filter((w) => w.length >= 4 && /\d/.test(w) && !isYear(w));
  return [...new Set([whole, ...codes].filter((n) => n.length >= 4))];
}

/**
 * [needle] stands in [text] as itself: not inside a longer word or number ("3307" is not in
 * "133071" or "A3307B"). Only the exact fact or code is ever matched, never a loose likeness.
 */
export function containsExact(text: string, needle: string): boolean {
  const t = norm(text);
  let i = t.indexOf(needle);
  while (i !== -1) {
    const before = t[i - 1];
    const after = t[i + needle.length];
    if (!(before && /[\p{L}\p{N}]/u.test(before)) && !(after && /[\p{L}\p{N}]/u.test(after)))
      return true;
    i = t.indexOf(needle, i + 1);
  }
  return false;
}

export const hasNeedle = (text: string, needles: string[]) =>
  needles.some((n) => containsExact(text, n));

/** The sentences of [text] that do not carry a needle. */
export function scrubSentences(text: string, needles: string[]): string {
  if (!text || !hasNeedle(text, needles)) return text;
  return text
    .split(/(?<=[.!?\n])\s+/)
    .filter((s) => !hasNeedle(s, needles))
    .join(' ');
}

/** The chat as it is kept: turns that carry a needle go, summaries lose those sentences. */
export function scrubChat(state: ChatState, needles: string[]): ChatState {
  return {
    ...state,
    summary: scrubSentences(state.summary, needles),
    ...(state.earlier ? { earlier: scrubSentences(state.earlier, needles) } : {}),
    turns: state.turns.filter((t) => !hasNeedle(`${t.q}\n${t.a}\n${t.notes ?? ''}`, needles)),
  };
}

/** The chat as it is kept after [from, to) was deleted: turns of that time go. */
export function scrubChatRange(state: ChatState, from: number, to: number): ChatState {
  return { ...state, turns: state.turns.filter((t) => !(t.at >= from && t.at < to)) };
}

/** A SQL LIKE pattern that matches [needle] anywhere (with % and _ in it taken literally). */
export const likeOf = (needle: string) => `%${needle.replace(/[\\%_]/g, '\\$&')}%`;
