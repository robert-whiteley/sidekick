/**
 * Texts (SMS) on the phone: read them when asked and send approved ones directly. Google Play
 * allows the SMS permissions only for the phone's default assistant, and only while it is the
 * default, so the role is checked before asking for a permission and the native side checks it
 * again on every use (Telephony.kt). Not the assistant → the old way: messages are read from
 * notifications and new texts open Messages ready to send, plus a one-time card explaining how
 * to turn this on. Nothing read here is saved in Sidekick's memory.
 *
 * For the action router: `readTexts`, `sendTextDirect`, `telephonyStatus`, `ensureTelephony`.
 */
import { PermissionsAndroid, Platform } from 'react-native';

import { findContact } from './contacts';
import { describeThreads, threadIsFrom, readThreads } from './messages';
import { looksLikeName } from './name-filter';
import { integrationsNative } from './native';
import { isOn } from './prefs';
import {
  defaultWindow,
  describeTexts,
  mergeMessageSources,
  NO_TELEPHONY,
  pickTexts,
  type SmsItem,
  type TelephonyAsk,
  type TelephonyStatus,
} from './sms-logic';
import type { PlannedAction } from './types';
import { needAccess } from '@/engine/access';
import { checkThenRequest } from '@/engine/permission-guard';
import { notices } from '@/engine/notices';

type Need = 'readSms' | 'sendSms' | 'callLog';

const PERMISSION: Record<Need, string> = {
  readSms: 'android.permission.READ_SMS',
  sendSms: 'android.permission.SEND_SMS',
  callLog: 'android.permission.READ_CALL_LOG',
};

/** What may be used right now (all false off Android or on older builds). */
export function telephonyStatus(): TelephonyStatus {
  if (Platform.OS !== 'android') return NO_TELEPHONY;
  try {
    const raw = integrationsNative()?.telephonyStatus?.();
    return raw ? { ...NO_TELEPHONY, ...(JSON.parse(raw) as TelephonyStatus) } : NO_TELEPHONY;
  } catch {
    return NO_TELEPHONY;
  }
}

/** This Android build has no call log permission (a store release): the call log is never read. */
export function callLogMissing(): boolean {
  return Platform.OS === 'android' && telephonyStatus().declared === false;
}

const CARD_KEY = 'telephony.assistantCard.v1';

function kv() {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  return require('../../modules/sidekick-native').default as {
    kvGet(k: string): string | null;
    kvSet(k: string, v: string | null): void;
    openAssistantSettings(): boolean;
  };
}

/** Once ever: a chat card explaining that texts and calls need Sidekick as the assistant. */
export function offerAssistantRole(): void {
  try {
    const native = kv();
    if (native.kvGet(CARD_KEY)) return;
    native.kvSet(CARD_KEY, String(Date.now()));
    notices.post(
      {
        key: 'telephony-assistant',
        app: true,
        kind: 'decision',
        text:
          'To read and send your texts and say who called, make Sidekick your phone’s ' +
          'assistant; it all stays on your phone.',
        actions: [
          { label: 'Open settings', id: 'open' },
          { label: 'Not now', id: 'later' },
        ],
      },
      (id) => {
        if (id === 'open') native.openAssistantSettings();
      },
    );
  } catch {
    // No native module (tests, web): nothing to offer.
  }
}

const NEED_ROLE =
  "I can't read your texts yet: Sidekick needs to be your phone's assistant. Tap Allow below.";

export type Access = 'ok' | 'notAssistant' | 'denied' | 'unavailable';

/**
 * Makes [need] usable: the role must already be held (Play requires it before asking), then
 * Android's permission prompt the first time. [ask] false: never prompt, just report.
 */
export async function ensureTelephony(need: Need, ask = true): Promise<Access> {
  if (Platform.OS !== 'android' || !integrationsNative()?.telephonyStatus) return 'unavailable';
  const s = telephonyStatus();
  // This release doesn't include the permissions (blocked until Play approves the declaration).
  if (s.declared === false) return 'unavailable';
  if (!s.assistant) {
    if (ask) offerAssistantRole();
    return 'notAssistant';
  }
  if (s[need]) return 'ok';
  if (!ask) return 'denied';
  try {
    const perm = PERMISSION[need] as never;
    const ok = await checkThenRequest(
      () => PermissionsAndroid.check(perm),
      async () => (await PermissionsAndroid.request(perm)) === PermissionsAndroid.RESULTS.GRANTED,
    );
    return ok ? 'ok' : 'denied';
  } catch {
    return 'denied';
  }
}

/** Numbers to match for a spoken name ("Mum" → her phone numbers), or [] if unknown. */
async function numbersFor(name: string | null): Promise<string[]> {
  if (!name) return [];
  const c = await findContact(name).catch(() => null);
  return c?.phones ?? [];
}

/** Texts matching [ask], newest first. Null when texts can't be read (see `ensureTelephony`). */
export async function readTexts(
  ask: Extract<TelephonyAsk, { type: 'texts' }>,
  now = Date.now(),
): Promise<SmsItem[] | null> {
  const native = integrationsNative();
  if (!native?.readSms) return null;
  const { from, to } = defaultWindow(ask, now);
  const numbers = await numbersFor(ask.name);
  let items: SmsItem[];
  try {
    items = JSON.parse(native.readSms(from, to, 200, numbers.join(','))) as SmsItem[];
  } catch {
    return [];
  }
  // No contact found for the name: match the name the phone shows instead.
  if (ask.name && !numbers.length) {
    const n = ask.name.toLowerCase();
    items = items.filter((i) =>
      (i.name ?? '').toLowerCase().split(/\s+/).includes(n.split(' ')[0]),
    );
  }
  return items;
}

/** Why texts can't be read, and how to turn it on, for each way it can fail. */
const WHY: Record<Access | 'off', string> = {
  ok: '',
  off: 'Reading texts is off in Settings → Connections → Messages. Turn it on and I can read them.',
  notAssistant: NEED_ROLE,
  denied:
    "I can't read your texts because Sidekick doesn't have the SMS permission. Allow it in Android's settings for Sidekick (Permissions → SMS).",
  unavailable:
    "I can't read your texts on this phone: this version of Sidekick doesn't have access to them.",
};

/**
 * The chat notifications from [name] (all for null), or null when they can't be read. [texts]:
 * the texts read with them; a notification that only repeats one of them (the SMS app's own) is
 * left out, so a text is not read twice.
 */
function chatSource(
  name: string | null,
  texts: SmsItem[] = [],
): { text: string; found: boolean } | null {
  const native = integrationsNative();
  if (!native?.notificationAccess() || !isOn('messages', 'read')) return null;
  const flat = (x: string) => x.replace(/\s+/g, ' ').trim();
  const bodies = new Set(texts.map((i) => flat(i.body)).filter(Boolean));
  const threads = readThreads().filter(
    (t) =>
      t.hidden ||
      ((!name || !looksLikeName(name) || threadIsFrom(t, name)) && !bodies.has(flat(t.text))),
  );
  return { text: describeThreads(threads, name), found: threads.length > 0 };
}

/**
 * Every message source that can be read now, merged and labelled (mergeMessageSources): the
 * texts when SMS access is granted (never asked for here), the chat notifications when there is
 * notification access. [primary]: the tool that asked. Null when neither can be read.
 */
export async function readMessageSources(
  ask: Extract<TelephonyAsk, { type: 'texts' }>,
  primary: 'texts' | 'chats',
  now = Date.now(),
): Promise<string | null> {
  const smsOk = isOn('messages', 'sms') && (await ensureTelephony('readSms', false)) === 'ok';
  const items = smsOk ? ((await readTexts(ask, now)) ?? []) : null;
  const texts = items
    ? { text: describeTexts(items, ask, now), found: pickTexts(items, ask).length > 0 }
    : null;
  return mergeMessageSources(primary, texts, chatSource(ask.name, items ?? []));
}

/**
 * The texts that came in since [from], worded as the texts tool words them, for a catch-up on
 * what came in ("did anyone write to me today?"): read only when SMS access is already granted
 * (never asked for here), null otherwise or when none came. The catch-up read notifications
 * alone, so texts were missing from it (phone, 20 Dec).
 */
export async function textsSince(from: number, now = Date.now()): Promise<string | null> {
  if (!isOn('messages', 'sms') || (await ensureTelephony('readSms', false)) !== 'ok') return null;
  const ask = {
    type: 'texts' as const,
    name: null,
    last: false,
    unread: false,
    range: { from, to: now, label: '' },
  };
  const items = (await readTexts(ask, now)) ?? [];
  return pickTexts(items, ask).length ? describeTexts(items, ask, now) : null;
}

/** Answers a question about texts; says plainly when it can't, and why. */
export async function answerTexts(
  ask: Extract<TelephonyAsk, { type: 'texts' }>,
  now = Date.now(),
): Promise<PlannedAction> {
  if (!isOn('messages', 'sms')) return fallbackTexts(ask, WHY.off);
  const access = await ensureTelephony('readSms');
  if (access !== 'ok') {
    // Not the phone's assistant yet: the Allow card opens that setting and the request carries on.
    if (access === 'notAssistant') needAccess('assistant', 'read your texts');
    return fallbackTexts(ask, WHY[access]);
  }
  // The chat notifications go with the texts when they can be read (labelled as what they are).
  const merged = await readMessageSources(ask, 'texts', now);
  if (merged !== null) return { kind: 'reply', text: merged };
  const items = (await readTexts(ask, now)) ?? [];
  return { kind: 'reply', text: describeTexts(items, ask, now) };
}

/**
 * Texts can't be read: say so first. Chat notifications (the notification's own messaging
 * category, never other apps' alerts) are added only as what they are, never as "texts".
 */
function fallbackTexts(ask: Extract<TelephonyAsk, { type: 'texts' }>, why: string): PlannedAction {
  const native = integrationsNative();
  const threads =
    native?.notificationAccess() && isOn('messages', 'read')
      ? readThreads().filter(
          (t) => t.hidden || !ask.name || !looksLikeName(ask.name) || threadIsFrom(t, ask.name),
        )
      : [];
  const seen = threads.length ? describeThreads(threads, ask.name) : null;
  const none = !seen;
  return {
    kind: 'reply',
    text: none ? why : `${why}\nThese are chat notifications, not your texts:\n${seen}`,
  };
}

/** Sends an approved text directly. False when not allowed (the caller opens Messages instead). */
export async function sendTextDirect(number: string, text: string): Promise<boolean> {
  if (!isOn('messages', 'sms')) return false;
  if ((await ensureTelephony('sendSms', true)) !== 'ok') return false;
  return integrationsNative()?.sendSms?.(number, text) ?? false;
}
