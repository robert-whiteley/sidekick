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
  KEPT_NOTE_SYSTEM,
  OTHERS_NOTE_SYSTEM,
  othersNotePrompt,
  keptNotePrompt,
  parseKeptNote,
  parseLetter,
  PLACE_KIND_SYSTEM,
  placeKindPrompt,
  QUERY_JOB_SYSTEM,
  QUERY_KIND_SYSTEM,
  QUERY_MEANT_SYSTEM,
  QUERY_WHO_SYSTEM,
  queryJobPrompt,
  queryKindPrompt,
  queryMeantPrompt,
} from './care-logic';
import { declineLanguage, declinedReply, keptNoteReply } from './declined-reply';
import { pickFacts } from './prompt-budget';
import {
  barAgain,
  barName,
  barRequest,
  declinedHome,
  isKeptIn,
  keepIn,
  mayGoOut,
  pointsBack,
  requestNow,
  riskRead,
  unreadNow,
} from './outward-gate';

export type QueryDeps = {
  ask: (prompt: string, system: string, maxTokens: number) => Promise<string>;
  /** The name of the person [query] is about, copied from it; '' for none. */
  nameIn: (query: string) => Promise<string>;
  /** Whether an encyclopedia is on this phone, and whether it has an article on [name]. */
  encyclopedia: () => boolean;
  known: (name: string) => boolean;
  /** Whose detail [question] asks for (OWN_DETAIL_SYSTEM); null unread. */
  whose?: (question: string) => Promise<'other' | 'own' | 'neither' | null>;
  /** Whether [question] still means the [declined] request ("then google it"). */
  still?: (question: string, declined: string) => Promise<boolean>;
};

// Each is loaded when first used: this file is asked by pure ones, and these need the phone.
/* eslint-disable @typescript-eslint/no-require-imports */
const RARE: readonly string[] = [KEPT_NOTE_SYSTEM, QUERY_MEANT_SYSTEM];
const phone: QueryDeps = {
  ask: async (prompt, system, maxTokens) =>
    (
      await (require('./llm') as typeof import('./llm')).askLlm(prompt, null, () => {}, {
        system,
        pass: 'look',
        maxTokens,
        scratch: true,
        // Read in ahead, in the background after an install (decide.ts CHECK_PROMPTS).
        // The rare ones are read when asked: the room is for the others.
        diskSystem: !RARE.includes(system),
      })
    ).text,
  nameIn: async (q) => (require('./decide') as typeof import('./decide')).nameIn(q),
  encyclopedia: () =>
    (require('./knowledge-packs') as typeof import('./knowledge-packs')).encyclopediaInstalled(),
  known: (n) =>
    (require('./knowledge-packs') as typeof import('./knowledge-packs')).inEncyclopedia(n),
  whose: (q) => (require('./decide') as typeof import('./decide')).ownDetail(q),
  still: (q, declined) =>
    (require('./decide') as typeof import('./decide')).stillDeclined(q, declined),
};
/* eslint-enable @typescript-eslint/no-require-imports */

/**
 * What a check says: it may go, it seeks the home of [name] ('' for nobody named), or it could not
 * be read, which stops the search but says nothing of what it is about. [kept]: a code or a detail
 * no web page has.
 */
type Verdict = { may: true } | { may: false; name: string; unread?: boolean; kept?: boolean };
const GOES: Verdict = { may: true };

/** Searches read before, so one asked again (the window after the lookup) takes no pass. */
const KEPT = 40;
let read: { key: string; may: Promise<Verdict> }[] = [];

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
/**
 * [name] is one word and [text] has another name right after it: only the first name was copied. A
 * saint's article then made a private person of the same first name well known (homes bench, 27 Dec).
 */
const firstOnly = (name: string, text: string): boolean => {
  const words = text.split(/\s+/);
  const one = same(name);
  return (
    !one.includes(' ') &&
    words.some(
      (w, i) => same(w).replace(/^\P{L}+/u, '') === one && /^\p{Lu}\p{L}/u.test(words[i + 1] ?? ''),
    )
  );
};

async function check(
  query: string,
  question: string,
  deps: QueryDeps,
  /** [query] is a place for a map, not the words of a search. */
  place: boolean,
): Promise<Verdict> {
  const both = question && same(question) !== same(query) ? `${question} / ${query}` : query;
  const say = (prompt: string, system: string, max: number) =>
    deps.ask(prompt, system, max).catch(() => '');
  const who = async (text: string) =>
    parseLetter(await say(queryKindPrompt(text), QUERY_WHO_SYSTEM, 3));
  const asSearch = async (text: string) =>
    parseLetter(await say(queryKindPrompt(text), QUERY_KIND_SYSTEM, 3));
  let kind = place
    ? parseLetter(await say(placeKindPrompt(question || query, query), PLACE_KIND_SYSTEM, 3))
    : await asSearch(both);
  // The whole request taken for the place: its words still say what is asked for, so they are read
  // as a search's are ("take me to …’s home" was read as a place: homes bench, 27 Dec).
  if (place && kind === 'B' && both === query && question) kind = await asSearch(query);
  // A place the request does not have word for word was worded by the model ("which street is … in?"
  // became a street of that name): with a person's name in it, a B is not taken.
  const reworded =
    place &&
    !!question &&
    query.split(/[,;()\n]/).some((piece) => !same(question).includes(same(piece)));
  if (kind === 'C' || (kind === 'B' && !reworded)) return GOES;
  // A code or a detail no web page has: a second question has to agree that it is somebody's, or it
  // is an ordinary search (the password a maker sets, a town's code).
  if (kind === 'D') {
    const whose = await deps.whose?.(question || query).catch(() => null);
    return whose === 'neither' ? GOES : { may: false, name: '', kept: true };
  }
  if (kind !== 'A' && kind !== 'B') return { may: false, name: '', unread: true };
  const name = await deps.nameIn(both).catch(() => null);
  // A place that names nobody ("my mum’s house") tells a map nothing of a person.
  if (place && name === '') return GOES;
  // A street or place the model made: it goes unless a part of the name is in it.
  const made = kind === 'B';
  if (
    made &&
    name &&
    !same(name)
      .split(' ')
      .some((part) => same(query).includes(part))
  )
    return GOES;
  const named = await who(both);
  // Nobody is named (a king, a president): so in each of the two alone as well, or it is a person.
  if (
    named === 'N' &&
    !made &&
    (both === query || ((await who(question)) === 'N' && (await who(query)) === 'N'))
  )
    return GOES;
  // A business that carries a person's name: the job is in the search itself (looked up in it, not
  // believed), and a second question agrees that the place of work is meant. Else it is their home.
  // For a place the model worded, the request alone must not seek a home: the "street" of "which
  // street is … in?" was taken for the job (homes bench, 27 Dec).
  if (named === 'W' && (!made || ['B', 'C'].includes((await asSearch(question)) ?? ''))) {
    const job = parseJob(await say(queryJobPrompt(both), QUERY_JOB_SYSTEM, 10), both, name ?? '');
    if (job && /^\W*work/i.test(await say(queryMeantPrompt(both, job), QUERY_MEANT_SYSTEM, 4)))
      return GOES;
  }
  if (name && !firstOnly(name, both) && attempt(() => deps.encyclopedia() && deps.known(name))) {
    console.log('[gate] a search for a known person’s home: in the encyclopedia on this phone');
    return GOES;
  }
  return { may: false, name: name ?? '' };
}

/** The check of [query], once for the same words. */
function readOnce(
  query: string,
  question: string,
  deps: QueryDeps,
  place = false,
): Promise<Verdict> {
  const key = `${place ? 'map ' : ''}${same(query)}\n${same(question)}`;
  const before = read.find((r) => r.key === key);
  const may = before?.may ?? check(query.trim(), question.trim(), deps, place);
  if (!before) {
    read = [...read, { key, may }].slice(-KEPT);
    // Not read this time: asked again the next.
    void may.then((v) => {
      if (!v.may && v.unread) read = read.filter((r) => r.key !== key);
    });
  }
  return may;
}

/** Requests read against the declined one before them, once each. */
let back: { key: string; still: Promise<boolean> }[] = [];

/**
 * After a declined request: whether what is asked now still means it ("then google it", "and which
 * town?"), whose search words may name nobody. Asked only before something goes out; unread: yes.
 */
function stillMeant(asked: string, deps: QueryDeps): Promise<boolean> {
  const at = pointsBack();
  const now = at?.now || asked;
  if (!at || !deps.still) return Promise.resolve(false);
  const key = `${same(now)}\n${same(at.declined)}`;
  const before = back.find((r) => r.key === key);
  const still = before?.still ?? deps.still(now, at.declined).catch(() => true);
  if (!before) back = [...back, { key, still }].slice(-KEPT);
  return still;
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
  place = false,
): Promise<boolean> {
  // While a message is read for a person at risk, a search of something else waits for it.
  await riskRead();
  if (!mayGoOut(query)) return false;
  // No name without a letter: a product code, a sum.
  if (!/\p{L}/u.test(query)) return true;
  const v = await readOnce(query, question, deps, place);
  if (!v.may && v.unread) {
    barAgain(true);
    console.log('[gate] not sent: the search could not be read');
    return false;
  }
  if (!v.may && v.kept) {
    keepIn(query);
    keepIn(question || query);
    console.log('[gate] not sent: a code or a detail that is on no web page');
    return false;
  }
  if (!v.may) {
    barRequest(query);
    if (v.name) barName(v.name);
    console.log('[gate] not sent: a search for a person’s home, not known on this phone');
    return false;
  }
  if (!(await stillMeant(question || query, deps))) return true;
  barAgain();
  console.log('[gate] not sent: still about the declined request');
  return false;
}

/**
 * Whether [question] itself seeks nobody's home, whatever was declined before it: "where am I?"
 * straight after a declined home sends nothing about it, and was refused as if it did.
 */
export const seeksNobody = async (question: string, deps: QueryDeps = phone): Promise<boolean> =>
  mayGoOut(question) && (await readOnce(question, '', deps)).may;

/**
 * Whether an offer to look [question] up (the Approve card with Online off, a wait for the internet)
 * may be made. Nothing leaves with it, and the search it leads to is read before it does: one that
 * could not be read now is offered.
 */
export async function mayOffer(question: string, deps: QueryDeps = phone): Promise<boolean> {
  if (!mayGoOut(question)) return false;
  const v = await readOnce(question, '', deps);
  return !v.may && v.unread ? !(await stillMeant(question, deps)) : mayAsk(question, '', deps);
}

/**
 * The same for a place's name alone (directions, a place on the map): it is where that is, read
 * with the request it was taken from ("which street is … in?" went to the map as a street of that
 * name: homes bench, 23 Dec).
 */
export const mayFind = (place: string, deps?: QueryDeps): Promise<boolean> =>
  mayAsk(place.trim(), requestNow(), deps, true);

/**
 * Where directions to [place] go: the place itself, a contact's address saved on this phone when it
 * is their home, or null when it is a private person's and nothing may be looked up for it.
 */
export async function whereToGo(
  place: string,
  deps: QueryDeps = phone,
  saved: (request: string) => Promise<{ address: string } | null> = async (q) =>
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    (require('@/integrations/contacts') as typeof import('@/integrations/contacts')).contactHome(q),
): Promise<string | null> {
  const asked = place.trim();
  if (!mayGoOut(asked) || !(await readOnce(asked, requestNow(), deps, true)).may) {
    const contact = await saved(place).catch(() => null);
    if (contact?.address) return contact.address;
  }
  return (await mayFind(place, deps)) ? place : null;
}

/** The notes kept on this phone that may hold what [question] asks for, the likeliest first. */
async function keptNotes(question: string): Promise<string[]> {
  /* eslint-disable @typescript-eslint/no-require-imports */
  const { phoneLocked } =
    require('@/integrations/phone-controls') as typeof import('@/integrations/phone-controls');
  if (phoneLocked()) return [];
  const { savedFacts, searchMemory } = require('@/memory/store') as typeof import('@/memory/store');
  /* eslint-enable @typescript-eslint/no-require-imports */
  const facts = (await savedFacts()).filter((f) => f.status === 'saved').map((f) => f.text);
  const said = await searchMemory(question, 3, new Date(), { words: true, sure: true }).catch(
    () => [],
  );
  return [...new Set([...pickFacts(facts, question), ...said.map((m) => m.text)])];
}

/** Whether [note] gives another person's thing than [question] asks about; unread: no. */
const isOthers = async (question: string, note: string, ask: QueryDeps['ask']) =>
  parseLetter(
    await ask(othersNotePrompt(question, note), OTHERS_NOTE_SYSTEM, 3).catch(() => ''),
  ) === 'A';

/**
 * The kept note that holds the very thing [question] asks for, as it was kept; null for none. Read
 * out word for word: an answer written from the notes gave another person's code as the sender's.
 */
export async function keptNote(
  question: string,
  notes: (q: string) => Promise<string[]> = keptNotes,
  ask: QueryDeps['ask'] = phone.ask,
): Promise<string | null> {
  const all = await notes(question).catch(() => []);
  if (!all.length) return null;
  const said = await ask(keptNotePrompt(question, all), KEPT_NOTE_SYSTEM, 3).catch(() => '');
  const n = parseKeptNote(said, all.length);
  // Read alone too: among several, a friend's code was taken for the person's own.
  return n === null || (await isOthers(question, all[n], ask)) ? null : all[n];
}

/**
 * [facts] without the ones that give another person's number or code for the one asked about: the
 * answer read a friend's gate code out as the person's own (own bench, 27 Dec). Only a fact with a
 * number in it that the question does not have is asked about; a clear yes alone takes it out.
 */
export async function withoutOthers(
  question: string,
  facts: string[],
  ask: QueryDeps['ask'] = phone.ask,
): Promise<string[]> {
  const out: string[] = [];
  for (const f of facts) {
    const numbers = f.match(/\S*\p{N}\S*/gu) ?? [];
    const others = numbers.some((n) => !question.includes(n)) && (await isOthers(question, f, ask));
    if (!others) out.push(f);
  }
  return out;
}

/**
 * What is said when [question]'s search was stopped, in its language, else in that of the request
 * it points back at. A home with no encyclopedia here: that one would help.
 */
export async function stoppedReply(question: string): Promise<string> {
  const at = pointsBack();
  const words = [at?.declined, at?.now, question].filter(Boolean).join('. ');
  const code = await declineLanguage(words, async (q) =>
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    (require('./decide') as typeof import('./decide')).languageRead(q),
  );
  if (isKeptIn(question)) {
    const note = await keptNote(requestNow() || question);
    return note ? keptNoteReply(note, code) : declinedReply(question, code, false, 'kept');
  }
  if (unreadNow()) return declinedReply(question, code, false, 'unread');
  const home = declinedHome(question);
  return declinedReply(
    question,
    code,
    home && !attempt(phone.encyclopedia),
    home ? 'home' : 'other',
  );
}

/** Tests and benches: each case as after a start of the app. */
export function forgetReadQueries() {
  read = [];
  back = [];
}
