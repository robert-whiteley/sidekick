/**
 * Constrained decoding for the short side passes (LiteRT-LM's response format, LLGuidance): the
 * model can only write what the app reads. The sorter writes one of the words its prompt offers
 * (or several, with commas), and a letter check one of its letters.
 *
 * The argument pass is not constrained. A JSON schema of the tool's arguments made more first
 * replies valid (fill bench 539 of 594 on the first try, against about 507), but none more after
 * the retry, and it cost the expectations bench whole arguments: LLGuidance writes an object's
 * properties in the schema's order and only its names, so a reply the model starts in another
 * order or with its own name for a value (which the reply's reader takes) ends early, e.g.
 * "Turn on the torch" lost on=true (docs/retest/constrained-decoding.md).
 *
 * Which pass a prompt is comes from its system prompt, so the app (llm.ts) and the benches
 * (bench/llm/replay.ts) constrain exactly the same passes with exactly the same pattern, whoever
 * built the prompt. Anything else (the chat's answer, the argument pass, a lookup's pass, a split)
 * is not constrained: null.
 *
 * Pure. Tested in __tests__/constrain-logic-test.ts. Measured in docs/retest/constrained-decoding.md.
 */
import { CARE_CHECK_SYSTEM, CARE_KINDS } from './care-logic';
import {
  ASKED_SYSTEM,
  CARD_SYSTEM,
  DECIDE_TOOLS,
  DELETE_SYSTEM,
  REPLY_SYSTEM,
  SORTER_HEAD,
  SORTER_WORDS,
} from './decide-logic';

export type Constraint = {
  /** LiteRT-LM's ResponseFormat type: a regular expression (the native side also takes 'json'). */
  type: 'regex';
  /** The pattern. */
  value: string;
  /** Which pass it is: for the log and the bench's timing lines. */
  kind: 'sorter' | 'letter';
};

/** The letter checks: their system prompt and the letters they may answer. */
const LETTERS: [string, string][] = [
  [CARE_CHECK_SYSTEM, 'A-G'],
  [ASKED_SYSTEM, 'ABC'],
  [CARD_SYSTEM, 'ABC'],
  [REPLY_SYSTEM, 'AB'],
  [DELETE_SYSTEM, 'A-I'],
];

/**
 * Every word a sorter may be offered: the tools' names and its own words (answer, lookup, the
 * care words, ignore…). Only those its prompt actually offers are allowed (sorterWords).
 */
const ALL_SORTER_WORDS = [
  ...new Set([...SORTER_WORDS, ...CARE_KINDS, ...DECIDE_TOOLS.map((t) => t.name)]),
];

const escapeRe = (w: string) => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/**
 * The words the sorter's prompt offers: each one that starts a line of the system prompt or the
 * message, as "word: what it does", a bare "word" (the short prompt's tools) or an example's
 * answer. A word the message names as not possible ("Not possible now: timer.", "Not possible:
 * alarm, it can't…"; decide.ts) is left out, so the next best word comes back.
 */
export function sorterWords(system: string, prompt: string): string[] {
  const text = `\n${system}\n${prompt}\n`;
  const not = new Set(
    [...prompt.matchAll(/Not possible(?: now)?: ([a-z_]+)/g)].map((m) => m[1].toLowerCase()),
  );
  return ALL_SORTER_WORDS.filter(
    (w) => !not.has(w) && new RegExp(`\\n${escapeRe(w)}(?::|,|\\n)`).test(text),
  );
}

/** The sorter's reply: one offered word, or several with ", " between (several things asked). */
export function sorterPattern(words: string[]): string {
  // Longest first, so no alternative is a prefix that hides another in a reader of the pattern.
  const alt = `(?:${[...words].sort((a, b) => b.length - a.length || (a < b ? -1 : 1)).join('|')})`;
  return `${alt}(?:, ${alt})*`;
}

/** The constraint for a side pass with [system] and [prompt], or null when it is not one. */
export function constraintFor(system: string | undefined, prompt: string): Constraint | null {
  if (!system) return null;
  const letters = LETTERS.find(([s]) => s === system)?.[1];
  if (letters) return { type: 'regex', value: `[${letters}]`, kind: 'letter' };
  if (system.startsWith(SORTER_HEAD)) {
    const words = sorterWords(system, prompt);
    return words.length ? { type: 'regex', value: sorterPattern(words), kind: 'sorter' } : null;
  }
  return null;
}
