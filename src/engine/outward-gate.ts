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
 * Two things are kept, in memory only and never logged:
 * - the request being answered now, once declined: until it ends, no request at all leaves
 *   (`mayGoOut()` with no words: net.ts privateFetch, online-access.ts onlineAllowed);
 * - the words of the declined requests, for what comes after the answer (the web check, a link
 *   tapped later, "Look it up online", the queue): `mayGoOut(words)` is false for them.
 * A new feature that fetches with privateFetch, or opens or offers a search, inherits it;
 * __tests__/outward-gate-test.ts fails for a file that builds a search page without asking here.
 * Pure.
 */

/** A request being answered (assistant.ts answer): barred once it is declined. */
export type GateScope = { barred: boolean };

/** How long a declined request is kept in mind for what the next messages point back at. */
export const DECLINED_LIFE_MS = 30 * 60_000;
/** Declined requests kept: the oldest go first. */
const KEPT = 50;

const open = new Set<GateScope>();
/** Requests read as harmless, for their own steps. */
let cleared: string[] = [];
let declined: { words: string; reply: boolean }[] = [];
/** The declined request the chat may still point back at ("then search for it"). */
let last: { said: string; at: number } | null = null;

const plain = (s: string) =>
  (
    s
      .normalize('NFKC')
      .toLowerCase()
      .match(/[\p{L}\p{M}\p{N}]+/gu) ?? []
  ).join(' ');

/** A request starts. Its scope ends with [endGate], whatever happens. */
export function beginGate(): GateScope {
  const scope = { barred: false };
  open.add(scope);
  return scope;
}

export function endGate(scope: GateScope) {
  open.delete(scope);
}

/**
 * [question] is declined: nothing leaves the phone for it from here on. [reply]: it only points
 * back at the exchange before ("then search for it"), so its words mean nothing inside others.
 */
export function barRequest(question: string, reply = false, now = Date.now()) {
  const scope = [...open].at(-1);
  if (scope) scope.barred = true;
  // A reply's own words say nothing of who it is about: the request it replied to stays.
  if (!reply || !declinedLately(now)) last = { said: question, at: now };
  else last = { said: last!.said, at: now };
  const words = plain(question);
  if (!words) return;
  cleared = cleared.filter((c) => c !== words);
  declined = [...declined.filter((d) => d.words !== words), { words, reply }].slice(-KEPT);
}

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
 * topic). False while the request being answered is a declined one, and for the words of any
 * declined request, alone or inside longer ones.
 */
export function mayGoOut(...words: (string | null | undefined)[]): boolean {
  for (const s of open) if (s.barred) return false;
  return !words.some((w) => {
    const said = plain(w ?? '');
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

/** The chat's last declined request, while a message may still point back at it. */
export function declinedLately(now = Date.now()): string | undefined {
  return last && now - last.at <= DECLINED_LIFE_MS ? last.said : undefined;
}

/** A new chat: nothing in it points back at a declined request (its own words stay barred). */
export function forgetDeclinedChat() {
  last = null;
}

/** Tests. */
export function resetGate() {
  open.clear();
  declined = [];
  cleared = [];
  last = null;
}
