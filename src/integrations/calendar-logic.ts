/**
 * Calendar answers worked out in code: which days some time words mean, which events a request
 * names, and the exact lines said about them (what is in the calendar, what was added and where,
 * what a delete would remove). Pure; tested in __tests__/calendar-logic-test.ts. The phone's
 * calendar itself is read and changed in calendar.ts.
 */
import type { EventsCard } from '@/engine/cards';
import { parseWhen } from '@/memory/followup-logic';
import { marksIn, spanIn } from '@/memory/moment-words';

import type { EventFields, EventRepeat } from './types';

export type CalEvent = {
  id: string;
  title: string;
  start: number;
  end: number;
  allDay: boolean;
  location: string;
  /** The name of the calendar it is in ("Personal", "Work"). */
  calendar: string;
  /** A repeating event: never deleted from the chat (see deletePlan). */
  repeats: boolean;
  /**
   * Marked "free" in the calendar (shown as free, a transparent event: a reminder to self, a
   * colleague's day off): it is listed like any event, but its time is not taken.
   */
  free?: boolean;
};

export type Span = { from: number; to: number; label: string };

const DAY = 86_400_000;

function dayStart(now: Date, add = 0): number {
  return new Date(now.getFullYear(), now.getMonth(), now.getDate() + add).getTime();
}

const dayLabel = (ms: number) =>
  new Date(ms).toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' });
const timeLabel = (ms: number) =>
  new Date(ms).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });

/**
 * The days the time words mean, for reading the calendar: "today", "tomorrow", "this week",
 * "the weekend", "next month", "the next 3 days", or a day parseWhen reads ("Friday", "3 March").
 * Whole days, in the phone's time. Null when the words name no time.
 */
export function parseSpan(words: string, now: Date): Span | null {
  const s = ` ${words
    .toLowerCase()
    .replace(/[,.?!]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()} `;
  if (!s.trim()) return null;
  const today = dayStart(now);
  const days = (from: number, n: number, label: string): Span => ({
    from: dayStart(now, from),
    to: dayStart(now, from + n),
    label,
  });
  if (/ day after tomorrow /.test(s)) return days(2, 1, `on ${dayLabel(dayStart(now, 2))}`);
  if (/ tomorrow /.test(s)) return days(1, 1, 'tomorrow');
  if (/ (tonight|this evening) /.test(s))
    return { from: today + 17 * 3_600_000, to: today + DAY, label: 'this evening' };
  if (/ (today|now|this (morning|afternoon)) /.test(s)) return days(0, 1, 'today');
  const few = / (?:next|coming) (\d+|few|couple of) days /.exec(s);
  if (few) {
    const n = few[1] === 'few' ? 3 : few[1] === 'couple of' ? 2 : Math.min(60, +few[1] || 3);
    return days(0, n + 1, `in the next ${n} days`);
  }
  // Weeks run Monday to Sunday.
  const sinceMonday = (now.getDay() + 6) % 7;
  if (/ next week /.test(s)) return days(7 - sinceMonday, 7, 'next week');
  if (/ (this|the|rest of the) week /.test(s)) return days(0, 7 - sinceMonday, 'this week');
  if (/ weekend /.test(s)) {
    const toSat = sinceMonday >= 5 ? 0 : 5 - sinceMonday;
    const next = / next weekend /.test(s) && sinceMonday < 5 ? 7 : 0;
    return days(toSat + next, sinceMonday === 6 ? 1 : 2, next ? 'next weekend' : 'this weekend');
  }
  if (/ next month /.test(s)) {
    const from = new Date(now.getFullYear(), now.getMonth() + 1, 1).getTime();
    const to = new Date(now.getFullYear(), now.getMonth() + 2, 1).getTime();
    return { from, to, label: 'next month' };
  }
  if (/ (this|the) month /.test(s))
    return {
      from: today,
      to: new Date(now.getFullYear(), now.getMonth() + 1, 1).getTime(),
      label: 'this month',
    };
  const w = parseWhen(words, now);
  if (!w) return null;
  const d = new Date(w.at);
  const from = new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  const to = new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1).getTime();
  return { from, to, label: `on ${dayLabel(from)}` };
}

/** "Fri 4 Dec, 3:00 PM to 4:00 PM" (or the day alone for an all-day event). */
export function eventTime(e: Pick<CalEvent, 'start' | 'end' | 'allDay'>, withDay = true): string {
  const day = dayLabel(e.start);
  if (e.allDay) return withDay ? `${day}, all day` : 'All day';
  const sameDay = new Date(e.start).toDateString() === new Date(e.end).toDateString();
  const until =
    e.end > e.start
      ? ` to ${sameDay ? timeLabel(e.end) : `${dayLabel(e.end)}, ${timeLabel(e.end)}`}`
      : '';
  return `${withDay ? `${day}, ` : ''}${timeLabel(e.start)}${until}`;
}

/** One event as a line: its time, title, place and calendar. */
export function eventLine(e: CalEvent, withDay = true): string {
  const place = e.location ? `, at ${e.location}` : '';
  const cal = e.calendar ? ` (${e.calendar} calendar)` : '';
  return `${eventTime(e, withDay)}: ${e.title || 'Event'}${place}${cal}`;
}

/** How many events a reply lists before "and N more". */
export const MAX_LISTED = 12;

/**
 * What is in the calendar for [span], said exactly: a count and one line per event, in time
 * order. [about]: the events were also narrowed to a name ("dentist").
 */
export function describeEvents(events: CalEvent[], span: Span, about = ''): string {
  const sorted = [...events].sort((a, b) => a.start - b.start);
  const what = about ? ` for "${about}"` : '';
  if (!sorted.length) return `Nothing in your calendar ${span.label}${what}.`;
  const oneDay = span.to - span.from <= DAY;
  const shown = sorted.slice(0, MAX_LISTED);
  const more = sorted.length - shown.length;
  const n = sorted.length;
  const head = `${n} event${n === 1 ? '' : 's'} in your calendar ${span.label}${what}:`;
  return [
    head,
    ...shown.map((e) => `• ${eventLine(e, !oneDay)}`),
    ...(more ? [`…and ${more} more.`] : []),
  ].join('\n');
}

/**
 * The same events as a card: rows of day, time, title and place, in time order. Null when there
 * are none (the words alone say "Nothing in your calendar today"). [open] gives each row the
 * address that opens it in the calendar.
 */
export function eventsCard(
  events: CalEvent[],
  span: Span,
  about = '',
  open?: (e: CalEvent) => string | undefined,
): EventsCard | null {
  const sorted = [...events].sort((a, b) => a.start - b.start);
  if (!sorted.length) return null;
  const oneDay = span.to - span.from <= DAY;
  const n = sorted.length;
  const what = about ? ` for "${about}"` : '';
  const more = n - MAX_LISTED;
  return {
    type: 'events',
    heading: `${n} event${n === 1 ? '' : 's'} in your calendar ${span.label}${what}`,
    rows: sorted.slice(0, MAX_LISTED).map((e) => ({
      ...(oneDay ? {} : { day: dayLabel(e.start) }),
      time: e.allDay ? 'All day' : timeLabel(e.start),
      title: e.title || 'Event',
      ...(e.location ? { place: e.location } : {}),
      ...(open?.(e) ? { open: open(e) } : {}),
    })),
    ...(more > 0 ? { more } : {}),
  };
}

const words = (t: string) =>
  t
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .split(' ')
    .filter((w) => w.length >= 3);

/** One letter wrong, missing, extra or swapped (words of 5+ letters): "dentsit" is "dentist". */
function nearly(a: string, b: string): boolean {
  if (a.length < 5 || b.length < 5 || Math.abs(a.length - b.length) > 1) return false;
  let i = 0;
  while (i < a.length && a[i] === b[i]) i++;
  const swapped = a[i] === b[i + 1] && a[i + 1] === b[i] && a.slice(i + 2) === b.slice(i + 2);
  return (
    swapped ||
    a.slice(i + 1) === b.slice(i + 1) ||
    a.slice(i + 1) === b.slice(i) ||
    a.slice(i) === b.slice(i + 1)
  );
}

const sameWord = (w: string, t: string) => t.startsWith(w) || w.startsWith(t) || nearly(w, t);

/**
 * The events a few said words name ("dentist appointment" → "Dentist"): those whose title holds
 * the words as said; else those sharing the most words with them (a typo allowed), and of those
 * the ones whose own title is most covered, so a said "Sidekick test event" finds "Sidekick test"
 * before "Sidekick launch event". All of them for no words.
 */
export function matchEvents<T extends { title: string }>(events: T[], said: string): T[] {
  const want = said.trim().toLowerCase();
  if (!want) return events;
  const whole = events.filter((e) => e.title.toLowerCase().includes(want));
  if (whole.length) return whole;
  const ws = words(want);
  if (!ws.length) return [];
  const scored = events.map((e) => {
    const title = words(e.title);
    const hits = ws.filter((w) => title.some((t) => sameWord(w, t))).length;
    const covered = title.length
      ? title.filter((t) => ws.some((w) => sameWord(w, t))).length / title.length
      : 0;
    return { e, hits, covered };
  });
  const best = Math.max(0, ...scored.map((x) => x.hits));
  if (!best) return [];
  const top = scored.filter((x) => x.hits === best);
  const most = Math.max(...top.map((x) => x.covered));
  return top.filter((x) => x.covered === most).map((x) => x.e);
}

/** Minutes since midnight: a part of a day. */
export type DayHours = { from: number; to: number };

/** The day free time is looked in when working hours are not known: 8:00 to 20:00. */
export const FREE_DAY: DayHours = { from: 8 * 60, to: 20 * 60 };
/** The shortest gap called free when no length is asked for. */
export const MIN_FREE_MINUTES = 30;
/** At most this many days are searched (a month asked for is cut there). */
const MAX_FREE_DAYS = 62;
/** Free time starts on the next quarter hour after now, not at an odd minute. */
const QUARTER = 15 * 60_000;

export type FreeSlot = { start: number; end: number };

export type FreeOptions = {
  /** Working hours, if known: used on Monday to Friday instead of FREE_DAY. */
  work?: DayHours | null;
  /** The length asked for ("a free hour"): shorter gaps are left out. */
  minutes?: number;
  /** A part of the day asked for ("in the afternoon"): only free time inside it. */
  after?: number | null;
  before?: number | null;
};

/** Monday to Friday (working hours apply), in the phone's time. */
const weekday = (d: Date) => d.getDay() >= 1 && d.getDay() <= 5;

/**
 * The free gaps in [span]: on each day, the day's hours (working hours on weekdays when known,
 * else FREE_DAY), narrowed to the part of the day asked for, minus every timed event. All-day
 * events (birthdays, holidays, "working from home") do not make a day busy, as in most calendar
 * apps, and neither does an event the calendar marks as free (CalEvent.free). Time already past today is left out. Gaps shorter than the length asked (or
 * MIN_FREE_MINUTES) are dropped. In time order.
 */
export function freeSlots(
  events: Pick<CalEvent, 'start' | 'end' | 'allDay' | 'free'>[],
  span: Span,
  now: Date,
  o: FreeOptions = {},
): FreeSlot[] {
  const need = Math.max(5, o.minutes && o.minutes > 0 ? o.minutes : MIN_FREE_MINUTES) * 60_000;
  const busy = events
    .filter((e) => !e.allDay && !e.free && e.end > e.start)
    .map((e) => ({ start: e.start, end: e.end }))
    .sort((a, b) => a.start - b.start);
  const earliest = Math.ceil(now.getTime() / QUARTER) * QUARTER;
  const out: FreeSlot[] = [];
  const first = new Date(span.from);
  for (let i = 0; i < MAX_FREE_DAYS; i++) {
    const d = new Date(first.getFullYear(), first.getMonth(), first.getDate() + i);
    if (d.getTime() >= span.to) break;
    const hours = o.work && weekday(d) ? o.work : FREE_DAY;
    const lo = Math.max(hours.from, o.after ?? 0);
    const hi = Math.min(hours.to, o.before ?? 24 * 60);
    if (hi <= lo) continue;
    const at = (min: number) => new Date(d.getFullYear(), d.getMonth(), d.getDate(), 0, min);
    let from = Math.max(at(lo).getTime(), span.from, earliest);
    const to = Math.min(at(hi).getTime(), span.to);
    for (const b of busy) {
      if (b.end <= from) continue;
      if (b.start >= to) break;
      if (b.start - from >= need) out.push({ start: from, end: b.start });
      from = Math.max(from, b.end);
    }
    if (to - from >= need) out.push({ start: from, end: to });
  }
  return out;
}

/** "45 min", "1 h", "2 h 30 min". */
export function lengthText(ms: number): string {
  const m = Math.round(ms / 60_000);
  const h = Math.floor(m / 60);
  const r = m % 60;
  return h ? `${h} h${r ? ` ${r} min` : ''}` : `${r} min`;
}

/** Which hours were searched, said with the answer so a wrong guess is seen. */
function hoursNote(o: FreeOptions): string {
  const hhmm = (m: number) =>
    `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
  const day = o.work
    ? `within your working hours (${hhmm(o.work.from)} to ${hhmm(o.work.to)}) on weekdays and ${hhmm(FREE_DAY.from)} to ${hhmm(FREE_DAY.to)} at weekends`
    : `between ${hhmm(FREE_DAY.from)} and ${hhmm(FREE_DAY.to)}`;
  const part =
    o.after != null || o.before != null
      ? `, from ${hhmm(o.after ?? 0)} to ${hhmm(o.before ?? 24 * 60)}`
      : '';
  return `${day}${part}`;
}

/**
 * The free time in [span], said exactly: one line per gap with its length, in time order, and the
 * hours that were searched. [slots] from freeSlots with the same options.
 */
export function describeFree(slots: FreeSlot[], span: Span, o: FreeOptions = {}): string {
  const at = hoursNote(o);
  const long = o.minutes && o.minutes > 0 ? ` of ${lengthText(o.minutes * 60_000)} or more` : '';
  if (!slots.length) return `No free time${long} in your calendar ${span.label} (${at}).`;
  const oneDay = span.to - span.from <= DAY;
  const shown = slots.slice(0, MAX_LISTED);
  const more = slots.length - shown.length;
  return [
    `Free time${long} in your calendar ${span.label} (${at}):`,
    ...shown.map(
      (f) =>
        `• ${oneDay ? '' : `${dayLabel(f.start)}, `}${timeLabel(f.start)} to ${timeLabel(f.end)} (${lengthText(f.end - f.start)})`,
    ),
    ...(more ? [`…and ${more} more.`] : []),
  ].join('\n');
}

/** The same gaps as a calendar card: day, start, and "Free until 10:30 AM · 1 h 30 min". */
export function freeCard(slots: FreeSlot[], span: Span): EventsCard | null {
  if (!slots.length) return null;
  const oneDay = span.to - span.from <= DAY;
  const more = slots.length - MAX_LISTED;
  return {
    type: 'events',
    heading: `Free time in your calendar ${span.label}`,
    rows: slots.slice(0, MAX_LISTED).map((f) => ({
      ...(oneDay ? {} : { day: dayLabel(f.start) }),
      time: timeLabel(f.start),
      title: `Free until ${timeLabel(f.end)} · ${lengthText(f.end - f.start)}`,
    })),
    ...(more > 0 ? { more } : {}),
  };
}

/** A new event lasts an hour unless a length is said. */
export const DEFAULT_EVENT_MINUTES = 60;
const MAX_EVENT_MINUTES = 7 * 24 * 60;

/**
 * How long a new event lasts, in minutes: the length the model filled, else one said in the time
 * words ("3pm for 30 minutes", "for an hour and a half", "for 2 hours"), else the one length of
 * time the request names in its own language beside the event's time ([saidLength]), else an hour.
 */
export function eventMinutes(
  filled: unknown,
  when: string,
  question = '',
  start?: number,
  now?: Date,
  /** The minutes before it that the model filled for its reminder: a length said for that. */
  lead?: unknown,
): number {
  if (typeof filled === 'number' && filled >= 1 && filled <= MAX_EVENT_MINUTES)
    return Math.round(filled);
  const m =
    /\bfor\s+(\d+(?:[.,]\d+)?|an?|one|half\s+an?)\s*(?:(and\s+a\s+half)\s+)?(minutes?|mins?|hours?|hrs?|h)\b(\s+and\s+a\s+half)?/i.exec(
      when,
    );
  if (!m) {
    const said = saidLength(question, start, now);
    return said !== null && said !== lead ? said : DEFAULT_EVENT_MINUTES;
  }
  const n = /^half/i.test(m[1]) ? 0.5 : /^\d/.test(m[1]) ? +m[1].replace(',', '.') : 1;
  const half = m[2] || m[4] ? 0.5 : 0;
  const per = /^h/i.test(m[3]) ? 60 : 1;
  const mins = Math.round((n + half) * per);
  return mins >= 1 && mins <= MAX_EVENT_MINUTES ? mins : DEFAULT_EVENT_MINUTES;
}

/**
 * The length of an event from the request's own words, in any of the app's languages and the
 * phone's own (moment-words.ts: a number in digits with the platform's word for minutes or
 * hours after it: "für 90 Minuten", "pendant 2 heures", "2時間"), when the model filled none:
 * the English pattern above read "for 2 hours" only (docs/ENGLISH-ONLY-AUDIT.md M15). Only when
 * the request names exactly one such length and, apart from it, the clock time the event starts
 * at: a length with no clock beside it is how the start itself is said ("in 2 Stunden"), and so
 * is one that leads from [now] to the [start]. Null otherwise: the event then lasts an hour.
 */
export function saidLength(question: string, start?: number, now?: Date): number | null {
  if (!question.trim()) return null;
  const span = spanIn(question);
  if (!span || span.minutes < 1 || span.minutes >= 1440) return null;
  const clocks = marksIn(question).filter(
    (k) => k.kind === 'clock' && !(k.a < span.b && span.a < k.b),
  );
  if (clocks.length !== 1) return null;
  if (start !== undefined && now && Math.abs(start - now.getTime() - span.minutes * 60_000) < 120_000) return null; // prettier-ignore
  return span.minutes;
}

/** The most events one confirmation card deletes. */
export const MAX_DELETE = 10;

export type DeletePlan =
  /** Nothing to confirm: say this. */
  | { kind: 'say'; text: string }
  /** Show the card: [card] lists exactly what goes, [button] is its label. */
  | { kind: 'confirm'; events: CalEvent[]; card: string; button: string; text: string };

/**
 * What "delete …" would remove, for the confirmation card. With a day or span said: every event
 * in it that matches. Without one: only the next event that matches (one event, never a guess at
 * several). Repeating events are left alone (deleting one would remove every occurrence on
 * Android and one on iPhone), and more than MAX_DELETE at once is refused.
 */
export function deletePlan(
  events: CalEvent[],
  said: string,
  span: Span | null,
  now: number,
): DeletePlan {
  const upcoming = events.filter((e) => e.end >= now || e.allDay).sort((a, b) => a.start - b.start);
  const named = matchEvents(upcoming, said);
  const where = span ? ` ${span.label}` : '';
  const what = said.trim() ? `"${said.trim()}"` : 'any event';
  if (!named.length) return { kind: 'say', text: `I can't find ${what} in your calendar${where}.` };
  const single = named.filter((e) => !e.repeats);
  const repeating = named.length - single.length;
  const repeatNote = repeating
    ? ` ${repeating === 1 ? 'One repeats' : `${repeating} repeat`}, so I left ${repeating === 1 ? 'it' : 'them'} out: delete a repeating event in your calendar app.`
    : '';
  if (!single.length)
    return {
      kind: 'say',
      text: `${named[0].title} is a repeating event. Delete it in your calendar app, where you can choose one day or all of them.`,
    };
  const chosen = span ? single : single.slice(0, 1);
  if (chosen.length > MAX_DELETE)
    return {
      kind: 'say',
      text: `That is ${chosen.length} events. I delete at most ${MAX_DELETE} at a time: name the event or a shorter time.`,
    };
  const n = chosen.length;
  const card = [
    n === 1
      ? 'Delete this event from your calendar?'
      : `Delete these ${n} events from your calendar?`,
    ...chosen.map((e) => `• ${eventLine(e)}`),
    'It goes from the calendar on this phone and from the account it syncs with. This can’t be undone.',
  ].join('\n');
  return {
    kind: 'confirm',
    events: chosen,
    card,
    button: n === 1 ? 'Delete' : `Delete all ${n}`,
    text:
      `I found ${n === 1 ? `${chosen[0].title}, ${eventTime(chosen[0])}` : `${n} events${where}`}. ` +
      `Nothing is deleted until you tap ${n === 1 ? 'Delete' : `Delete all ${n}`} on the card.${repeatNote}`,
  };
}

/** "Added to your Personal calendar: Dentist, Fri 4 Dec, 3:00 PM to 4:00 PM." */
export function savedLine(
  e: Pick<CalEvent, 'title' | 'start' | 'end' | 'allDay' | 'location'>,
  calendar: string,
  moved: boolean,
): string {
  const cal = calendar ? `your ${calendar} calendar` : 'your calendar';
  const place = e.location ? `, at ${e.location}` : '';
  return `${moved ? 'Updated in' : 'Added to'} ${cal}: ${e.title}, ${eventTime(e)}${place}`;
}

/** After the card's Delete: what was removed, and anything that couldn't be. */
export function deletedLine(done: CalEvent[], failed: number): string {
  const n = done.length;
  const list = done.map((e) => `${e.title}, ${eventTime(e)}`).join('; ');
  const fail = failed ? ` ${failed} couldn’t be deleted (your calendar app may not allow it).` : '';
  if (!n) return `Nothing was deleted.${fail}`;
  return `Deleted ${n === 1 ? '' : `${n} events `}from your calendar: ${list}.${fail}`;
}

const REPEATS: EventRepeat[] = ['daily', 'weekly', 'monthly', 'yearly'];

/** The repeat the model named, if it is one the calendar can hold. */
export const eventRepeat = (v: unknown): EventRepeat | null =>
  REPEATS.includes(v as EventRepeat) ? (v as EventRepeat) : null;

/** A reminder length in minutes, or null when none was said (0 means at the start). */
export function eventRemind(v: unknown): number | null {
  return typeof v === 'number' && v >= 0 && v <= 40_320 ? Math.round(v) : null;
}

/** "every week on Friday", "every month on the 4th", "every year on 4 December". */
export function repeatText(r: EventRepeat, start: number): string {
  const d = new Date(start);
  switch (r) {
    case 'daily':
      return 'every day';
    case 'weekly':
      return `every week on ${d.toLocaleDateString(undefined, { weekday: 'long' })}`;
    case 'monthly':
      return `every month on day ${d.getDate()}`;
    case 'yearly':
      return `every year on ${d.toLocaleDateString(undefined, { day: 'numeric', month: 'long' })}`;
  }
}

/** "30 minutes before", "1 hour before", "at the start". */
export function remindText(min: number): string {
  if (min === 0) return 'at the start';
  if (min % 1440 === 0) return `${min / 1440} day${min === 1440 ? '' : 's'} before`;
  if (min % 60 === 0) return `${min / 60} hour${min === 60 ? '' : 's'} before`;
  return `${min} minute${min === 1 ? '' : 's'} before`;
}

/** The people an invitation goes to, exactly as the card says: "Sam Taylor <their address>, ...". */
export const inviteText = (invite: { name: string; email: string }[]): string =>
  invite.map((p) => (p.name && p.name !== p.email ? `${p.name} <${p.email}>` : p.email)).join(', ');

/** The lines under an event card's title: what repeats, reminds, which calendar, who is invited. */
export function extraLines(f: EventFields, android: boolean): string[] {
  const out: string[] = [];
  if (f.repeat) out.push(`Repeats ${repeatText(f.repeat, f.start)}`);
  if (f.remind != null) out.push(`Reminder ${remindText(f.remind)}`);
  if (f.calendar) out.push(`In your ${f.calendar} calendar`);
  if (f.invite?.length)
    out.push(
      android
        ? `Invites: ${inviteText(f.invite)}. Your calendar account sends the invitations.`
        : `Invitees to add: ${inviteText(f.invite)}. iPhone doesn’t let apps invite people, so the event form opens and you add them there.`,
    );
  return out;
}

/**
 * What the phone says about one calendar, whichever expo-calendar API it came through: the "next"
 * API (shared objects) and the legacy one (plain objects) both have these fields on Android, with
 * `accessLevel` a word ("owner") and `source.type` the account type ("com.google", "LOCAL").
 * Every field may be missing: the filters below treat a missing flag as "yes" (iPhone has no
 * accessLevel, a calendar without isVisible is shown) so one odd row never hides the others.
 */
export type CalRow = {
  id: string;
  title?: string | null;
  isPrimary?: boolean | null;
  isVisible?: boolean | null;
  isSynced?: boolean | null;
  allowsModifications?: boolean | null;
  /** 'owner', 'editor', ... (a word), or the provider's number (700, 600, ...). */
  accessLevel?: string | number | null;
  ownerAccount?: string | null;
  source?: { type?: string | null; name?: string | null; isLocalAccount?: boolean | null } | null;
};

const ACCESS_BY_NUMBER: Record<number, string> = {
  800: 'root',
  700: 'owner',
  600: 'editor',
  500: 'contributor',
  400: 'override',
  300: 'respond',
  200: 'read',
  100: 'freebusy',
  0: 'none',
};

/** The access level as a lower-case word ('owner'), whether it came as a word or a number. */
export function accessWord(level: unknown): string {
  if (typeof level === 'number') return ACCESS_BY_NUMBER[level] ?? '';
  return typeof level === 'string' ? level.trim().toLowerCase() : '';
}

/** Levels that let an app add and change events (CalendarContract CAL_ACCESS_*). */
const WRITE_LEVELS = new Set(['root', 'owner', 'editor', 'contributor']);

/** A calendar that takes new events: by its access level, else by its allowsModifications flag. */
export function canWrite(c: CalRow): boolean {
  const level = accessWord(c.accessLevel);
  if (level) return WRITE_LEVELS.has(level);
  return c.allowsModifications !== false;
}

/** A calendar whose events the phone's calendar app shows (Android hides the ones switched off). */
export const canRead = (c: CalRow): boolean => c.isVisible !== false;

/** Android's own account type for calendars with no account behind them (iPhone's are lower case). */
const isLocal = (c: CalRow) => c.source?.type === 'LOCAL';

/**
 * Where a new event goes, when no calendar was named: among the calendars that take events (and
 * are shown, unless none is), the primary one, then the one the account itself owns, then a
 * synced one from a real account, then the first. Android has no single default calendar.
 */
export function pickCalendar<T extends CalRow>(cals: T[]): T | null {
  const writable = cals.filter(canWrite);
  const shown = writable.filter(canRead);
  const pool = shown.length ? shown : writable;
  const rank = (c: T) => {
    const level = accessWord(c.accessLevel);
    const owned =
      level === 'owner' ||
      level === 'root' ||
      (!!c.ownerAccount && c.ownerAccount === c.source?.name);
    return (
      (c.isPrimary ? 8 : 0) +
      (owned ? 4 : 0) +
      (c.isSynced !== false ? 2 : 0) +
      (isLocal(c) ? 0 : 1)
    );
  };
  let best: T | null = null;
  for (const c of pool) if (!best || rank(c) > rank(best)) best = c;
  return best;
}

/**
 * One calendar as a log line: the flags the choice depends on and nothing that names it (no
 * title, no account), so a phone's log shows why a calendar was or was not used.
 */
export function calendarLine(c: CalRow): string {
  const flag = (v: boolean | null | undefined) => (v == null ? '?' : v ? '1' : '0');
  const word = (v: string | null | undefined) =>
    (v ?? '').replace(/[^A-Za-z0-9._-]/g, '').slice(0, 24) || '-';
  return (
    `visible=${flag(c.isVisible)} modifiable=${flag(c.allowsModifications)} ` +
    `access=${word(accessWord(c.accessLevel) || String(c.accessLevel ?? ''))} ` +
    `source=${word(c.source?.type)} primary=${flag(c.isPrimary)} synced=${flag(c.isSynced)} ` +
    `read=${canRead(c) ? 1 : 0} write=${canWrite(c) ? 1 : 0}`
  );
}

/** The calendar a name means among [cals]: whole name first, then one that holds the words. */
export function pickNamed<T extends { title?: string | null }>(cals: T[], said: string): T | null {
  const want = said.trim().toLowerCase();
  if (!want) return null;
  const exact = cals.filter((c) => (c.title ?? '').trim().toLowerCase() === want);
  if (exact.length === 1) return exact[0];
  const part = cals.filter((c) => (c.title ?? '').toLowerCase().includes(want));
  return part.length === 1 ? part[0] : null;
}

/** The names or addresses said for an invitation ("Sam and an address"), one by one. */
export const splitInvitees = (said: string): string[] =>
  said
    .split(/\s*(?:,|;|&|\band\b)\s*/i)
    .map((x) => x.trim())
    .filter(Boolean)
    .slice(0, 10);

export type Invitees =
  | { ok: true; invite: { name: string; email: string }[] }
  /** Who could not be invited, and what to ask: nobody is invited at a guessed address. */
  | { ok: false; ask: string };

/**
 * Each person said, with the one address the invitation goes to: an address said as it is, a
 * contact's only address. A name that is not in the contacts, or has no address or several, is
 * asked about instead of guessed.
 */
export async function resolveInvitees(
  said: string,
  find: (name: string) => Promise<{ name: string; emails: string[] } | null>,
): Promise<Invitees> {
  const out: { name: string; email: string }[] = [];
  for (const one of splitInvitees(said)) {
    if (/^\S+@\S+\.\S+$/.test(one)) {
      out.push({ name: one, email: one });
      continue;
    }
    const c = await find(one).catch(() => null);
    if (!c)
      return {
        ok: false,
        ask: `I can't find "${one}" in your contacts. What is their email address?`,
      };
    if (!c.emails.length)
      return { ok: false, ask: `${c.name} has no email address in your contacts. What is it?` };
    if (c.emails.length > 1)
      return {
        ok: false,
        ask: `${c.name} has ${c.emails.length} email addresses (${c.emails.join(', ')}). Which one should I invite?`,
      };
    out.push({ name: c.name, email: c.emails[0] });
  }
  return { ok: true, invite: out };
}
