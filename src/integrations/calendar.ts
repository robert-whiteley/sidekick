/**
 * The phone's calendar: reads events for an answer (the calendar tool), adds and moves them
 * after the user taps Add on the card, deletes them after the confirmation card, and opens one in
 * the phone's calendar app. Everything is read and changed on the phone through the system
 * calendar; nothing is sent anywhere. The calendar data source (memory/sources.ts) is separate:
 * it copies events into memory when the user turns it on.
 */
import { errorLabel } from '@/engine/log';
import { whileAsking } from '@/engine/permission-guard';

import { markGone } from './open-item';
import {
  type CalEvent,
  type CalRow,
  calendarLine,
  canRead,
  canWrite,
  matchEvents,
  pickCalendar,
  pickNamed,
} from './calendar-logic';
import type { EventFields } from './types';

import { Platform } from 'react-native';

// Loaded on use (each reaches a native module), with require so logic tests can stand in for them.
/* eslint-disable @typescript-eslint/no-require-imports */
async function api() {
  return require('expo-calendar') as typeof import('expo-calendar');
}

async function legacyApi() {
  return require('expo-calendar/legacy') as typeof import('expo-calendar/legacy');
}
/* eslint-enable @typescript-eslint/no-require-imports */

export async function calendarAllowed(ask = true): Promise<boolean> {
  const Calendar = await api();
  if ((await Calendar.getCalendarPermissions()).status === 'granted') return true;
  return (
    ask &&
    whileAsking(async () => (await Calendar.requestCalendarPermissions()).status === 'granted')
  );
}

export { pickCalendar };

/** One calendar as plain data, read once from whichever API listed it. */
export type Cal = CalRow & { title: string };
type NextCalendar = Awaited<ReturnType<Awaited<ReturnType<typeof api>>['getCalendars']>>[number];
type Loaded = { rows: Cal[]; via: 'next' | 'legacy'; next: Map<string, NextCalendar> };

type Source = { type?: string | null; name?: string | null; isLocalAccount?: boolean | null };

/** The fields of a calendar object (a shared object of the next API, or a legacy record). */
function rowOf(c: {
  id: string;
  title?: string | null;
  isPrimary?: boolean;
  isVisible?: boolean;
  isSynced?: boolean;
  allowsModifications?: boolean;
  accessLevel?: unknown;
  ownerAccount?: string | null;
  source?: Source | null;
}): Cal {
  const source = c.source;
  return {
    id: String(c.id),
    title: c.title ?? '',
    isPrimary: c.isPrimary,
    isVisible: c.isVisible,
    isSynced: c.isSynced,
    allowsModifications: c.allowsModifications,
    accessLevel: c.accessLevel as CalRow['accessLevel'],
    ownerAccount: c.ownerAccount,
    source: source
      ? { type: source.type, name: source.name, isLocalAccount: source.isLocalAccount }
      : null,
  };
}

const logCalendars = (via: string, rows: Cal[]) => {
  console.log(`[calendar] ${via}: ${rows.length} calendars`);
  for (const r of rows) console.log(`[calendar] ${via} calendar ${calendarLine(r)}`);
};

/**
 * The phone's calendars, as plain rows. Android's calendar provider is read through expo-calendar's
 * "next" API; when that fails or none of what it lists can be used for [need] (read: shown;
 * write: takes events), the legacy API's own query is tried, and its rows are used when they do
 * better. Said in the log, so the phone shows which API answered and what each calendar allowed.
 * iPhone has one API that works: no second try.
 */
async function loadCalendars(need: 'read' | 'write'): Promise<Loaded> {
  const Calendar = await api();
  const usable = need === 'read' ? canRead : canWrite;
  let loaded: Loaded | null = null;
  let failure: unknown = null;
  try {
    const cals = await Calendar.getCalendars(Calendar.EntityTypes.EVENT);
    loaded = {
      rows: cals.map((c) => rowOf(c as never)),
      via: 'next',
      next: new Map(cals.map((c) => [String(c.id), c])),
    };
    logCalendars('next', loaded.rows);
  } catch (e) {
    failure = e;
    console.log(`[calendar] next failed: ${errorLabel(e)}`);
  }
  if (loaded?.rows.some(usable) || Platform.OS !== 'android') {
    if (loaded) return loaded;
    throw failure;
  }
  try {
    const legacy = await legacyApi();
    const rows = (await legacy.getCalendarsAsync(legacy.EntityTypes.EVENT)).map((c) =>
      rowOf(c as never),
    );
    logCalendars('legacy', rows);
    if (rows.some(usable) || !loaded) return { rows, via: 'legacy', next: new Map() };
  } catch (e) {
    console.log(`[calendar] legacy failed: ${errorLabel(e)}`);
    if (!loaded) throw failure ?? e;
  }
  return loaded;
}

/** What an event is, read once from either API's object. */
type RawEvent = {
  id: string;
  title: string;
  start: number;
  end: number;
  allDay: boolean;
  location: string;
  notes: string;
  calendarId: string;
  repeats: boolean;
};

function rawEvent(e: {
  id: string;
  title?: string | null;
  startDate: Date | string;
  endDate: Date | string;
  allDay?: boolean;
  location?: string | null;
  notes?: string | null;
  calendarId?: string;
  recurrenceRule?: unknown;
  originalId?: unknown;
}): RawEvent {
  return {
    id: String(e.id),
    title: e.title ?? '',
    start: new Date(e.startDate).getTime(),
    end: new Date(e.endDate).getTime(),
    allDay: !!e.allDay,
    location: e.location ?? '',
    notes: e.notes ?? '',
    calendarId: String(e.calendarId ?? ''),
    repeats: !!e.recurrenceRule || !!e.originalId,
  };
}

/** The events of [ids] between [from] and [to]: the next API, else (Android) the legacy one. */
async function fetchEvents(loaded: Loaded, ids: string[], from: number, to: number) {
  if (!ids.length) return [];
  if (loaded.via === 'next') {
    try {
      const Calendar = await api();
      const found = (await Calendar.listEvents(ids, new Date(from), new Date(to))).map((e) =>
        rawEvent(e as never),
      );
      if (found.length || Platform.OS !== 'android') return found;
      // None through next: the legacy query may know better; both are said in the log.
      console.log('[calendar] next found no events; trying legacy');
    } catch (e) {
      console.log(`[calendar] next events failed: ${errorLabel(e)}`);
      if (Platform.OS !== 'android') throw e;
    }
  }
  const legacy = await legacyApi();
  return (await legacy.getEventsAsync(ids, new Date(from), new Date(to))).map((e) =>
    rawEvent(e as never),
  );
}

/**
 * Every event between [from] and [to] in the calendars the phone shows, with the calendar's
 * name. Never asks for the permission: empty without it.
 */
export async function readEvents(from: number, to: number) {
  if (!(await calendarAllowed(false))) return [];
  const loaded = await loadCalendars('read');
  const cals = loaded.rows.filter(canRead);
  const events = await fetchEvents(
    loaded,
    cals.map((c) => c.id),
    from,
    to,
  );
  console.log(`[calendar] ${loaded.via}: ${cals.length} shown, ${events.length} events`);
  const names = new Map(cals.map((c) => [c.id, c.title]));
  return events
    .map((e) => ({ ...e, calendar: names.get(e.calendarId) ?? '' }))
    .sort((a, b) => a.start - b.start);
}

/** An action on one event by its id: the next API, else (Android) the legacy one. */
async function onEvent<T>(
  next: (Calendar: Awaited<ReturnType<typeof api>>) => Promise<T>,
  legacyFn: (legacy: Awaited<ReturnType<typeof legacyApi>>) => Promise<T>,
): Promise<T> {
  try {
    return await next(await api());
  } catch (e) {
    if (Platform.OS !== 'android') throw e;
    console.log(`[calendar] next event call failed: ${errorLabel(e)}; trying legacy`);
    return legacyFn(await legacyApi());
  }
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
  const legacy = await legacyApi();
  const d = eventDetails(f);
  if (Platform.OS === 'ios' && !(await legacy.getCalendarPermissionsAsync()).granted)
    await whileAsking(() => legacy.requestCalendarPermissionsAsync());
  const r = await legacy.createEventInCalendarAsync(d as never);
  const saved = r.action === 'saved';
  if (!saved && r.action !== 'done') throw new Error('The event screen was closed without saving');
  return { id: r.id ?? '', calendar: '', form: true, confirmed: saved };
}

/** The event's details for the legacy API: it takes no null location. */
function legacyDetails(f: EventFields) {
  const { location, ...rest } = eventDetails(f);
  return { ...rest, ...(location ? { location } : {}) };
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
  const loaded = await loadCalendars(f.eventId ? 'read' : 'write');
  if (f.eventId) {
    const id = f.eventId;
    const calendarId = await onEvent(
      async (Calendar) => {
        const ev = await Calendar.ExpoCalendarEvent.get(id);
        await ev.update(eventDetails(f));
        return String(ev.calendarId);
      },
      async (legacy) => {
        await legacy.updateEventAsync(id, legacyDetails(f) as never);
        return String((await legacy.getEventAsync(id)).calendarId);
      },
    );
    return { id, calendar: loaded.rows.find((c) => c.id === calendarId)?.title ?? '' };
  }
  const open = loaded.rows.filter((c) => canWrite(c) && canRead(c));
  const named = f.calendar ? pickNamed(open, f.calendar) : null;
  if (f.calendar && !named)
    throw new Error(
      `No calendar called "${f.calendar}" (you have ${open.map((c) => c.title).join(', ') || 'none that take events'})`,
    );
  const cal = named ?? pickCalendar(loaded.rows);
  if (!cal) throw new Error('No calendar on this phone accepts new events');
  console.log(`[calendar] adding to ${loaded.via}: ${calendarLine(cal)}`);
  let id: string;
  let invite: (p: { email: string; name: string }) => Promise<unknown>;
  const nextCal = loaded.next.get(cal.id);
  if (nextCal) {
    const ev = await nextCal.createEvent(eventDetails(f));
    id = String(ev.id);
    invite = (p) =>
      ev.createAttendee({
        email: p.email,
        name: p.name,
        role: 'attendee',
        type: 'person',
      } as never);
  } else {
    const legacy = await legacyApi();
    id = await legacy.createEventAsync(cal.id, legacyDetails(f) as never);
    invite = (p) =>
      legacy.createAttendeeAsync(id, {
        email: p.email,
        name: p.name,
        role: 'attendee',
        status: 'none',
        type: 'person',
      } as never);
  }
  // Android: the invitation goes out through the calendar's own account.
  for (const p of f.invite ?? []) {
    try {
      await invite(p);
    } catch {
      // Said below by the card: the event is saved; this one is not invited.
      throw new Error(
        `The event is in your calendar but ${p.name || p.email} could not be invited`,
      );
    }
  }
  return { id, calendar: cal.title };
}

/**
 * Every event between [from] and [to] with its calendar's name, in time order. Never asks for
 * the permission (the caller does, engine/access.ts): empty without it.
 */
export async function listEvents(from: number, to: number): Promise<CalEvent[]> {
  return (await readEvents(from, to)).map((e) => ({
    id: e.id,
    title: e.title,
    start: e.start,
    end: e.end,
    allDay: e.allDay,
    location: e.location,
    calendar: e.calendar,
    repeats: e.repeats,
  }));
}

/** Deletes the events (after the confirmation card); says which went and how many did not. */
export async function deleteEvents(ids: string[]): Promise<{ deleted: string[]; failed: number }> {
  if (!(await calendarAllowed())) throw new Error('Calendar permission not given');
  const deleted: string[] = [];
  for (const id of ids) {
    try {
      await onEvent<unknown>(
        async (Calendar) => (await Calendar.ExpoCalendarEvent.get(id)).delete(),
        (legacy) => legacy.deleteEventAsync(id),
      );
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
    await onEvent<unknown>(
      async (Calendar) => (await Calendar.ExpoCalendarEvent.get(id)).openInCalendar(),
      async (legacy) => {
        await legacy.openEventInCalendarAsync({ id });
      },
    );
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
  const events = await readEvents(now - 86_400_000, now + 60 * 86_400_000);
  const hit = matchEvents(
    events.filter((e) => !!e.title),
    title,
  ).sort((a, b) => a.start - b.start)[0];
  if (!hit) return null;
  return {
    id: hit.id,
    title: hit.title,
    start: hit.start,
    end: hit.end,
    allDay: hit.allDay,
    location: hit.location,
  };
}

/** Events between [from] and [to] (the daily briefing). Empty without calendar access; never asks. */
export async function eventsBetween(
  from: number,
  to: number,
): Promise<{ title: string; start: number; allDay: boolean }[]> {
  return (await readEvents(from, to)).map((e) => ({
    title: e.title || 'Event',
    start: e.start,
    allDay: e.allDay,
  }));
}
