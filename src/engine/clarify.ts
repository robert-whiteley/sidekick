/**
 * Which contact, when two fit a name ("Text Sam" with a Sam Lee and a Sam Okafor): the app asks
 * and keeps the question (pending-question.ts), so the reply ("Sam Lee.") goes back to the tool
 * as the person. Used by the tools (tools.ts) and by the typed-command rules (actions.ts).
 */
import { findContacts } from '@/integrations/contacts';

import { pendingQuestions } from './pending-question';

const plain = (x: string) =>
  x
    .toLowerCase()
    .replace(/[^\p{L}\p{N} ]/gu, '')
    .replace(/\s+/g, ' ')
    .trim();

/**
 * The question to ask when [said] fits more than one contact, else null (none, one, or the same
 * person twice). [arg] is the tool argument the reply fills. Contacts are read only when allowed.
 */
export async function askWhichContact(
  tool: string,
  args: Record<string, unknown>,
  said: string,
  arg = 'to',
): Promise<string | null> {
  if (!said.trim()) return null;
  let found: Awaited<ReturnType<typeof findContacts>> = [];
  // A choice copied in as the person ("Sam Okafor or Sam Lee", from the last "Which Sam?";
  // Pixel 5, 14 Dec) matched no contact, went to a card addressed to both, and "Sam Lee." was then
  // read as yes to it: each name of the choice is looked up and the user is asked again.
  const parts = alternatives(said);
  try {
    found = await findContacts(said);
    if (found.length < 2 && parts.length > 1)
      found = (await Promise.all(parts.map((p) => findContacts(p)))).flat();
  } catch {
    return null;
  }
  if (found.length < 2) return null;
  const names = [...new Set(found.map((c) => c.name))];
  if (names.length < 2) return null;
  pendingQuestions.ask({
    tool,
    args,
    arg,
    // Exactly one of the contacts is named by the reply.
    answers: (reply) => {
      const r = plain(reply);
      return !!r && names.filter((n) => plain(n).includes(r) || r.includes(plain(n))).length === 1;
    },
  });
  const list =
    names.length === 2
      ? `${names[0]} or ${names[1]}`
      : `${names.slice(0, -1).join(', ')} or ${names.at(-1)}`;
  return `Which ${parts.length > 1 ? 'one' : said.trim()}: ${list}?`;
}

/** The names of a choice written as one person: "Sam Okafor or Sam Lee", "Ann, Bo or Cy". */
export function alternatives(said: string): string[] {
  return said
    .split(/\s*,\s*|\s+or\s+/i)
    .map((x) => x.trim())
    .filter(Boolean);
}
