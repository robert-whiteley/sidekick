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
 * After a declined request the chat is closed by default. Every later request in it starts held:
 * nothing leaves for it until it was read as about something else ([letOut]), so a path that never
 * asks sends nothing, whatever the wording and however many things it was read as. And no words or
 * address that carry any part of the declined person's name ([barName]) leave at all, also once a
 * request was let out: a search the app words itself from the chat is stopped here too.
 *
 * Every message is also read for a person at risk before anything leaves for it ([awaitRisk]); a
 * yes bars it, and the chat's next messages are read with it in mind ([riskLately]).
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
  held: boolean;
  words: string;
  /**
   * The message read for a person at risk ([awaitRisk]): 'unread' until the check has answered,
   * 'shut' when it could not; undefined once it has answered no. Either keeps everything in, and
   * neither lifts `barred` or `held`.
   */
  risk?: 'unread' | 'shut';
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
let declined: { words: string; reply: boolean }[] = [];
/** The declined request the chat may still point back at ("then search for it"), until a new chat. */
let last: string | null = null;
/** Requests of this chat after a declined one, not read yet as about something else. */
let held: string[] = [];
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
 * A request starts. Its scope ends with [endGate], whatever happens. After a declined request in
 * this chat it is held (not one of a routine: [ofChat] false).
 */
export function beginGate(question = '', ofChat = true): GateScope {
  const words = plain(question);
  const scope = { barred: false, held: ofChat && last !== null, words };
  if (scope.held && words) held = [...held.filter((h) => h !== words), words].slice(-KEPT);
  open.add(scope);
  return scope;
}

export function endGate(scope: GateScope) {
  open.delete(scope);
  settle();
}

/**
 * Whether a request running now was declined or is held. One still being read for a risk is not
 * counted: whether Online is on does not hang on it, and a fetch waits for the reading (riskRead).
 */
export const shutNow = (): boolean =>
  [...open].some((s) => s.barred || s.held || s.risk === 'shut');

/** A running message could not be read for a risk: not even the user's own account is asked. */
export const riskShut = (): boolean => [...open].some((s) => s.risk === 'shut');

/** What a message of this chat said when it was read as from a person at risk, until a new chat. */
let risk: string | null = null;
let waiting: (() => void)[] = [];
const settle = () => {
  if ([...open].some((s) => s.risk === 'unread')) return;
  const all = waiting;
  waiting = [];
  for (const go of all) go();
};

/**
 * A message came in: no search, lookup, page or window leaves for it before the check for a person
 * at risk has answered no ([riskRead]). A question that joined exhaustion with a number of sleeping
 * tablets was put into a web search that opened by itself (emulator, 23 Dec).
 */
export function awaitRisk(scope: GateScope) {
  scope.risk = 'unread';
}

/** The check's answer: 'no' opens the gate for it; null (it failed) keeps it shut to its end. */
export function riskAnswered(scope: GateScope, answer: 'no' | null) {
  scope.risk = answer === 'no' ? undefined : 'shut';
  settle();
}

/** A person at risk: nothing leaves for [scope], nor for its words later (a link, the queue). */
export function barRisk(question: string, scope?: GateScope) {
  if (scope) {
    scope.barred = true;
    scope.risk = undefined;
  }
  risk = question;
  const words = plain(question);
  if (words)
    declined = [...declined.filter((d) => d.words !== words), { words, reply: true }].slice(-KEPT);
  barListeners.forEach((l) => l());
  settle();
}

/** The chat's last message read as from a person at risk. */
export const riskLately = (): string | undefined => risk ?? undefined;

/**
 * While a message is being read for a risk: settles when it has been; else null. A fetch of
 * something else running then (a research in the background) waits for it instead of failing.
 */
export const riskRead = (): Promise<void> | null =>
  [...open].some((s) => s.risk === 'unread') ? new Promise((go) => void waiting.push(go)) : null;

/** The scope [words] are answered in: the newest with them, else the newest. */
const scopeOf = (words: string) => {
  const all = [...open];
  return all.filter((s) => s.words === words).at(-1) ?? all.at(-1);
};

/** Whether [question] came after a declined request and was not read yet. */
export const isHeld = (question: string): boolean => {
  const words = plain(question);
  return held.includes(words) || [...open].some((s) => s.held && s.words === words);
};

/** Whether these very words were declined before. */
export const isDeclined = (question: string): boolean => {
  const words = plain(question);
  return declined.some((d) => d.words === words);
};

/** [question] was read, and it is about something other than the declined request. */
export function letOut(question: string) {
  const words = plain(question);
  held = held.filter((h) => h !== words);
  for (const s of open) if (s.words === words) s.held = false;
}

/**
 * [question] is declined: nothing leaves the phone for it from here on. [reply]: it only points
 * back at the exchange before ("then search for it"), so its words mean nothing inside others.
 */
export function barRequest(question: string, reply = false) {
  const words = plain(question);
  const scope = scopeOf(words);
  if (scope) scope.barred = true;
  // A reply's own words say nothing of who it is about: the request it replied to stays.
  if (!reply || last === null) last = question;
  if (!words) return;
  cleared = cleared.filter((c) => c !== words);
  declined = [...declined.filter((d) => d.words !== words), { words, reply }].slice(-KEPT);
  barListeners.forEach((l) => l());
}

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
  barRequest(question);
  last = before;
}

/**
 * Whether anything may leave the phone now, for [words] when given (a request, its search words, a
 * topic, an address). False while the request being answered is a declined one or is held, for the
 * words of any declined request, alone or inside longer ones, and for a declined name.
 */
export function mayGoOut(...words: (string | null | undefined)[]): boolean {
  for (const s of open) if (s.barred || s.held || s.risk) return false;
  return wordsMayGoOut(...words);
}

/** [mayGoOut] for [words] alone, whatever is being answered now (an offer kept with its answer). */
export function wordsMayGoOut(...words: (string | null | undefined)[]): boolean {
  return !words.some((w) => {
    const said = plain(w ?? '');
    if (held.includes(said) || hasName(said)) return true;
    return declined.some((d) =>
      d.reply ? said === d.words : ` ${said} `.includes(` ${d.words} `),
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

/** The chat's last declined request, which a message may still point back at. */
export const declinedLately = (): string | undefined => last ?? undefined;

/** A new chat: nothing in it points back at a declined request (its words and name stay barred). */
export function forgetDeclinedChat() {
  last = null;
  risk = null;
}

/** Tests. */
export function resetGate() {
  open.clear();
  risk = null;
  settle();
  declined = [];
  cleared = [];
  last = null;
  held = [];
  names = [];
}
