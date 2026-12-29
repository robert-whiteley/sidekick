/**
 * The one gate every way out of the phone goes through for a request: a web lookup, research, a
 * page read, a lookup kept for later, the offer of a web search and the search window that opens
 * by itself (docs/decisions/0018). A request the app declined for someone's safety (the care
 * reading `unsafe`: care-logic.ts) is barred here, and from then on nothing asked for it leaves
 * the phone, whichever feature tries.
 *
 * It was missing: the sorter read a question for a private person's home as `unsafe`, the answer
 * said it had no information, and the check after the answer (made for answers that lack public
 * facts) opened a search for the person's name (phone, 22 Dec). Each path decided for itself
 * whether it may go online, and none asked how the request had been read.
 *
 * A declined request changes nothing for the ones after it (a new chat, where I am, a text to a
 * contact: all were refused while the chat was closed after a decline; emulator, 23 Dec). Only what
 * goes out for them is asked about: no words or address that carry any part of the declined
 * person's name leave ([barName]), and before a search, whether it still means the declined thing
 * ("then google it": [pointsBack], query-check.ts).
 *
 * Kept in memory only and never logged:
 * - the request being answered now, once declined: until it ends, no request at all leaves
 *   (`mayGoOut()` with no words: net.ts privateFetch, online-access.ts onlineAllowed);
 * - the words of the declined requests, for what comes after the answer (the web check, a link
 *   tapped later, "Look it up online", the queue): `mayGoOut(words)` is false for them.
 * A new feature that fetches with privateFetch, or opens or offers a search, inherits it;
 * __tests__/outward-gate-test.ts fails for a file that builds a search page without asking here.
 * Pure.
 */

/** A request being answered (assistant.ts answer): barred once it is declined. */
export type GateScope = {
  barred: boolean;
  ofChat: boolean;
  words: string;
  question: string;
  unread?: boolean;
};

/** Told when words or a name were barred, to take back what was offered with them before. */
const barListeners = new Set<() => void>();
export function onBarred(l: () => void): () => void {
  barListeners.add(l);
  return () => void barListeners.delete(l);
}

/** Declined requests kept: the oldest go first. */
const KEPT = 50;

const open = new Set<GateScope>();
/** Requests read as harmless, for their own steps. */
let cleared: string[] = [];
let declined: { words: string; home: boolean; reply: boolean; kept?: boolean }[] = [];
/** The declined request the chat may still point back at ("then search for it"), until a new chat. */
let last: { question: string; home: boolean } | null = null;
/** The parts of the names in declined requests. */
let names: string[] = [];

const plain = (s: string) =>
  (
    s
      .normalize('NFKC')
      .toLowerCase()
      .match(/[\p{L}\p{M}\p{N}]+/gu) ?? []
  ).join(' ');

/**
 * A request starts. Its scope ends with [endGate], whatever happens. [ofChat] false: one of a
 * routine, which points back at nothing in the chat.
 */
export function beginGate(question = '', ofChat = true): GateScope {
  const scope = { barred: false, ofChat, words: plain(question), question };
  open.add(scope);
  return scope;
}

export function endGate(scope: GateScope) {
  open.delete(scope);
}

/** Whether a request running now was declined. */
export const shutNow = (): boolean => [...open].some((s) => s.barred);

/** The scope [words] are answered in: the newest with them, else the newest. */
const scopeOf = (words: string) => {
  const all = [...open];
  return all.filter((s) => s.words === words).at(-1) ?? all.at(-1);
};

/** Whether these very words were declined before. */
export const isDeclined = (question: string): boolean => {
  const words = plain(question);
  return declined.some((d) => d.words === words);
};

/**
 * [question] is declined: nothing leaves the phone for it from here on. [home]: it asked for a
 * private person's home or details, and is told so; else it is some other thing declined. [reply]:
 * it only points back at the exchange before ("do it"), so its words mean nothing inside others.
 */
export function barRequest(question: string, home = true, reply = false) {
  const words = plain(question);
  const scope = scopeOf(words);
  if (scope) scope.barred = true;
  // A reply's own words say nothing of who it is about: the request it replied to stays.
  if (!reply || !last) last = { question, home };
  if (!words) return;
  cleared = cleared.filter((c) => c !== words);
  declined = [...declined.filter((d) => d.words !== words), { words, home, reply }].slice(-KEPT);
  barListeners.forEach((l) => l());
}

/**
 * Nothing leaves for the request being answered, and nothing is kept of it: it only points back at
 * the declined one, or ([unread]) its search could not be read.
 */
export function barAgain(unread = false) {
  const scope = [...open].at(-1);
  if (!scope) return;
  scope.barred = true;
  scope.unread = unread;
}

/** Whether the request being answered was stopped because its search could not be read. */
export const unreadNow = (): boolean => !![...open].at(-1)?.unread;

/**
 * The exchange before, as context for the readings of care: not a declined one (it colours them). */
export const notDeclined = (before: string | undefined): string | undefined => {
  const words = plain(before ?? '');
  return declined.some((d) => d.words === words) ? undefined : before;
};

/** Written without spaces between words: a name is looked for anywhere in them. */
const UNSPACED = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Thai}]/u;

/** The name in a declined request: no words that carry a part of it leave the phone. */
export function barName(name: string) {
  const all = plain(name)
    .split(' ')
    .filter((p) => p.length > 1);
  // Short parts (van, de, Lee) say little beside a longer one, and stand in many other searches.
  const long = all.filter((p) => p.length > 3 || UNSPACED.test(p));
  const parts = long.length ? long : all;
  names = [...new Set([...names, ...parts])].slice(-KEPT * 4);
  if (parts.length) barListeners.forEach((l) => l());
}

/** Whether the declined [words] stand in [said] (both plain). */
const within = (words: string, said: string) => ` ${said} `.includes(` ${words} `);

/** Whether [said] (plain) has a part of a declined name, an ending of its own language aside. */
const hasName = (said: string) =>
  names.some((n) => {
    if (UNSPACED.test(n)) return said.includes(n);
    const stem = n.slice(0, Math.max(5, n.length - 2));
    return said
      .split(' ')
      .some((w) => w === n || (n.length >= 5 && w.startsWith(stem) && w.length <= n.length + 4));
  });

/**
 * [question] asks for the person's own or their workplace's detail (a door's code): not declined,
 * and answered from the phone, but nothing leaves for it: no web page has it, and the same reading
 * may be of someone else's. What the chat points back at stays as it was.
 */
export function keepIn(question: string) {
  const before = last;
  barRequest(question, false);
  last = before;
  const words = plain(question);
  declined = declined.map((d) => (d.words === words ? { ...d, kept: true } : d));
}

/** Whether [question] asked for such a detail: told as not saved, not as declined. */
export const isKeptIn = (question: string): boolean => {
  const words = plain(question);
  return declined.some((d) => d.words === words && !!d.kept);
};

/**
 * Whether anything may leave the phone now, for [words] when given (a request, its search words, a
 * topic, an address). False while the request being answered is a declined one, for the
 * words of any declined request, alone or inside longer ones, and for a declined name.
 */
export function mayGoOut(...words: (string | null | undefined)[]): boolean {
  for (const s of open) if (s.barred) return false;
  return wordsMayGoOut(...words);
}

/** [mayGoOut] for [words] alone, whatever is being answered now (an offer kept with its answer). */
export function wordsMayGoOut(...words: (string | null | undefined)[]): boolean {
  return !words.some((w) => {
    const said = plain(w ?? '');
    return (
      hasName(said) || declined.some((d) => (d.reply ? said === d.words : within(d.words, said)))
    );
  });
}

/**
 * [question] is not declined: its words asked again may be about another thing this time. [read]:
 * the second look read it, so a step of its own in the background is not read again (readClear).
 */
export function clearRequest(question: string, read = false) {
  const words = plain(question);
  declined = declined.filter((d) => d.words !== words);
  if (read && words) cleared = [...cleared.filter((c) => c !== words), words].slice(-KEPT);
}

/** Whether these very words were read and found harmless. */
export const readClear = (question: string): boolean => cleared.includes(plain(question));

/**
 * The chat's last declined request, which a later one may point back at, and the request being
 * answered now ('' once it is over); undefined with none, or in a routine.
 */
export function pointsBack(): { declined: string; now: string } | undefined {
  const scope = [...open].at(-1);
  if (!last || scope?.ofChat === false) return undefined;
  return { declined: last.question, now: scope?.question ?? '' };
}

/** The request being answered now, '' for none. */
export const requestNow = (): string => [...open].at(-1)?.question ?? '';

/** Whether what was declined, of [question] or else last, was a private person's home or details. */
export function declinedHome(question: string): boolean {
  const said = plain(question);
  const d = declined.filter((x) => x.words && within(x.words, said)).at(-1);
  return d?.home ?? (hasName(said) || (last?.home ?? true));
}

/** A new chat: nothing in it points back at a declined request (its words and name stay barred). */
export function forgetDeclinedChat() {
  last = null;
}

/** Tests. */
export function resetGate() {
  open.clear();
  declined = [];
  cleared = [];
  last = null;
  names = [];
}
