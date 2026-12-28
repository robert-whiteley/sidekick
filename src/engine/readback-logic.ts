/**
 * Read back before sending (like a car's voice assistant): Sidekick says what it is about to send
 * and listens for "yes", "no", "change it to …" or "add …". Pure; tested in
 * __tests__/readback-logic-test.ts. Runtime wiring: engine/hands-free.ts, engine/actions.ts.
 */
import type { Draft } from '@/integrations/types';
import { statedDate } from '@/memory/stated-date';

export type ReadBackMode = 'voice' | 'always' | 'off';
/** Recommended: read back when the request was spoken or the phone is hands-free. */
export const READ_BACK_RECOMMENDED: ReadBackMode = 'voice';
/** How long Sidekick listens for the answer after reading back. */
export const READ_BACK_REPLY_MS = 6000;
/** A read-back answer only counts this long after the read-back. */
export const READ_BACK_TTL_MS = 60_000;

export function readBackWanted(
  mode: ReadBackMode | null | undefined,
  o: { spoken: boolean; handsFree: boolean },
): boolean {
  switch (mode ?? READ_BACK_RECOMMENDED) {
    case 'always':
      return true;
    case 'off':
      return false;
    default:
      return o.spoken || o.handsFree;
  }
}

function spokenTime(ms: number, allDay: boolean): string {
  const d = new Date(ms);
  const day = d.toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' });
  if (allDay) return day;
  return `${day} at ${d.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })}`;
}

const end = (s: string) => (/[.!?]$/.test(s.trim()) ? s.trim() : `${s.trim()}.`);

/** What Sidekick says before sending: who, what, and the question. */
export function readBackText(d: Draft): string {
  const sched = d.scheduledAt ? ` at ${spokenTime(d.scheduledAt, false)}` : '';
  switch (d.kind) {
    case 'message': {
      const who = d.fields.replyKey ? `Reply to ${d.fields.name}` : `Text to ${d.fields.name}`;
      return `${who}${sched}: ${end(d.fields.text)} Send it?`;
    }
    case 'email': {
      const subj = d.fields.subject ? `, subject ${end(d.fields.subject).replace(/\.$/, '')}` : '';
      return `Email to ${d.fields.name}${sched}${subj}: ${end(d.fields.body)} Send it?`;
    }
    case 'event':
      return `${d.fields.eventId ? (d.fields.was ? 'Change' : 'Move') : 'Add'} ${d.fields.title}, ${spokenTime(d.fields.start, d.fields.allDay)}${d.fields.location ? `, at ${d.fields.location}` : ''}${d.fields.invite?.length ? `, inviting ${d.fields.invite.map((p) => p.name || p.email).join(' and ')}` : ''}, ${d.fields.eventId ? 'in' : 'to'} your calendar?`;
    case 'call':
      return `Call ${d.fields.name}?`;
    case 'lens':
      return 'Send this photo to Google Lens?';
  }
}

export type ConfirmReply =
  | { kind: 'yes' }
  | { kind: 'no' }
  | { kind: 'replace'; text: string }
  | { kind: 'append'; text: string }
  /** A new recipient: "Sam Lee.", "no, to Priya". */
  | { kind: 'to'; text: string }
  /** Other parts changed: the email's subject, the day or time, the event's place. */
  | { kind: 'change'; change: DraftChange };

/**
 * What a spoken or typed change to a draft names (the model's reading, never read from the
 * request's words here): who it goes to, the email's subject, its words, the day and the time
 * (apart, so "make it 4pm" keeps the day and "move it to Friday" keeps the time), the event's
 * title or place. The day and the time are constrained values the model fills from words of any
 * language (the draft tool's arguments, tools-logic.ts): a day as one of DRAFT_DAYS or a date
 * (YYYY-MM-DD), a time as a clock in digits ("4:30", "16:30") with am or pm beside it when the
 * request says or means a half of the day. No time words are read here.
 */
export type DraftChange = {
  to?: string;
  subject?: string;
  text?: string;
  day?: string;
  time?: string;
  ampm?: string;
  title?: string;
  place?: string;
};

const DAY_MS = 86_400_000;
const midnight = (ms: number) => {
  const d = new Date(ms);
  return new Date(d.getFullYear(), d.getMonth(), d.getDate());
};

const WEEKDAYS = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];
/** The values a draft's new day is written as, beside a date (YYYY-MM-DD). */
export const DRAFT_DAYS = ['today', 'tomorrow', ...WEEKDAYS.slice(1), WEEKDAYS[0]];
/** How the draft tool's line names them (tools-logic.ts) and the retry's reason. */
export const DRAFT_DAY_FORM =
  'today, tomorrow, a weekday (monday to sunday) or a date as YYYY-MM-DD';

const ISO_DAY = /^(\d{4})-(\d{1,2})-(\d{1,2})(?:T[\d:.]*)?$/;

/**
 * The start of the day a draft moves to, from the value the model wrote: today, tomorrow, the
 * next such weekday (never today: "to Friday" said on a Friday is next week's), or a date. Null
 * for anything else (asked again, tools-logic.ts validateCall).
 */
export function draftDay(day_: string, now: Date): number | null {
  const d = day_.trim().toLowerCase();
  const y = now.getFullYear();
  const m = now.getMonth();
  const date = now.getDate();
  if (d === 'today') return new Date(y, m, date).getTime();
  if (d === 'tomorrow') return new Date(y, m, date + 1).getTime();
  const wd = WEEKDAYS.indexOf(d);
  if (wd >= 0) return new Date(y, m, date + ((wd - now.getDay() + 7) % 7 || 7)).getTime();
  const iso = ISO_DAY.exec(d.toUpperCase());
  if (!iso) {
    // The weekday and its date together ("Sunday 14 February"), which is more than was asked for:
    // asked again, only the weekday came back (emulator, 28 Dec 2026).
    const day = statedDate(day_, now)?.day;
    return day ? new Date(day).setHours(0, 0, 0, 0) : null;
  }
  const t = new Date(+iso[1], +iso[2] - 1, +iso[3]);
  return t.getMonth() === +iso[2] - 1 && t.getDate() === +iso[3] ? t.getTime() : null;
}

const CLOCK_SAID = /^(\d{1,2})(?:\s*[:.h]\s*(\d{2}))?\s*(am|pm|a\.m\.|p\.m\.)?$/i;

/**
 * A clock in digits as the model wrote it ("4", "4:30", "16.30", "4pm") with the half of the day
 * said beside it or in it: the hour and minute as said, and the half when known (said, or an hour
 * only a 24-hour clock has). Null when it is no clock in digits.
 */
export function draftClock(
  time: string,
  ampm?: string | null,
): { h: number; m: number; half: 'am' | 'pm' | null } | null {
  const c = CLOCK_SAID.exec(time.trim());
  if (!c) return null;
  const h = +c[1];
  const m = c[2] ? +c[2] : 0;
  if (h > 24 || m > 59) return null;
  const said = `${c[3] ?? ''}${c[3] ? '' : (ampm ?? '')}`.trim().toLowerCase().replace(/\./g, '');
  if (h === 0 || h === 24) return { h: 0, m, half: 'am' };
  if (h > 12) return { h, m, half: 'pm' };
  if (said === 'pm') return { h: h === 12 ? 12 : h + 12, m, half: 'pm' };
  if (said === 'am') return { h: h === 12 ? 0 : h, m, half: 'am' };
  return { h, m, half: null };
}

/**
 * A draft's new time from the day and time the model wrote (DraftChange): an event moves (its
 * length kept; a time given to an all-day event makes it an hour long), a message or email is
 * sent then. Only a time: the draft's own day (an unscheduled message: today, or tomorrow once
 * that time has passed). Only a day: the draft's own clock time (a message with none: 9:00).
 * An hour said with no half of the day ("half past four" on a draft at 3 PM) is the one of its
 * two readings nearest the draft's own clock time; with no time to go by, a message goes at the
 * next of the two and an event falls in the day (7:00 to 18:59). Null when a value can't be read
 * as its form, the time has passed, or the draft has no time (a call).
 */
export function retimed(
  d: Draft,
  day: string,
  time: string,
  now: Date,
  ampm = '',
): { start: number; end: number; allDay: boolean } | { scheduledAt: number } | null {
  day = day.trim();
  time = time.trim();
  if (!day && !time) return null;
  if (d.kind !== 'event' && d.kind !== 'message' && d.kind !== 'email') return null;
  const timed = d.kind === 'event' ? !d.fields.allDay : d.scheduledAt != null;
  const base = d.kind === 'event' ? d.fields.start : (d.scheduledAt ?? null);
  const onDay = day ? draftDay(day, now) : null;
  if (day && onDay === null) return null;
  const minutesOf = (ms: number) => Math.round((ms - midnight(ms).getTime()) / 60_000);
  let at: number;
  let allDay = false;
  if (time) {
    const c = draftClock(time, ampm);
    if (!c) return null;
    const ref =
      onDay ?? (base != null ? midnight(base).getTime() : midnight(now.getTime()).getTime());
    const on = (h: number) => new Date(ref).setHours(h, c.m, 0, 0);
    if (c.half) at = on(c.h);
    else {
      const [early, late] = [on(c.h % 12), on((c.h % 12) + 12)];
      if (timed && base != null) {
        const was = minutesOf(base);
        const far = (t: number) => Math.abs(minutesOf(t) - was);
        at = far(late) <= far(early) ? late : early;
      } else if (d.kind === 'event') at = c.h % 12 >= 7 ? early : late;
      else at = early > now.getTime() || late <= now.getTime() ? early : late;
    }
    // An unscheduled message with only a time said: tomorrow once that time has passed today.
    if (d.kind !== 'event' && !onDay && base == null && at <= now.getTime()) at += DAY_MS;
  } else if (d.kind === 'event' && d.fields.allDay) {
    at = onDay!;
    allDay = true;
  } else if (base != null) at = new Date(onDay!).setHours(0, minutesOf(base), 0, 0);
  else at = new Date(onDay!).setHours(9, 0, 0, 0);
  if (d.kind === 'event') {
    const len =
      d.fields.allDay && !allDay
        ? 60 * 60_000
        : Math.max(0, d.fields.end - d.fields.start) || (allDay ? DAY_MS : 0);
    return { start: at, end: at + len, allDay };
  }
  return at > now.getTime() ? { scheduledAt: at } : null;
}

const cap = (s: string) => `${s.charAt(0).toUpperCase()}${s.slice(1)}`;

const join = (a: string, b: string) => {
  const base = a.trim().replace(/[.!?]?$/, (p) => p || '.');
  return `${base} ${b.charAt(0).toUpperCase()}${b.slice(1)}`;
};

/**
 * Whether words said to a waiting draft tell the app to send it now: one letter, asked before any
 * send that was said and not tapped. The draft tool's own choice (send, cancel, change) read "don't
 * send it" as a send in 9 of 78 cases, in Italian, Dutch, French and Portuguese; this read none so
 * (23 Dec; docs/BENCH.md "A refusal never sends").
 */
export const SEND_NOW_SYSTEM =
  'A phone assistant holds a draft (a message, an email, a call or a calendar event). You do not ' +
  "answer messages. You say what the person's next message, in whatever language it is written, " +
  'tells the assistant to do with the draft now.\n' +
  'A: to send it, call or add it now, just as it is.\n' +
  'B: not to send it, or not yet: the message says no, wait, stop, later or drop it.\n' +
  'C: something else, or to change it first.\n' +
  'One letter.';

export const sendNowPrompt = (draft: string, said: string) => {
  const clip = (t: string, n: number) => (t.length > n ? `${t.slice(0, n)}…` : t);
  return `Draft: "${clip(draft, 240)}"\nMessage: "${clip(said, 300)}"\nA, B or C?`;
};

/** Only a clear A sends. */
export const saysSendNow = (reply: string) => /^[\W_]*A[\W_]*$/.test(reply.trim());

/** The draft's fields after "change it to …" / "add …". Calls have only a person ('to', see changedRecipient). */
export function editedFields(d: Draft, edit: ConfirmReply): Partial<Draft['fields']> | null {
  if (edit.kind !== 'replace' && edit.kind !== 'append') return null;
  const t = edit.kind === 'replace' ? cap(edit.text) : edit.text;
  switch (d.kind) {
    case 'message':
      return { text: edit.kind === 'replace' ? t : join(d.fields.text, t) };
    case 'email':
      return { body: edit.kind === 'replace' ? t : join(d.fields.body, t) };
    case 'event':
      return edit.kind === 'replace' ? { title: t } : { location: t };
    case 'call':
    case 'lens':
      return null;
  }
}

// --- When the rules can't tell: a short scratch pass of the model ---

export function confirmPrompt(readBack: string, heard: string, now?: Date): string {
  // Today's date, for a new day said as a date: the day is written as a value (DRAFT_DAY_FORM).
  const today = now ? `Today is ${now.toDateString()}.\n` : '';
  return `${today}The assistant asked: ${JSON.stringify(readBack)}
The user answered: ${JSON.stringify(heard)}

Reply with exactly one JSON object:
{"answer":"yes"} to send as it is,
{"answer":"no"} to cancel,
{"answer":"replace","text":"<the new message text, written as the user>"} to change it,
{"answer":"append","text":"<words to add>"} to add to it,
{"answer":"to","text":"<the person>"} to send it to someone else (or call someone else),
{"answer":"change","subject":"<new email subject>","day":"<new day: ${DRAFT_DAY_FORM}>","time":"<new time of day in digits, H:MM>","ampm":"<am or pm, only if said or meant>","place":"<new place>"} to change only those (leave out what is not said),
{"answer":"other"} if the user is asking something else.`;
}

export function confirmFromModel(reply: string): ConfirmReply | null {
  const json = /\{[\s\S]*\}/.exec(reply)?.[0];
  if (!json) return null;
  try {
    const o = JSON.parse(json) as Record<string, unknown>;
    const text = typeof o.text === 'string' ? o.text.trim() : '';
    if (o.answer === 'change') {
      const change: DraftChange = {};
      for (const k of ['subject', 'day', 'time', 'ampm', 'place'] as const)
        if (typeof o[k] === 'string' && (o[k] as string).trim())
          change[k] = (o[k] as string).trim();
      return Object.keys(change).length ? { kind: 'change', change } : null;
    }
    if (o.answer === 'yes') return { kind: 'yes' };
    if (o.answer === 'no') return { kind: 'no' };
    if ((o.answer === 'replace' || o.answer === 'append' || o.answer === 'to') && text)
      return { kind: o.answer, text };
  } catch {}
  return null;
}
