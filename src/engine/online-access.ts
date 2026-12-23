/**
 * Whether this request may go online: Online lookup is on, or the owner allowed it "just this
 * once" for one request that was refused (the Approve card's default button). A one-off grant is
 * state only: it names the request it was given for (the question as asked), opens for that
 * request alone, and is gone when the request ends, so Online lookup stays off and nothing else
 * sent is allowed. Every online-capable tool asks `onlineAllowed()`; no tool reads the setting
 * itself (__tests__/online-once-test.ts fails for one that does).
 * A request declined for someone's safety never may (outward-gate.ts).
 * Pure but for the setting read, which is loaded on use (logic tests have no settings store).
 */
import { mayGoOut } from './outward-gate';

/** Said once after a request that went online on a one-off yes. */
export const ONLINE_ONCE_LINE = 'Looked up online once; online stays off';

/** How long a grant waits for its request to be asked again. */
export const ONCE_WAIT_MS = 2 * 60_000;

type Grant = { question: string; until: number; active: boolean; used: boolean };
let grant: Grant | null = null;

/* eslint-disable @typescript-eslint/no-require-imports */
const settingOn = (): boolean => {
  try {
    return !!(require('./settings') as typeof import('./settings')).getSettings().webLookup;
  } catch {
    return false;
  }
};
/* eslint-enable @typescript-eslint/no-require-imports */

/** The owner chose "Just this once" for [question]: the next asking of it may go online. */
export function grantOnlineOnce(question: string, now = Date.now()) {
  grant = { question: question.trim(), until: now + ONCE_WAIT_MS, active: false, used: false };
}

/** A request starts: a grant made for this very question opens for it. */
export function beginOnlineOnce(question: string, now = Date.now()) {
  if (!grant) return;
  if (now > grant.until) grant = null;
  else if (grant.question === question.trim()) grant.active = true;
}

/**
 * The request is over: a grant that was open ends. True when it was actually used, so the chat
 * can say that online stayed off. A grant not yet asked for stays until its time is up.
 */
export function endOnlineOnce(): boolean {
  if (!grant?.active) return false;
  const used = grant.used;
  grant = null;
  return used;
}

/**
 * The request has to wait for the internet and its one-off yes goes with it (online-queue.ts): the
 * grant is taken out here, true when there was one to take (Online lookup off, grant open).
 */
export function takeOnlineOnceForQueue(): boolean {
  if (!grant?.active || settingOn()) return false;
  grant = null;
  return true;
}

/** Online lookup is on, or this request has the owner's one-off yes; never for a declined request. */
export function onlineAllowed(): boolean {
  if (!mayGoOut()) return false;
  if (settingOn()) return true;
  if (!grant?.active) return false;
  grant.used = true;
  return true;
}

/** Only for tests and a new chat. */
export function clearOnlineOnce() {
  grant = null;
}
