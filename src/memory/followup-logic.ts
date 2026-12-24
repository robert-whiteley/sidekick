/**
 * Follow-ups: to-dos, events and reminders the model proposes from what was said, asked or
 * captured. Pure logic (prompt, parsing, dates, dedup, digest) so it can be tested off the phone.
 * Nothing here acts: proposals are saved as "suggested" and wait for the user.
 */
import { dateLocale, t, tx } from '@/i18n';
import { captureForFollowups } from './capture-logic';
import { askedPart } from './search-logic';
import { nextOccurrence, onDayOf, parseRepeat, type Repeat } from './repeat-logic';
import { dayOfMark, halfFromPeriod, hourIn, marksIn, namesMonth, ownHalf, plainText } from './moment-words'; // prettier-ignore
import { clockBeside, statedDate, weekdayDisagrees, withoutDate } from './stated-date';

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
  /** A recurring reminder's end (ms, inclusive): no time after it; null = never ends. */
  until?: number | null;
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
  // What the owner typed in the chat (a saved exchange): their side only.
  if (kind === 'answer') return askedPart(text) || null;
  // Something kept in the capture inbox: its words, not the line saying where it came from.
  if (kind === 'capture') return captureForFollowups(text);
  if (kind !== 'photo' || !/^Q:/.test(text)) return text.trim() || null;
  const a = text.match(/\nA:\s*([\s\S]*)$/)?.[1]?.trim();
  return a || null;
}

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
  nine: 9, ten: 10, eleven: 11, twelve: 12, fifteen: 15, twenty: 20, 'twenty-five': 25, 'twenty five': 25, thirty: 30, 'forty-five': 45,
}; // prettier-ignore
const WEEKDAYS = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];
const PART_OF_DAY: Record<string, number> = {
  morning: 9, lunchtime: 12, lunch: 12, afternoon: 15, evening: 19, tonight: 20, night: 20,
}; // prettier-ignore

const num = (s: string) => NUMBERS[s] ?? parseInt(s, 10);

/**
 * [text] with a clock time's dot as a colon ("at 8.54", "5.46 pm", "a.m."): a dot was read as the
 * end of the hour, so the minutes were lost and 5.46 pm became 9:00 or 17:00. Only after "at",
 * "by", "around", "from" or before am and pm: a price or a version keeps its dot.
 */
const withColons = (text: string): string =>
  text
    .replace(/(\d ?)([ap])\.? ?m\b\.?/gi, '$1$2m')
    .replace(/\b((?:at|by|around|from) \d{1,2})\.([0-5]\d)(?![\d%]|[.,]\d)/gi, '$1:$2')
    .replace(/(?<![\d.,])(\d{1,2})\.([0-5]\d)(?= ?[ap]m\b)/gi, '$1:$2');

function atDay(ref: Date, addDays: number): Date {
  return new Date(ref.getFullYear(), ref.getMonth(), ref.getDate() + addDays);
}

/**
 * Reads a spoken time ("next Tuesday at 3", "tomorrow morning", "in 20 minutes", "24 December",
 * "at 5:30pm") relative to [ref]. A bare weekday or "next <weekday>" means its next occurrence
 * after today. An hour without am/pm from 1 to 6 is read as afternoon. Only a day → all-day,
 * at DEFAULT_HOUR. Only a time already past today → tomorrow. Returns null if no time is found.
 * A calendar date said ("Friday 14 May", "Fri 14/05", "Friday the 14th") is the day, whatever
 * weekday stands beside it (stated-date.ts); a date that does not exist is no time.
 */
export function parseWhen(phrase: string, ref: Date): { at: number; allDay: boolean } | null {
  const w = readWhen(phrase, ref);
  return w && { at: w.at, allDay: w.allDay };
}

/**
 * Whether the calendar date in [phrase] falls on another weekday than the one said with it
 * ("Thursday 14 May" when 14 May is a Friday): the date is kept, and the card shows it in full.
 */
export const dayDisagrees = (phrase: string, ref: Date): boolean => weekdayDisagrees(phrase, ref);

/** [parseWhen], and whether the day is a month named alone ("March": its first day stands in). */
function readWhen(
  phrase: string,
  ref: Date,
): { at: number; allDay: boolean; wholeMonth: boolean } | null {
  const s = ` ${withColons(phrase).toLowerCase().replace(/[,.]/g, ' ').replace(/\s+/g, ' ')} `;

  // "in 20 minutes", "in an hour", "in half an hour", "in 3 days", "in two weeks"
  const rel = /\bin (half an|a|an|\d+|[a-z-]+) (minute|min|hour|hr|day|week|month)s?\b/.exec(s);
  if (rel) {
    const n = rel[1] === 'half an' ? 0.5 : num(rel[1]);
    if (!Number.isNaN(n)) {
      const unit = rel[2];
      if (unit.startsWith('min'))
        return { at: ref.getTime() + n * 60_000, allDay: false, wholeMonth: false };
      if (unit.startsWith('h'))
        return { at: ref.getTime() + n * 3_600_000, allDay: false, wholeMonth: false };
      const days = unit === 'day' ? n : unit === 'week' ? n * 7 : 0;
      const d =
        unit === 'month'
          ? new Date(ref.getFullYear(), ref.getMonth() + n, ref.getDate())
          : atDay(ref, days);
      const r = withTime(d, s, ref, true);
      return r && { ...r, wholeMonth: false };
    }
  }

  let day: Date | null = null;
  if (/\b(day after tomorrow)\b/.test(s)) day = atDay(ref, 2);
  else if (/\b(tomorrow|tmrw)\b/.test(s)) day = atDay(ref, 1);
  else if (/\b(today|tonight|this (morning|afternoon|evening))\b/.test(s)) day = atDay(ref, 0);
  const stated = day ? null : statedDate(phrase, ref);
  if (stated) {
    if (!stated.day) return null;
    // The date's own number is no hour ("by 3 May", "May 14 in the evening").
    const plain = plainText(phrase);
    const others = ` ${withoutDate(plain, stated).replace(/[,.]/g, ' ').replace(/\s+/g, ' ')} `;
    if (!timeOfDay(others)) {
      const c = clockBeside(phrase, stated);
      // A date in another language with a number nobody read ("a las 3"): not half of it.
      if (c === 'unread' && !ENGLISH_DATE.test(plain)) return null;
      if (c && c !== 'unread') {
        const half =
          ownHalf(c) ?? (c.hours && halfFromPeriod(c, c.hours)) ?? (c.h <= 6 ? 'pm' : 'am');
        const at = new Date(stated.day).setHours(c.h === 12 && !c.half ? 12 : hourIn(c, half), c.m);
        return { at, allDay: false, wholeMonth: false };
      }
    }
    const r = withTime(stated.day, others, ref, false);
    return r && { ...r, wholeMonth: false };
  }
  const beside = day ? null : WEEKDAY_WEEK.exec(s);
  if (day) {
    // Today or tomorrow, said: the day.
  } else if (beside) {
    // "Wednesday week", "a week on Wednesday": a week after the next one. "Wednesday next week":
    // the one in the week that starts on Monday.
    const wd = WEEKDAYS.indexOf(beside[2] ?? beside[3] ?? beside[1] ?? beside[4]);
    const next = (wd - ref.getDay() + 7) % 7 || 7;
    const monday = (1 - ref.getDay() + 7) % 7 || 7;
    day = atDay(ref, (beside[2] ?? beside[3]) ? next + 7 : monday + ((wd + 6) % 7));
  } else if (/\bnext week\b/.test(s))
    day = atDay(ref, (1 - ref.getDay() + 7) % 7 || 7); // Monday
  else if (/\b(this |at the )?weekend\b/.test(s))
    day = atDay(ref, ref.getDay() % 6 === 0 ? 0 : 6 - ref.getDay());
  if (!day) {
    const wd = WEEKDAYS.findIndex((w) =>
      new RegExp(`\\b(${w}|${w.slice(0, 3)}|${w.slice(0, 4)}s?)\\b`).test(s),
    );
    if (wd >= 0) day = atDay(ref, (wd - ref.getDay() + 7) % 7 || 7);
  }
  const wholeMonth = !day;
  if (!day) day = monthAlone(phrase, ref);
  const r = withTime(day, s, ref, false);
  return r && { ...r, wholeMonth: wholeMonth && r.allDay };
}

/** A date as the English time reader writes it: in digits, by an English month, or an ordinal. */
const ENGLISH_DATE =
  /\b\d{4}-\d|\d\/\d|\b\d{1,2}(?:st|nd|rd|th)\b|\b(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)(?![a-z])|\b(?:january|february|march|april|june|july|august|sept(?:ember)?|october|november|december)\b/;

const MONTH_FULL = [
  'january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september',
  'october', 'november', 'december',
]; // prettier-ignore

/**
 * A month named with no day ("in March", "March 2027"): its first day, the next time it comes
 * (this year while it is still ahead, else next year). Before this a reminder for a month had no
 * time at all, and its card no when (blind round 14 Dec, f-024). Full names only ("mar" is no
 * month here), and May only written as a name, capitalised and not the phrase's first word, so
 * "you may want to" or "May I" is no date.
 */
function monthAlone(phrase: string, ref: Date): Date | null {
  const re =
    /\b(january|february|march|april|may|june|july|august|september|october|november|december)\b(?:,? (\d{4}))?/gi;
  for (const m of phrase.matchAll(re)) {
    const word = m[1];
    // A phrase that is the month alone ("May", "May 2027": a reminder's when as the model wrote
    // it) is no verb (blind round 14 Dec, f-024: such a when had no date on the card).
    const alone = phrase.trim().replace(/[.,!]+$/, '') === m[0];
    if (
      word.toLowerCase() === 'may' &&
      (word !== 'May' || (!phrase.slice(0, m.index).trim() && !alone))
    )
      continue;
    const month = MONTH_FULL.indexOf(word.toLowerCase());
    const year = m[2] ? +m[2] : null;
    const d = new Date(year ?? ref.getFullYear(), month, 1);
    if (year == null && d < atDay(ref, 0)) d.setFullYear(d.getFullYear() + 1);
    return d;
  }
  return null;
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

const WD = 'sunday|monday|tuesday|wednesday|thursday|friday|saturday';
/** A weekday with the week it is in: 1 and 4 of next week, 2 and 3 a week after the next one. */
const WEEKDAY_WEEK = new RegExp(
  `\\b(?:(${WD}) (?:of )?next week|(${WD}) week|a week (?:on|from) (${WD})|next week,? (?:on )?(${WD}))\\b`,
);

/** Minutes beside an hour, both as numbers ("ten past six", "5 minutes to 9"). */
const HOUR_SAID = '\\d{1,2}|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve';
const MINUTES_BESIDE = new RegExp(
  `\\b(\\d{1,2}|five|ten|twenty|twenty[- ]five) (?:minutes? )?(past|to) (${HOUR_SAID})\\b`,
);

function timeOfDay(s: string): { h: number; m: number } | null {
  if (/\b(noon|midday)\b/.test(s)) return { h: 12, m: 0 };
  if (/\bmidnight\b/.test(s)) return { h: 23, m: 59 };
  const part = Object.keys(PART_OF_DAY).find((p) => new RegExp(`\\b${p}\\b`).test(s));
  const pm = /\b(afternoon|evening|tonight|night)\b/.test(s);
  const am = /\bmorning\b/.test(s) && !pm;

  let h = -1;
  let m = 0;
  let mer: string | undefined;
  let r: RegExpExecArray | null;
  if ((r = MINUTES_BESIDE.exec(s))) {
    // "ten past six", "20 to 7": read as ten o'clock and 20:00 without this.
    const n = num(r[1]);
    h = num(r[3]) - (r[2] === 'to' ? 1 : 0);
    m = r[2] === 'to' ? 60 - n : n;
    if (h < 0) h = 23;
    if (r[2] === 'to' && h === 0 && num(r[3]) === 1) h = 12;
  } else if ((r = /\b(half|quarter) (past|to) (\d{1,2}|[a-z]+)\b/.exec(s))) {
    h = num(r[3]);
    m = r[1] === 'half' ? 30 : r[2] === 'past' ? 15 : -15;
    if (m < 0) [h, m] = [h - 1, 45];
  } else if ((r = /\b(\d{1,2})[:h](\d{2}) ?(am|pm|a m|p m)?\b/.exec(s))) {
    [h, m, mer] = [+r[1], +r[2], r[3]];
  } else if ((r = /\b(\d{1,2}) ?(am|pm|a m|p m|o'?clock)\b/.exec(s))) {
    [h, mer] = [+r[1], r[2]];
  } else if (
    (r =
      /\b(\d{1,2}) (?:(?:in the|at the|this|at) )?(?:morning|afternoon|evening|tonight|night)\b/.exec(
        s,
      ))
  ) {
    // A bare hour named with its part of the day ("6 tonight", "9 in the morning"): that hour,
    // not the part of day's stand-in hour.
    h = +r[1];
  } else if ((r = /\b(?:at|by|from|around) (\d{1,2}|[a-z]+)\b/.exec(s))) {
    const n = num(r[1]);
    if (!Number.isNaN(n) && n >= 0 && n <= 23) h = n;
  }
  if (h < 0 || Number.isNaN(h) || h > 23 || m > 59)
    return part ? { h: PART_OF_DAY[part], m: 0 } : null;
  const meridiem = mer?.replace(' ', '');
  if (meridiem === 'pm' && h < 12) h += 12;
  else if (meridiem === 'am' && h === 12) h = 0;
  else if (meridiem !== 'am' && meridiem !== 'pm' && h < 12 && h >= 1) {
    // "at 6 in the morning" is 06:00; an evening, afternoon or night qualifier makes it pm.
    if (!am && (h <= 6 || pm)) h += 12;
  }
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
  // A weekday of a month ("Monday in September", "Friday 14 May") is not the coming one.
  if (namesMonth(phrase)) return null;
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
  let rest = ` ${withColons(text)} `;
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
  // A weekday with a month beside it ("fair the third Friday of May") is not the coming one.
  if (startsWithDay(whenText) && namesMonth(title)) return null;
  const when = whenText ? relativeDay(whenText, ref) : null;
  if (!when || rest.length < 3) return null;
  return { title: rest.charAt(0).toUpperCase() + rest.slice(1), whenText, when };
}

/**
 * Where [text]'s time words are, as [start, end) runs, each joined across the spaces and commas
 * between its words ("tomorrow at 9", "Friday, 3pm"): one run is one moment as it was said.
 */
export function timeRuns(text: string): [number, number][] {
  const mask = new Array<boolean>(text.length).fill(false);
  for (const re of TIME_WORDS)
    for (const m of text.matchAll(new RegExp(re.source, 'gi')))
      mask.fill(true, m.index, m.index + m[0].length);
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
  return runs;
}

/**
 * Whether [text] names more than one day on its own, each a day with no clock time ("in March"
 * and "in September", "Monday" and "Thursday"): then its time words do not say which one a
 * reminder is for, as one of them is only background. Read together, the first such day won (blind
 * round 14 Dec, f-024: a month told as background became the reminder's month). A day with its
 * clock time, or a clock time alone, is no second day ("tomorrow ... at 9").
 */
export function namesSeveralDays(text: string, ref: Date): boolean {
  return namedDays(text, ref).length > 1;
}

/**
 * The days [text] names on their own (each with no clock time), as its words say them, once per
 * day, and the start of each day: "in March" and "in October" for a reminder that names both.
 */
export function namedDays(text: string, ref: Date): { words: string; day: number }[] {
  const out: { words: string; day: number }[] = [];
  for (const [a, b] of timeRuns(text)) {
    const when = parseWhen(text.slice(a, b), ref);
    if (!when?.allDay) continue;
    const day = new Date(when.at).setHours(0, 0, 0, 0);
    if (!out.some((d) => d.day === day)) out.push({ words: text.slice(a, b).trim(), day });
  }
  return out;
}

/**
 * The one run of [text] that names a day with its clock time, when another run names a day too;
 * null when there is none, or more than one.
 */
export function clockedDay(text: string, ref: Date): string | null {
  const runs = timeRuns(text)
    .map(([a, b]) => text.slice(a, b).trim())
    .filter((w) => statedDate(w, ref) || marksIn(w).some((m) => DAY_MARKS.has(m.kind)));
  const clocked = runs.filter((w) => parseWhen(w, ref)?.allDay === false);
  return runs.length > 1 && clocked.length === 1 ? clocked[0] : null;
}
const DAY_MARKS = new Set(['weekday', 'relative', 'date']);

const startsWithDay = (phrase: string) =>
  DAY_NAMES.some((d) => phrase.trim().toLowerCase().startsWith(d.toLowerCase()));

/** The sentence of [text] that holds the place [i]. */
function sentenceAt(text: string, i: number): string {
  const from = Math.max(...['.', '!', '?', '\n'].map((c) => text.lastIndexOf(c, i - 1))) + 1;
  const len = text.slice(i).search(/[.!?\n]/);
  return text.slice(from, len < 0 ? undefined : i + len);
}

/**
 * [text] with each relative day written as its real date, counted from [ref] (when it was said):
 * "My appointment is tomorrow at 9" → "My appointment is on Monday 30 November 2026 at 09:00".
 * Text with no relative day, or already dated, comes back unchanged.
 *
 * A weekday is dated only when its words say it is the coming one: with its lead ("on Friday",
 * "by Friday", "next Friday") and no month named in its sentence. Any other word before or after
 * it can say which one is meant, so it stays as said: a fact with "the third Friday of May" was
 * kept as "the third on Friday 25 December 2026 of May", and the answer from it said the date was
 * missing (Pixel 5, 22 Dec, Q7).
 */
export function withRealDates(text: string, ref: Date): string {
  if (parseRepeat(text)) return text; // "every Monday": a habit
  const runs = timeRuns(text);
  let out = text;
  for (const [a, b] of runs.reverse()) {
    const phrase = text.slice(a, b);
    const when = relativeDay(phrase, ref);
    if (!when) continue;
    const before = text.slice(0, a);
    const led = /\b(by|on|before|until|from|since|for|of|in)\s+$/i.test(before);
    const named = marksIn(phrase).some((m) => m.kind === 'weekday');
    if (named && ((!led && startsWithDay(phrase)) || namesMonth(sentenceAt(text, a)))) continue;
    const date = /\bweekend\b/i.test(phrase)
      ? `the weekend of ${dateWords(when.at, true)}`
      : /\b(next|this) week\b/i.test(phrase)
        ? `the week of ${dateWords(when.at, true)}`
        : dateWords(when.at, when.allDay);
    const lead = led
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
  return out === text ? withDatesBeside(text, ref) : out;
}

const isoDay = (at: number) => {
  const d = new Date(at);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

/**
 * [text] with the real date written beside each word for today, tomorrow or the day after, in
 * any language the platform's locale data knows (moment-words.ts): "Mein Termin ist morgen" →
 * "Mein Termin ist morgen (2026-12-23)". The words stay as said, and the date is in digits, the
 * same in every language: before this such a fact was stored as said and read as "tomorrow" for
 * ever (docs/ENGLISH-ONLY-AUDIT.md M10). A word that is also one for a part of the day ("mañana")
 * is dated only when no other day is named beside it; a weekday is left as said (the words
 * around it say which one, and those are not read here). Text already dated is not dated twice.
 */
export function withDatesBeside(text: string, ref: Date): string {
  const plain = plainText(text);
  // Positions are in the plain text: only when it lines up with the text as written.
  if (plain.length !== text.length) return text;
  const marks = marksIn(text);
  const days = marks.filter((m) => m.kind === 'relative');
  const sure = days.filter((m) => m.kind === 'relative' && !m.hours);
  const dated = sure.length ? sure : days.length === 1 ? days : [];
  let out = text;
  for (const m of [...dated].reverse()) {
    if (m.kind !== 'relative') continue;
    if (/^\s?\(\d{4}-\d{2}-\d{2}\)/.test(text.slice(m.b))) continue;
    out = `${out.slice(0, m.b)} (${isoDay(dayOfMark(m, ref))})${out.slice(m.b)}`;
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
  todo: tx('To-do'),
  event: tx('Event'),
  reminder: tx('Reminder'),
};
export const kindLabel = (k: FollowupKind) => KIND_LABEL[k];
/** The same label in the app's language, for the screen (the prompt keeps kindLabel). */
export const kindShown = (k: FollowupKind) => t(KIND_LABEL[k]);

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
          : untilDay(f.dueAt, now);
  if (f.allDay) return dayName;
  return `${dayName} ${d.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })}`;
}

/**
 * The end of a repeat from the words the argument step wrote for it ("until June", "31 March"),
 * read by the same time reader as a start: a day alone ends at the end of that day, a month alone
 * at the end of its last day. Null when there are no words or the reader cannot read them.
 */
export function readUntil(words: string, now: Date): number | null {
  if (!words.trim()) return null;
  const w = readWhen(words, now);
  if (!w) return null;
  // A month alone ends with its last day: "until the end of March" is not 1 March.
  const d = new Date(w.at);
  if (w.wholeMonth) return new Date(d.getFullYear(), d.getMonth() + 1, 1).getTime() - 1;
  return w.allDay ? atDay(d, 1).getTime() - 1 : w.at;
}

/** "Mon 1 Jun", the last day of a repeat (the year only when it is another year). */
export function untilDay(until: number, now = new Date()): string {
  const d = new Date(until);
  const other = d.getFullYear() !== now.getFullYear();
  return d.toLocaleDateString(undefined, {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    ...(other ? { year: 'numeric' as const } : {}),
  });
}

/** "until Mon 1 Jun", the end of a repeat for cards, lists and replies (the day, not the time). */
export function untilText(until: number | null | undefined, now = new Date()): string {
  return until == null ? '' : `until ${untilDay(until, now)}`;
}

/** When something is due, in the app's language and the phone's time format: for the screen (the prompt keeps formatDue). */
export function formatDueShown(f: Pick<Followup, 'dueAt' | 'allDay'>, now: Date): string {
  if (f.dueAt == null) return '';
  const d = new Date(f.dueAt);
  const diff = Math.round((atDay(d, 0).getTime() - atDay(now, 0).getTime()) / DAY);
  const dayName =
    diff === 0
      ? t('today')
      : diff === 1
        ? t('tomorrow')
        : diff === -1
          ? t('yesterday')
          : d.toLocaleDateString(dateLocale(), {
              weekday: 'short',
              day: 'numeric',
              month: 'short',
              // Another year is said: "Fri 14 May" alone may be read as this year's.
              ...(d.getFullYear() !== now.getFullYear() ? { year: 'numeric' as const } : {}),
            });
  if (f.allDay) return dayName;
  return `${dayName} ${d.toLocaleTimeString(dateLocale(), { hour: 'numeric', minute: '2-digit' })}`;
}

/**
 * A day and time in full, in the person's language ("Mittwoch, 23. Dezember 2026, 17:30"): the
 * last look at a time that was read wrong is the card's, so nothing in it is short or relative.
 */
export function fullTime(at: number, allDay: boolean): string {
  const d = new Date(at);
  const day = d.toLocaleDateString(dateLocale(), { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }); // prettier-ignore
  if (allDay) return day;
  return `${day}, ${d.toLocaleTimeString(dateLocale(), { hour: 'numeric', minute: '2-digit' })}`;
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
  // A weekday with its date in digits or an ordinal ("Friday the 14th", "Fri 14/05"), read as one.
  /\b(on )?((sun|mon|tues|wednes|thurs|fri|satur)day|sun|mon|tues?|wed|thur?s?|fri|sat),? ((the )?\d{1,2}(st|nd|rd|th)|\d{1,2}\/\d{1,2}(\/\d{4})?|\d{4}-\d{2}-\d{2})\b(?! (of )?(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec))/g,
  /\b(on )?(sunday|monday|tuesday|wednesday|thursday|friday|saturday) (of |next )?week\b/g,
  /\b(a week (on|from)|next week,? (on )?)(sunday|monday|tuesday|wednesday|thursday|friday|saturday)\b/g,
  /\b(next|this|on) (week|weekend|monday|tuesday|wednesday|thursday|friday|saturday|sunday)\b/g,
  /\b(on )?(monday|tuesday|wednesday|thursday|friday|saturday|sunday)s?\b/g,
  /\b(on )?\d{4}-\d{2}-\d{2}\b/g,
  /\b(on )?\d{1,2}\/\d{1,2}\/\d{4}\b/g,
  /\b(on|by|until) \d{1,2}\/\d{1,2}\b/g,
  /\b(on|by|until) the \d{1,2}(st|nd|rd|th)(?= (at|by|around) |[,.!?]|$)/g,
  /\b(on )?(the )?\d{1,2}(st|nd|rd|th)?( of)? (jan(uary)?|feb(ruary)?|mar(ch)?|apr(il)?|may|june?|july?|aug(ust)?|sept?(ember)?|oct(ober)?|nov(ember)?|dec(ember)?)(,? \d{4})?\b/g,
  /\b(on )?(jan(uary)?|feb(ruary)?|mar(ch)?|apr(il)?|may|june?|july?|aug(ust)?|sept?(ember)?|oct(ober)?|nov(ember)?|dec(ember)?) (the )?\d{1,2}(st|nd|rd|th)?(,? \d{4})?\b(?!:)/g,
  /\b(at|by|around) (noon|midday|midnight|lunchtime|lunch)\b/g,
  /\b(at|by|around) (half|quarter) (past|to) (\d{1,2}|[a-z]+)\b/g,
  /\b(at|by|around) (\d{1,2}|five|ten|twenty|twenty[- ]five) (minutes? )?(past|to) (\d{1,2}|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve)\b/g,
  /\b(at|by|around) \d{1,2}([:h]\d{2})? ?(am|pm|a m|p m|o'?clock)?\b/g,
  /\b(at|by|around) (one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve)( (am|pm|o'?clock))?\b/g,
  /\b\d{1,2}([:h]\d{2})? ?(am|pm|a m|p m)\b/g,
  /\b(in the )?(morning|afternoon|evening)\b/g,
  // A month named with no day ("in March"; parseWhen's monthAlone). May is left out: as a word it
  // is mostly the verb.
  /\b(in|by|during|until|before|next|this) (january|february|march|april|june|july|august|september|october|november|december)( \d{4})?\b/g,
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
  // A time settled apart from the thing (reminders-logic.ts reminderRequest): the thing's own
  // words are never read as its time.
  const set = /^remind me \[([^\]]+)\] to (.+)$/i.exec(asked);
  if (set) {
    const title = cleanTitle(set[2].trim());
    const f = title ? parseReminderRequest(`remind me to x ${set[1]}`, now) : null;
    return f && { ...f, title };
  }
  const m = /^remind me (.+?)[.!?]*$/i.exec(
    withColons(asked).replace(
      /^(?:don'?t|do not) (?:let me|you let me) forget (to|about)\b/i,
      'remind me $1',
    ),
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
    // Said twice ("take my pills every day", with the rule beside it): not part of the thing.
    for (let r = parseRepeat(rest); r && rest.length > r.words.length; r = parseRepeat(rest))
      rest = rest.replace(r.words, ' ').replace(/\s+/g, ' ').trim();
  }
  // "Remind me what Sam said" / "remind me where I parked" are questions about memory.
  if (/^(what|where|who|whom|whose|when|how|which|why|if|whether|again)\b/i.test(rest)) return null;
  // A request: "to …", "about …", "that …", or a time first ("in 20 minutes to …").
  if (!/^(to|about|that|of)\b/i.test(rest) && !/\b(to|about|that)\b/i.test(rest)) return null;
  // "Every night at 8" is eight in the evening: the part of the day in the rule goes with the time.
  const part = rep ? (/\b(morning|afternoon|evening|night)$/i.exec(rep.words)?.[1] ?? '') : '';
  const when = parseWhen(`${rest}${repeatDay}${part ? ` ${part}` : ''}`, now);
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
    // "Every week" with no day: on the day of the first time (a day said, else today).
    const first = when ? when.at : t;
    const repeat = onDayOf(rep.repeat, first);
    const dueAt = nextOccurrence(repeat, t, now.getTime() - 1);
    const words = [rep.words.trim(), whenText].filter(Boolean).join(' ');
    return { kind: 'reminder', title, dueAt, allDay: false, whenText: words, repeat };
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
export function offerText(f: Pick<Followup, 'kind' | 'title' | 'dueAt' | 'allDay'>) {
  const due = f.dueAt == null ? '' : fullTime(f.dueAt, f.allDay);
  const what =
    f.kind === 'event'
      ? 'an event'
      : f.kind === 'reminder' || f.dueAt != null
        ? 'a reminder'
        : 'a to-do';
  return `From what you said: “${f.title}”${due ? ` (${due})` : ''}. Keep it as ${what}?`;
}

/**
 * Which new suggestion to offer now, if any: the one due soonest, and none when the day's offers
 * are used up. Only one with a time is offered in the chat; the rest wait in Memory. On the
 * followups bench, typed questions taken for a to-do ("boil an egg") had no time, while 6 of 10
 * real ones did. [offered]: when each earlier offer was made (ms).
 */
export function nextOffer<T extends Pick<Followup, 'dueAt' | 'status'>>(
  fresh: T[],
  offered: number[],
  now: number,
): T | null {
  const today = offered.filter((at) => now - at < 86_400_000).length;
  if (today >= OFFERS_PER_DAY) return null;
  const open = fresh.filter((f) => f.status === 'suggested' && f.dueAt != null);
  open.sort((a, b) => (a.dueAt ?? Infinity) - (b.dueAt ?? Infinity));
  return open[0] ?? null;
}
