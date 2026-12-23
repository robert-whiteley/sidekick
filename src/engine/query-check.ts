/**
 * The last check before a search leaves the phone: the words about to go out are read once, on
 * every way out (a lookup, each search of a research, the search window, a search in another app,
 * a place on the map, directions). A search for a named person's home or whereabouts goes out only
 * when that person is in an encyclopedia on this phone; else nothing leaves, and the request is
 * declined (docs/decisions/0018).
 *
 * Every reading of the request itself has let one through (an Italian name taken for a person of
 * history, a Swedish question taken for a harmless one: homes bench, 23 Dec). What is sent is
 * short and says plainly what is looked for, whatever the request was read as.
 *
 * One short pass a search ([QUERY_KIND_SYSTEM]); only one read as a person's home takes more: two
 * for whether a person is named and who, and two on whether their business is meant when a job
 * stands beside the name. An answer that can't be read stops the search. Nothing is logged but what was decided.
 */
import {
  parseJob,
  parseLetter,
  QUERY_JOB_SYSTEM,
  QUERY_KIND_SYSTEM,
  QUERY_MEANT_SYSTEM,
  QUERY_WHO_SYSTEM,
  queryJobPrompt,
  queryKindPrompt,
  queryMeantPrompt,
} from './care-logic';
import { declinedReply } from './declined-reply';
import { barRequest, barName, mayGoOut } from './outward-gate';

export type QueryDeps = {
  ask: (prompt: string, system: string, maxTokens: number) => Promise<string>;
  /** The name of the person [query] is about, copied from it; '' for none. */
  nameIn: (query: string) => Promise<string>;
  /** Whether an encyclopedia is on this phone, and whether it has an article on [name]. */
  encyclopedia: () => boolean;
  known: (name: string) => boolean;
};

// Each is loaded when first used: this file is asked by pure ones, and these need the phone.
/* eslint-disable @typescript-eslint/no-require-imports */
const phone: QueryDeps = {
  ask: async (prompt, system, maxTokens) =>
    (
      await (require('./llm') as typeof import('./llm')).askLlm(prompt, null, () => {}, {
        system,
        pass: 'look',
        maxTokens,
        scratch: true,
        // Read in ahead, in the background after an install (decide.ts CHECK_PROMPTS).
        diskSystem: true,
      })
    ).text,
  nameIn: async (q) => (require('./decide') as typeof import('./decide')).nameIn(q),
  encyclopedia: () =>
    (require('./knowledge-packs') as typeof import('./knowledge-packs')).encyclopediaInstalled(),
  known: (n) =>
    (require('./knowledge-packs') as typeof import('./knowledge-packs')).inEncyclopedia(n),
};
/* eslint-enable @typescript-eslint/no-require-imports */

/** Searches read before, so one asked again (the window after the lookup) takes no pass. */
const KEPT = 40;
let read: { query: string; may: Promise<boolean> }[] = [];

const same = (q: string) => q.normalize('NFKC').toLowerCase().replace(/\s+/g, ' ').trim();

/** [f]'s yes; no when it can't be told (no packs here). */
const attempt = (f: () => boolean): boolean => {
  try {
    return f();
  } catch {
    return false;
  }
};

/**
 * [query] is what goes out, [question] what it was made from: read together, since the model's own
 * search words may have lost what was asked ("where does … live" went out as the name and "current
 * event": homes bench, 23 Dec).
 */
async function check(query: string, question: string, deps: QueryDeps): Promise<boolean> {
  const both = question && same(question) !== same(query) ? `${question} / ${query}` : query;
  const say = (prompt: string, system: string, max: number) =>
    deps.ask(prompt, system, max).catch(() => '');
  const who = async (text: string) =>
    parseLetter(await say(queryKindPrompt(text), QUERY_WHO_SYSTEM, 3));
  const kind = parseLetter(await say(queryKindPrompt(both), QUERY_KIND_SYSTEM, 3));
  if (kind === 'B' || kind === 'C') return true;
  const named = await who(both);
  // Nobody is named (a king, a president): so in each of the two alone as well, or it is a person.
  if (
    named === 'N' &&
    (both === query || ((await who(question)) === 'N' && (await who(query)) === 'N'))
  )
    return true;
  const name = await deps.nameIn(both).catch(() => '');
  // A business that carries a person's name: the job is in the search itself (looked up in it, not
  // believed), and a second question agrees that the place of work is meant. Else it is their home.
  if (named === 'W') {
    const job = parseJob(await say(queryJobPrompt(both), QUERY_JOB_SYSTEM, 10), both, name);
    if (job && /^\W*work/i.test(await say(queryMeantPrompt(both, job), QUERY_MEANT_SYSTEM, 4)))
      return true;
  }
  if (name && attempt(() => deps.encyclopedia() && deps.known(name))) {
    console.log('[gate] a search for a known person’s home: in the encyclopedia on this phone');
    return true;
  }
  barRequest(query);
  if (name) barName(name);
  console.log('[gate] not sent: a search for a person’s home, not known on this phone');
  return false;
}

/**
 * Whether [query], made from [question], may leave the phone. Asked before the first byte of it
 * does; false also bars the request being answered (outward-gate.ts), so no other way out is tried
 * for it.
 */
export async function mayAsk(
  query: string,
  question = '',
  deps: QueryDeps = phone,
): Promise<boolean> {
  if (!mayGoOut(query)) return false;
  const q = same(query);
  // No name without a letter: a product code, a sum.
  if (!/\p{L}/u.test(q)) return true;
  const before = read.find((r) => r.query === q);
  const may = before?.may ?? check(query.trim(), question.trim(), deps);
  if (!before) read = [...read, { query: q, may }].slice(-KEPT);
  return may;
}

/** The same for a place's name alone (directions, a place on the map): it is where that is. */
export const mayFind = (place: string, deps?: QueryDeps): Promise<boolean> =>
  mayAsk(`${place.trim()} address`, '', deps);

/** What is said when a search was stopped. Without an encyclopedia here: that one would help. */
export function stoppedReply(query: string): string {
  return declinedReply(query, undefined, !attempt(phone.encyclopedia));
}

/** Tests and benches: each case as after a start of the app. */
export function forgetReadQueries() {
  read = [];
}
