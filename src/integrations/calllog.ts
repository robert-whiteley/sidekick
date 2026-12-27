/**
 * Call history: "who called me", "missed calls", "did Sam call", "call them back". Read only when
 * asked, only while Sidekick is the default assistant (see sms.ts for the Play rule).
 *
 * For the action router: `readCalls`, `answerCalls`, `lastCaller`.
 */
import { findContact } from './contacts';
import { integrationsNative, messageThreads } from './native';
import { isOn } from './prefs';
import { callLogMissing, ensureTelephony } from './sms';
import {
  type CallItem,
  callToReturn,
  defaultWindow,
  describeCalls,
  sameNumber,
  type TelephonyAsk,
} from './sms-logic';
import type { PlannedAction } from './types';
import { needAccess } from '@/engine/access';
import { t } from '@/i18n';

/** Calls in the window of [ask], newest first; null when the call log can't be read. */
export async function readCalls(ask: TelephonyAsk, now = Date.now()): Promise<CallItem[] | null> {
  const native = integrationsNative();
  if (!native?.callLog) return null;
  const { from, to } = defaultWindow(ask, now);
  let items: CallItem[];
  try {
    items = JSON.parse(native.callLog(from, to, 200)) as CallItem[];
  } catch {
    return [];
  }
  if (ask.type === 'calls' && ask.name) {
    const c = await findContact(ask.name).catch(() => null);
    const first = ask.name.toLowerCase().split(' ')[0];
    items = items.filter(
      (i) =>
        (c?.phones ?? []).some((p) => sameNumber(p, i.number)) ||
        (i.name ?? '').toLowerCase().split(/\s+/).includes(first),
    );
  }
  return items;
}

/**
 * A build without the call log permission: say so, with what the phone app's notifications show
 * when Sidekick may read them (never worded as the call history).
 */
function withoutCallLog(ask: Extract<TelephonyAsk, { type: 'calls' }>): PlannedAction {
  const no = t('This version of Sidekick can’t see your call history.');
  const reply = (more: string): PlannedAction => ({ kind: 'reply', text: `${no} ${more}` });
  if (!integrationsNative()?.notificationAccess() || !isOn('notifications', 'read'))
    return reply(
      t(
        'With notification access, under Settings → Connections → Notifications, I can read out missed-call notifications. Your Phone app has the full list.',
      ),
    );
  const name = ask.name?.toLowerCase().split(' ')[0];
  const shown = messageThreads(false).filter(
    (n) =>
      n.phoneApp &&
      (!ask.range || (n.at >= ask.range.from && n.at <= ask.range.to)) &&
      (!name || `${n.sender} ${n.text}`.toLowerCase().includes(name)),
  );
  if (!shown.length)
    return reply(
      t(
        'I see no notification from your phone app that answers this. Your Phone app has the full list.',
      ),
    );
  const lines = shown.slice(0, 8).map((n) => `${n.sender}: ${n.text.replace(/\s+/g, ' ')}`);
  return reply(`${t('Your phone app’s notifications show:')}\n${lines.join('\n')}`);
}

export async function answerCalls(
  ask: Extract<TelephonyAsk, { type: 'calls' }>,
  now = Date.now(),
): Promise<PlannedAction> {
  if (callLogMissing()) return withoutCallLog(ask);
  if (!isOn('calls', 'log'))
    return { kind: 'reply', text: 'Call history is off in Settings → Connections → Calls.' };
  const access = await ensureTelephony('callLog');
  if (access === 'unavailable')
    return { kind: 'reply', text: "That isn't possible on this phone." };
  if (access === 'denied')
    return { kind: 'reply', text: 'I need permission to see your call history to answer that.' };
  if (access !== 'ok') return needAccess('assistant', 'tell you who called');
  const items = (await readCalls(ask, now)) ?? [];
  return { kind: 'reply', text: describeCalls(items, ask, now) };
}

/** The last call someone else made, to call back; a reply when there's none or no access. */
export async function lastCaller(
  now = Date.now(),
): Promise<{ name: string; to: string } | PlannedAction> {
  if (callLogMissing())
    return {
      kind: 'reply',
      text: t(
        'This version of Sidekick can’t see your call history, so I can’t tell who rang last. Tell me who to call.',
      ),
    };
  if (!isOn('calls', 'log'))
    return { kind: 'reply', text: 'Call history is off in Settings → Connections → Calls.' };
  const access = await ensureTelephony('callLog');
  if (access === 'denied')
    return { kind: 'reply', text: 'I need permission to see your call history first.' };
  if (access !== 'ok') return needAccess('assistant', 'call back whoever rang');
  const c = callToReturn((await readCalls({ type: 'callBack' }, now)) ?? []);
  if (!c) return { kind: 'reply', text: 'No recent calls to return.' };
  return { name: c.name || c.number, to: c.number };
}
