/**
 * Phone actions from the chat: "text Sam I'm late", "add the dentist on Friday at 3 to my
 * calendar", "set a timer for 10 minutes", "what did Jo say?".
 *
 * How the chat uses it (docs/decisions/0008-integrations.md):
 * - The model picks a tool and fills its arguments (decide.ts, tools.ts), which become an intent:
 *   `planIntent(intent)`. `{kind:'reply'}` → say/show the text (already done, or an answer).
 *   `{kind:'draft'}` → show the draft as a card (Send / Edit / Cancel / Open in app) and say
 *   `draftSummary()`.
 * - Card Send → `runAction(draft.id)`; Edit → `drafts.update(id, fields)`; Cancel →
 *   `drafts.cancel(id)`. A spoken answer to a read-back goes through `answerReadBack`.
 * - Cards re-render from `drafts.subscribe` (status: draft → queued/sent/failed, with `note`).
 * - Call `startIntegrations()` once at app start: queued emails go when the phone is online,
 *   and Google Tasks sync runs (when switched on).
 * Nothing is sent to anyone without a Send tap or "send it" on a visible draft.
 */
import { noSuchEvent } from './clarify-logic';
import {
  CLOSED_ADDED,
  CLOSED_AGAIN,
  CLOSED_ASK,
  CLOSED_DONE,
  CLOSED_GONE,
  CLOSED_SAME,
  closedCard,
} from './closed-card';
import { draftButton } from './draft-button';
import { onlyTimeOfDay } from './move-time-logic';
import { type DraftWord, draftWord } from './draft-word';
import { friendlyMessage } from './friendly-error';
import { keptDraftChanged } from './draft-keep';
import { settledMoveDay } from './move-day';
import { Linking, PermissionsAndroid, Platform } from 'react-native';
import { parseWhen } from '@/memory/followup-logic';
import { stoppedReply, whereToGo } from './query-check';
import { onFollowupsChange } from '@/memory/followups';
import * as outbox from '@/memory/outbox';
import { sendToLens } from '@/integrations/lens';
import { syncGoogleTasks } from '@/integrations/google-tasks';
import {
  calendarAllowed,
  deleteEvents,
  findEvent,
  listEvents,
  saveEvent,
} from '@/integrations/calendar';
import {
  deletedLine,
  deletePlan,
  describeEvents,
  describeFree,
  eventsCard,
  freeCard,
  freeSlots,
  type FreeOptions,
  matchEvents,
  MAX_LISTED,
  parseSpan,
  savedLine,
  type Span,
} from '@/integrations/calendar-logic';
import { cancelOwnTimers, ownTimersLeft, startOwnTimer } from './own-timer';
import { daysText } from '@/integrations/alarm-logic';
import { isGone, clockLink, conversationLink, eventLink } from '@/integrations/open-item';
import { findContact } from '@/integrations/contacts';
import { askWhichContact } from './clarify';
import { newContactSummary, parseBirthday } from '@/integrations/contact-edit-logic';
import { gmailAvailable, OfflineError, sendGmail } from '@/integrations/gmail';
import {
  APP_LABEL,
  chooseApp,
  describeThreads,
  readThreads,
  sendMessage,
  threadFor,
} from '@/integrations/messages';
import { iosCall, iosNavigate } from '@/integrations/ios-links';
import { integrationsNative, messageThreads, nowPlaying } from '@/integrations/native';
import { doneText, noneText, notificationsOf } from './missed-logic';
import { iphoneMedia, iphoneNowPlaying } from '@/integrations/media-apps';
import { seekSeconds } from '@/integrations/media-apps-logic';
import {
  canShareFiles,
  fileCardNote,
  hasFiles,
  routeForEmail,
  routeForMessage,
  shareEmail,
  shareMessage,
} from '@/integrations/share';
import { countLabel } from '@/integrations/share-logic';
import type { Intent } from '@/integrations/parse';
import { isOn } from '@/integrations/prefs';
import { type Launch, launchOutcome } from './launch-logic';
import { sendsAtText } from '@/integrations/schedule-logic';
import type {
  Draft,
  DraftKind,
  DraftFieldsByKind,
  ItemLink,
  PlannedAction,
} from '@/integrations/types';
import type { MessageThread } from '@/integrations/native';
import { answerCalls, lastCaller } from '@/integrations/calllog';
import { answerTexts, readMessageSources, textsSince } from '@/integrations/sms';
import type { TelephonyAsk } from '@/integrations/sms-logic';
import type * as Sources from '@/memory/sources';
import { needAccess, needContacts } from './access';
import { notices } from './notices';
import { confirmedMode } from './approval-logic';
import { continueAfter } from './continue-request';
import {
  confirmFromModel,
  confirmPrompt,
  type ConfirmReply,
  type DraftChange,
  editedFields,
  READ_BACK_REPLY_MS,
  READ_BACK_TTL_MS,
  readBackText,
  retimed,
} from './readback-logic';
import { askLlm } from './llm';
import { checkThenRequest } from './permission-guard';
import { getSettings } from './settings';
import { parseTime } from './place-logic';
import { noteDraft, record } from './activity';
import { errorLabel } from './log';
import { chatNo, draftPlace, lastOffer, offerDraft } from './offered';

export type { Draft, PlannedAction } from '@/integrations/types';

// --- Drafts shown in the chat ---

type Listener = (all: Draft[]) => void;

class Drafts {
  private items: Draft[] = [];
  private listeners = new Set<Listener>();

  all(): Draft[] {
    return this.items;
  }
  get(id: string): Draft | undefined {
    return this.items.find((d) => d.id === id);
  }
  /**
   * This chat's drafts still waiting for Send, newest offered last (offered.ts). One from before
   * New chat or a restart has its card's buttons only; a held one needs its tap.
   */
  private openHere(): Draft[] {
    return this.items
      .filter((d) => d.status === 'draft' && !d.held && draftPlace(d.id) !== undefined)
      .sort((a, b) => draftPlace(a.id)! - draftPlace(b.id)!);
  }
  latestOpen(): Draft | undefined {
    return this.openHere().at(-1);
  }
  /** The draft a bare yes means: the thing just offered, with no card or question after it. */
  inFront(): Draft | undefined {
    const d = this.latestOpen();
    return d && draftPlace(d.id) === lastOffer() ? d : undefined;
  }
  /** The draft a send or cancel in [said] is for: one it names, else the one just offered. */
  meantBy(said: string): Draft | undefined {
    return (
      this.openHere()
        .filter((d) => namesDraft(d, said))
        .at(-1) ?? this.inFront()
    );
  }
  put(d: Draft) {
    if (!this.get(d.id) && d.status === 'draft' && !d.held) offerDraft(d.id);
    this.items = [...this.items.filter((x) => x.id !== d.id), d];
    this.emit();
    keptDraftChanged(d.id, d);
  }
  update<K extends DraftKind>(
    id: string,
    fields: Partial<DraftFieldsByKind[K]>,
  ): Draft | undefined {
    const d = this.get(id);
    if (!d || d.status !== 'draft') return d;
    const next = { ...d, fields: { ...d.fields, ...fields } } as Draft;
    this.put({ ...next, title: titleFor(next) } as Draft);
    const now = this.get(id);
    if (now?.held) void outbox.enqueue(id, JSON.stringify(now)).catch(() => {});
    return now;
  }
  cancel(id: string) {
    stopAutoSend(id);
    const d = this.get(id);
    // A failed one too: its card still offers Cancel next to Send again (Pixel 5, 14 Dec: the tap did
    // nothing).
    if (d && (d.status === 'draft' || d.status === 'queued' || d.status === 'failed')) {
      if (d.status === 'queued' || d.held) void outbox.remove(id).catch(() => {});
      if (d.scheduledAt) void sendNotifier?.cancel(id).catch(() => {});
      const cancelled = { ...d, status: 'cancelled' } as Draft;
      this.put(cancelled);
      noteDraft(cancelled);
      noteClosed(cancelled, 'cancelled');
    }
  }
  /** A draft never shown (its change could not be made): gone, with nothing to record. */
  drop(id: string) {
    this.items = this.items.filter((d) => d.id !== id);
    this.emit();
  }
  subscribe(l: Listener): () => void {
    this.listeners.add(l);
    return () => this.listeners.delete(l);
  }
  /** Tests. */
  clear() {
    this.items = [];
  }
  private emit() {
    this.listeners.forEach((l) => l(this.items));
  }
}

export const drafts = new Drafts();

/** Scripts written with no spaces between words: a name is found inside the run of them. */
const UNSPACED = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Thai}]/u;
const wordsOf = (s: string) =>
  s
    .normalize('NFKC')
    .toLocaleLowerCase()
    .split(/[^\p{L}\p{M}\p{N}]+/u)
    .filter(Boolean);

/** Whether [said] names [d]: its person, address or number, or its whole title or subject. */
export function namesDraft(d: Draft, said: string): boolean {
  const words = wordsOf(said);
  const all = ` ${words.join(' ')} `;
  const has = (phrase: string) =>
    !!phrase && (all.includes(` ${phrase} `) || (UNSPACED.test(phrase) && all.includes(phrase)));
  const f = d.fields as { name?: string; to?: string; subject?: string; title?: string };
  const person = wordsOf(f.name ?? '').filter((w) => w.length > 1 || UNSPACED.test(w));
  return (
    person.some(has) || [f.to, f.subject, f.title].some((x) => has(wordsOf(x ?? '').join(' ')))
  );
}

/** What is said when a send or cancel finds no draft it is for. */
export const NO_DRAFT_HERE = 'There is no draft waiting in this chat, so nothing was sent.';
const notMeant = (d: Draft) =>
  `Nothing was sent or cancelled. “${d.title}” is still waiting: name it, or tap its button.`;
const noTarget = () => {
  const d = drafts.latestOpen();
  return { kind: 'reply' as const, text: d ? notMeant(d) : NO_DRAFT_HERE, done: false };
};

/** The card just gone, for the next message (closed-card.ts). */
function noteClosed(d: Draft, how: 'cancelled' | 'done') {
  if (d.kind !== 'lens') closedCard.set({ text: readBackText(d), how, draft: d.id });
}

let seq = 0;
const newId = () => `draft-${Date.now().toString(36)}-${++seq}`;

function when(ms: number, allDay: boolean): string {
  const d = new Date(ms);
  const day = d.toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' });
  return allDay
    ? day
    : `${day}, ${d.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })}`;
}

export function titleFor(d: Draft): string {
  switch (d.kind) {
    case 'message': {
      const f = d.fields;
      const app = f.app === 'auto' ? '' : ` (${APP_LABEL[f.app]})`;
      const files = f.attachments?.length ? `, ${countLabel(f.attachments)}` : '';
      return `${f.replyKey ? 'Reply to' : 'Message to'} ${f.name}${app}${files}`;
    }
    case 'email': {
      const files = d.fields.attachments?.length ? `, ${countLabel(d.fields.attachments)}` : '';
      return `Email to ${d.fields.name}${files}`;
    }
    case 'event':
      return `${d.fields.eventId ? (d.fields.was ? 'Change' : 'Move') : 'Add'} "${d.fields.was ?? d.fields.title}", ${when(d.fields.start, d.fields.allDay)}`;
    case 'call':
      return `Call ${d.fields.name}`;
    case 'lens':
      return 'Send this photo to Google Lens?';
  }
}

/**
 * One sentence the assistant says with the card. It matches what the sending setting does next
 * (autoSend): waits for the tap, counts down, or goes at once.
 */
export function draftSummary(d: Draft, asked?: 'countdown' | 'instant' | 'ask'): string {
  // What autoSend will really do: a message, email or call waits for the tap whatever the
  // sending setting says (approval-logic.ts confirmedMode), so the card must not promise a
  // countdown (Pixel 5: "sent in 5 seconds" on a card that only a tap sent).
  let mode: 'countdown' | 'instant' | 'ask' =
    asked ??
    (d.kind === 'lens'
      ? 'ask'
      : confirmedMode(
          d.kind,
          getSettings().actionSend ?? 'countdown',
          getSettings().askBeforeApps !== false,
          d.kind === 'event' && !!d.fields.invite?.length,
        ));
  // A photo leaves the phone only on the tap: no countdown, no read-back, no "send it" by voice.
  if (d.kind === 'lens')
    return (
      'This is a reverse image search: it sends the photo to Google Lens, outside your phone, and you read the results there (I cannot see them). DuckDuckGo has no reverse image search. Tap ' +
      `${draftButton(d)} to go ahead, or Cancel.`
    );
  // Photos and files are never counted down, read back or sent at once: the card says what goes
  // and who chooses the recipient, and waits for Send.
  if (hasFiles(d)) mode = 'ask';
  const filesNote = fileCardNote(d);
  // Files to another app: the person picks the chat there, so no number is needed first.
  const picksThere =
    d.kind === 'message' &&
    !!d.fields.attachments?.length &&
    routeForMessage(d.fields) !== 'prefilled';
  const noRecipient =
    (d.kind === 'message' && !d.fields.to && !d.fields.replyKey && !picksThere) ||
    (d.kind !== 'event' && d.kind !== 'message' && !d.fields.to);
  const missing = noRecipient
    ? ` I couldn't find ${'name' in d.fields ? d.fields.name : 'them'} in your contacts, so add the ${d.kind === 'email' ? 'address' : 'number'} first.`
    : '';
  const sched = d.scheduledAt
    ? ` It ${sendsAtText(d.scheduledAt, new Date()).replace(/^Sends/, 'sends')}.`
    : '';
  const what = d.kind === 'event' ? 'event' : d.kind;
  const moved = d.kind === 'event' && !!d.fields.eventId;
  if (!noRecipient && mode === 'instant')
    return d.kind === 'event'
      ? moved
        ? 'Saving the change to your calendar now.'
        : 'Adding the event to your calendar now.'
      : d.kind === 'call'
        ? 'Calling now.'
        : `${d.scheduledAt ? 'Scheduling' : 'Sending'} the ${what} now.${sched}`;
  if (!noRecipient && mode === 'countdown') {
    const verb =
      d.kind === 'event' ? (moved ? 'saved' : 'added') : d.kind === 'call' ? 'made' : 'sent';
    return `Here's the ${what}; it's ${d.scheduledAt ? 'scheduled' : verb} in ${AUTO_SEND_MS / 1000} seconds unless you tap Cancel.${sched}`;
  }
  // The button's own label, so the sentence never names one the card does not have.
  const says = d.kind === 'event' || d.kind === 'call' ? '' : ' or say "send it"';
  const verb = `Tap ${draftButton(d)}${says}`;
  return `Here's the ${what}${filesNote ? ` with ${filesNote.what}` : ''}. ${filesNote ? `${filesNote.note} ` : ''}${verb} when it looks right.${sched}${missing}`;
}

function makeDraft<K extends DraftKind>(
  kind: K,
  integration: string,
  fields: DraftFieldsByKind[K],
  now: number,
): Draft {
  const d = {
    id: newId(),
    kind,
    integration,
    fields,
    status: 'draft',
    at: now,
    title: '',
  } as unknown as Draft;
  return { ...d, title: titleFor(d) } as Draft;
}

// --- Planning ---

const off = (what: string) => ({
  kind: 'reply' as const,
  text: `${what} is off in Settings → Connections.`,
  done: false,
});

/** The Allow card (access.ts): the phone's settings open, and the request carries on after. */
const needNotificationAccess = (what: string): PlannedAction => needAccess('notifications', what);

function notOnPhone(): PlannedAction {
  return { kind: 'reply', text: "That isn't possible on this phone yet.", done: false };
}

/** How long the Clock app gets to stop a ringing alarm or timer before it is said it didn't. */
export const RINGING_CHECK_MS = 2500;
/** How long a dismiss gets before another Clock screen is opened. */
const DISMISS_SETTLE_MS = 1000;

/** Whether the ringing stops within [RINGING_CHECK_MS] (checked every quarter second). */
async function stopsRinging(ringing: () => number): Promise<boolean> {
  for (let t = 0; t < RINGING_CHECK_MS; t += 250) {
    await new Promise((r) => setTimeout(r, 250));
    if (ringing() === 0) return true;
  }
  return false;
}

/**
 * Stops whatever alarm or timer is ringing in the Clock app and says whether it stopped: first
 * its notification's own Stop button (Google Clock ignores the dismiss intents, phone check
 * 30 Nov), then [intent] (other Clock apps honour it). Needs notification access to see it.
 */
async function stopRinging(
  native: NonNullable<ReturnType<typeof integrationsNative>>,
  intent: () => boolean,
): Promise<boolean> {
  const ringing = () => native.clockRinging?.() ?? -1;
  if ((native.stopClockRinging?.() ?? 0) > 0 && (await stopsRinging(ringing))) return true;
  return intent() && (await stopsRinging(ringing));
}

/** What iPhone doesn't let an app do, said plainly, with where to do it instead. */
function notOnIphone(what: string, instead: string): PlannedAction {
  if (Platform.OS !== 'ios') return notOnPhone();
  return { kind: 'reply', text: `iPhone doesn't let apps ${what}. ${instead}`, done: false };
}

function timerLength(total: number): string {
  const mins = Math.floor(total / 60);
  const secs = total % 60;
  return [mins ? `${mins} minute${mins === 1 ? '' : 's'}` : '', secs ? `${secs} seconds` : '']
    .filter(Boolean)
    .join(' ');
}

const pad = (n: number) => String(n).padStart(2, '0');

/** Runs actions that send nothing to anyone (alarms, media, maps) and drafts the rest. */
/** A parsed or model-chosen intent → its draft card or reply (the tool router uses it too). */
export const planIntent = (intent: Intent, now = new Date()) => fromIntent(intent, now);

async function fromIntent(intent: Intent, now: Date): Promise<PlannedAction | null> {
  const native = integrationsNative();
  const t = now.getTime();
  switch (intent.type) {
    case 'sendIt': {
      const d = intent.id ? drafts.get(intent.id) : drafts.inFront();
      if (!d) return noTarget();
      const done = await runAction(d.id);
      return {
        kind: 'reply',
        text: done.status === 'failed' ? `Not sent: ${done.note}` : (done.note ?? 'Done.'),
      };
    }
    case 'cancelIt': {
      const d = intent.id ? drafts.get(intent.id) : drafts.inFront();
      if (!d) return noTarget();
      drafts.cancel(d.id);
      return { kind: 'reply', text: 'Cancelled.' };
    }
    case 'showAlarms': {
      if (!native?.showClock) return notOnIphone('open the Clock app', 'Open the Clock app.');
      return {
        kind: 'reply',
        text: native.showClock('alarms')
          ? 'Your alarms are open in the Clock app. Android doesn’t let other apps read them, so I can’t list them here.'
          : 'Your phone has no alarm app I can use.',
      };
    }
    case 'showTimers': {
      if (!native && Platform.OS === 'ios') {
        const left = await ownTimersLeft(t).catch(() => null);
        return {
          kind: 'reply',
          text: !left
            ? 'I couldn’t read the timers just now.'
            : left.length
              ? left.map((x) => `${x.label || 'Timer'}: ${timerLength(x.seconds)} left.`).join('\n')
              : 'Sidekick has no timer running. A timer in the Clock app is shown there.',
        };
      }
      // Android has no way to read the Clock app's timers: said, with the timers a tap away.
      const link = clockLink('timers');
      return {
        kind: 'reply',
        text: 'Android doesn’t let other apps read timers, so I can’t say if one is running or how long is left. The Clock app shows them.',
        links: link ? [link] : undefined,
      };
    }
    case 'snoozeAlarm': {
      if (!native?.snoozeAlarm)
        return notOnIphone('snooze Clock alarms', 'Snooze it on the alarm.');
      if (!isOn('alarms', 'set')) return off('Alarms and timers');
      const ok = native.snoozeAlarm();
      return {
        kind: 'reply',
        done: ok,
        text: ok
          ? 'I asked your Clock app to snooze the ringing alarm.'
          : 'Your phone has no alarm app I can use.',
      };
    }
    case 'cancelAlarm': {
      if (!native?.dismissAlarm)
        return notOnIphone('change Clock alarms', 'Turn it off in the Clock app.');
      if (!isOn('alarms', 'set')) return off('Alarms and timers');
      const at = intent.hour === null ? '' : ` ${pad(intent.hour)}:${pad(intent.minute ?? 0)}`;
      const ringing = native.clockRinging?.() ?? -1;
      // One was ringing: said only once it has stopped (or that it hasn't).
      if (ringing === 1 && intent.hour === null) {
        const stopped = await stopRinging(native, () => native.dismissAlarm!(-1, 0));
        const alarms = clockLink('alarms');
        return {
          kind: 'reply',
          done: stopped,
          text: stopped
            ? 'The ringing alarm is turned off.'
            : 'Your Clock app didn’t let me turn off the ringing alarm. Tap Dismiss on it.',
          links: alarms ? [alarms] : undefined,
        };
      }
      const ok = native.dismissAlarm(intent.hour ?? -1, intent.minute ?? 0);
      const link = ok ? clockLink('alarms') : undefined;
      return {
        kind: 'reply',
        done: ok,
        text: ok
          ? `I asked your Clock app to turn off the${at || ' next'} alarm. If it asks which one, choose it there.`
          : 'Your phone has no alarm app I can use.',
        links: link ? [link] : undefined,
      };
    }
    case 'alarm': {
      if (!native) return notOnPhone();
      if (!isOn('alarms', 'set')) return off('Alarms and timers');
      const days = intent.days ?? [];
      const ok = native.setAlarm(intent.hour, intent.minute, intent.label, days);
      const link = ok ? clockLink('alarms') : undefined;
      return {
        kind: 'reply',
        done: ok,
        text: ok
          ? `Alarm set for ${pad(intent.hour)}:${pad(intent.minute)}${days.length ? ` ${daysText(days)}` : ''}${intent.label ? ` (${intent.label})` : ''} in your Clock app.`
          : 'Your phone has no alarm app I can use.',
        links: link ? [link] : undefined,
      };
    }
    case 'timer': {
      if (!native && Platform.OS === 'ios') {
        if (!isOn('alarms', 'set')) return off('Alarms and timers');
        const ok = await startOwnTimer(intent.seconds, intent.label).catch(() => false);
        return {
          kind: 'reply',
          done: ok,
          text: ok
            ? `Timer set for ${timerLength(intent.seconds)}${intent.label ? ` (${intent.label})` : ''}. iPhone doesn’t let apps use the Clock’s timers, so Sidekick notifies you when it ends: a silent switch or Focus can mute it.`
            : 'Timers need notifications: allow them for Sidekick in Settings.',
        };
      }
      if (!native) return notOnPhone();
      if (!isOn('alarms', 'set')) return off('Alarms and timers');
      const ok = native.setTimer(intent.seconds, intent.label);
      const len = timerLength(intent.seconds);
      const link = ok ? clockLink('timers') : undefined;
      return {
        kind: 'reply',
        done: ok,
        text: ok
          ? `Timer set for ${len}${intent.label ? ` (${intent.label})` : ''} in your Clock app.`
          : 'Your phone has no timer app I can use.',
        links: link ? [link] : undefined,
      };
    }
    case 'cancelTimer': {
      if (!native && Platform.OS === 'ios') {
        const n = await cancelOwnTimers().catch(() => 0);
        return {
          kind: 'reply',
          done: n > 0,
          text: n
            ? `Cancelled ${n === 1 ? 'your timer' : `${n} timers`}.`
            : 'Sidekick has no timer running. A timer in the Clock app is stopped there.',
        };
      }
      if (!native?.cancelTimer)
        return notOnIphone('stop Clock timers', 'Stop it in the Clock app.');
      if (!isOn('alarms', 'set')) return off('Alarms and timers');
      const timers = clockLink('timers');
      const ringing = native.clockRinging?.() ?? -1;
      // Ringing (seen through notification access): dismissed, and checked that it stopped
      // (phone check, 30 Nov: "stopped" was said while the Clock's Firing notification stayed).
      if (ringing === 1) {
        if (await stopRinging(native, () => native.dismissTimer?.() ?? false))
          return { kind: 'reply', done: true, text: 'The ringing timer is stopped.' };
        native.showClock?.('timers');
        return {
          kind: 'reply',
          done: false,
          text:
            'Your Clock app didn’t let me stop the ringing timer. Tap Stop on its ' +
            'notification, or in the timers I opened.',
          links: timers ? [timers] : undefined,
        };
      }
      if (ringing === 0) {
        const opened = native.showClock?.('timers') ?? native.cancelTimer();
        return {
          kind: 'reply',
          done: false,
          text: opened
            ? 'No timer is ringing. Android doesn’t let apps cancel a timer that is counting ' +
              'down, so your timers are open: cancel each one there.'
            : 'Your phone has no timer app I can use.',
        };
      }
      // No notification access: whether it stopped can't be seen, so it isn't claimed. The
      // timers open a moment after the dismiss: started straight after, the Clock screen could
      // cut the dismiss short (the Firing notification stayed, phone check 30 Nov).
      let ok: boolean;
      if (native.dismissTimer && native.showClock) {
        native.dismissTimer();
        await new Promise((r) => setTimeout(r, DISMISS_SETTLE_MS));
        ok = native.showClock('timers');
      } else ok = native.cancelTimer();
      return {
        kind: 'reply',
        done: false,
        text: ok
          ? 'I’ve asked the Clock to stop it; if it’s still ringing, tap Stop.'
          : 'Your phone has no timer app I can use.',
        links: ok && timers ? [timers] : undefined,
      };
    }
    case 'navigate': {
      // Where a private person lives is looked up by no maps app either (query-check.ts).
      // a saved contact's home is their address in the contacts.
      const to = await whereToGo(intent.destination);
      if (to === null)
        return { kind: 'reply', done: false, text: await stoppedReply(intent.destination) };
      intent = { ...intent, destination: to };
      if (!native && Platform.OS === 'ios') return iosNavigate(intent.destination, intent.mode);
      if (!native) return notOnPhone();
      if (!isOn('maps', 'navigate')) return off('Directions');
      const ok = native.navigate(intent.destination, intent.mode);
      return {
        kind: 'reply',
        done: ok,
        text: ok ? `Opening directions to ${intent.destination}.` : 'No maps app is installed.',
      };
    }
    case 'media': {
      if (!isOn('media', 'control')) return off('Media control');
      if (!native && Platform.OS === 'ios') return iphoneMedia(intent.cmd, intent.seconds);
      if (!native) return notOnIphone('control music playing in other apps', 'Use Control Center.');
      if (!native.notificationAccess()) return needNotificationAccess('control music');
      if (intent.cmd === 'forward' || intent.cmd === 'back') {
        if (!native.mediaSeek) return notOnPhone();
        const secs = seekSeconds(intent.seconds);
        const ok = native.mediaSeek((intent.cmd === 'back' ? -1 : 1) * secs * 1000);
        return {
          kind: 'reply',
          done: ok,
          text: ok
            ? `Jumped ${intent.cmd === 'back' ? 'back' : 'ahead'} ${secs} seconds.`
            : "Nothing is playing that I can jump in (live streams and some apps don't allow it).",
        };
      }
      const ok = native.mediaCommand(intent.cmd);
      return { kind: 'reply', done: ok, text: ok ? 'Done.' : 'Nothing is playing.' };
    }
    case 'nowPlaying': {
      if (!isOn('media', 'nowPlaying')) return off("Saying what's playing");
      if (!native && Platform.OS === 'ios') return iphoneNowPlaying();
      if (!native) return notOnPhone();
      if (!native.notificationAccess()) return needNotificationAccess("tell you what's playing");
      const np = nowPlaying();
      if (!np || !np.title) return { kind: 'reply', text: 'Nothing is playing.' };
      return {
        kind: 'reply',
        text: `${np.playing ? 'Playing' : 'Paused'}: ${np.title}${np.artist ? ` by ${np.artist}` : ''}${np.album ? `, from ${np.album}` : ''} (${np.app}).`,
      };
    }
    case 'readNotifications': {
      if (!native) return notOnPhone();
      if (!isOn('notifications', 'read')) return off('Reading notifications');
      if (!native.notificationAccess()) return needNotificationAccess('read your notifications');
      return {
        kind: 'reply',
        text: describeThreads(messageThreads(false), null, 8).replace(
          'No new messages.',
          'No notifications.',
        ),
      };
    }
    case 'missed': {
      if (!native) return notOnPhone();
      if (!isOn('notifications', 'read')) return off('Reading notifications');
      if (!native.notificationAccess()) return needNotificationAccess('tell you what you missed');
      // Loaded when asked: the model module needs the native engine.
      const { catchMeUp } = await import('./catch-up');
      return {
        kind: 'reply',
        text: await catchMeUp({
          now: Date.now(),
          since: intent.since,
          offRecord: !!intent.offRecord,
          live: messageThreads(false),
          // Texts too, when they can be read: "did anyone write to me?" is both (sms.ts).
          texts: (from) => textsSince(from),
        }),
      };
    }
    case 'notificationsDo': {
      if (!native) return notOnPhone();
      if (!isOn('notifications', 'read')) return off('Reading notifications');
      if (!native.notificationAccess()) return needNotificationAccess('clear your notifications');
      if (!native.dismissNotifications || !native.snoozeNotifications) return notOnPhone();
      // Only what Sidekick may read (the user's list of apps) can be cleared: the same
      // notifications it would have read out, matched to the app or person named.
      const hit = notificationsOf(messageThreads(false), intent.who);
      const keys = hit.map((t) => t.key);
      const done =
        intent.do === 'clear'
          ? native.dismissNotifications(keys)
          : native.snoozeNotifications(keys, intent.minutes);
      if (!done)
        return {
          kind: 'reply',
          text: noneText(
            intent.do,
            intent.who,
            messageThreads(false).map((t) => t.app),
          ),
        };
      return { kind: 'reply', text: doneText(intent.do, done, intent.who, intent.minutes) };
    }
    case 'readMessages': {
      if (!native) return notOnPhone();
      // One source with the texts tool (sms.ts readMessageSources): the chat notifications and,
      // with SMS access granted, the texts, merged and labelled. Notification access is asked
      // for only when neither can be read (phone and emulator, 15 Dec: with SMS access and real
      // texts, "new texts" sorted here asked for notification access instead of reading them).
      const merged = await readMessageSources(
        { type: 'texts', name: intent.name, last: false, unread: false, range: null },
        'chats',
        t,
      );
      if (merged !== null) return { kind: 'reply', text: merged };
      if (!isOn('messages', 'read')) return off('Reading messages');
      return needNotificationAccess('read your messages');
    }
    case 'reply': {
      if (!native) return notOnPhone();
      if (!isOn('messages', 'reply')) return off('Replying to messages');
      if (!native.notificationAccess()) return needNotificationAccess('reply to messages');
      // One whose text and sender the phone hides is nobody to answer.
      const threads = readThreads().filter((x) => !x.hidden);
      // A bare "reply …" right after a message was read aloud answers that one.
      const heard = !intent.name ? lastReadThread(t) : null;
      const thread =
        (heard && threads.find((x) => x.key === heard.key && x.canReply)) ||
        threadFor(threads, intent.name);
      if (!thread) {
        if (!intent.name) return { kind: 'reply', text: 'There is no message to reply to.' };
        return fromIntent(
          { type: 'message', name: intent.name, text: intent.text, app: 'auto' },
          now,
        );
      }
      const app = chooseApp('auto', thread.sender, [thread]);
      const draft = makeDraft(
        'message',
        'messages',
        {
          name: thread.conversation || thread.sender,
          to: null,
          text: intent.text,
          app,
          replyKey: thread.key,
        },
        t,
      );
      drafts.put(draft);
      return { kind: 'draft', draft };
    }
    case 'message': {
      // The iPhone sends nothing by itself: Messages and the share sheet open (share.ts).
      if (!native && !canShareFiles()) return notOnPhone();
      if (!isOn('messages', 'compose')) return off('Writing messages');
      // Two contacts fit the name: asked which, the reply comes back as the person (clarify.ts).
      const which = await askWhichContact(
        'message',
        { to: intent.name, text: intent.text, app: intent.app },
        intent.name,
      );
      if (which) return { kind: 'reply', text: which };
      const c = await findContact(intent.name).catch(() => null);
      const draft = makeDraft(
        'message',
        'messages',
        {
          name: c?.name ?? intent.name,
          to: c?.phones[0] ?? null,
          text: intent.text,
          app: intent.app,
          ...(intent.attachments ? { attachments: intent.attachments } : {}),
        },
        t,
      );
      drafts.put(draft);
      return { kind: 'draft', draft };
    }
    case 'email': {
      const which = await askWhichContact(
        'email',
        { to: intent.name, subject: intent.subject, body: intent.body },
        intent.name,
      );
      if (which) return { kind: 'reply', text: which };
      const c = await findContact(intent.name).catch(() => null);
      const draft = makeDraft(
        'email',
        'email',
        {
          name: c?.name ?? intent.name,
          to: c?.emails[0] ?? null,
          subject: intent.subject,
          body: intent.body,
          ...(intent.attachments ? { attachments: intent.attachments } : {}),
        },
        t,
      );
      drafts.put(draft);
      return { kind: 'draft', draft };
    }
    case 'call': {
      if (!native && Platform.OS !== 'ios') return notOnPhone();
      const which = await askWhichContact('call', { to: intent.name }, intent.name);
      if (which) return { kind: 'reply', text: which };
      const c = await findContact(intent.name).catch(() => null);
      const draft = makeDraft(
        'call',
        'calls',
        { name: c?.name ?? intent.name, to: c?.phones[0] ?? null },
        t,
      );
      drafts.put(draft);
      return { kind: 'draft', draft };
    }
    case 'event': {
      if (!isOn('calendar', 'write')) return off('Adding events');
      const draft = makeDraft(
        'event',
        'calendar',
        {
          title: intent.title,
          start: intent.start,
          end: intent.end,
          allDay: intent.allDay,
          location: intent.location,
          ...(intent.repeat ? { repeat: intent.repeat } : {}),
          ...(intent.remind != null ? { remind: intent.remind } : {}),
          ...(intent.calendar ? { calendar: intent.calendar } : {}),
          ...(intent.invite?.length ? { invite: intent.invite } : {}),
        },
        t,
      );
      drafts.put(draft);
      return { kind: 'draft', draft };
    }
  }
}

/**
 * "What train is this?" with a photo: a card that shows the photo and waits. Nothing leaves the
 * phone until Search with Google Lens is tapped (runAction → lens.ts).
 */
export function planLens(photo: string, now: Date): PlannedAction {
  const draft = makeDraft('lens', 'lens', { photo }, now.getTime());
  drafts.put(draft);
  return { kind: 'draft', draft };
}

/** Texts and call history (sms.ts, calllog.ts); needs Sidekick as the default assistant. */
export async function planTelephony(tel: TelephonyAsk, now: Date): Promise<PlannedAction | null> {
  if (!integrationsNative()) return null;
  const t = now.getTime();
  if (tel.type === 'texts') return answerTexts(tel, t);
  if (tel.type === 'calls') return answerCalls(tel, t);
  const caller = await lastCaller(t);
  if ('kind' in caller) return caller;
  const draft = makeDraft('call', 'calls', { name: caller.name, to: caller.to }, t);
  drafts.put(draft);
  return { kind: 'draft', draft };
}

/** Whether the calendar can be read and holds no event of the name [what] (none said: false). */
export async function noEventNamed(what: string, now: Date): Promise<boolean> {
  if (!what.trim() || !isOn('calendar', 'write')) return false;
  if (!(await calendarAllowed(false).catch(() => false))) return false;
  return (await findEvent(what, now.getTime()).catch(() => undefined)) === null;
}

/**
 * "Move the dentist to 4pm", "rename my 3pm meeting to Budget review", "the dentist is at Smile
 * Clinic now": [what] and [when] as the model read them (tools.ts), with a new title or place.
 * A card shows the changed event; nothing is saved until Save.
 */
export async function moveEventTo(
  what: string,
  when: string,
  now: Date,
  change: { title?: string; place?: string } = {},
): Promise<PlannedAction | null> {
  if (!isOn('calendar', 'write'))
    return { kind: 'reply', text: 'Changing events is off in Settings → Connections.' };
  const other = !!change.title || !!change.place;
  const to = when.trim() ? parseWhen(when, now) : null;
  if (!to && (when.trim() || !other))
    return { kind: 'reply', text: `When should "${what}" move to? Say a day and time.` };
  if (!(await calendarAllowed(false)))
    return needAccess('calendar', 'move events in your calendar');
  const ev = await findEvent(what, now.getTime());
  if (!ev) return { kind: 'reply', text: noSuchEvent(what) };
  const len = ev.end - ev.start;
  // Only a time of day said ("to 4"): the event stays on its own day.
  const at = to && !to.allDay ? new Date(to.at) : null;
  const start = !to
    ? ev.start
    : at && onlyTimeOfDay(when, now)
      ? new Date(ev.start).setHours(at.getHours(), at.getMinutes(), 0, 0)
      : to.allDay && !ev.allDay
        ? new Date(
            new Date(to.at).setHours(
              new Date(ev.start).getHours(),
              new Date(ev.start).getMinutes(),
            ),
          ).getTime()
        : to.at;
  const draft = makeDraft(
    'event',
    'calendar',
    {
      title: change.title || ev.title,
      start,
      end: start + len,
      allDay: ev.allDay,
      location: change.place || ev.location,
      eventId: ev.id,
      was: to ? undefined : ev.title,
    },
    now.getTime(),
  );
  drafts.put(draft);
  return { kind: 'draft', draft };
}

/**
 * "What's Mia's number?": from the contacts copy, with a button that opens the contact. Contacts
 * not connected yet: the Allow card asks, reads them and the request carries on (access.ts).
 */
export async function contactNumber(name: string): Promise<PlannedAction> {
  if (!getSettings().sourceContacts) return needContacts('look up numbers in your contacts');
  // Loaded on use: the memory database opens with it.
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { contactDetails, contactLinks } = require('@/memory/sources') as typeof Sources;
  return {
    kind: 'reply',
    text: await contactDetails(name),
    links: await contactLinks(name).catch(() => []),
  };
}

/**
 * "Save Mia's number, 07700 900123": a card states exactly what will be saved and the tap saves
 * it straight into the phone's contacts (contact-edit.ts; the permission is asked on the tap the
 * first time). When Sidekick can't write contacts (the permission refused or not in this build,
 * or the switch off), the phone's own new-contact screen opens with the details filled in and the
 * user saves it there (that screen is the confirmation). The reply says only what happened.
 * Android and iPhone.
 */
export async function addContact(
  name: string,
  phone: string,
  email: string,
  more: { address?: string; birthday?: string } = {},
): Promise<PlannedAction> {
  const address = more.address?.trim() ?? '';
  const birth = more.birthday ? parseBirthday(more.birthday) : null;
  if (more.birthday?.trim() && !birth)
    return { kind: 'reply', text: 'Say the birthday as a day and month, like 12 March.' };
  if (!phone.trim() && !email.trim() && !address && !birth)
    return { kind: 'reply', text: `What is ${name}'s number or email?` };
  const n = {
    name: name.trim(),
    phone: phone.trim(),
    email: email.trim(),
    address,
    birthday: birth,
  };
  // Loaded on use: native modules.
  /* eslint-disable @typescript-eslint/no-require-imports */
  const edit =
    require('@/integrations/contact-edit') as typeof import('@/integrations/contact-edit');
  /* eslint-enable @typescript-eslint/no-require-imports */
  const card = await edit.planSaveContact(n);
  if (card) return card;
  const who = n.name;
  const what = newContactSummary(n);
  let shown: Launch<boolean>;
  try {
    // Settles only when the screen is closed: a failure to open shows within moments.
    shown = await launchOutcome(edit.presentNewContact(n));
  } catch (error) {
    shown = { state: 'failed', error };
  }
  if (shown.state === 'open')
    return {
      kind: 'reply',
      done: true,
      text: `Your Contacts app is open with ${what} filled in, so tap Save there to keep it.`,
    };
  if (shown.state === 'closed')
    return shown.value
      ? { kind: 'reply', done: true, text: `Saved ${what} in your contacts.` }
      : { kind: 'reply', done: false, text: `The Contacts screen closed without saving ${who}.` };
  return {
    kind: 'reply',
    done: false,
    text: `I couldn't open your Contacts app to save ${who}, and Sidekick isn't allowed to save contacts itself. You can allow changing contacts in Settings → Connections → Contacts.`,
  };
}

/** How far ahead "when is my dentist?" looks when no day is said. */
const CALENDAR_AHEAD_MS = 366 * 86_400_000;

/**
 * "What's on my calendar tomorrow?", "When is my dentist?": read from the phone's calendar now
 * and said exactly (calendar-logic.ts), with a button for each event that opens it in the
 * calendar app. [when]: the day or span as said; [about]: an event's name, if one was named.
 */
export async function readCalendar(
  when: string,
  about: string,
  now: Date,
): Promise<PlannedAction | null> {
  if (!isOn('calendar', 'read')) return off('Reading your calendar');
  if (!(await calendarAllowed(false))) return needAccess('calendar', 'read your calendar');
  const t = now.getTime();
  const said = parseSpan(when, now);
  // No day said: a named event is looked for over the coming year, anything else over a week.
  const span: Span =
    said ??
    (about.trim()
      ? { from: t, to: t + CALENDAR_AHEAD_MS, label: 'in the coming year' }
      : { from: t, to: t + 7 * 86_400_000, label: 'in the next 7 days' });
  const all = await listEvents(span.from, span.to);
  const events = matchEvents(all, about);
  // A named thing with no day that isn't in the calendar ("when does my car registration run
  // out?") may be in memory instead: null lets the normal answer look there.
  if (!events.length && about.trim() && !said) return null;
  // A day was said and the name matched nothing, but the day has events: the name was likely read
  // into the question ("What's on my calendar next Wednesday?"). Say so and list the day's events.
  if (!events.length && about.trim() && said && all.length) {
    const dayCard = eventsCard(all, span, '', (e) => eventLink(e.id, e.title).open);
    return {
      kind: 'reply',
      text: `Nothing in my calendar matched \u201c${about.trim()}\u201d. ${describeEvents(all, span, '')}`,
      links: all.slice(0, MAX_LISTED).map((e) => eventLink(e.id, e.title)),
      ...(dayCard ? { card: dayCard } : {}),
    };
  }
  const card = eventsCard(events, span, about.trim(), (e) => eventLink(e.id, e.title).open);
  return {
    kind: 'reply',
    text: describeEvents(events, span, about.trim()),
    links: events.slice(0, MAX_LISTED).map((e) => eventLink(e.id, e.title)),
    ...(card ? { card } : {}),
  };
}

/**
 * "When am I free on Thursday?", "Find me a free hour this week": the gaps between the phone's
 * calendar events, worked out in code (calendar-logic.ts freeSlots) and said exactly, with the
 * hours that were searched. Working hours from Settings (work_hours) when the user set them.
 * [when]: the day or span as said (none: the next 7 days); [minutes]: the length wanted;
 * [after]/[before]: a part of the day, as 24-hour times.
 */
export async function readFreeTime(
  when: string,
  now: Date,
  ask: { minutes?: number; after?: string; before?: string } = {},
): Promise<PlannedAction> {
  if (!isOn('calendar', 'read')) return off('Reading your calendar');
  if (!(await calendarAllowed(false))) return needAccess('calendar', 'read your calendar');
  const t = now.getTime();
  const span: Span = parseSpan(when, now) ?? {
    from: t,
    to: new Date(now.getFullYear(), now.getMonth(), now.getDate() + 7).getTime(),
    label: 'in the next 7 days',
  };
  const st = getSettings();
  const time = (v?: string) => (v ? parseTime(v) : null);
  const o: FreeOptions = {
    work: st.workHours && st.workEnd > st.workStart ? { from: st.workStart, to: st.workEnd } : null,
    ...(ask.minutes ? { minutes: ask.minutes } : {}),
    after: time(ask.after),
    before: time(ask.before),
  };
  const events = await listEvents(span.from, span.to);
  const slots = freeSlots(events, span, now, o);
  console.log(`[calendar] free: ${events.length} events, ${slots.length} gaps`);
  const card = freeCard(slots, span);
  return { kind: 'reply', text: describeFree(slots, span, o), ...(card ? { card } : {}) };
}

/**
 * "Delete my dentist appointment on Friday": finds the events and shows a card that lists
 * exactly what would go (titles, dates, how many). Nothing is deleted until its Delete button is
 * tapped; the button works after a short delay and the card expires (notices.ts), and it is
 * never done by voice or from a routine.
 */
export async function planDeleteEvents(
  what: string,
  when: string,
  now: Date,
): Promise<PlannedAction> {
  if (!isOn('calendar', 'write'))
    return { kind: 'reply', text: 'Changing events is off in Settings → Connections.' };
  if (!what.trim() && !when.trim())
    return { kind: 'reply', text: 'Which event should I delete? Say its name or the day.' };
  if (!(await calendarAllowed(false)))
    return needAccess('calendar', 'find and delete events in your calendar');
  const t = now.getTime();
  const span = parseSpan(when, now);
  if (when.trim() && !span)
    return { kind: 'reply', text: `Which day do you mean by "${when.trim()}"?` };
  const events = await listEvents(span?.from ?? t, span?.to ?? t + CALENDAR_AHEAD_MS);
  const plan = deletePlan(events, what, span, span ? span.from : t);
  if (plan.kind === 'say') return { kind: 'reply', text: plan.text };
  const chosen = plan.events;
  continueAfter({
    key: 'calendar-delete',
    text: plan.card,
    label: plan.button,
    approval: true,
    noRerun: true,
    byVoice: true,
    run: async () => {
      let text: string;
      let gone: string[] = [];
      try {
        const r = await deleteEvents(chosen.map((e) => e.id));
        gone = r.deleted;
        text = deletedLine(
          chosen.filter((e) => r.deleted.includes(e.id)),
          r.failed,
        );
      } catch (e) {
        text = `Nothing was deleted. ${friendlyMessage(e)}`;
      }
      // One row for each event: deleted, or why not.
      for (const e of chosen)
        record({
          tool: 'delete_event',
          kind: 'calendar',
          app: 'Calendar',
          item: e.title,
          open: null,
          status: gone.includes(e.id) ? 'done' : 'failed',
          note: gone.includes(e.id) ? 'Deleted after you confirmed.' : text,
          by: 'sidekick',
        });
      notices.post({ key: `calendar-deleted:${Date.now()}`, kind: 'info', text });
      return true;
    },
  });
  return {
    kind: 'reply',
    text: plan.text,
    links: chosen.map((e) => eventLink(e.id, e.title)),
  };
}

/** A message or email draft held in the outbox until [at] ("text Sam at 6pm …"). */
export function scheduleDraft(plan: PlannedAction | null, at: number): PlannedAction | null {
  if (plan?.kind !== 'draft') return plan;
  const draft = { ...plan.draft, scheduledAt: at } as Draft;
  drafts.put(draft);
  return { kind: 'draft', draft };
}

// --- Read back before sending ---

let lastRead: (MessageThread & { chat: number }) | null = null;
/** The message last read aloud (engine/hands-free.ts): a bare "reply …" answers it. */
export function noteThreadRead(t: MessageThread | null) {
  lastRead = t && { ...t, chat: chatNo() };
}
function lastReadThread(now: number): MessageThread | null {
  return lastRead && lastRead.chat === chatNo() && now - lastRead.at < 5 * 60_000 ? lastRead : null;
}

/** The draft just read aloud, waiting for "yes" / "no" / a change. */
let awaiting: { id: string; until: number; text: string } | null = null;
let readBackFallback: ReturnType<typeof setTimeout> | null = null;

/** The draft being read back, if any (the chat opens the mic for the answer). */
export function awaitingReadBack(now = Date.now()): string | null {
  if (!awaiting || now > awaiting.until) return null;
  // Not once a card or a question came after it, or the chat it was read in is left.
  if (draftPlace(awaiting.id) !== lastOffer()) return null;
  return drafts.get(awaiting.id)?.status === 'draft' ? awaiting.id : null;
}

/**
 * The draft will be read aloud: returns what to say. Its countdown starts when the voice
 * finishes (`readBackDone`), or after a guess at the speaking time if that never comes.
 */
export function beginReadBack(id: string, now = Date.now()): string | null {
  const d = drafts.get(id);
  if (!d || d.status !== 'draft') return null;
  // Photos can't be checked by ear: no read-back for a draft with files.
  if (hasFiles(d)) return null;
  holdDraft(id);
  offerDraft(id);
  const text = readBackText(d);
  awaiting = { id, until: now + READ_BACK_TTL_MS, text };
  if (readBackFallback) clearTimeout(readBackFallback);
  readBackFallback = setTimeout(() => readBackDone(id), Math.max(8000, text.length * 90));
  return text;
}

/**
 * The read-back has been spoken: the user has READ_BACK_REPLY_MS to answer, then the usual
 * sending setting applies (countdown → 5 s more; at once → sends; ask first → waits).
 */
export function readBackDone(id: string, now = Date.now()) {
  if (readBackFallback) clearTimeout(readBackFallback);
  readBackFallback = null;
  if (awaiting?.id !== id) return;
  const mode = getSettings().actionSend ?? 'countdown';
  if (mode === 'ask') return;
  // Nothing is sent because the user stayed quiet: autoSend leaves messages, emails and calls
  // for a tap or a yes.
  autoSend(id, 'countdown', now, READ_BACK_REPLY_MS + (mode === 'instant' ? 0 : AUTO_SEND_MS));
}

/** What is said when words did not clearly say to send: the draft stays for a tap. */
export const LEFT_WAITING =
  'Not sent. The draft is still here: tap the button on it when you’re ready, or Cancel.';

/**
 * What [said] tells the app to do with the waiting draft (draft-word.ts), read before any send or
 * change that was said and not tapped: only a clear send sends, and a refusal changes nothing.
 */
export async function saidOfDraft(said: string): Promise<DraftWord | null> {
  const d = drafts.latestOpen();
  if (!d) return 'send'; // Nothing waits: nothing is sent, and the reply says so.
  return draftWord(readBackText(d), said, async (prompt, system, maxTokens) => {
    const r = await askLlm(prompt, null, () => {}, {
      system,
      maxTokens,
      scratch: true,
      diskSystem: true,
    });
    return r.text;
  });
}

async function confirmFromLlm(
  text: string,
  heard: string,
  now?: Date,
): Promise<ConfirmReply | null> {
  try {
    const r = await askLlm(confirmPrompt(text, heard, now), null, () => {}, {
      system: 'You read a yes/no answer for a phone assistant. Reply with JSON only.',
      maxTokens: 120,
      scratch: true,
    });
    return confirmFromModel(r.text);
  } catch {
    return null;
  }
}

/**
 * The user's spoken answer to the draft just read back ("yes", "no, cancel", "change it to …"),
 * read by the model in any wording; null when no read-back is waiting or it isn't an answer.
 * Never from a routine or queued run (its text isn't the user's reply).
 */
export async function answerReadBack(
  heard: string,
  now = Date.now(),
): Promise<PlannedAction | null> {
  const id = awaitingReadBack(now);
  if (!id || !awaiting) return null;
  const r = await confirmFromLlm(awaiting.text, heard, new Date(now));
  if (!r) return null;
  if (r.kind === 'yes') {
    if ((await saidOfDraft(heard)) !== 'send') return { kind: 'reply', text: LEFT_WAITING };
    awaiting = null;
    const done = await runAction(id);
    return {
      kind: 'reply',
      text: done.status === 'failed' ? `Not sent: ${done.note}` : (done.note ?? 'Done.'),
    };
  }
  if (r.kind === 'no') {
    awaiting = null;
    drafts.cancel(id);
    return { kind: 'reply', text: 'Cancelled.' };
  }
  // A refusal read as new words for the draft: nothing of it is written in.
  if ((await saidOfDraft(heard)) === 'not') return { kind: 'reply', text: LEFT_WAITING };
  const change: DraftChange | null =
    r.kind === 'to' ? { to: r.text } : r.kind === 'change' ? r.change : null;
  if (change) {
    // The day said, held against the words as everywhere else (move-day.ts).
    const c = await settledMoveDay('draft', heard, { ...change, do: 'change' }, new Date(now), async (p, system, maxTokens) => (await askLlm(p, null, () => {}, { system, maxTokens, scratch: true, diskSystem: true })).text); // prettier-ignore
    if (typeof c.unsure === 'string') return { kind: 'reply', text: c.unsure, readBackId: id };
    const wrong = await changeDraft(id, c as DraftChange, new Date(now));
    if (wrong) return { kind: 'reply', text: wrong };
    const text = beginReadBack(id, now) ?? 'Changed.';
    return { kind: 'reply', text, readBackId: id };
  }
  const d = drafts.get(id)!;
  const fields = editedFields(d, r);
  if (!fields) return { kind: 'reply', text: CANT_BY_VOICE };
  drafts.update(id, fields);
  const text = beginReadBack(id, now) ?? 'Changed.';
  return { kind: 'reply', text, readBackId: id };
}

const CANT_BY_VOICE = "I can't change that one by voice. Tap Edit.";
const ALREADY_SO = 'The draft already says that.';

/**
 * Changes a waiting draft as said ([c], the model's words: readback-logic.ts DraftChange): who it
 * goes to (looked up in the contacts, as when the card was made), the email's subject, the words,
 * the day or time (an event moves, a message or email is sent then), the event's title or place.
 * Its countdown stops. Null when done; else the line saying what could not be changed, and nothing
 * is changed.
 */
export async function changeDraft(id: string, c: DraftChange, now: Date): Promise<string | null> {
  const d = drafts.get(id);
  if (!d || d.status !== 'draft') return 'There is no draft waiting to change.';
  if (d.kind === 'lens') return CANT_BY_VOICE;
  const fields: Record<string, unknown> = {};
  let scheduledAt: number | undefined;
  if (c.to?.trim()) {
    // A reply goes back where the message came from: its person is not a choice.
    if (d.kind === 'event' || (d.kind === 'message' && d.fields.replyKey)) return CANT_BY_VOICE;
    const who = c.to.trim();
    const found = await findContact(who).catch(() => null);
    const to = d.kind === 'email' ? found?.emails[0] : found?.phones[0];
    if (!found || !to) return `I can't find ${who} in your contacts.`;
    Object.assign(fields, { name: found.name, to });
  }
  if (c.subject?.trim()) {
    if (d.kind !== 'email') return 'Only an email has a subject.';
    fields.subject = c.subject.trim();
  }
  if (c.text?.trim()) {
    if (d.kind === 'message') fields.text = c.text.trim();
    else if (d.kind === 'email') fields.body = c.text.trim();
    else return CANT_BY_VOICE;
  }
  if (c.title?.trim() || c.place?.trim()) {
    if (d.kind !== 'event') return CANT_BY_VOICE;
    if (c.title?.trim()) fields.title = c.title.trim();
    if (c.place?.trim()) fields.location = c.place.trim();
  }
  if (c.day?.trim() || c.time?.trim()) {
    if (d.kind === 'call') return CANT_BY_VOICE;
    // Files can't wait in the outbox (they would be gone), so such a draft is never scheduled.
    if (d.kind !== 'event' && hasFiles(d)) return 'A message with files can only be sent now.';
    // A half of the day with no clock beside it ("tomorrow morning") names no time.
    const t = retimed(d, c.day ?? '', c.time ?? '', now, c.ampm ?? '');
    if (!t)
      return 'I couldn’t read that time, or it has passed. Say a day and time, e.g. Friday at 4pm.';
    if ('scheduledAt' in t) scheduledAt = t.scheduledAt;
    else Object.assign(fields, t);
  }
  if (!Object.keys(fields).length && scheduledAt === undefined) return CANT_BY_VOICE;
  // What the draft already says is no change (its own person named again).
  const cur = d.fields as Record<string, unknown>;
  for (const k of Object.keys(fields)) if (cur[k] === fields[k]) delete fields[k];
  if (!Object.keys(fields).length && scheduledAt === undefined) return ALREADY_SO;
  holdDraft(id);
  if (Object.keys(fields).length) drafts.update(id, fields as Partial<Draft['fields']>);
  if (scheduledAt !== undefined) {
    const cur = drafts.get(id);
    if (cur) drafts.put({ ...cur, scheduledAt } as Draft);
  }
  console.log(
    `[draft] changed by voice: ${Object.keys(fields).length} fields${scheduledAt ? ', time' : ''}`,
  );
  return null;
}

/**
 * The draft waiting in the chat, changed as said (the draft tool's change): a new time, subject,
 * person and so on. Says the changed draft back. With [send] (a send that named a person, a day
 * or a time), null when that is what the draft already says, so it is sent as it is.
 */
export async function changeOpenDraft(
  c: DraftChange,
  now: Date,
  send = false,
): Promise<PlannedAction | null> {
  const d = drafts.latestOpen();
  if (!d) return { kind: 'reply', text: 'There is no draft waiting to change.' };
  const wrong = await changeDraft(d.id, c, now);
  if (wrong === ALREADY_SO && send) return null;
  if (wrong) return { kind: 'reply', text: wrong };
  offerDraft(d.id);
  const next = drafts.get(d.id)!;
  return { kind: 'reply', text: `Changed. ${readBackText(next)}` };
}

const CHANGES = ['to', 'subject', 'text', 'day', 'time', 'ampm', 'title', 'place'] as const;

/**
 * A message about a draft that is gone, as the draft tool's arguments read it ([args]; null when
 * they gave nothing): the plan it makes. Never a send.
 */
export async function closedDraftPlan(
  id: string,
  args: Record<string, unknown> | null,
  now: Date,
): Promise<PlannedAction> {
  const old = drafts.get(id);
  const sent = old?.status === 'sent';
  // Its new day could not be settled (move-day.ts): asked, and the reply is about this card too.
  if (old && typeof args?.unsure === 'string') {
    noteClosed(old, sent ? 'done' : 'cancelled');
    return { kind: 'reply', text: args.unsure, done: false };
  }
  if (args?.do === 'cancel')
    return { kind: 'reply', text: sent ? CLOSED_DONE : CLOSED_GONE, done: false };
  const c = Object.fromEntries(
    CHANGES.flatMap((k) => {
      const v = args?.[k];
      return typeof v === 'string' && v.trim() ? [[k, v.trim()]] : [];
    }),
  );
  if (args?.do !== 'send' && !Object.keys(c).some((k) => k !== 'ampm'))
    return { kind: 'reply', text: sent ? CLOSED_DONE : CLOSED_ASK, done: false };
  return changeClosedDraft(id, c, now);
}

/**
 * A change to a draft that is gone ([c]: the parts said; none: the draft itself after all). A
 * cancelled one comes back as a new card with the change; an event already added comes as a change
 * to that event. Both wait for a tap, whatever the sending setting. What was sent cannot be
 * changed, and that is said.
 */
async function changeClosedDraft(id: string, c: DraftChange, now: Date): Promise<PlannedAction> {
  const old = drafts.get(id);
  if (!old) return { kind: 'reply', text: CLOSED_ASK, done: false };
  const added = old.status === 'sent' && old.kind === 'event' ? old.link?.open : undefined;
  const eventId = added?.startsWith('event:') && !isGone(added) ? added.slice(6) : undefined;
  if (old.status === 'sent' && !eventId) return { kind: 'reply', text: CLOSED_DONE, done: false };
  const { scheduledAt, ...rest } = old;
  const next = {
    ...rest,
    id: newId(),
    status: 'draft',
    at: now.getTime(),
    sendAt: undefined,
    note: undefined,
    link: undefined,
    ...(scheduledAt && scheduledAt > now.getTime() ? { scheduledAt } : {}),
    fields:
      old.kind === 'event' && eventId
        ? { ...old.fields, eventId, ...(c.title || c.place ? { was: old.fields.title } : {}) }
        : old.fields,
  } as Draft;
  drafts.put({ ...next, title: titleFor(next) } as Draft);
  const wrong = Object.keys(c).length ? await changeDraft(next.id, c, now) : null;
  const same = wrong === ALREADY_SO || !Object.keys(c).length;
  if (wrong && wrong !== ALREADY_SO) {
    drafts.drop(next.id);
    return { kind: 'reply', text: `${wrong} ${CLOSED_ASK}`, done: false };
  }
  return {
    kind: 'draft',
    draft: drafts.get(next.id)!,
    again: eventId ? CLOSED_ADDED : same ? CLOSED_SAME : CLOSED_AGAIN,
  };
}

// --- Running an approved draft ---

function finish(d: Draft, status: Draft['status'], note: string, link?: ItemLink): Draft {
  const next = { ...d, status, note, link } as Draft;
  drafts.put(next);
  // The one place a draft reaches its result: the record of what Sidekick did (activity.ts).
  noteDraft(next);
  if (status === 'sent') noteClosed(next, 'done');
  return next;
}

/** Runs the draft the user approved (Send / Add / Call). Never throws; see status + note. */
/** The countdown before a draft sends by itself (Settings > Connections > Sending). */
export const AUTO_SEND_MS = 5000;
const timers = new Map<string, ReturnType<typeof setTimeout>>();

function stopAutoSend(id: string) {
  const t = timers.get(id);
  if (t) clearTimeout(t);
  timers.delete(id);
}

/**
 * Applies the sending setting to a new draft: 'instant' runs it now, 'countdown' (default) runs
 * it after AUTO_SEND_MS unless cancelled or edited, 'ask' waits for Send.
 */
export function autoSend(
  id: string,
  wanted: 'countdown' | 'instant' | 'ask' = getSettings().actionSend ?? 'countdown',
  now = Date.now(),
  delayMs = AUTO_SEND_MS,
): void {
  const d = drafts.get(id);
  if (!d) return;
  // A photo never leaves on a timer (Google Lens card).
  if (d.kind === 'lens') return;
  // A message, email or call is never sent by a timer: only the user's tap or yes sends it. An
  // event waits for a tap too while "Ask before using other apps" is on (approval-logic.ts).
  const mode = confirmedMode(
    d.kind,
    wanted,
    getSettings().askBeforeApps !== false,
    d.kind === 'event' && !!d.fields.invite?.length,
  );
  if (d.status !== 'draft' || d.held || mode === 'ask') return;
  // A photo or file is never sent by a countdown or at once: only a tap on Send.
  if (hasFiles(d)) return;
  // Without a resolved recipient it can't go anywhere: leave it for the user to fix.
  const replying = d.kind === 'message' && !!d.fields.replyKey;
  if (
    (d.kind === 'message' || d.kind === 'email' || d.kind === 'call') &&
    !d.fields.to &&
    !replying
  )
    return;
  if (mode === 'instant') return void runAction(id);
  stopAutoSend(id);
  drafts.put({ ...d, sendAt: now + delayMs } as Draft);
  timers.set(
    id,
    setTimeout(() => {
      timers.delete(id);
      const cur = drafts.get(id);
      if (cur?.status === 'draft' && cur.sendAt) void runAction(id);
    }, delayMs),
  );
}

/**
 * The person said something while a draft waits: an event's countdown stops before the words are
 * read, so a "don't" the model takes for something else, or reads after the countdown's end, is
 * never followed by the event being added. The draft then waits for a tap or a yes.
 */
export function holdWaitingDraft() {
  if (readBackFallback) clearTimeout(readBackFallback);
  readBackFallback = null;
  for (const id of [...timers.keys()]) holdDraft(id);
}

/** Editing a draft stops its countdown: the user is taking over. */
export function holdDraft(id: string) {
  stopAutoSend(id);
  const d = drafts.get(id);
  if (d?.sendAt) drafts.put({ ...d, sendAt: undefined } as Draft);
}

export async function runAction(id: string): Promise<Draft> {
  stopAutoSend(id);
  let d = drafts.get(id);
  if (!d) throw new Error('No such draft');
  if (d.status !== 'draft' && d.status !== 'failed') return d;
  if (awaiting?.id === id) awaiting = null;
  try {
    // The tap a restored message was waiting for: from here on it is a draft like any other.
    if (d.held) {
      const { held: _, ...own } = d;
      d = own as Draft;
      await outbox.remove(id);
    }
    // Scheduled: kept in the outbox; a local notification at that time opens Sidekick to send.
    if (
      d.scheduledAt &&
      d.scheduledAt > Date.now() &&
      (d.kind === 'message' || d.kind === 'email')
    ) {
      await outbox.enqueue(d.id, JSON.stringify(d));
      void sendNotifier?.schedule(d).catch(() => {});
      return finish(d, 'queued', sendsAtText(d.scheduledAt, new Date()));
    }
    switch (d.kind) {
      case 'message': {
        if (d.fields.attachments?.length && !d.fields.replyKey) {
          const r = await shareMessage(d.fields);
          return finish(d, r.status, r.note);
        }
        const r = await sendMessage(d.fields);
        return finish(d, 'sent', r.note, r.app && conversationLink(r.app, d.fields.to));
      }
      case 'email': {
        if (!d.fields.to) return finish(d, 'failed', `No email address for ${d.fields.name}`);
        if (d.fields.attachments?.length) {
          // Sidekick sends it from Gmail (the card's address), or the mail app opens filled in.
          if (routeForEmail(d.fields) !== 'send') {
            const r = await shareEmail(d.fields);
            return finish(d, r.status, r.note);
          }
          try {
            await sendGmail(d.fields);
            return finish(d, 'sent', `Email sent with ${countLabel(d.fields.attachments)}`);
          } catch (e) {
            if (!(e instanceof OfflineError)) throw e;
            return finish(d, 'failed', 'No internet: try again when you are online');
          }
        }
        // No Gmail sending here (the switch off, or Google sign-in not set up for this phone):
        // the phone's own email app opens with the email written, and the user presses Send there.
        if (!isOn('email', 'send') || !gmailAvailable()) {
          const f = d.fields;
          const url = `mailto:${encodeURIComponent(f.to ?? '')}?subject=${encodeURIComponent(f.subject)}&body=${encodeURIComponent(f.body)}`;
          const ok = await Linking.openURL(url).then(
            () => true,
            () => false,
          );
          return ok
            ? finish(d, 'sent', 'Opened your email app with the email ready: tap Send there')
            : finish(d, 'failed', 'No email app is set up on this phone');
        }
        try {
          await sendGmail(d.fields);
          return finish(d, 'sent', 'Email sent');
        } catch (e) {
          if (!(e instanceof OfflineError)) throw e;
          await outbox.enqueue(d.id, JSON.stringify(d));
          return finish(d, 'queued', 'Waiting for internet; it sends by itself');
        }
      }
      case 'event': {
        // Said exactly: which calendar, the title, the day and time; the card opens the event.
        const saved = await saveEvent(d.fields);
        if (saved.form)
          return finish(
            d,
            'sent',
            saved.confirmed
              ? savedLine(d.fields, '', false)
              : 'Opened your calendar’s new-event screen with it filled in: check it is saved there',
            saved.id ? eventLink(saved.id) : undefined,
          );
        return finish(
          d,
          'sent',
          savedLine(d.fields, saved.calendar, !!d.fields.eventId),
          eventLink(saved.id),
        );
      }
      case 'lens': {
        const r = await sendToLens(d.fields.photo);
        return finish(d, r.ok ? 'sent' : 'failed', r.note);
      }
      case 'call': {
        const native = integrationsNative();
        if (!native && Platform.OS !== 'ios')
          return finish(d, 'failed', 'Calls are not possible on this phone');
        if (!d.fields.to) return finish(d, 'failed', `No number for ${d.fields.name}`);
        // iPhone: the system shows its own "Call?" sheet, and the call starts when it is confirmed.
        if (!native)
          return (await iosCall(d.fields.to))
            ? finish(d, 'sent', 'Opened the call: confirm it on the screen')
            : finish(d, 'failed', 'I could not start the call');
        let direct = isOn('calls', 'direct');
        if (direct) {
          const p = 'android.permission.CALL_PHONE' as const;
          direct = await checkThenRequest(
            () => PermissionsAndroid.check(p),
            async () => (await PermissionsAndroid.request(p)) === 'granted',
          );
        }
        if (!native.call(d.fields.to, direct)) return finish(d, 'failed', 'No phone app');
        return finish(d, 'sent', direct ? 'Calling' : 'Opened the dialler: tap Call');
      }
    }
  } catch (e) {
    return finish(d, 'failed', friendlyMessage(e));
  }
}

// --- Outbox ---

/** Set by followup-notify.ts: a local notification at a scheduled send's time. */
type SendNotifier = { schedule(d: Draft): Promise<void>; cancel(id: string): Promise<void> };
let sendNotifier: SendNotifier | null = null;
export function setScheduledSendNotifier(n: SendNotifier | null) {
  sendNotifier = n;
}

/** A message that came back with a backup, as its card shows it: a time that has passed is dropped. */
export function heldDraft(d: Draft, now = Date.now()): Draft {
  return {
    ...d,
    status: 'draft',
    held: true,
    note: undefined,
    sendAt: undefined,
    scheduledAt: d.scheduledAt && d.scheduledAt > now ? d.scheduledAt : undefined,
  } as Draft;
}

const isDue = (d: Draft, now: number) => !d.scheduledAt || d.scheduledAt <= now;

let flushing: Promise<unknown> = Promise.resolve();

/**
 * Sends what is queued and due: emails waiting for the internet, and scheduled messages and
 * emails whose time has come. `scheduledOnly` skips plain queued emails (the 30 s check).
 * Returns how many went. One run at a time: the app's network listener and the background
 * network task (online-queue.ts) can both call it, and must not send an email twice.
 */
export function flushOutbox(opts: { scheduledOnly?: boolean; now?: number } = {}) {
  const run = flushing.then(() => flushOutboxOnce(opts));
  flushing = run.catch(() => {});
  return run;
}

async function flushOutboxOnce(opts: { scheduledOnly?: boolean; now?: number }) {
  const now = opts.now ?? Date.now();
  let sent = 0;
  let offline = false;
  for (const row of await outbox.pending()) {
    let d: Draft;
    try {
      d = JSON.parse(row.draft) as Draft;
    } catch {
      await outbox.remove(row.id);
      continue;
    }
    if (d.kind !== 'email' && !(d.kind === 'message' && d.scheduledAt)) {
      await outbox.remove(row.id);
      continue;
    }
    const cur = drafts.get(d.id);
    if (cur?.status === 'cancelled') {
      await outbox.remove(row.id);
      continue;
    }
    // Back with a backup: shown as a draft, and only a tap on its card sends it.
    if (d.held) {
      if (!cur) drafts.put(heldDraft(d, now));
      continue;
    }
    if (!cur) {
      const note = d.scheduledAt
        ? sendsAtText(d.scheduledAt, new Date(now))
        : 'Waiting for internet';
      drafts.put({ ...d, status: 'queued', note } as Draft);
    }
    if (!isDue(d, now) || (opts.scheduledOnly && !d.scheduledAt)) continue;
    if (d.kind === 'email' && offline) continue;
    try {
      if (d.kind === 'message') {
        const r = await sendMessage(d.fields);
        await outbox.remove(row.id);
        finish(d, 'sent', r.note);
      } else if (d.kind === 'email') {
        await sendGmail(d.fields);
        await outbox.remove(row.id);
        finish(d, 'sent', 'Email sent');
      }
      sent++;
    } catch (e) {
      if (e instanceof OfflineError) {
        offline = true;
        if (d.scheduledAt)
          drafts.put({ ...d, status: 'queued', note: 'Waiting for internet' } as Draft);
        continue;
      }
      console.log(`[outbox] send failed: ${errorLabel(e)}`);
      const msg = friendlyMessage(e);
      await outbox.noteFailure(row.id, msg);
      if (row.tries + 1 >= 5 || d.kind === 'message') {
        await outbox.remove(row.id);
        finish(d, 'failed', msg);
      }
    }
  }
  return sent;
}

/** How often a running app checks for scheduled sends that are due. */
const SCHEDULE_CHECK_MS = 30_000;

const TASK_SYNC_MS = 15 * 60_000;

/**
 * Call once at app start: shows queued items and sends them whenever the phone comes online,
 * and keeps Google Tasks in step (when that switch is on): on start, when back online, shortly
 * after any to-do change, and every 15 minutes while the app runs.
 */
export function startIntegrations(): () => void {
  let stopped = false;
  let sub: { remove(): void } | null = null;
  let debounce: ReturnType<typeof setTimeout> | null = null;
  const sync = () => {
    if (!stopped) void syncGoogleTasks().catch(() => {});
  };
  const timer = setInterval(sync, TASK_SYNC_MS);
  const due = setInterval(
    () => void flushOutbox({ scheduledOnly: true }).catch(() => {}),
    SCHEDULE_CHECK_MS,
  );
  const offFollowups = onFollowupsChange(() => {
    if (debounce) clearTimeout(debounce);
    debounce = setTimeout(sync, 30_000);
  });
  void (async () => {
    try {
      const Network = await import('expo-network');
      if (stopped) return;
      const state = await Network.getNetworkStateAsync();
      if (state.isInternetReachable !== false && state.isConnected) {
        await flushOutbox();
        sync();
      } else {
        void flushOutbox({ scheduledOnly: true }).catch(() => {});
        for (const row of await outbox.pending()) {
          try {
            const d = JSON.parse(row.draft) as Draft;
            if (d.held) {
              if (!drafts.get(d.id)) drafts.put(heldDraft(d));
              continue;
            }
            const note = d.scheduledAt
              ? sendsAtText(d.scheduledAt, new Date())
              : 'Waiting for internet';
            if (!drafts.get(d.id)) drafts.put({ ...d, status: 'queued', note } as Draft);
          } catch {}
        }
      }
      sub = Network.addNetworkStateListener((s) => {
        if (s.isConnected && s.isInternetReachable !== false) {
          void flushOutbox().catch(() => {});
          sync();
        }
      });
    } catch {
      // No network module (tests/web): nothing to do.
    }
  })();
  return () => {
    stopped = true;
    sub?.remove();
    clearInterval(timer);
    clearInterval(due);
    if (debounce) clearTimeout(debounce);
    offFollowups();
  };
}

/** Old name. */
export const startOutbox = startIntegrations;
