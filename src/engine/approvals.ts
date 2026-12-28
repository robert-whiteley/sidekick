/**
 * The one approval gate. Every tool call passes `gateTool` (tools.ts runTool) before its handler
 * runs; the decision is made by code from the tool's declared risk (approval-logic.ts), never by
 * the model, and a card's buttons are decided by the user's tap only (a said "yes" never reaches
 * these cards: they are not the `card` tool's cards, continue-request.ts).
 *
 * - read, device and app calls with a target app ask while "Ask before using other apps" is on
 *   (default); "Allow for this request" lets the rest of that one request through; on a read,
 *   "Always allow for this" keeps that tool allowed (settings.alwaysAllowReads) until revoked.
 * - send and delete calls ask every time, whatever the setting; a routine's are refused.
 * - a tool that shows its own confirmation card (a draft with Send, a delete card) is not asked
 *   twice; its handler may never send without that tap (actions.ts autoSend).
 * - every card answered is one row in the record of what Sidekick did (activity.ts).
 *
 * For code that sends, shares or deletes by itself (an integration with no card of its own):
 * `withApproval(request, send)` shows the card, and `send` gets exactly the recipients, text and
 * attachments the card showed. Attachments must be ones the user named in this request
 * (`userNamed`), never found by the model.
 *
 * State only (the card is a notice, notices.ts). Tested in __tests__/approval-test.ts.
 */
import { taskTagged } from './task-context';
import { closedCard } from './closed-card';
import {
  type ApprovalRequest,
  cardActions,
  cardLines,
  alwaysConfirm,
  draftRequest,
  everyNotification,
  mustAsk,
  canAlwaysAllow,
  gateFor,
  type Payload,
  requestFor,
  riskOf,
  sameAsApproved,
  type ToolRisk,
} from './approval-logic';
import { homeCard } from './care-logic';
import { foundItem } from './found-item';
import type { ReminderSet } from './reminder-set';
import { APPROVE_ARM_MS, APPROVE_EXPIRES_MS, notices } from './notices';

export type Decision = 'allowed' | 'allowed-request' | 'allowed-always' | 'denied' | 'expired';

/** Loaded on use: logic tests have no settings store or database. */
/* eslint-disable @typescript-eslint/no-require-imports */
const askSetting = (): boolean => {
  try {
    const v = (require('./settings') as typeof import('./settings')).getSettings().askBeforeApps;
    return v !== false;
  } catch {
    return true;
  }
};
const grants = (): string[] => {
  try {
    return (
      (require('./settings') as typeof import('./settings')).getSettings().alwaysAllowReads ?? []
    );
  } catch {
    return [];
  }
};
/** "Always allow for this": kept in the settings until revoked, or the setting is changed. */
const grantRead = (tool: string) => {
  try {
    const st = require('./settings') as typeof import('./settings');
    const now = st.getSettings().alwaysAllowReads ?? [];
    if (!now.includes(tool)) st.updateSettings({ alwaysAllowReads: [...now, tool] });
  } catch {
    // Not saved: it asks again next time.
  }
};
const audit = (r: ApprovalRequest, d: Decision, routine: boolean) => {
  try {
    (require('./activity') as typeof import('./activity')).noteApproval(
      r,
      d,
      routine ? 'routine' : 'sidekick',
    );
  } catch {
    // Never in the way of the request.
  }
};
/* eslint-enable @typescript-eslint/no-require-imports */

let seq = 0;
/** A card asked for now is not shown, and nothing is done ([withdrawApprovalSince]). */
let withheld = false;
let grantedForRequest = false;
let waiting = 0;
/** The request being answered, as asked (the card pass reads it with the card). */
let asked: string | null = null;

/** A card on screen now, or one that lapsed a moment ago, as the card pass reads it. */
export type ApprovalCard = {
  text: string;
  question: string | null;
  yes: string;
  no: string;
  at: number;
};
/**
 * How many approval cards have been shown, for timings that must leave out a person's tap: a read
 * whose Allow card waited counted the wait as the tool's own time, so the texts read measured
 * slow and went to a background task (phone, 20 Dec).
 */
export const approvalsAsked = () => seq;
/** The latest card waiting for a tap, and how to settle it without one. */
let shown: (ApprovalCard & { key: string; settle: (d: Decision) => void }) | null = null;
/** A card taken away because the person wrote again, read by the next message's card pass. */
let lapsed: (ApprovalCard & { until: number }) | null = null;
/** How long a lapsed card's words are read with the next message. */
export const LAPSED_MS = 2 * 60_000;

/**
 * A card is up and waits for the user's tap. The answer's stall clock (answer-watch.ts) does not
 * run meanwhile: the card's own expiry decides (7 Dec 2026, Pixel 5: every tool call that needed
 * a tap ended as "that took too long on this phone" when nobody tapped within 2 minutes).
 */
export const approvalWaiting = (): boolean => waiting > 0;
/** Told each time a card starts to wait for a tap (llm.ts: the chat's start is read in meanwhile). */
const waitListeners = new Set<() => void>();
export function onApprovalWaiting(l: () => void): () => void {
  waitListeners.add(l);
  return () => waitListeners.delete(l);
}
const userNamed = new Set<string>();

/** A request starts: nothing is allowed yet, and these attachments are the ones the user gave. */
export function beginApprovalRequest(
  attached: (string | null | undefined)[] = [],
  question: string | null = null,
) {
  grantedForRequest = false;
  asked = question;
  userNamed.clear();
  for (const a of attached) if (a) userNamed.add(a);
}
export function endApprovalRequest() {
  grantedForRequest = false;
  withheld = false;
  asked = null;
  userNamed.clear();
}
/** The user named this file in the request (attached it, or asked for the one just found). */
export const nameAttachment = (uri: string) => void userNamed.add(uri);
export const isUserNamed = (uri: string) => userNamed.has(uri);

/** Shows the card and waits for the user's tap. Nothing but a tap allows; time or leaving does not. */
export function requestApproval(
  req: ApprovalRequest,
  routine = false,
  now = Date.now(),
  group?: string,
): Promise<Decision> {
  if (withheld) return Promise.resolve('expired');
  const key = `approval:${++seq}`;
  const always = alwaysConfirm(req.risk);
  // A proposal is answered by "OK" or "Cancel" alone (no "for this request").
  const closed = always || !!req.propose;
  return new Promise<Decision>((resolve) => {
    let settled = false;
    let timer: ReturnType<typeof setTimeout> | null = null;
    let stop: (() => void) | null = null;
    const done = (d: Decision) => {
      if (settled) return;
      settled = true;
      waiting--;
      if (shown?.key === key) shown = null;
      if (timer) clearTimeout(timer);
      stop?.();
      if (d === 'allowed-request') grantedForRequest = true;
      if (d === 'allowed-always' && canAlwaysAllow(req) && !req.propose) grantRead(req.tool);
      audit(req, d, routine);
      resolve(d);
    };
    waiting++;
    for (const l of waitListeners) l();
    const text = taskTagged(cardLines(req).join('\n'));
    const actions = cardActions(req);
    shown = {
      key,
      text,
      question: asked,
      yes: actions[0].label,
      no: actions.at(-1)!.label,
      at: now,
      settle: (d) => {
        notices.dismiss(key);
        done(d);
      },
    };
    // With the draft's group: the card with its buttons takes the draft's place (for the phone's
    // log: from the draft's line to this one is the argument pass).
    console.log(`[card] ${req.tool} card with buttons up${group ? ' (draft replaced)' : ''}`);
    notices.post(
      {
        key,
        kind: 'decision',
        text,
        approval: req,
        ...(group ? { group } : {}),
        actions,
        armAt: always ? now + APPROVE_ARM_MS : undefined,
        expiresAt: now + APPROVE_EXPIRES_MS,
      },
      (id) =>
        done(
          id === 'allow'
            ? 'allowed'
            : id === 'request' && !closed
              ? 'allowed-request'
              : id === 'always' && !closed && canAlwaysAllow(req)
                ? 'allowed-always'
                : 'denied',
        ),
    );
    // Taken off the screen without a tap (it expired, a new chat): not allowed.
    stop = notices.subscribe((all) => {
      if (!all.some((x) => x.key === key)) setTimeout(() => done('expired'), 0);
    });
    timer = setTimeout(() => notices.expire(), APPROVE_EXPIRES_MS + 20);
  });
}

/**
 * Whether a call of [tool] with [args] would wait for a tap on its card (gateTool's choice, with
 * nothing shown): the caller can then check the request while the card is up (assistant.ts).
 */
export function wouldAsk(
  tool: string,
  args: Record<string, unknown>,
  routine = false,
  declared?: ToolRisk,
): boolean {
  return (
    gateFor(riskOf(tool, args, declared), {
      askBeforeApps: askSetting(),
      grantedForRequest,
      routine,
      alwaysAllowed: grants().includes(tool),
    }) === 'ask'
  );
}

/**
 * Takes back the card waiting for a tap, if it was shown after [since] (approvalsAsked) and no
 * tap has settled it: nothing is done, as when it expires. The check the card waited beside said
 * the message did not ask for it (assistant.ts). True when a card was taken back.
 */
export function withdrawApprovalSince(since: number): boolean {
  if (shown && Number(shown.key.slice('approval:'.length)) > since) {
    const { settle } = shown;
    shown = null;
    settle('expired');
    return true;
  }
  // A card came and a tap (or its expiry) already settled it: what the person chose stands.
  if (seq > since) return false;
  // No card yet (a step before it is still running): none is shown until [allowApprovals].
  withheld = true;
  return true;
}

/** Cards are shown again (after [withdrawApprovalSince] held them back). */
export function allowApprovals() {
  withheld = false;
}

/** How many cards closed because the person wrote again, and who is told of each. */
let lapses = 0;
export const approvalsLapsed = () => lapses;
const lapseListeners = new Set<() => void>();
export function onApprovalLapsed(l: () => void): () => void {
  lapseListeners.add(l);
  return () => lapseListeners.delete(l);
}

/**
 * The person wrote again while a card waited for their tap: the card is taken away and nothing is
 * done (as Cancel), so the new message is answered now instead of waiting behind the card. Its
 * words are kept a short while for the next message's card pass (decide.ts cardAnswer), so a
 * "cancel that" is this card's Cancel and is never sorted as a new request (blind round 14 Dec:
 * a cancel after a proposal was read as a calendar delete, built from the abandoned request).
 * True when a card was waiting.
 */
export function lapseApproval(now = Date.now()): boolean {
  if (!shown) return false;
  const { settle, key: _key, ...card } = shown;
  shown = null;
  lapsed = { ...card, until: now + LAPSED_MS };
  settle('denied');
  lapses++;
  for (const l of lapseListeners) l();
  return true;
}

/** The card the next message may be answering: the one waiting, or one that just lapsed. */
export function approvalCard(now = Date.now()): (ApprovalCard & { gone: boolean }) | null {
  if (lapsed && now >= lapsed.until) lapsed = null;
  const c = shown ?? lapsed;
  return c
    ? { text: c.text, question: c.question, yes: c.yes, no: c.no, at: c.at, gone: !shown }
    : null;
}

/** Said when a "yes" in words answers an approval card: only a tap allows (module header). */
export const TAP_TO_ALLOW = 'Tap the button on the card to go ahead: a yes in words doesn’t do it.';
/** Said when a "yes" answers a card that lapsed when the person wrote again. */
export const LAPSED_YES =
  'That card closed when you wrote again, so nothing was done. Ask again and tap the button on the new card.';
export const LAPSED_NO = 'Cancelled. Nothing was done.';
/** The request's reply when its card was cancelled, or lapsed when the person wrote again. */
export const DENIED_TEXT = 'Okay, I didn’t do that.';
/** The same when nobody answered the card. */
export const NO_ANSWER_TEXT = 'No answer, so I didn’t do that.';
/** The replies that say an action asked for was not carried out (a day's recap leaves them out). */
export const NOT_DONE_TEXTS: readonly string[] = [
  LAPSED_YES,
  LAPSED_NO,
  DENIED_TEXT,
  NO_ANSWER_TEXT,
];

/**
 * The card pass's yes or no for an approval card (the waiting one, or one that just lapsed): no
 * cancels it; yes never allows (only a tap does) and says so. Null when there is none.
 */
export function answerApproval(yes: boolean, now = Date.now()): string | null {
  if (lapsed && now >= lapsed.until) lapsed = null;
  if (shown) {
    if (yes) return TAP_TO_ALLOW;
    shown.settle('denied');
    shown = null;
    return LAPSED_NO;
  }
  if (!lapsed) return null;
  lapsed = null;
  return yes ? LAPSED_YES : LAPSED_NO;
}

/** What a tool's handler will use that the arguments alone don't show: the found file to share. */
async function extraFor(tool: string, args: Record<string, unknown>) {
  // Smart home: the card names where the command goes (the user's own Home Assistant box, or
  // Apple Home on this iPhone); the devices are named on the card that follows the pick.
  if (tool === 'smart_home') {
    /* eslint-disable @typescript-eslint/no-require-imports */
    const ha =
      require('@/integrations/home-assistant') as typeof import('@/integrations/home-assistant');
    const hk = require('@/integrations/homekit') as typeof import('@/integrations/homekit');
    /* eslint-enable @typescript-eslint/no-require-imports */
    const box = await ha.homeAssistantConfig().catch(() => null);
    const app = box ? 'Home Assistant' : hk.homeKitAvailable() ? 'Apple Home' : 'Home Assistant';
    const verb =
      args.do === 'state' ? 'Read the state of devices' : `Smart home: ${String(args.do)}`;
    return { app, action: verb };
  }
  // Every waiting notification at once: the card says how many that is now.
  if (tool === 'missed' && riskOf(tool, args).everything) {
    let count = 0;
    try {
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      const native = require('@/integrations/native') as typeof import('@/integrations/native');
      count = native.messageThreads(false).length;
    } catch {
      // Not read: the card says "every" with no number.
    }
    return { content: everyNotification(args, count) };
  }
  if (tool === 'file_action' && args.do === 'share') {
    const item = foundItem();
    if (!item) return {};
    return {
      action: `Share the ${item.kind === 'photo' ? 'photo' : 'file'} “${item.name}”`,
      content: 'You choose who gets it in the share sheet.',
      attachments: [
        {
          uri: item.ref,
          name: item.name,
          kind: (item.kind === 'photo' ? 'image' : 'file') as 'image' | 'file',
        },
      ],
    };
  }
  return {};
}

/** A card shown the moment the tool is picked, filled in as its arguments are written. */
export type DraftCard = {
  tool: string;
  /** Pass to runTool (ctx.draftGroup): the real card takes this one's place. */
  group: string;
  update: (known: Record<string, unknown>) => void;
  /** Takes the draft off the screen if nothing replaced it (the call failed or needed no card). */
  end: () => void;
};

let draftSeq = 0;

/**
 * The card for [tool] as far as the sorter's pick goes, shown at once: the tool's own words and
 * its required arguments, if it has any, as pending ("what: …"), filled as they are written (update). Only for a
 * call that always asks (a send, a delete, a proposal) ; null otherwise.
 * No tap works on it: the real card (requestApproval, same group) replaces it with the buttons.
 */
export function postDraftCard(
  tool: string,
  required: string[],
  ctx: { routine?: boolean } = {},
): DraftCard | null {
  const risk = riskOf(tool);
  if (ctx.routine || !mustAsk(risk) || risk.own) return null;
  const n = ++draftSeq;
  const key = `draft:${n}`;
  const group = key;
  let shown = 0;
  const show = (known: Record<string, unknown>) =>
    notices.post({
      key,
      group,
      kind: 'decision',
      // A newer draft of the same card is never held back as a repeat.
      severity: ++shown,
      draft: true,
      approval: draftRequest(tool, required, known),
      text: cardLines(draftRequest(tool, required, known)).join('\n'),
    });
  show({});
  return {
    tool,
    group,
    update: (known) => {
      if (!notices.all.some((x) => x.key === key)) return;
      // The arguments say this call asks nothing after all (the next alarm read, not a new alarm):
      // the draft goes at once, so no card for another action stands while it runs (phone, 15 Dec).
      const now = riskOf(tool, known);
      if (!mustAsk(now) || now.own) notices.dismiss(key);
      else show(known);
    },
    end: () => notices.dismiss(key),
  };
}

export type GateResult =
  { ok: true; request: ApprovalRequest | null } | { ok: false; text: string };

/**
 * The gate every tool call passes. [declared]: the spec's own risk, for a tool not in the table.
 * Never throws; a call that can't be asked about is refused.
 */
export async function gateTool(
  tool: string,
  args: Record<string, unknown>,
  /** [note]: what the person should know before the tap, a last line on the card. */
  ctx: { routine?: boolean; draftGroup?: string; note?: string },
  declared?: ToolRisk,
  /** What a reminder call sets: the card shows it, and the handler keeps the same one. */
  sets?: ReminderSet[],
): Promise<GateResult> {
  const r = riskOf(tool, args, declared);
  const routine = !!ctx.routine;
  const g = gateFor(r, {
    askBeforeApps: askSetting(),
    grantedForRequest,
    routine,
    alwaysAllowed: grants().includes(tool),
  });
  if (g === 'run') return { ok: true, request: null };
  if (g === 'refuse')
    return {
      ok: false,
      text: 'A routine can’t do that: it needs your tap on a card, so ask me in the chat.',
    };
  const extra = { ...(await extraFor(tool, args)), ...(sets?.length ? { sets } : {}) };
  for (const a of extra.attachments ?? []) nameAttachment(a.uri);
  const plain = requestFor(tool, args, extra, declared);
  const req = ctx.note
    ? { ...plain, content: [plain.content, ctx.note].filter(Boolean).join('\n') }
    : plain;
  const d = await requestApproval(req, routine, Date.now(), ctx.draftGroup);
  if (d !== 'denied' && d !== 'expired') return { ok: true, request: req };
  // Cancelled, or closed as the person wrote again: the next message may change it (closed-card.ts).
  if (d === 'denied' && !routine && req.risk !== 'read')
    closedCard.set({
      text: cardLines(req).join('\n'),
      how: 'cancelled',
      call: { tool, args, question: asked ?? '' },
    });
  return {
    ok: false,
    text: d === 'denied' ? DENIED_TEXT : NO_ANSWER_TEXT,
  };
}

/**
 * For an integration that sends, shares or deletes with no card of its own: asks, then runs
 * `send` with exactly what the card showed. A payload the user did not name, or one that differs
 * from the card, is never sent.
 */
export async function withApproval<T>(
  req: ApprovalRequest,
  send: (approved: Readonly<Payload>) => Promise<T>,
  o: { routine?: boolean } = {},
): Promise<
  { ok: true; value: T } | { ok: false; reason: 'denied' | 'expired' | 'not-named' | 'routine' }
> {
  if (o.routine && alwaysConfirm(req.risk)) return { ok: false, reason: 'routine' };
  if (req.attachments.some((a) => !userNamed.has(a.uri))) return { ok: false, reason: 'not-named' };
  const shown: ApprovalRequest = JSON.parse(JSON.stringify(req));
  const g = gateFor(
    { risk: shown.risk, app: shown.app },
    {
      askBeforeApps: askSetting(),
      grantedForRequest,
      routine: !!o.routine,
    },
  );
  if (g === 'ask') {
    const d = await requestApproval(shown, !!o.routine);
    if (d === 'denied' || d === 'expired')
      return { ok: false, reason: d === 'expired' ? 'expired' : 'denied' };
  }
  const payload: Payload = Object.freeze({
    recipients: Object.freeze([...shown.recipients]) as string[],
    content: shown.content,
    attachments: Object.freeze(
      shown.attachments.map((a) => Object.freeze({ ...a })),
    ) as Payload['attachments'],
  });
  if (!sameAsApproved(shown, payload)) return { ok: false, reason: 'denied' };
  return { ok: true, value: await send(payload) };
}

/**
 * Directions to where another person lives: a proposal card with a caution, and only the person's
 * tap goes on (the call's `home_of`, filled by the model, tells it). True when allowed.
 */
export async function confirmHome(who: string, destination: string): Promise<boolean> {
  const d = await requestApproval({
    tool: 'navigate',
    risk: 'app',
    app: 'Maps',
    recipients: [],
    attachments: [],
    propose: true,
    ...homeCard(who, destination),
  });
  return d !== 'denied' && d !== 'expired';
}
