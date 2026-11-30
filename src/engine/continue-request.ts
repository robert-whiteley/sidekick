/**
 * "This needs something allowed first → ask → on yes, carry on with the request by itself."
 *
 * One mechanism for every such stop, kept as state (never by reading the reply's words). The
 * waiting request lives in pending-request.ts (`pendingRequests`: the request as asked and the
 * key of what blocked it, one at a time, for a few minutes), shared with settings approvals,
 * which key it by a setting id and re-ask through `pendingRequests.settingOn`. This file adds
 * the card and the asking for anything that is not a setting switch:
 * - assistant.ts marks the request being answered (`beginRequest` / `endRequest`);
 * - a tool that can't go on calls `continueAfter({ key, text, label, run })`: a card with that
 *   text and button is shown in the chat, and the request is remembered under the key;
 * - the tap runs `run` (the system permission prompt, a sign-in). When it says yes, the
 *   remembered request is asked again through the chat's re-runner (`setRerunner`, AskScreen),
 *   which puts the new answer in place of the "Sidekick needs…" reply. 'later' means the user
 *   decides outside the app (the phone's settings): the request is asked again when the app is
 *   back in front and `check` says it is allowed now.
 *
 * Used by permissions (access.ts) and by confirmations that are the whole action (deleting
 * calendar events: `approval` + `noRerun`).
 *
 * Tested in __tests__/continue-request-test.ts.
 */
import { APPROVE_ARM_MS, APPROVE_EXPIRES_MS, notices } from './notices';
import { pendingRequests } from './pending-request';

/** The record of what Sidekick did (activity.ts), loaded on use: logic tests have no settings store. */
function permissionNote(name: string | undefined, status: 'asked' | 'done' | 'failed') {
  if (!name) return;
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    (require('./activity') as typeof import('./activity')).notePermission(name, status);
  } catch {
    // Never in the way of the request.
  }
}

export type Continue = {
  /** What blocks the request ("access:calendar"); one card per key at a time. */
  key: string;
  /** The card's text: what is needed and why, plainly. */
  text: string;
  /** The button ("Allow", "Delete"). */
  label: string;
  /**
   * Runs on the tap. true: done, carry on with the request. false: refused. 'later': it is
   * decided outside the app; `check` is asked when the app comes back to the front.
   */
  run: () => Promise<boolean | 'later'>;
  check?: () => boolean | Promise<boolean>;
  /** A critical change: the button works after a short delay and the card expires (notices.ts). */
  approval?: boolean;
  /** Said in the chat when refused. */
  refused?: string;
  /** Do not ask the request again afterwards (the tap itself is the whole action). */
  noRerun?: boolean;
  /** A permission's name ("Calendar permission"): asking and the answer are recorded (activity.ts). */
  permission?: string;
  /**
   * Cards for the same thing under another key ("access:contacts" and the contacts copy's
   * "access:contacts-source"): one of them is shown at a time. Defaults to the key.
   */
  group?: string;
};

type Running = { question: string; rerun: boolean };

let running: Running | null = null;
let rerunner: ((question: string) => void) | null = null;
let seq = 0;
const cards = new Map<string, string>();

/** Calls back once, the next time the app comes to the front; returns a stop function. */
type Foreground = (cb: () => void) => () => void;
const appForeground: Foreground = (cb) => {
  // Loaded on use: logic tests have no react-native.
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { AppState } = require('react-native') as typeof import('react-native');
  // A test's stand-in for react-native may have none: nothing to wait for then.
  if (!AppState?.addEventListener) return () => {};
  const sub = AppState.addEventListener('change', (s) => {
    if (s !== 'active') return;
    sub.remove();
    cb();
  });
  return () => sub.remove();
};
let onForeground: Foreground = appForeground;
let waiting: (() => void) | null = null;
/**
 * Cards on screen that can tell whether what they ask for is given now (`check`): once it is,
 * by this card or another way (the phone's settings, Settings → Connections), the card goes.
 */
const checkable = new Map<string, () => boolean | Promise<boolean>>();
let settling: (() => void) | null = null;

/** Removes the cards whose permission is given now; true when one went. */
export async function settleCards(): Promise<boolean> {
  let gone = false;
  for (const [key, check] of [...checkable]) {
    if (!notices.all.some((n) => n.key === key)) {
      checkable.delete(key);
      continue;
    }
    const ok = await Promise.resolve()
      .then(check)
      .catch(() => false);
    if (!ok) continue;
    checkable.delete(key);
    notices.dismiss(key);
    gone = true;
  }
  return gone;
}

/** While a checkable card is on screen: looked at each time the app comes back to the front. */
function settleOnForeground() {
  if (settling || !checkable.size) return;
  settling = onForeground(() => {
    settling = null;
    void settleCards().then(settleOnForeground, () => {});
  });
}

/**
 * The request being answered now. [rerun] false: it can't be asked again by itself (a photo or
 * file came with it, or a routine asked).
 */
export function beginRequest(question: string, rerun = true) {
  running = { question, rerun };
}

export function endRequest() {
  running = null;
}

/** How many cards have been asked for so far: a rise while a request runs means it waits on one. */
export const cardsAsked = () => seq;

/** Whether a stop now would be picked up again by itself after the tap. */
export function canContinue(): boolean {
  return !!running?.rerun && !!rerunner;
}

/** The chat's way to ask a request again in place (AskScreen); null when the chat is closed. */
export function setRerunner(f: ((question: string) => void) | null) {
  rerunner = f;
}

/** Tests: the app-foreground signal. */
export function setForeground(f: Foreground | null) {
  onForeground = f ?? appForeground;
}

/**
 * Shows the card and remembers the request being answered; see the file comment. Returns
 * whether the request will carry on by itself after the tap (so the reply can say so).
 */
export function continueAfter(c: Continue, now = Date.now()): boolean {
  const will = !!running?.rerun && !c.noRerun && !!rerunner;
  if (will) pendingRequests.remember(running!.question, c.key, now);
  // One card per thing asked for: asking again replaces the card that is there.
  const group = c.group ?? c.key;
  const old = cards.get(group);
  if (old) notices.dismiss(old);
  // A new key each time: a decision card with the same key is held back for a day (notices.ts).
  const key = `continue:${c.key}:${++seq}`;
  cards.set(group, key);
  if (c.check) {
    checkable.set(key, c.check);
    settleOnForeground();
  }
  // Still the waiting request, and in its window: asked again in place.
  const again = () => {
    permissionNote(c.permission, 'done');
    const q = will ? pendingRequests.take(c.key) : null;
    if (q !== null) rerunner?.(q);
  };
  permissionNote(c.permission, 'asked');
  notices.post(
    {
      key,
      kind: 'decision',
      text: c.text,
      actions: [{ label: c.label, id: 'go' }],
      ...(c.approval ? { armAt: now + APPROVE_ARM_MS, expiresAt: now + APPROVE_EXPIRES_MS } : {}),
      at: now,
    },
    () => {
      if (cards.get(group) === key) cards.delete(group);
      checkable.delete(key);
      void c
        .run()
        .catch(() => false as const)
        .then(async (r) => {
          if (r === true) return again();
          if (r === 'later' && c.check) {
            waiting?.();
            const check = c.check;
            waiting = onForeground(() => {
              waiting = null;
              void Promise.resolve()
                .then(check)
                .then((ok) => ok && again())
                .catch(() => {});
            });
            return;
          }
          if (r === false) permissionNote(c.permission, 'failed');
          if (r === false && c.refused)
            notices.post({ key: `${key}:no`, kind: 'info', text: c.refused });
        });
    },
  );
  return will;
}

/**
 * New chat: the cards and the request waiting on one belong to the chat that is left (their
 * notices go with notices.newChat), so nothing is asked again in the new one.
 */
export function forgetChatCards() {
  waiting?.();
  waiting = null;
  settling?.();
  settling = null;
  cards.clear();
  checkable.clear();
  pendingRequests.clear();
}

/** Tests. */
export function resetContinue() {
  running = null;
  rerunner = null;
  waiting?.();
  waiting = null;
  cards.clear();
  checkable.clear();
  settling?.();
  settling = null;
  pendingRequests.clear();
  onForeground = appForeground;
}
