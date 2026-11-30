/**
 * Reminders and to-dos in one shape, whichever list holds them: Sidekick's own (memory/
 * followups.ts, synced to Google Tasks on Android) or the iPhone's Reminders app
 * (apple-reminders.ts). The pure part: where new ones go, how the list is written out for the
 * model, the recurrence a repeat becomes in Apple Reminders, and the words of the delete card.
 *
 * Tested in __tests__/reminders-test.ts.
 */
import type { Repeat } from '@/memory/repeat-logic';

/** Where new reminders and to-dos go (the reminders_list setting). */
export type RemindersIn = 'sidekick' | 'apple';

export type ReminderItem = {
  /** The list's own id (a number as text for Sidekick's list). */
  id: string;
  title: string;
  /** When it is due (ms), or null for a to-do with no time. */
  dueAt: number | null;
  allDay: boolean;
  done: boolean;
  /** A repeat, in words ("every day"), if it has one. */
  repeats?: string;
};

/** Apple Reminders is used only on an iPhone, and only when chosen. */
export const usesApple = (choice: RemindersIn | undefined, os: string) =>
  os === 'ios' && choice === 'apple';

export const LIST_NAME: Record<RemindersIn, string> = {
  sidekick: 'your Sidekick to-dos',
  apple: 'Apple Reminders',
};

const two = (n: number) => String(n).padStart(2, '0');

/** "2026-11-30 09:00" in the phone's time, or the day alone. */
export function dueText(dueAt: number | null, allDay: boolean): string {
  if (dueAt == null) return 'no time';
  const d = new Date(dueAt);
  const day = `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}`;
  return allDay ? day : `${day} ${two(d.getHours())}:${two(d.getMinutes())}`;
}

/** One reminder as a line of raw data for the model. */
export function reminderLine(r: ReminderItem): string {
  return `${r.title} (${[
    r.dueAt == null ? 'no time' : `due ${dueText(r.dueAt, r.allDay)}`,
    r.repeats,
    r.done ? 'done' : 'not done',
  ]
    .filter(Boolean)
    .join(', ')})`;
}

export const repeatWords = (r: Repeat | null | undefined): string | undefined => {
  if (!r) return undefined;
  if (r === 'daily') return 'every day';
  if (r === 'weekdays') return 'every weekday';
  const days = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  return `every ${days[Number(r.slice(7))] ?? 'week'}`;
};

/**
 * A Sidekick repeat as an EventKit recurrence (expo-calendar's RecurrenceRule; its days run
 * 1 = Sunday … 7 = Saturday).
 */
export function appleRecurrence(r: Repeat | null | undefined): {
  frequency: 'daily' | 'weekly';
  interval: number;
  daysOfTheWeek?: { dayOfTheWeek: number }[];
} | null {
  if (!r) return null;
  if (r === 'daily') return { frequency: 'daily', interval: 1 };
  const days = r === 'weekdays' ? [1, 2, 3, 4, 5] : [Number(r.slice(7))];
  return {
    frequency: 'weekly',
    interval: 1,
    daysOfTheWeek: days.map((d) => ({ dayOfTheWeek: d + 1 })),
  };
}

const quoted = (items: ReminderItem[], max = 5) => {
  const shown = items.slice(0, max).map((r) => `“${r.title}”`);
  const more = items.length - shown.length;
  return `${shown.join(', ')}${more > 0 ? ` and ${more} more` : ''}`;
};

const count = (n: number) => `${n} reminder${n === 1 ? '' : 's'}`;

/** The confirmation card before a delete: exactly what, how many and from where. */
export function deleteCard(
  items: ReminderItem[],
  where: RemindersIn,
): { card: string; button: string } {
  return {
    card: `Delete ${count(items.length)} from ${LIST_NAME[where]}: ${quoted(items, 8)}? This can’t be undone.`,
    button: items.length === 1 ? 'Delete' : `Delete ${items.length}`,
  };
}

export function deleteAsk(items: ReminderItem[], where: RemindersIn): string {
  return `That is ${count(items.length)} in ${LIST_NAME[where]}: ${quoted(items)}. Tap Delete below to remove ${items.length === 1 ? 'it' : 'them'}.`;
}

export function deletedLine(deleted: number, failed: number, where: RemindersIn): string {
  if (!deleted) return `Nothing was deleted from ${LIST_NAME[where]}.`;
  return `Deleted ${count(deleted)} from ${LIST_NAME[where]}${failed ? `; ${failed} could not be deleted` : ''}.`;
}

export function doneLine(items: ReminderItem[], where: RemindersIn): string {
  return `Marked ${quoted(items)} as done in ${LIST_NAME[where]}.`;
}
