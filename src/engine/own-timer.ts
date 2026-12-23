/**
 * Timers on iPhone, which has no public Clock timer: Sidekick's own, a local notification after
 * the time (sound, even with the app closed). Android uses the Clock app's timer instead
 * (integrations/native.ts). Nothing leaves the phone. A silent switch or Focus can mute it, so
 * the reply says what it is.
 */
import * as Notifications from 'expo-notifications';

import { whileAsking } from './permission-guard';

const TAG = 'sidekick-own-timer';

async function allowed(): Promise<boolean> {
  const p = await Notifications.getPermissionsAsync();
  if (p.granted) return true;
  if (p.canAskAgain === false) return false;
  return whileAsking(async () => (await Notifications.requestPermissionsAsync()).granted);
}

/** Starts the timer; false when notifications are not allowed. */
export async function startOwnTimer(seconds: number, label: string): Promise<boolean> {
  if (!(await allowed())) return false;
  const secs = Math.max(1, Math.round(seconds));
  await Notifications.scheduleNotificationAsync({
    content: {
      title: label ? `Timer: ${label}` : 'Timer',
      body: 'Your timer is done.',
      sound: true,
      data: { tag: TAG, label, at: Date.now() + secs * 1000 },
    },
    trigger: {
      type: Notifications.SchedulableTriggerInputTypes.TIME_INTERVAL,
      seconds: secs,
    },
  });
  return true;
}

/** Cancels Sidekick's running timers: how many were waiting. */
export async function cancelOwnTimers(): Promise<number> {
  const pending = await Notifications.getAllScheduledNotificationsAsync();
  const mine = pending.filter((n) => n.content.data?.tag === TAG);
  for (const n of mine) await Notifications.cancelScheduledNotificationAsync(n.identifier);
  return mine.length;
}

/** Sidekick's running timers and the seconds each has left, the soonest first. */
export async function ownTimersLeft(now: number): Promise<{ label: string; seconds: number }[]> {
  const pending = await Notifications.getAllScheduledNotificationsAsync();
  return pending
    .map((n) => n.content.data)
    .filter((d) => d?.tag === TAG && Number(d.at) > now)
    .map((d) => ({
      label: String(d!.label ?? ''),
      seconds: Math.ceil((Number(d!.at) - now) / 1000),
    })) // prettier-ignore
    .sort((a, b) => a.seconds - b.seconds);
}
