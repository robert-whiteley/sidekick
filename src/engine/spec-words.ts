/**
 * An argument filled with its own description or type: the model copied the tool's line
 * ("from?: string (person, as said)") where the value goes, and the card for the list of calls
 * read "from: string (person, as said)" (emulator, 23 Dec). Such a value says nothing of the
 * request, so it is left out before the call is checked (fill-call.ts) and again before anything
 * is put on a card (approval-logic.ts requestFor), for every tool: a missing argument is then
 * asked for as any other. Compared with the tool's own spec, no words are listed here.
 * Pure; tested in __tests__/spec-words-test.ts.
 */
import type { ArgSpec, ToolSpec } from './tools-logic';

const plain = (s: string) =>
  s
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();

/**
 * Whether [value] is [a]'s own line and not a value: its description, or its type with the
 * description (or the start of it, a reply cut short) after it, with or without its name before.
 * The bare type ("string") counts only when the request ([question]) does not say that word.
 */
export function isSpecWords(name: string, a: ArgSpec, value: unknown, question?: string): boolean {
  if (typeof value !== 'string' || a.values) return false;
  const v = plain(value);
  if (!v) return false;
  const desc = plain(a.desc ?? '');
  if (desc && v === desc) return true;
  const type = a.type === 'datetime' ? plain('YYYY-MM-DDTHH:MM') : a.type;
  const label = plain(name);
  const rest = [`${label} ${type}`, type]
    .filter((start) => v === start || v.startsWith(`${start} `))
    .map((start) => v.slice(start.length).trim())[0];
  if (rest === undefined) return false;
  if (rest) return !!desc && desc.startsWith(rest);
  return question === undefined ? v !== type : !` ${plain(question)} `.includes(` ${type} `);
}

/** [args] without the values that are only the tool's own words for them. */
export function withoutSpecWords(
  spec: Pick<ToolSpec, 'args'> | undefined,
  args: Record<string, unknown>,
  question?: string,
): Record<string, unknown> {
  const own = Object.entries(args).filter(([k, v]) => {
    const a = spec?.args[k];
    return a && isSpecWords(k, a, v, question);
  });
  if (!own.length) return args;
  return Object.fromEntries(Object.entries(args).filter(([k]) => !own.some(([o]) => o === k)));
}
