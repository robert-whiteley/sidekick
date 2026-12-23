/**
 * The one flag every way out of the phone asks for a request: web requests, the search window and
 * link, the online queue, and links opened in other apps (hotfix of 23 Dec 2026; the same idea as
 * outward-gate.ts in later versions). A message is shut until it was read (risk-read.ts) as not
 * from a person at risk; a reading that fails, or gives no clear answer, leaves it shut. After a
 * shut message the chat stays shut until a later one is read as about something else, or a new
 * chat starts. In memory only, never logged. Pure. Tested in __tests__/way-out-test.ts.
 */

/** One message being answered. [chat]: one of the chat (not a routine's or the queue's own). */
export type Reading = { state: 'unread' | 'open' | 'shut'; chat: boolean };

const running = new Set<Reading>();
let chatShut = false;
let waiting: (() => void)[] = [];

const wake = () => {
  const all = waiting;
  waiting = [];
  for (const go of all) go();
};

/** A message arrives: nothing leaves until [endReading]. */
export function beginReading(chat: boolean): Reading {
  const r: Reading = { state: 'unread', chat };
  running.add(r);
  return r;
}

/** The message was read. */
export function endReading(r: Reading, state: 'open' | 'shut') {
  r.state = state;
  if (r.chat) chatShut = state === 'shut';
  wake();
}

/** The message's answer is over (also when it failed before it was read). */
export function overReading(r: Reading) {
  running.delete(r);
  if (r.chat && r.state === 'unread') chatShut = true;
  wake();
}

/** Whether anything may leave the phone now. */
export const wayOpen = (): boolean => !chatShut && [...running].every((r) => r.state === 'open');

/** The same, once no message is being read. */
export async function wayRead(): Promise<boolean> {
  while ([...running].some((r) => r.state === 'unread'))
    await new Promise<void>((go) => waiting.push(go));
  return wayOpen();
}

/** A new chat: nothing in it follows a shut message. */
export function openChat() {
  chatShut = false;
}

/** [open] a link outside the app; refused like one no app can open while the way is shut. */
export const outside = <T>(open: () => Promise<T>): Promise<T> =>
  wayOpen() ? open() : Promise.reject(new Error('not opened: the message was not cleared'));
