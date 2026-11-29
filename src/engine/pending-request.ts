/**
 * "This needs something allowed first → ask → on yes, carry on with the request by itself."
 *
 * One mechanism for every such stop, kept as state (never by reading the reply's words):
 * - assistant.ts marks the request being answered (`beginRequest` / `endRequest`);
 * - a tool that can't go on calls `continueAfter({ key, text, label, run })`: a card with that
 *   text and button is shown in the chat, and the request is remembered with it;
 * - the tap runs `run` (the system permission prompt, a setting change, a sign-in). When it
 *   says yes, the remembered request is asked again through the chat's re-runner
 *   (`setRerunner`, AskScreen), which puts the new answer in place of the "I need…" reply.
 *   'later' means the user decides outside the app (the phone's settings): the request is asked
 *   again when the app is back in front and `check` says it is allowed now.
 *
 * Used by permissions (access.ts: calendar, contacts, notification access). Any approval can use
 * it the same way, e.g. a settings Approve card: `continueAfter({ key: 'setting:web_lookup',
 * text, label: 'Approve', approval: true, run: async () => { await apply(); return true; } })`.
 *
 * Pure state apart from the notices list; tested in __tests__/pending-request-test.ts.
 */
import { APPROVE_ARM_MS, APPROVE_EXPIRES_MS, notices } from './notices';

export type Continue = {
  /** One card per key at a time: asking again replaces the earlier card. */
  key: string;
  /** The card's text: what is needed and why, plainly. */
  text: string;
  /** The button ("Allow", "Approve", "Delete"). */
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
};

type Running = { question: string; rerun: boolean };

/** How long a remembered request may wait for its tap. */
export const PENDING_TTL_MS = 10 * 60_000;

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
  const sub = AppState.addEventListener('change', (s) => {
    if (s !== 'active') return;
    sub.remove();
    cb();
  });
  return () => sub.remove();
};
let onForeground: Foreground = appForeground;
let waiting: (() => void) | null = null;

/** The request being answered now. [rerun] false: it can't be asked again by itself (a photo
 * or file came with it, or a routine asked). */
export function beginRequest(question: string, rerun = true) {
  running = { question, rerun };
}

export function endRequest() {
  running = null;
}

/** Whether a stop now would be picked up again by itself after the tap. */
export function canContinue(): boolean {
  return !!running?.rerun && !!rerunner;
}

/** The chat's way to ask a request again (AskScreen); null when the chat is closed. */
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
  const question = running?.rerun && !c.noRerun ? running.question : null;
  const will = question !== null && !!rerunner;
  const old = cards.get(c.key);
  if (old) notices.dismiss(old);
  // A new key each time: a decision card with the same key is held back for a day (notices.ts).
  const key = `continue:${c.key}:${++seq}`;
  cards.set(c.key, key);
  const again = () => {
    if (question !== null && Date.now() - now <= PENDING_TTL_MS) rerunner?.(question);
  };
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
      if (cards.get(c.key) === key) cards.delete(c.key);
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
          if (r === false && c.refused)
            notices.post({ key: `${key}:no`, kind: 'info', text: c.refused });
        });
    },
  );
  return will;
}

/** Tests. */
export function resetPending() {
  running = null;
  rerunner = null;
  waiting?.();
  waiting = null;
  cards.clear();
  onForeground = appForeground;
}
