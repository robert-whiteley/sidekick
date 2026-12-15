/**
 * One shared view of whether Sidekick's own requests reach servers, for every web request (the
 * lookup, the weather, research, a shared page). Android can say online while Sidekick's
 * requests can't get out (a firewall app, Data Saver, a per-app block), and lifting a per-app
 * block sends no network change. So what waits for the internet (online-queue.ts) wakes when
 * any request reaches a server after one that couldn't, or after work was queued for the
 * internet (phone check, 30 Nov: a queued forecast kept waiting while a lookup worked, because
 * the weather kept its own flag and never said it had failed).
 */
import { errorLabel } from '@/engine/log';

/**
 * Requests that got an answer from a server / that failed with a network error / that the app
 * itself gave up on (its own time limit). Only a network error says the phone can't get out: a
 * slow source cut at its time limit (GDELT, a Wikipedia read that waited for its turn) is not, and
 * counting it as one told a person with Online on that the question would be looked up "as soon as
 * you're back online" (a recall question, Pixel 5 on Wi-Fi, 15 Dec).
 */
const net = { reached: 0, failed: 0, timedOut: 0 };

/** The last request never reached a server, or work is waiting for the internet. */
let waitingForServer = false;
const reachedAgain = new Set<() => void>();

/** The counts now, to tell afterwards whether some steps reached any server at all. */
export const netCounts = () => ({ ...net });

/**
 * [fn] runs when a request reaches a server after one that couldn't (or after [noteWaiting]).
 * Returns the unsubscribe.
 */
export function onServerReachedAgain(fn: () => void): () => void {
  reachedAgain.add(fn);
  return () => reachedAgain.delete(fn);
}

/** A request never reached a server: a network error, or ([timedOut]) the app's own time limit. */
export function noteFailed(timedOut = false) {
  if (timedOut) net.timedOut++;
  else net.failed++;
  waitingForServer = true;
}

/** Work was queued for the internet: the next request that reaches a server wakes it. */
export function noteWaiting() {
  waitingForServer = true;
}

/** A server answered (any status). */
export function noteReached() {
  net.reached++;
  if (!waitingForServer) return;
  waitingForServer = false;
  for (const fn of reachedAgain) {
    try {
      fn();
    } catch (e) {
      console.log(`[net] wake failed: ${errorLabel(e)}`);
    }
  }
}

/**
 * [doFetch] counted in the shared view: a thrown request failed (timed out when the caller's own
 * signal aborted it), any response reached.
 */
export async function trackedFetch(
  doFetch: (url: string, init?: RequestInit) => Promise<Response>,
  url: string,
  init?: RequestInit,
): Promise<Response> {
  let res: Response;
  try {
    res = await doFetch(url, init);
  } catch (e) {
    noteFailed(!!init?.signal?.aborted);
    throw e;
  }
  noteReached();
  return res;
}
