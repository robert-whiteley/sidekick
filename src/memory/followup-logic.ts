/**
 * Follow-ups: to-dos, events and reminders the model proposes from what was said, asked or
 * captured. Pure logic (prompt, parsing, dates, dedup, digest) so it can be tested off the phone.
 * Nothing here acts: proposals are saved as "suggested" and wait for the user.
 */
import { askedPart } from './search-logic';
import { nextOccurrence, parseRepeat, type Repeat } from './repeat-logic';

export type FollowupKind = 'todo' | 'event' | 'reminder';
export type FollowupStatus = 'suggested' | 'approved' | 'done' | 'dismissed';

export type Followup = {
  id: number;
  kind: FollowupKind;
  title: string;
  /** When it is due / happens (ms), or null if no time was said. */
  dueAt: number | null;
  /** Only a day was said (no time of day). */
  allDay: boolean;
  /** The words used for the time, as said ("next Tuesday at 3"). */
  whenText: string;
  status: FollowupStatus;
  createdAt: number;
  sourceMomentId: number | null;
  /** The person it was asked of ("Sam, can you …"), when known. */
  personId?: number | null;
  /** That person's current name or label (so renames show). */
  personName?: string | null;
  /** Recurring reminder rule (repeat-logic.ts): 'daily', 'weekdays', 'weekly:1'. */
  repeat?: Repeat | null;
};

export type ProposedFollowup = Pick<
  Followup,
  'kind' | 'title' | 'dueAt' | 'allDay' | 'whenText' | 'sourceMomentId'
>;

export const MAX_FOLLOWUP_LINES = 10;
/** Time used for a reminder when only a day was said. */
export const DEFAULT_HOUR = 9;
const DAY = 86_400_000;

// --- Prompt and reply parsing ---

export function followupPrompt(lines: { text: string; who: string }[]): string {
  return (
    'Below are numbered things said or noted around me. List only clear follow-ups for me: a ' +
    'todo (something I should do), an event (something happening at a time, like an ' +
    'appointment or meeting) or a reminder (something I asked to be reminded about). Write one ' +
    'per line exactly as: line number | todo, event or reminder | short title | when, using the ' +
    'exact words said for when (like "next Tuesday at 3"), or - if no time was said. Do not ' +
    'guess or add anything that was not said. If there are none, write exactly NONE.\n\n' +
    lines.map((l, i) => `${i + 1}. ${l.who}: ${l.text}`).join('\n')
  );
}

const KIND_WORDS: [RegExp, FollowupKind][] = [
  [/^(to-?do|task|action)/, 'todo'],
  [/^(event|meeting|appointment|plan)/, 'event'],
  [/^remind/, 'reminder'],
];

/**
 * What a moment contributes to the follow-up pass. A photo asked about is saved as
 * "Q: <question to Sidekick>\nA: <answer>": the question is a request to Sidekick, never a to-do
 * ("Look at the black keyboard"), so only what the photo showed is kept. Null: nothing to read.
 */
export function followupLineText(kind: string, text: string): string | null {
  // What the owner typed in the chat (a saved exchange): their side only. Whether it is read at
  // all is the model's choice first (typedPrompt).
  if (kind === 'answer') return askedPart(text) || null;
  if (kind !== 'photo' || !/^Q:/.test(text)) return text.trim() || null;
  const a = text.match(/\nA:\s*([\s\S]*)$/)?.[1]?.trim();
  return a || null;
}

/**
 * A line typed to the assistant is mostly a question or a request it carried out, and the
 * follow-up prompt alone took those for to-dos ("How long do I boil an egg?" → "boil an egg";
 * followups bench, 5 Dec: 7 of 14 such lines). So the model first says, as a forced choice with
 * made-up worked cases (like the sorter's reply pass), whether the line holds something the owner
 * still has to do; only then is it read for follow-ups, as a line said by the owner.
 */
export const TYPED_SYSTEM =
  'I typed a line to my assistant and it replied. Which is it? Reply with one letter only.\n' +
  'A: the line tells of something I myself still have to do or go to later, and the reply did ' +
  'not already set, save or do it.\n' +
  'B: anything else: a question, a request my assistant carried out, something it saved, a ' +
  'message it drafted, small talk.\n\n' +
  'Line: I have to hand in the report by Monday, which font should I use?\n' +
  'Reply: A plain font like Arial is a safe choice.\nA\n\n' +
  'Line: Remind me to water the plants tonight\n' +
  'Reply: Reminder set for tonight at 20:00: water the plants.\nB\n\n' +
  'Line: How do I change a tyre?\n' +
  'Reply: Loosen the nuts, jack the car up, swap the wheel and tighten the nuts.\nB\n\n' +
  'Line: I promised to bring a cake to the office on Friday\n' +
  'Reply: That is kind of you.\nA\n\n' +
  'Line: Add eggs to the shopping list\n' +
  'Reply: Added eggs to your shopping list.\nB\n\n' +
  'Line: Remember that the spare key is with the neighbours\n' +
  'Reply: Saved.\nB';

/** How a line the owner typed to the assistant is named in followupPrompt. */
export const TYPED_WHO = 'Me (typed to my assistant)';

/**
 * A second look at what the follow-up prompt proposed from a typed line, as its own question
 * (the shape of the facts' not-a-fact check): which proposals are only the question asked. Read
 * with parseSensitive / unmarked; an unclear reply drops them all.
 */
export function notFollowupCheckPrompt(titles: string[], typed: string): string {
  return (
    'The numbered lines were suggested as things I still have to do, from what I typed to my ' +
    'assistant (below). Which of them did I not say I have to do or go to: I only asked a ' +
    'question about it? Reply with their numbers separated by commas, or NONE.\n\n' +
    titles.map((t, i) => `${i + 1}. ${t}`).join('\n') +
    `\n\nWhat I typed: ${typed.replace(/\s+/g, ' ').slice(0, 400)}`
  );
}

/** The two sides of a saved chat exchange, the reply clipped, for the pass above. */
export function typedExchange(text: string): { asked: string; reply: string } {
  const reply =
    text
      .match(/\nA:\s*([\s\S]*)$/)?.[1]
      ?.replace(/\s+/g, ' ')
      .trim() ?? '';
  return { asked: askedPart(text), reply: reply.slice(0, 160) };
}

export const typedPrompt = (x: { asked: string; reply: string }) =>
  `Line: ${x.asked.replace(/\s+/g, ' ').slice(0, 400)}\nReply: ${x.reply}`;

/** True only for a clear A: an unreadable reply offers nothing. */
export const parseTyped = (reply: string) => /^\W*A\b/.test(reply.trim());

/** At most this many typed lines get the pass above in one go (each is one short pass). */
export const MAX_TYPED_LINES = 4;

/** A title that is a command or question to an assistant, not something to do or attend. */
const ASSISTANT_REQUEST =
  /^(calculate|compute|look at|what|whats|what's|who|where|when|why|how|which|tell me|show|describe|translate|explain|read|identify|search|find out|define|convert|summari[sz]e|count|is|are|can|could|do|does)\b/i;

const TITLE_STOP = new Set(
  'the a an to of and or for on in at with my me i you it is be this that your our we'.split(' '),
);
const words = (s: string) =>
  (s.toLowerCase().match(/[\p{L}\p{N}']+/gu) ?? []).filter(
    (w) => w.length > 2 && !TITLE_STOP.has(w),
  );

/**
 * Parses the model's reply. [lineAt] gives each numbered line's time and moment id, so relative
 * times ("tomorrow") are read from when it was said, not when the model ran. With the line's
 * text, a title must share a word with it (nothing made up) and must not be a request to Sidekick.
 */
export function parseFollowups(
  reply: string,
  lineAt: { at: number; id: number; text?: string }[],
): ProposedFollowup[] {
  const out: ProposedFollowup[] = [];
  for (const raw of reply.split('\n')) {
    const parts = raw
      .replace(/^\s*[-*•]\s*/, '')
      .replace(/[*_`]+/g, '')
      .split('|')
      .map((p) => p.trim());
    if (parts.length < 4) continue;
    const n = parseInt(parts[0].replace(/\D/g, ''), 10);
    const src = lineAt[n - 1];
    if (!src) continue;
    const kindWord = parts[1].toLowerCase();
    const kind = KIND_WORDS.find(([re]) => re.test(kindWord))?.[1];
    if (!kind) continue;
    let title = cleanTitle(parts[2]);
    if (title.length < 3 || title.length > 100) continue;
    if (ASSISTANT_REQUEST.test(title)) continue;
    if (src.text != null) {
      const said = new Set(words(src.text));
      if (!words(title).some((w) => said.has(w))) continue;
    }
    let whenText = /^(-|none|n\/a|no time)?$/i.test(parts[3]) ? '' : parts[3].slice(0, 60);
    let when = whenText ? parseWhen(whenText, new Date(src.at)) : null;
    // "Call mum tomorrow": the day is kept as the due date, not as a word that goes stale.
    const plain = titleWithoutDay(title, new Date(src.at));
    if (plain) {
      title = plain.title;
      if (!when) [when, whenText] = [plain.when, plain.whenText.slice(0, 60)];
    }
    const p: ProposedFollowup = {
      kind,
      title,
      dueAt: when?.at ?? null,
      allDay: when?.allDay ?? false,
      whenText,
      sourceMomentId: src.id,
    };
    if (!out.some((x) => isDuplicate(p, x))) out.push(p);
    if (out.length >= 5) break;
  }
  return out;
}

function cleanTitle(s: string): string {
  const t = s
    .replace(
      /^(i (need|have|must|should|want) to|remember to|remind me to|don'?t forget to)\s+/i,
      '',
    )
    .replace(/[.!]+$/, '')
    .trim();
  return t.charAt(0).toUpperCase() + t.slice(1);
}

// --- Natural-language times ---

const NUMBERS: Record<string, number> = {
  a: 1, an: 1, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8,
  nine: 9, ten: 10, eleven: 11, twelve: 12, fifteen: 15, twenty: 20, thirty: 30, 'forty-five': 45,
}; // prettier-ignore
const WEEKDAYS = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];
const MONTHS = [
  'jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec',
]; // prettier-ignore
const PART_OF_DAY: Record<string, number> = {
  morning: 9, lunchtime: 12, lunch: 12, afternoon: 15, evening: 19, tonight: 20, night: 20,
}; // prettier-ignore

const num = (s: string) => NUMBERS[s] ?? parseInt(s, 10);

function atDay(ref: Date, addDays: number): Date {
  return new Date(ref.getFullYear(), ref.getMonth(), ref.getDate() + addDays);
}

/**
 * Reads a spoken time ("next Tuesday at 3", "tomorrow morning", "in 20 minutes", "24 December",
 * "at 5:30pm") relative to [ref]. A bare weekday or "next <weekday>" means its next occurrence
 * after today. An hour without am/pm from 1 to 6 is read as afternoon. Only a day → all-day,
 * at DEFAULT_HOUR. Only a time already past today → tomorrow. Returns null if no time is found.
 */
export function parseWhen(phrase: string, ref: Date): { at: number; allDay: boolean } | null {
  const s = ` ${phrase.toLowerCase().replace(/[,.]/g, ' ').replace(/\s+/g, ' ')} `;

  // "in 20 minutes", "in an hour", "in half an hour", "in 3 days", "in two weeks"
  const rel = /\bin (half an|a|an|\d+|[a-z-]+) (minute|min|hour|hr|day|week|month)s?\b/.exec(s);
  if (rel) {
    const n = rel[1] === 'half an' ? 0.5 : num(rel[1]);
    if (!Number.isNaN(n)) {
      const unit = rel[2];
      if (unit.startsWith('min')) return { at: ref.getTime() + n * 60_000, allDay: false };
      if (unit.startsWith('h')) return { at: ref.getTime() + n * 3_600_000, allDay: false };
      const days = unit === 'day' ? n : unit === 'week' ? n * 7 : 0;
      const d =
        unit === 'month'
          ? new Date(ref.getFullYear(), ref.getMonth() + n, ref.getDate())
          : atDay(ref, days);
      return withTime(d, s, ref, true);
    }
  }

  let day: Date | null = null;
  if (/\b(day after tomorrow)\b/.test(s)) day = atDay(ref, 2);
  else if (/\b(tomorrow|tmrw)\b/.test(s)) day = atDay(ref, 1);
  else if (/\b(today|tonight|this (morning|afternoon|evening))\b/.test(s)) day = atDay(ref, 0);
  else if (/\bnext week\b/.test(s))
    day = atDay(ref, (1 - ref.getDay() + 7) % 7 || 7); // Monday
  else if (/\b(this |at the )?weekend\b/.test(s))
    day = atDay(ref, ref.getDay() % 6 === 0 ? 0 : 6 - ref.getDay());
  if (!day) {
    const wd = WEEKDAYS.findIndex((w) =>
      new RegExp(`\\b(${w}|${w.slice(0, 3)}|${w.slice(0, 4)}s?)\\b`).test(s),
    );
    if (wd >= 0) day = atDay(ref, (wd - ref.getDay() + 7) % 7 || 7);
  }
  if (!day) day = calendarDate(s, ref);
  return withTime(day, s, ref, false);
}

function calendarDate(s: string, ref: Date): Date | null {
  const iso = /\b(\d{4})-(\d{2})-(\d{2})\b/.exec(s);
  if (iso) return new Date(+iso[1], +iso[2] - 1, +iso[3]);
  const mon = '(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*';
  const ord = '(\\d{1,2})(?:st|nd|rd|th)?';
  let m: RegExpExecArray | null;
  let month = -1;
  let date = 0;
  let year: number | null = null;
  if ((m = new RegExp(`\\b${ord} (?:of )?${mon}(?: (\\d{4}))?\\b`).exec(s))) {
    [date, month, year] = [+m[1], MONTHS.indexOf(m[2]), m[3] ? +m[3] : null];
  } else if ((m = new RegExp(`\\b${mon} (?:the )?${ord}(?: (\\d{4}))?\\b`).exec(s))) {
    [month, date, year] = [MONTHS.indexOf(m[1]), +m[2], m[3] ? +m[3] : null];
  } else if ((m = /\bthe (\d{1,2})(?:st|nd|rd|th)\b/.exec(s))) {
    const d = +m[1];
    const thisMonth = new Date(ref.getFullYear(), ref.getMonth(), d);
    return thisMonth >= atDay(ref, 0)
      ? thisMonth
      : new Date(ref.getFullYear(), ref.getMonth() + 1, d);
  }
  if (month < 0 || date < 1 || date > 31) return null;
  const d = new Date(year ?? ref.getFullYear(), month, date);
  if (year == null && d < atDay(ref, 0)) d.setFullYear(d.getFullYear() + 1);
  return d;
}

function withTime(
  day: Date | null,
  s: string,
  ref: Date,
  dayIsExplicitOffset: boolean,
): { at: number; allDay: boolean } | null {
  const t = timeOfDay(s);
  if (!day && !t) return null;
  if (!t) {
    const d = day!;
    return {
      at: new Date(d.getFullYear(), d.getMonth(), d.getDate(), DEFAULT_HOUR).getTime(),
      allDay: true,
    };
  }
  const base = day ?? atDay(ref, 0);
  let at = new Date(base.getFullYear(), base.getMonth(), base.getDate(), t.h, t.m).getTime();
  if (!day && !dayIsExplicitOffset && at <= ref.getTime()) at += DAY; // time only, already past
  return { at, allDay: false };
}

function timeOfDay(s: string): { h: number; m: number } | null {
  if (/\b(noon|midday)\b/.test(s)) return { h: 12, m: 0 };
  if (/\bmidnight\b/.test(s)) return { h: 23, m: 59 };
  const part = Object.keys(PART_OF_DAY).find((p) => new RegExp(`\\b${p}\\b`).test(s));
  const pm = /\b(afternoon|evening|tonight|night)\b/.test(s);

  let h = -1;
  let m = 0;
  let mer: string | undefined;
  let r: RegExpExecArray | null;
  if ((r = /\b(half|quarter) (past|to) (\d{1,2}|[a-z]+)\b/.exec(s))) {
    h = num(r[3]);
    m = r[1] === 'half' ? 30 : r[2] === 'past' ? 15 : -15;
    if (m < 0) [h, m] = [h - 1, 45];
  } else if ((r = /\b(\d{1,2})[:h](\d{2}) ?(am|pm|a m|p m)?\b/.exec(s))) {
    [h, m, mer] = [+r[1], +r[2], r[3]];
  } else if ((r = /\b(\d{1,2}) ?(am|pm|a m|p m|o'?clock)\b/.exec(s))) {
    [h, mer] = [+r[1], r[2]];
  } else if ((r = /\b(?:at|by|from|around) (\d{1,2}|[a-z]+)\b/.exec(s))) {
    const n = num(r[1]);
    if (!Number.isNaN(n) && n >= 0 && n <= 23) h = n;
  }
  if (h < 0 || Number.isNaN(h) || h > 23 || m > 59)
    return part ? { h: PART_OF_DAY[part], m: 0 } : null;
  const meridiem = mer?.replace(' ', '');
  if (meridiem === 'pm' && h < 12) h += 12;
  else if (meridiem === 'am' && h === 12) h = 0;
  else if (meridiem !== 'am' && meridiem !== 'pm' && h < 12 && h >= 1 && (h <= 6 || pm)) h += 12;
  return { h, m };
}

// --- Relative days as real dates ---

const DAY_NAMES = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const MONTH_NAMES = [
  'January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September',
  'October', 'November', 'December',
]; // prettier-ignore
const two = (n: number) => String(n).padStart(2, '0');

/** "Monday 30 November 2026 at 09:00": a date that reads the same on any later day. */
export function dateWords(at: number, allDay: boolean): string {
  const d = new Date(at);
  const day = `${DAY_NAMES[d.getDay()]} ${d.getDate()} ${MONTH_NAMES[d.getMonth()]} ${d.getFullYear()}`;
  return allDay ? day : `${day} at ${two(d.getHours())}:${two(d.getMinutes())}`;
}

/**
 * The date of a phrase whose day depends on when it was said ("tomorrow at 9", "on Friday", "in
 * two weeks"), or null: a calendar date ("3rd of May", anything with a year), a habit ("on
 * Mondays") or only a time ("at 9", "in an hour") is left as said. Found by reading the phrase
 * from other days and times and seeing whether the answer moves, not from a list of words.
 */
export function relativeDay(phrase: string, ref: Date): { at: number; allDay: boolean } | null {
  if (/\b\d{4}\b/.test(phrase)) return null;
  if (/\b(mon|tues|wednes|thurs|fri|satur|sun)days\b/i.test(phrase)) return null;
  const when = parseWhen(phrase, ref);
  if (!when) return null;
  const at = (d: Date) => parseWhen(phrase, d)?.at;
  const [y, m, d] = [ref.getFullYear(), ref.getMonth(), ref.getDate()];
  if (at(new Date(y, m, d, 0, 0, 1)) !== at(new Date(y, m, d, 23, 58))) return null;
  const week = at(new Date(ref.getTime() + 7 * DAY));
  if (week === when.at || week === at(new Date(ref.getTime() + 14 * DAY))) return null;
  return when;
}

/** The time words in [text], taken out: "send the deck by Friday" → "send the deck", "Friday". */
export function splitWhen(text: string): { rest: string; whenText: string } {
  let rest = ` ${text} `;
  let whenText = '';
  for (const re of TIME_WORDS) {
    rest = rest.replace(new RegExp(re.source, 'gi'), (w) => {
      whenText += `${whenText ? ' ' : ''}${w.trim()}`;
      return ' ';
    });
  }
  rest = rest
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/\s+(by|before|on|at|until|from)$/i, '')
    .replace(/[,.!]+$/, '');
  return { rest, whenText };
}

/** A title without its relative day ("Call mum tomorrow" → "Call mum"), with that day's date. */
export function titleWithoutDay(
  title: string,
  ref: Date,
): { title: string; whenText: string; when: { at: number; allDay: boolean } } | null {
  const { rest, whenText } = splitWhen(title);
  const when = whenText ? relativeDay(whenText, ref) : null;
  if (!when || rest.length < 3) return null;
  return { title: rest.charAt(0).toUpperCase() + rest.slice(1), whenText, when };
}

/**
 * [text] with each relative day written as its real date, counted from [ref] (when it was said):
 * "My appointment is tomorrow at 9" → "My appointment is on Monday 30 November 2026 at 09:00".
 * Text with no relative day, or already dated, comes back unchanged.
 */
export function withRealDates(text: string, ref: Date): string {
  if (parseRepeat(text)) return text; // "every Monday": a habit
  const mask = new Array<boolean>(text.length).fill(false);
  for (const re of TIME_WORDS)
    for (const m of text.matchAll(new RegExp(re.source, 'gi')))
      mask.fill(true, m.index, m.index + m[0].length);
  // Runs of time words, joined across the spaces and commas between them.
  const runs: [number, number][] = [];
  for (let i = 0; i < text.length; i++) {
    if (!mask[i]) continue;
    let j = i;
    while (j < text.length && mask[j]) j++;
    const last = runs[runs.length - 1];
    if (last && /^[\s,]*$/.test(text.slice(last[1], i))) last[1] = j;
    else runs.push([i, j]);
    i = j;
  }
  let out = text;
  for (const [a, b] of runs.reverse()) {
    const phrase = text.slice(a, b);
    const when = relativeDay(phrase, ref);
    if (!when) continue;
    const date = /\bweekend\b/i.test(phrase)
      ? `the weekend of ${dateWords(when.at, true)}`
      : /\b(next|this) week\b/i.test(phrase)
        ? `the week of ${dateWords(when.at, true)}`
        : dateWords(when.at, when.allDay);
    const before = text.slice(0, a);
    const lead = /\b(by|on|before|until|from|since|for|of|in)\s+$/i.test(before)
      ? ''
      : /^by\b/i.test(phrase)
        ? 'by '
        : /\b(next|this) week\b/i.test(phrase)
          ? 'in '
          : 'on ';
    const words = lead + date;
    out =
      out.slice(0, a) +
      (before.trim() ? words : words.charAt(0).toUpperCase() + words.slice(1)) +
      out.slice(b);
  }
  return out;
}

// --- Duplicates ---

const STOP = new Set(
  'a an the to my me i for of on at in with and need should must remember remind reminder please go do'.split(
    ' ',
  ),
);

export function titleTokens(title: string): string[] {
  return title
    .toLowerCase()
    .replace(/[^a-z0-9\s']/g, ' ')
    .split(/\s+/)
    .map((w) => w.replace(/'s$/, ''))
    .filter((w) => w && !STOP.has(w));
}

/** Same thing said twice: near-identical titles, and times (if both have one) within 12 hours. */
export function isDuplicate(
  a: Pick<Followup, 'title' | 'dueAt'>,
  b: Pick<Followup, 'title' | 'dueAt'>,
): boolean {
  const ta = new Set(titleTokens(a.title));
  const tb = new Set(titleTokens(b.title));
  if (!ta.size || !tb.size) return a.title.toLowerCase() === b.title.toLowerCase();
  const shared = [...ta].filter((w) => tb.has(w)).length;
  const similar =
    shared / (ta.size + tb.size - shared) >= 0.6 || shared === Math.min(ta.size, tb.size);
  if (!similar) return false;
  if (a.dueAt == null || b.dueAt == null) return true;
  return Math.abs(a.dueAt - b.dueAt) < 12 * 3_600_000;
}

/** Proposals not already known (in any state, so dismissed ones don't come back). */
export function newProposals<T extends Pick<Followup, 'title' | 'dueAt'>>(
  proposed: T[],
  existing: Pick<Followup, 'title' | 'dueAt'>[],
): T[] {
  const out: T[] = [];
  for (const p of proposed) {
    if (existing.some((e) => isDuplicate(p, e)) || out.some((o) => isDuplicate(p, o))) continue;
    out.push(p);
  }
  return out;
}

// --- Showing them ---

const KIND_LABEL: Record<FollowupKind, string> = {
  todo: 'To-do',
  event: 'Event',
  reminder: 'Reminder',
};
export const kindLabel = (k: FollowupKind) => KIND_LABEL[k];

export function formatDue(f: Pick<Followup, 'dueAt' | 'allDay'>, now: Date): string {
  if (f.dueAt == null) return '';
  const d = new Date(f.dueAt);
  const diff = Math.round((atDay(d, 0).getTime() - atDay(now, 0).getTime()) / DAY);
  const dayName =
    diff === 0
      ? 'today'
      : diff === 1
        ? 'tomorrow'
        : diff === -1
          ? 'yesterday'
          : d.toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' });
  if (f.allDay) return dayName;
  return `${dayName} ${d.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })}`;
}

const isOpen = (f: Followup) => f.status === 'approved';
const onDay = (f: Followup, day: Date) =>
  f.dueAt != null && f.dueAt >= atDay(day, 0).getTime() && f.dueAt < atDay(day, 1).getTime();

/**
 * The morning digest for [day]: what is due that day, what was due yesterday and is still open,
 * and how many undated to-dos are open. Null if there is nothing to say.
 */
export function digestText(items: Followup[], day: Date): string | null {
  const open = items.filter(isOpen).sort((a, b) => (a.dueAt ?? 0) - (b.dueAt ?? 0));
  const today = open.filter((f) => onDay(f, day));
  const yesterday = open.filter((f) => onDay(f, atDay(day, -1)));
  const undated = open.filter((f) => f.dueAt == null && f.kind === 'todo').length;
  const parts: string[] = [];
  const name = (f: Followup) =>
    f.allDay ? f.title : `${f.title} (${formatDue(f, day).replace(/^today /, '')})`;
  if (today.length) parts.push(`Today: ${today.map(name).join('; ')}.`);
  if (yesterday.length)
    parts.push(`Still open from yesterday: ${yesterday.map((f) => f.title).join('; ')}.`);
  if (undated) parts.push(`${undated} open to-do${undated === 1 ? '' : 's'}.`);
  return parts.length ? parts.join(' ') : null;
}

/** "What do I need to do?", "anything on tomorrow?", "my reminders" … */
export function asksAboutFollowups(q: string): boolean {
  return (
    /\bwhat (do|should|have|must) i (got |need |have )?(to )?do\b/i.test(q) ||
    /\b(my|any) (to-?dos?|todo list|tasks|reminders|follow-?ups|agenda|schedule|appointments|plans)\b/i.test(
      q,
    ) ||
    /\bwhat('s| is| have i got) (on|planned|coming up|happening|due)\b/i.test(q) ||
    /\b(anything|something) (i need|i have|to do|on|due|planned)\b/i.test(q) ||
    /\bdo i have (anything|any|something)\b/i.test(q) ||
    /\bwhat('s| is) next\b/i.test(q)
  );
}

/** Open follow-ups as notes for the model, soonest first, undated last (bounded). */
export function followupContext(items: Followup[], now: Date, limit = 12): string {
  const open = items
    .filter(isOpen)
    .filter((f) => f.dueAt == null || f.dueAt >= atDay(now, -1).getTime())
    .sort((a, b) => (a.dueAt ?? Infinity) - (b.dueAt ?? Infinity))
    .slice(0, limit);
  if (!open.length) return 'My follow-ups: none approved.\n\n';
  const lines = open.map((f) => {
    const due = formatDue(f, now);
    const who = f.personName ? ` (asked of ${f.personName})` : '';
    return `- ${kindLabel(f.kind)}: ${f.title}${who}${due ? ` (${due})` : ''}`;
  });
  return `My follow-ups (approved by me):\n${lines.join('\n')}\n\n`;
}

// --- Spoken "remind me …" ---

export const TIME_WORDS = [
  /\bin (half an|a|an|\d+|[a-z-]+) (minute|min|hour|hr|day|week|month)s?\b/g,
  /\b(the )?day after tomorrow\b/g,
  /\b(tomorrow|tmrw|today|tonight)( (morning|afternoon|evening|night))?\b/g,
  /\bthis (morning|afternoon|evening|weekend)\b/g,
  /\b(next|this|on) (week|weekend|monday|tuesday|wednesday|thursday|friday|saturday|sunday)\b/g,
  /\b(on )?(monday|tuesday|wednesday|thursday|friday|saturday|sunday)s?\b/g,
  /\b(on )?(the )?\d{1,2}(st|nd|rd|th)?( of)? (jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*( \d{4})?\b/g,
  /\b(on )?(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]* (the )?\d{1,2}(st|nd|rd|th)?( \d{4})?\b/g,
  /\b(at|by|around) (noon|midday|midnight|lunchtime|lunch)\b/g,
  /\b(at|by|around) (half|quarter) (past|to) (\d{1,2}|[a-z]+)\b/g,
  /\b(at|by|around) \d{1,2}([:h]\d{2})? ?(am|pm|a m|p m|o'?clock)?\b/g,
  /\b(at|by|around) (one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve)( (am|pm|o'?clock))?\b/g,
  /\b\d{1,2}([:h]\d{2})? ?(am|pm|a m|p m)\b/g,
  /\b(in the )?(morning|afternoon|evening)\b/g,
];

/**
 * "Remind me to call the dentist tomorrow at nine" / "remind me in 20 minutes to check the oven":
 * the reminder's title and time, worked out without the model so it is really scheduled. No time
 * found → an undated to-do. Null when the words aren't a reminder request.
 */
export function parseReminderRequest(
  q: string,
  now: Date,
): Pick<Followup, 'kind' | 'title' | 'dueAt' | 'allDay' | 'whenText' | 'repeat'> | null {
  const lead = /^(?:hey )?(?:sidekick,? )?(?:please )?(?:(?:can|could|will) you )?/i;
  const asked = q.trim().replace(lead, '');
  // "Don't let me forget to …" is "remind me to …"; "add bread to my to-do list" is a to-do.
  const list =
    /^(?:add|put|stick|pop) (.+?) (?:to|on|onto) (?:my |the )?(?:to-?do|todo|task|tasks|shopping) list[.!?]*$/i.exec(
      asked,
    );
  if (list) {
    const title = cleanTitle(list[1].trim());
    return title ? { kind: 'todo', title, dueAt: null, allDay: false, whenText: '' } : null;
  }
  const m = /^remind me (.+?)[.!?]*$/i.exec(
    asked.replace(/^(?:don'?t|do not) (?:let me|you let me) forget (to|about)\b/i, 'remind me $1'),
  );
  if (!m) return null;
  let rest = m[1].replace(/\s+/g, ' ');
  // "Every Monday at 9", "every day": the rule, then the first time as a one-off would be.
  const rep = parseRepeat(rest);
  let repeatDay = '';
  if (rep) {
    const day = /(sunday|monday|tuesday|wednesday|thursday|friday|saturday)/i.exec(rep.words);
    repeatDay = day ? ` on ${day[1]}` : '';
    rest = rest.replace(rep.words, ' ').replace(/\s+/g, ' ').trim();
  }
  // "Remind me what Sam said" / "remind me where I parked" are questions about memory.
  if (/^(what|where|who|whom|whose|when|how|which|why|if|whether|again)\b/i.test(rest)) return null;
  // A request: "to …", "about …", "that …", or a time first ("in 20 minutes to …").
  if (!/^(to|about|that|of)\b/i.test(rest) && !/\b(to|about|that)\b/i.test(rest)) return null;
  const when = parseWhen(`${rest}${repeatDay}`, now);
  let title = ` ${rest} `;
  let whenText = '';
  for (const re of TIME_WORDS) {
    title = title.replace(new RegExp(re.source, 'gi'), (w) => {
      whenText += `${whenText ? ' ' : ''}${w.trim()}`;
      return ' ';
    });
  }
  title = title
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/^(to|about|that|of)\s+/i, '')
    .replace(/\s+(to|about|that|and|please)$/i, '')
    .replace(/[,.!]+$/, '')
    .trim();
  if (!title) return null;
  title = cleanTitle(title);
  if (rep) {
    // A repeating reminder always has a time of day (default 9:00).
    const t = when && !when.allDay ? when.at : new Date(now).setHours(DEFAULT_HOUR, 0, 0, 0);
    const dueAt = nextOccurrence(rep.repeat, t, now.getTime() - 1);
    const words = [rep.words.trim(), whenText].filter(Boolean).join(' ');
    return { kind: 'reminder', title, dueAt, allDay: false, whenText: words, repeat: rep.repeat };
  }
  if (!when) return { kind: 'todo', title, dueAt: null, allDay: false, whenText: '' };
  return { kind: 'reminder', title, dueAt: when.at, allDay: when.allDay, whenText };
}

// --- Offered in the chat (engine/followup-offer.ts) ---

/** At most this many follow-ups are offered in the chat in a day; the rest wait in Memory. */
export const OFFERS_PER_DAY = 3;

/**
 * The card that offers a follow-up the model found in what was said or typed: what, when, and
 * what the tap does. Code writes it from the row; the model chose what is worth offering.
 */
export function offerText(f: Pick<Followup, 'kind' | 'title' | 'dueAt' | 'allDay'>, now: Date) {
  const due = formatDue(f, now);
  const what =
    f.kind === 'event'
      ? 'an event'
      : f.kind === 'reminder' || f.dueAt != null
        ? 'a reminder'
        : 'a to-do';
  return `From what you said: “${f.title}”${due ? ` (${due})` : ''}. Keep it as ${what}?`;
}

/**
 * Which new suggestion to offer now, if any: the one due soonest (one with a time before one
 * without), and none when the day's offers are used up. [offered]: when each earlier offer was
 * made (ms).
 */
export function nextOffer<T extends Pick<Followup, 'dueAt' | 'status'>>(
  fresh: T[],
  offered: number[],
  now: number,
): T | null {
  const today = offered.filter((at) => now - at < 86_400_000).length;
  if (today >= OFFERS_PER_DAY) return null;
  const open = fresh.filter((f) => f.status === 'suggested');
  open.sort((a, b) => (a.dueAt ?? Infinity) - (b.dueAt ?? Infinity));
  return open[0] ?? null;
}
