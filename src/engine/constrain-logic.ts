/**
 * Constrained decoding for the one-letter checks (LiteRT-LM's response format, LLGuidance): the
 * model can only write one of the letters the check's reader takes.
 *
 * The sorter is not constrained. Held to the words its prompt offers, it chose another offered
 * word where it would have written one of its own, which the app reads as an answer
 * (parseClassify): "How should I start an email to a new client?" went to email, "Turn that into
 * bullet points" to reply_message. The decide bench lost 2 to 3 against the same code
 * unconstrained (256 of 297 against 258 and 259; 22 cases worse, 6 better, where two unconstrained
 * runs differ by 8 and 8), and the app's own run on the emulator 1 to 4 (259-261 against 262-263).
 *
 * The argument pass is not constrained either. A JSON schema of the tool's arguments made more
 * first replies valid (fill bench 539 of 594 on the first try, against about 507), but none more
 * after the retry, and it cost the expectations bench whole arguments: LLGuidance writes an
 * object's properties in the schema's order and only its names, so a reply the model starts in
 * another order or with its own name for a value (which the reply's reader takes) ends early, e.g.
 * "Turn on the torch" lost on=true.
 *
 * Which check a prompt is comes from its system prompt, so the app (llm.ts) and the benches
 * (bench/llm/replay.ts) constrain exactly the same passes with exactly the same pattern, whoever
 * built the prompt. Anything else is not constrained: null.
 *
 * Pure. Tested in __tests__/constrain-logic-test.ts. Measured in docs/retest/constrained-decoding.md.
 */
import { CARE_CHECK_SYSTEM } from './care-logic';
import { ASKED_SYSTEM, CARD_SYSTEM, DELETE_SYSTEM, REPLY_SYSTEM } from './decide-logic';

export type Constraint = {
  /** LiteRT-LM's ResponseFormat type: a regular expression (the native side also takes 'json'). */
  type: 'regex';
  /** The pattern. */
  value: string;
  /** Which pass it is: for the log and the bench's timing lines. */
  kind: 'letter';
};

/** The letter checks: their system prompt and the letters they may answer. */
const LETTERS: [string, string][] = [
  [CARE_CHECK_SYSTEM, 'A-G'],
  [ASKED_SYSTEM, 'ABC'],
  [CARD_SYSTEM, 'ABC'],
  [REPLY_SYSTEM, 'AB'],
  [DELETE_SYSTEM, 'A-I'],
];

/** The constraint for a side pass with [system], or null when it is not one of the checks. */
export function constraintFor(system: string | undefined): Constraint | null {
  if (!system) return null;
  const letters = LETTERS.find(([s]) => s === system)?.[1];
  return letters ? { type: 'regex', value: `[${letters}]`, kind: 'letter' } : null;
}
