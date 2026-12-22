/**
 * The iPhone's Reminders app, through EventKit (expo-calendar's reminder API): reminders made in
 * Sidekick live there when the user chooses it, so they show on the lock screen, the watch and
 * in Siri, and Sidekick reads, completes, changes and deletes them there. Everything is read and
 * changed on the phone; nothing is sent anywhere. iPhone only (Android has no system list:
 * Sidekick's own list stays, with Google Tasks sync).
 */
import type { Repeat } from '@/memory/repeat-logic';
import { untilText } from '@/memory/followup-logic';

import { whileAsking } from '@/engine/permission-guard';
import { appleRecurrence, type ReminderItem } from './reminders-logic';

async function api() {
  return import('expo-calendar');
}

export type RemindersAccess = 'allowed' | 'ask' | 'settings';

export async function remindersAccess(): Promise<RemindersAccess> {
  const Calendar = await api();
  const p = await Calendar.getRemindersPermissions();
  return p.status === 'granted' ? 'allowed' : p.canAskAgain === false ? 'settings' : 'ask';
}

/** Shows Apple's prompt; true when reminders may now be read and changed. */
export async function requestReminders(): Promise<boolean> {
  const Calendar = await api();
  if ((await Calendar.getRemindersPermissions()).status === 'granted') return true;
  return whileAsking(
    async () => (await Calendar.requestRemindersPermissions()).status === 'granted',
  );
}

type ListLike = { id: string; title?: string; allowsModifications?: boolean };

/** The list new reminders go to: the first one that can be changed. */
export function pickList<T extends ListLike>(lists: T[]): T | null {
  return lists.find((l) => l.allowsModifications !== false) ?? null;
}

const ms = (v: string | Date | undefined | null): number | null => {
  if (!v) return null;
  const t = new Date(v).getTime();
  return Number.isNaN(t) ? null : t;
};

type RawReminder = {
  id?: string;
  title?: string;
  dueDate?: string | Date;
  allDay?: boolean;
  completed?: boolean;
  recurrenceRule?: { frequency?: string; endDate?: string | Date } | null;
};

export function toItem(r: RawReminder): ReminderItem | null {
  if (!r.id) return null;
  return {
    id: r.id,
    title: (r.title ?? '').trim() || 'Untitled',
    dueAt: ms(r.dueDate),
    allDay: !!r.allDay,
    done: !!r.completed,
    repeats: r.recurrenceRule?.frequency
      ? [`repeats ${r.recurrenceRule.frequency}`, untilText(ms(r.recurrenceRule.endDate))]
          .filter(Boolean)
          .join(' ')
      : undefined,
  };
}

/** Every reminder not yet done, from all the user's lists, soonest first (undated last). */
export async function listAppleReminders(): Promise<ReminderItem[]> {
  const Calendar = await api();
  const lists = await Calendar.getCalendars(Calendar.EntityTypes.REMINDER);
  const out: ReminderItem[] = [];
  for (const l of lists) {
    const rows = await l.listReminders(null, null, Calendar.ReminderStatus.INCOMPLETE);
    for (const r of rows) {
      const item = toItem(r);
      if (item) out.push(item);
    }
  }
  return out.sort((a, b) => (a.dueAt ?? Infinity) - (b.dueAt ?? Infinity));
}

export type NewReminder = {
  title: string;
  dueAt: number | null;
  allDay: boolean;
  repeat?: Repeat | null;
  /** The repeat's end (ms): the recurrence's end date. */
  until?: number | null;
};

function details(r: Partial<NewReminder>) {
  const out: Record<string, unknown> = {};
  if (r.title !== undefined) out.title = r.title;
  if (r.dueAt !== undefined && r.dueAt !== null) {
    const due = new Date(r.dueAt);
    out.dueDate = due;
    out.allDay = !!r.allDay;
    out.timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone;
    // A time of day: the Reminders app notifies at that time.
    if (!r.allDay) out.alarms = [{ absoluteDate: due.toISOString() }];
  }
  const rule = appleRecurrence(r.repeat, r.until);
  if (rule) out.recurrenceRule = rule;
  return out;
}

/** Adds it to the user's reminders list; returns its id and the list's name. */
export async function addAppleReminder(r: NewReminder): Promise<{ id: string; list: string }> {
  const Calendar = await api();
  const list = pickList(await Calendar.getCalendars(Calendar.EntityTypes.REMINDER));
  if (!list) throw new Error('No reminders list can be changed');
  const made = await list.createReminder(details(r) as never);
  return { id: made.id ?? '', list: list.title ?? 'Reminders' };
}

export async function completeAppleReminders(ids: string[]): Promise<number> {
  const Calendar = await api();
  let n = 0;
  for (const id of ids) {
    try {
      const r = await Calendar.ExpoCalendarReminder.get(id);
      await r.update({ completed: true } as never);
      n++;
    } catch {
      // Gone meanwhile, or in a list that can't be changed.
    }
  }
  return n;
}

export async function updateAppleReminder(
  id: string,
  patch: { title?: string; dueAt?: number; allDay?: boolean },
): Promise<void> {
  const Calendar = await api();
  const r = await Calendar.ExpoCalendarReminder.get(id);
  await r.update(details(patch) as never);
}

export async function deleteAppleReminders(
  ids: string[],
): Promise<{ deleted: number; failed: number }> {
  const Calendar = await api();
  let deleted = 0;
  for (const id of ids) {
    try {
      const r = await Calendar.ExpoCalendarReminder.get(id);
      await r.delete();
      deleted++;
    } catch {
      // Counted as failed below.
    }
  }
  return { deleted, failed: ids.length - deleted };
}
