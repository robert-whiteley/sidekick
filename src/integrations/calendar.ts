/**
 * The phone's calendar: reads events for an answer (the calendar tool), adds and moves them
 * after the user taps Add on the card, deletes them after the confirmation card, and opens one in
 * the phone's calendar app. Everything is read and changed on the phone through the system
 * calendar; nothing is sent anywhere. The calendar data source (memory/sources.ts) is separate:
 * it copies events into memory when the user turns it on.
 */
import { whileAsking } from '@/engine/permission-guard';
import { markGone } from './open-item';
import { type CalEvent, matchEvents, pickNamed } from './calendar-logic';
import type { EventFields } from './types';

import { Platform } from 'react-native';

async function api() {
  return import('expo-calendar');
}

export async function calendarAllowed(ask = true): Promise<boolean> {
  const Calendar = await api();
  if ((await Calendar.getCalendarPermissions()).status === 'granted') return true;
  return (
    ask &&
    whileAsking(async () => (await Calendar.requestCalendarPermissions()).status === 'granted')
  );
}

type CalLike = {
  id: string;
  isPrimary?: boolean;
  allowsModifications?: boolean;
  isVisible?: boolean;
};

/** Android has no single default calendar: the primary writable one, else the first writable. */
export function pickCalendar<T extends CalLike>(cals: T[]): T | null {
  const writable = cals.filter((c) => c.allowsModifications !== false && c.isVisible !== false);
  return writable.find((c) => c.isPrimary) ?? writable[0] ?? null;
}

export function eventDetails(f: EventFields) {
  const start = new Date(f.start);
  // All-day events end at the start of the next day.
  const end = f.allDay
    ? new Date(start.getFullYear(), start.getMonth(), start.getDate() + 1)
    : new Date(f.end);
  const startDay = f.allDay
    ? new Date(start.getFullYear(), start.getMonth(), start.getDate())
    : start;
  return {
    title: f.title,
    startDate: startDay,
    endDate: end,
    allDay: f.allDay,
    location: f.location || null,
    timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone,
    // Only what was asked: an event moved or renamed keeps the repeat and reminders it had.
    ...(f.repeat ? { recurrenceRule: { frequency: f.repeat as never, interval: 1 } } : {}),
    ...(f.remind != null ? { alarms: [{ relativeOffset: -f.remind }] } : {}),
  };
}

export type SavedEvent = {
  id: string;
  calendar: string;
  /** The phone's own event screen was opened (the user taps Save there); nothing is saved yet. */
  form?: boolean;
  /** The screen reported the event saved (Android reports only that it was closed). */
  confirmed?: boolean;
};

/**
 * The phone's own new-event screen, filled in. Needs no calendar permission on Android; on iPhone
 * it works with the write-only access (iOS 17+). The user taps Save there, and can add invitees.
 */
async function openEventForm(f: EventFields): Promise<SavedEvent> {
  const legacy = await import('expo-calendar/legacy');
  const d = eventDetails(f);
  if (Platform.OS === 'ios' && !(await legacy.getCalendarPermissionsAsync()).granted)
    await whileAsking(() => legacy.requestCalendarPermissionsAsync());
  const r = await legacy.createEventInCalendarAsync(d as never);
  const saved = r.action === 'saved';
  if (!saved && r.action !== 'done') throw new Error('The event screen was closed without saving');
  return { id: r.id ?? '', calendar: '', form: true, confirmed: saved };
}

/** Creates or updates the event; returns its id and the name of the calendar it is in. */
export async function saveEvent(f: EventFields): Promise<SavedEvent> {
  if (!(await calendarAllowed())) {
    // No calendar permission: a new event can still be made on the phone's own screen.
    if (f.eventId) throw new Error('Calendar permission not given');
    return openEventForm(f);
  }
  // iPhone can't invite people from an app: the event screen opens with the rest filled in.
  if (!f.eventId && f.invite?.length && Platform.OS === 'ios') return openEventForm(f);
  const Calendar = await api();
  const cals = await Calendar.getCalendars(Calendar.EntityTypes.EVENT);
  if (f.eventId) {
    const ev = await Calendar.ExpoCalendarEvent.get(f.eventId);
    await ev.update(eventDetails(f));
    return { id: f.eventId, calendar: cals.find((c) => c.id === ev.calendarId)?.title ?? '' };
  }
  const open = cals.filter((c) => c.allowsModifications !== false && c.isVisible !== false);
  const named = f.calendar ? pickNamed(open, f.calendar) : null;
  if (f.calendar && !named)
    throw new Error(
      `No calendar called "${f.calendar}" (you have ${open.map((c) => c.title).join(', ') || 'none that take events'})`,
    );
  const cal = named ?? pickCalendar(cals);
  if (!cal) throw new Error('No calendar on this phone accepts new events');
  const ev = await cal.createEvent(eventDetails(f));
  // Android: the invitation goes out through the calendar's own account.
  for (const p of f.invite ?? []) {
    try {
      await ev.createAttendee({
        email: p.email,
        name: p.name,
        role: 'attendee',
        type: 'person',
      } as never);
    } catch {
      // Said below by the card: the event is saved; this one is not invited.
      throw new Error(
        `The event is in your calendar but ${p.name || p.email} could not be invited`,
      );
    }
  }
  return { id: ev.id, calendar: cal.title ?? '' };
}

/**
 * Every event between [from] and [to] with its calendar's name, in time order. Never asks for
 * the permission (the caller does, engine/access.ts): empty without it.
 */
export async function listEvents(from: number, to: number): Promise<CalEvent[]> {
  if (!(await calendarAllowed(false))) return [];
  const Calendar = await api();
  const cals = (await Calendar.getCalendars(Calendar.EntityTypes.EVENT)).filter(
    (c) => c.isVisible !== false,
  );
  if (!cals.length) return [];
  const names = new Map(cals.map((c) => [c.id, c.title ?? '']));
  const events = await Calendar.listEvents(cals, new Date(from), new Date(to));
  return events
    .map((e) => ({
      id: e.id,
      title: e.title ?? '',
      start: new Date(e.startDate).getTime(),
      end: new Date(e.endDate).getTime(),
      allDay: !!e.allDay,
      location: e.location ?? '',
      calendar: names.get(e.calendarId) ?? '',
      repeats: !!e.recurrenceRule || !!e.originalId,
    }))
    .sort((a, b) => a.start - b.start);
}

/** Deletes the events (after the confirmation card); says which went and how many did not. */
export async function deleteEvents(ids: string[]): Promise<{ deleted: string[]; failed: number }> {
  if (!(await calendarAllowed())) throw new Error('Calendar permission not given');
  const Calendar = await api();
  const deleted: string[] = [];
  for (const id of ids) {
    try {
      await (await Calendar.ExpoCalendarEvent.get(id)).delete();
      deleted.push(id);
    } catch {
      // Read-only calendar, or already gone: counted and said.
    }
  }
  markGone(deleted.map((id) => `event:${id}`));
  return { deleted, failed: ids.length - deleted.length };
}

/** Shows the event in the phone's own calendar app (Android) or event screen (iPhone). */
export async function openEvent(id: string): Promise<boolean> {
  try {
    const Calendar = await api();
    await (await Calendar.ExpoCalendarEvent.get(id)).openInCalendar();
    return true;
  } catch {
    return false;
  }
}

/** The upcoming event best matching [title] (for "move the dentist to 4"). */
export async function findEvent(
  title: string,
  now = Date.now(),
): Promise<{
  id: string;
  title: string;
  start: number;
  end: number;
  allDay: boolean;
  location: string;
} | null> {
  if (!(await calendarAllowed(false))) return null;
  const Calendar = await api();
  const cals = await Calendar.getCalendars(Calendar.EntityTypes.EVENT);
  if (!cals.length) return null;
  const events = await Calendar.listEvents(
    cals,
    new Date(now - 86_400_000),
    new Date(now + 60 * 86_400_000),
  );
  const hit = matchEvents(
    events.filter((e) => !!e.title),
    title,
  ).sort((a, b) => new Date(a.startDate).getTime() - new Date(b.startDate).getTime())[0];
  if (!hit) return null;
  return {
    id: hit.id,
    title: hit.title,
    start: new Date(hit.startDate).getTime(),
    end: new Date(hit.endDate).getTime(),
    allDay: !!hit.allDay,
    location: hit.location ?? '',
  };
}

/** Events between [from] and [to] (the daily briefing). Empty without calendar access; never asks. */
export async function eventsBetween(
  from: number,
  to: number,
): Promise<{ title: string; start: number; allDay: boolean }[]> {
  if (!(await calendarAllowed(false))) return [];
  const Calendar = await api();
  const cals = await Calendar.getCalendars(Calendar.EntityTypes.EVENT);
  if (!cals.length) return [];
  const events = await Calendar.listEvents(cals, new Date(from), new Date(to));
  return events.map((e) => ({
    title: e.title ?? 'Event',
    start: new Date(e.startDate).getTime(),
    allDay: !!e.allDay,
  }));
}
