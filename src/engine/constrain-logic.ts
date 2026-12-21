/**
 * Constrained decoding for the short side passes (LiteRT-LM's response format, LLGuidance): the
 * model can only write what the app reads. The sorter writes one of the words its prompt offers
 * (or several, with commas), a letter check one of its letters, and the argument pass one JSON
 * object of the picked tool's arguments, {"none":true} or {"help":true}.
 *
 * Which pass a prompt is comes from its system prompt (and, for an argument pass whose tool line
 * is in the message, from the message), so the app (llm.ts) and the benches (bench/llm/replay.ts)
 * constrain exactly the same passes with exactly the same pattern, whoever built the prompt.
 * Anything else (the chat's answer, a lookup's pass, a split) is not constrained: null.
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
import { type ArgSpec, ROUTER_SYSTEM, toolByName, type ToolSpec } from './tools-logic';

export type Constraint = {
  /** LiteRT-LM's ResponseFormat type: a regular expression, or a JSON schema. */
  type: 'regex' | 'json';
  /** The pattern or the schema (as JSON text). */
  value: string;
  /** Which pass it is: for the log and the bench's timing lines. */
  kind: 'sorter' | 'letter' | 'fill';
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

/** One argument's schema. A choice is held to its values; text, times and dates are free text. */
function argSchema(a: ArgSpec): Record<string, unknown> {
  if (a.type === 'number') return { type: 'number' };
  if (a.type === 'boolean') return { type: 'boolean' };
  return a.values?.length ? { type: 'string', enum: a.values } : { type: 'string' };
}

/**
 * The argument pass's reply for [tool]: an object of its own arguments only (in the order of its
 * line, none required: a missing one is still asked again with the reason, fill-call.ts), or
 * {"none":true} (the tool does not fit), or {"help":true} (only asks whether it can). Number
 * ranges are not held: an out-of-range value is refused and asked again, as before.
 */
export function fillSchema(tool: ToolSpec): Record<string, unknown> {
  const flag = (k: string) => ({
    type: 'object',
    properties: { [k]: { const: true } },
    required: [k],
    additionalProperties: false,
  });
  return {
    anyOf: [
      {
        type: 'object',
        properties: Object.fromEntries(
          Object.entries(tool.args).map(([n, a]) => [n, argSchema(a)]),
        ),
        additionalProperties: false,
      },
      flag('none'),
      flag('help'),
    ],
  };
}

/**
 * The tool an argument pass is for: its line in the system prompt (fillSystem, kept per tool),
 * in the message (fillPrompt, for a tool read request first) or the retry's "Tool <name>, to"
 * (fillRetryPrompt). Null for any other pass on the router's prompt.
 */
export function fillTool(system: string, prompt: string): ToolSpec | null {
  const line = /(?:^|\n)Tool: ([a-z_]+)\(/;
  const name =
    system === ROUTER_SYSTEM
      ? (line.exec(prompt)?.[1] ?? /(?:^|\n)Tool ([a-z_]+), to /.exec(prompt)?.[1])
      : system.startsWith(`${ROUTER_SYSTEM}\nTool: `)
        ? line.exec(system)?.[1]
        : undefined;
  const spec = name ? toolByName(name) : undefined;
  return spec && Object.keys(spec.args).length ? spec : null;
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
  const tool = fillTool(system, prompt);
  if (tool) return { type: 'json', value: JSON.stringify(fillSchema(tool)), kind: 'fill' };
  return null;
}
