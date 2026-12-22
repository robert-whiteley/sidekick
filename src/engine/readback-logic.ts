/**
 * Read back before sending (like a car's voice assistant): Sidekick says what it is about to send
 * and listens for "yes", "no", "change it to …" or "add …". Pure; tested in
 * __tests__/readback-logic-test.ts. Runtime wiring: engine/hands-free.ts, engine/actions.ts.
 */
import type { Draft } from '@/integrations/types';
import { parseWhen } from '@/memory/followup-logic';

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
 * What a spoken or typed change to a draft names (the model's words, never read from the request
 * here): who it goes to, the email's subject, its words, the day and the time (said apart, so
 * "make it 4pm" keeps the day and "move it to Friday" keeps the time), the event's title or place.
 */
export type DraftChange = {
  to?: string;
  subject?: string;
  text?: string;
  day?: string;
  time?: string;
  title?: string;
  place?: string;
};

const DAY_MS = 86_400_000;
const midnight = (ms: number) => {
  const d = new Date(ms);
  return new Date(d.getFullYear(), d.getMonth(), d.getDate());
};

/**
 * A draft's new time from the day and time said: an event moves (its length kept; a time given to
 * an all-day event makes it an hour long), a message or email is sent then. Only a time: the
 * draft's own day (an unscheduled message: today, or tomorrow once that time has passed). Only a
 * day: the draft's own clock time. Null when the words can't be read, the time has passed, or the
 * draft has no time (a call).
 */
export function retimed(
  d: Draft,
  day: string,
  time: string,
  now: Date,
  parse = parseWhen,
): { start: number; end: number; allDay: boolean } | { scheduledAt: number } | null {
  day = day.trim();
  time = time.trim();
  if (!day && !time) return null;
  const base =
    d.kind === 'event'
      ? d.fields.start
      : d.kind === 'message' || d.kind === 'email'
        ? (d.scheduledAt ?? null)
        : null;
  if (d.kind !== 'event' && d.kind !== 'message' && d.kind !== 'email') return null;
  const onDay = day ? parse(day, now) : null;
  if (day && !onDay) return null;
  let at: number;
  let allDay = false;
  if (time) {
    const ref = onDay ? midnight(onDay.at) : base != null ? midnight(base) : now;
    const t = parse(time, ref);
    if (!t || t.allDay) return null;
    at = t.at;
  } else {
    const dayStart = midnight(onDay!.at).getTime();
    if (d.kind === 'event' && d.fields.allDay) {
      at = dayStart;
      allDay = true;
    } else if (base != null) at = dayStart + (base - midnight(base).getTime());
    else at = onDay!.at;
  }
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

export function confirmPrompt(readBack: string, heard: string): string {
  return `The assistant asked: ${JSON.stringify(readBack)}
The user answered: ${JSON.stringify(heard)}

Reply with exactly one JSON object:
{"answer":"yes"} to send as it is,
{"answer":"no"} to cancel,
{"answer":"replace","text":"<the new message text, written as the user>"} to change it,
{"answer":"append","text":"<words to add>"} to add to it,
{"answer":"to","text":"<the person>"} to send it to someone else (or call someone else),
{"answer":"change","subject":"<new email subject>","day":"<new day, as said>","time":"<new time, as said>","place":"<new place>"} to change only those (leave out what is not said),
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
      for (const k of ['subject', 'day', 'time', 'place'] as const)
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
