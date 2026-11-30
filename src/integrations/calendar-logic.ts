/**
 * Calendar answers worked out in code: which days some time words mean, which events a request
 * names, and the exact lines said about them (what is in the calendar, what was added and where,
 * what a delete would remove). Pure; tested in __tests__/calendar-logic-test.ts. The phone's
 * calendar itself is read and changed in calendar.ts.
 */
import { parseWhen } from '@/memory/followup-logic';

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

/** A new event lasts an hour unless a length is said. */
export const DEFAULT_EVENT_MINUTES = 60;
const MAX_EVENT_MINUTES = 7 * 24 * 60;

/**
 * How long a new event lasts, in minutes: the length the model filled, else one said in the time
 * words ("3pm for 30 minutes", "for an hour and a half", "for 2 hours"), else an hour.
 */
export function eventMinutes(filled: unknown, when: string): number {
  if (typeof filled === 'number' && filled >= 1 && filled <= MAX_EVENT_MINUTES)
    return Math.round(filled);
  const m =
    /\bfor\s+(\d+(?:[.,]\d+)?|an?|one|half\s+an?)\s*(?:(and\s+a\s+half)\s+)?(minutes?|mins?|hours?|hrs?|h)\b(\s+and\s+a\s+half)?/i.exec(
      when,
    );
  if (!m) return DEFAULT_EVENT_MINUTES;
  const n = /^half/i.test(m[1]) ? 0.5 : /^\d/.test(m[1]) ? +m[1].replace(',', '.') : 1;
  const half = m[2] || m[4] ? 0.5 : 0;
  const per = /^h/i.test(m[3]) ? 60 : 1;
  const mins = Math.round((n + half) * per);
  return mins >= 1 && mins <= MAX_EVENT_MINUTES ? mins : DEFAULT_EVENT_MINUTES;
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
