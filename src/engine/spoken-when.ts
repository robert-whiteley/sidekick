/**
 * A reminder's clock time said in words. The argument step wrote "tomorrow at 1:30 PM" for "demain
 * à midi et demi" and "Friday at 5:15 PM" for "vrijdag om kwart voor vijf", or kept the day alone,
 * and the English reader made "half eleven tonight" 20:00: a card with another time than the one
 * said (held-out set, 23 Dec). Alarms have their own check (clock-half-logic.ts settledClock).
 *
 * The time is said again in English by the model, taken apart by the clock parts pass, and the sum
 * is done here. It is set only when two readings give the same time; otherwise the person is asked
 * for it, with the day kept. A request with a digit in it is left to the readers of digits.
 * Tested in __tests__/spoken-when-test.ts.
 */
import { namesSeveralDays, parseWhen, splitWhen } from '@/memory/followup-logic';
import {
  dayOfMark,
  namesHour,
  marksIn,
  namesMonth,
  namesWeeks,
  type Mark,
} from '@/memory/moment-words';
import { parseRepeat } from '@/memory/repeat-logic';

import {
  CLOCK_CHECK_SYSTEM,
  CLOCK_CHECK_TOKENS,
  CLOCK_PARTS_SYSTEM,
  CLOCK_PARTS_TOKENS,
  clockCheckPrompt,
  clockPartsPrompt,
  parseClockKind,
  parseClockParts,
} from './clock-half-logic';

type Args = Record<string, unknown>;
type Ask = (prompt: string, system: string, maxTokens: number) => Promise<string>;

const FACE = 720;
const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']; // prettier-ignore

export const spokenTimePrompt = (question: string) =>
  `Request: ${JSON.stringify(question.slice(0, 300))}\nTime:`;

export const SPOKEN_TIME_SYSTEM =
  'You say in English the clock time a request names, word for word, and nothing else: the hour, any half, quarter or minutes beside it and on which side, and the part of the day if it says one. You do not work the time out. If it names no clock time, write none.\n\n' +
  [
    ['Weck mich um halb vier', 'half before four'],
    ['Erinnere mich morgen um Viertel nach drei an Oma', 'quarter past three'],
    ['Wek me om half elf', 'half before eleven'],
    ['Bel me morgenmiddag om kwart voor twee', 'quarter to two in the afternoon'],
    ['Obudź mnie o wpół do czwartej', 'half before four'],
    ['Przypomnij mi jutro o drugiej o lekarzu', 'two'],
    ['Budzik za dziesięć druga', 'ten to two'],
    ['Remind me at half four to call Tom', 'half past four'],
    ['Remind me tomorrow to call Tom', 'none'],
    ['Rappelle-moi à trois heures moins cinq d’appeler Luc', 'five to three'],
    ['Rappelle-moi ce soir à neuf heures et demie de fermer', 'half past nine in the evening'],
    ['Rappelle-moi demain matin d’appeler Luc', 'none'],
    ['Avísame a las diez y veinte de la noche', 'twenty past ten at night'],
    ['Avísame a las once menos cuarto', 'quarter to eleven'],
    ['Sveglia alle quattro e mezza', 'half past four'],
    ['Me lembra amanhã às dez para as três', 'ten to three'],
    ['Me lembra na sexta de pagar a Ana', 'none'],
    ['四時十分前に起こして', 'ten to four'],
    ['明日の夜九時半に電話するよう教えて', 'half past nine at night'],
    ['午前八時二十分に教えて', 'eight twenty in the morning'],
    ['Üç buçukta uyandır', 'half past three'],
    ['Üçe on kala uyandır', 'ten to three'],
    ['Väck mig halv fyra', 'half before four'],
    ['Remind me at noon to eat', 'noon'],
  ]
    .map(([q, x]) => `${spokenTimePrompt(q)} ${x}`)
    .join('\n\n');

export const SPOKEN_TIME_TOKENS = 16;

/** A time said in English: minutes on the clock face, whether it is a bare half, the words, and the hour a bare half names. */
type Said = { at: number; half: boolean; words: string; named?: number };

const NUMBER = 'zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen twenty'.split(' '); // prettier-ignore
const TENS: Record<string, number> = { thirty: 30, forty: 40, fifty: 50, quarter: 15, noon: 12, midday: 12, midnight: 0 }; // prettier-ignore

function numberOf(words: string): number | null {
  let sum = 0;
  for (const w of words.trim().split(/[- ]+/)) {
    const n = /^\d{1,2}$/.test(w) ? +w : NUMBER.includes(w) ? NUMBER.indexOf(w) : TENS[w];
    if (n === undefined) return null;
    sum += n;
  }
  return sum < 60 ? sum : null;
}

/** The pass's reply: null for no clock time, undefined for words that are none it can read. */
export function parseSpokenTime(reply: string): Said | null | undefined {
  const words = reply.trim().split('\n')[0].toLowerCase().replace(/^time:|[."]/g, '').replace(/\s+(?:on [a-z]+day|today|tomorrow|this (?:morning|afternoon|evening))$/, '').trim(); // prettier-ignore
  if (words === 'none') return null;
  const t = words
    .replace(/\s+(?:in the (?:morning|afternoon|evening)|at night|tonight|o'?clock|[ap] ?m)\b/g, '')
    .replace(/^(?:at )?(?:a )?/, '');
  const at = (hour: number | null, minutes: number, half = false): Said | undefined =>
    hour === null || hour > 24 || Number.isNaN(minutes) ? undefined : { at: (hour * 60 + minutes + 2 * FACE) % FACE, half, words }; // prettier-ignore
  // "Half eleven" alone: which side is the parts' language to say.
  let m = /^half (?:(before|to|past) )?([a-z\d]+)$/.exec(t);
  if (m) {
    const hour = numberOf(m[2]);
    const said = at(hour, !m[1] || m[1] === 'past' ? 30 : -30, true);
    return said && { ...said, named: hour! % 12 };
  }
  m = /^([a-z\d -]+?)(?: minutes?)? (before|to|past|after) (?:half (before|to|past) )?([a-z\d]+)$/.exec(t); // prettier-ignore
  if (m) {
    const n = numberOf(m[1]);
    const half = !m[3] ? 0 : m[3] === 'past' ? 30 : -30;
    return n === null ? undefined : at(numberOf(m[4]), half + (/past|after/.test(m[2]) ? n : -n));
  }
  m = /^([a-z\d]+)(?:[ :]([a-z\d -]+))?$/.exec(t);
  return m ? at(numberOf(m[1]), m[2] ? (numberOf(m[2]) ?? NaN) : 0) : undefined;
}

/** The parts of the day the locale data finds in [marks], as the half they put hour [h] in. */
export function hoursByMarks(h: number, marks: Mark[]): Set<number> {
  const out = new Set<number>();
  for (const m of marks) {
    if (m.kind !== 'period') continue;
    const at = [h % 12, (h % 12) + 12].filter((x) => m.hours.has(x));
    if (at.length === 1) out.add(at[0]);
    // An hour just outside the part's own ("every night at 8"): the nearest half.
    else if (!at.length) {
      const near = (x: number) => Math.min(...[...m.hours].map((y) => Math.min(Math.abs(x - y), 24 - Math.abs(x - y)))); // prettier-ignore
      const [am, pm] = [near(h % 12), near((h % 12) + 12)];
      if (Math.abs(am - pm) >= 4) out.add(am < pm ? h % 12 : (h % 12) + 12);
    }
  }
  return out;
}

/** The half of the day the English words put hour [h] in, when they say one. */
function hourByWords(h: number, words: string): number | null {
  if (/\b(?:noon|midday)\b/.test(words)) return h === 11 ? 11 : (h % 12) + 12;
  if (/\bmidnight\b/.test(words)) return h === 11 ? 23 : h % 12;
  if (/\bin the morning\b|\bam\b/.test(words)) return h % 12;
  if (/\bin the afternoon\b|\bpm\b/.test(words)) return h === 11 ? 11 : (h % 12) + 12;
  if (/\bin the evening\b/.test(words)) return h >= 4 && h < 12 ? h + 12 : null;
  if (/\bat night\b|\btonight\b/.test(words)) return h >= 7 && h < 12 ? h + 12 : h % 12;
  return null;
}

const two = (n: number) => String(n).padStart(2, '0');
export const clockWords = (min: number) => {
  const h = Math.floor(min / 60);
  return `at ${h % 12 || 12}:${two(min % 60)}${h < 12 ? 'am' : 'pm'}`;
};

/** Whether [when] is one this file wrote: the handler takes it before the request's own words. */
export const isSettledWhen = (when: string): boolean =>
  /(?:^| )at \d{1,2}:\d{2}(?:am|pm)$/.test(when);

/** Whether [when] is a day in full this file wrote, with its clock or without. */
export const settledDay = (when: string): boolean =>
  /^[A-Z][a-z]+day \d{1,2} [A-Z][a-z]+ \d{4}(?: at \d{1,2}:\d{2}(?:am|pm))?$/.test(when.trim());

/** Whether the handler reads the reminder from its arguments, settled here, not the request. */
export const settledHere = (args: Args): boolean => {
  const when = typeof args.when === 'string' ? args.when.trim() : '';
  return settledDay(when) || (isSettledWhen(when) && !!args.repeat);
};

/** [args] without the mark for what was open: the question is asked, the rest is kept. */
export function settledArgs(args: Args): Args {
  const { unsure: _unsure, once: _once, ...rest } = args;
  return rest;
}

const minutesOf = (at: number) => new Date(at).getHours() * 60 + new Date(at).getMinutes();
export const dayWords = (at: number) => {
  const d = new Date(at);
  return `${DAYS[d.getDay()]} ${d.getDate()} ${MONTHS[d.getMonth()]} ${d.getFullYear()}`;
};

/** A day and time as this file writes them, for the card and the reader. */
export const inFull = (at: number, allDay: boolean): string =>
  allDay ? dayWords(at) : `${dayWords(at)} ${clockWords(minutesOf(at))}`;

/** A when's own words with no repeat in them, as the time reader has it. */
export const readWhen = (when: string, now: Date) => {
  const rule = parseRepeat(when);
  return parseWhen(rule ? when.replace(rule.words, ' ') : when, now);
};

/** A when of only a clock time and today's parts of the day. */
const NO_DAY = /^(?:(?:at|by|around|to|past|half|quarter|this|in|the|tonight|today|evening|afternoon|morning|night|noon|midday|midnight|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|[ap]m|o.?clock|[\d:.]+(?:[ap]m)?)(?:\s+|$))+$/i; // prettier-ignore

type DayMark = Parameters<typeof dayOfMark>[0];
/** A day [when] names: a day alone, or one beside a clock. */
export const dayIn = (when: string, own: ReturnType<typeof readWhen>): number | undefined =>
  own && (own.allDay || !NO_DAY.test(when.trim())) ? own.at : undefined;

/**
 * The one day the request names: read whole in English, by the locale data in other languages;
 * undefined: none, or several (the argument step has chosen one, clarify-logic.ts dayNotChosen).
 * Null: a week or a month beside it says which one ("viernes de la semana que viene"), and the
 * start written ([own]) is not on that weekday, or is only its next one: asked.
 */
export function dayNamed(
  question: string,
  own: number | undefined,
  now: Date,
): number | null | undefined {
  const english = splitWhen(question).whenText;
  if (english && !namesSeveralDays(question, now)) return dayIn(english, readWhen(english, now));
  const marks = marksIn(question).filter((m) => m.kind === 'weekday' || m.kind === 'date' || (m.kind === 'relative' && !m.hours)); // prettier-ignore
  const at = marks.map((m) => dayOfMark(m as DayMark, now));
  if (at.some(Number.isNaN)) return null;
  if (!at.length || new Set(at.map((d) => new Date(d).toDateString())).size > 1) return undefined;
  const beside = namesWeeks(question) || (namesMonth(question) && !marks.some((m) => m.kind === 'date')); // prettier-ignore
  if (!beside) return at[0];
  // On the bare weekday itself, the week was left out of it ("volgende week vrijdag" written as
  // "next Friday").
  const plain =
    own !== undefined && new Date(own).toDateString() === new Date(at[0]).toDateString();
  return own !== undefined &&
    own >= at[0] &&
    !plain &&
    new Date(own).getDay() === new Date(at[0]).getDay()
    ? own
    : null;
}

/**
 * The start with [clock] (or none, still to be asked for): the day the request names, else the one
 * the when has. Null: no day could be read, so the whole of it is asked for.
 */
function withClock(args: Args, clock: string, question: string, now: Date): Args | null {
  const was = String(args.when ?? '').trim();
  const own = readWhen(was, now);
  const named = dayNamed(question, dayIn(was, own), now);
  if (args.repeat) {
    const rule = parseRepeat(was)?.repeat ?? '';
    const said = /^weekly:(\d)/.exec(rule)?.[1] ?? (named ? new Date(named).getDay() : own && marksIn(was).some((m) => m.kind === 'weekday') ? new Date(own.at).getDay() : null); // prettier-ignore
    // Monthly and yearly rules start on a date, which a when with no clock keeps.
    const dated = /^(?:monthly|yearly)$/.test(String(args.repeat));
    if (args.repeat === 'weekly' && said === null) return null;
    const kept = dated ? was.replace(/\s*\b(?:at|by|around) .*$/i, '') : args.repeat === 'weekly' ? DAYS[+said!] : ''; // prettier-ignore
    return { ...args, when: `${kept} ${clock}`.trim() };
  }
  if (named) return { ...args, when: `${dayWords(named)} ${clock}`.trim() };
  if (!own || named === null) return null;
  // With no day in it, the next such time from now ("tonight at half ten"). Any other word in the
  // when may be its day, which is kept.
  const far = dayIn(was, own) !== undefined;
  const on = new Date(far ? own.at : now.getTime());
  const m = /(\d+):(\d+)(am|pm)/.exec(clock);
  if (!far && !m) return { ...args, when: '' };
  if (!far && m && minutesOf(now.getTime()) >= ((+m[1] % 12) + (m[3] === 'pm' ? 12 : 0)) * 60 + +m[2]) on.setDate(on.getDate() + 1); // prettier-ignore
  return { ...args, when: `${dayWords(on.getTime())} ${clock}`.trim() };
}

/** English with no number word has no time in words to look at. */
const COUNTS = /\b(?:one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|half|quarter|noon|midday|midnight)\b/i; // prettier-ignore

/** Reads what a time in words does not say; null is asked for. */
export type OpenTime = {
  /** The hour of the day for hour [h], with [face] the minutes on the clock face. */
  hour: (h: number, face: number) => Promise<number | null>;
  /** The start for [clock] when no day was read. */
  day: (clock: string) => Promise<string | null>;
};

/**
 * [args] of a reminder with its time in words settled, or marked `unsure: 'time'` to be asked
 * (clarify-logic.ts askBeforeCall). As they were when the request says no clock time.
 */
export async function settledWhen(
  tool: string,
  question: string,
  args: Args,
  now: Date,
  ask: Ask,
  /** The start as the argument step first wrote it, before anything read it. */
  wrote = '',
  /** Only a time's own words ([question]), for a message to send: what they leave open. */
  open_?: OpenTime,
): Promise<Args> {
  // A repeat, and what is asked about already, is repeat-parts-logic.ts's.
  if (args.repeat || args.unsure || args.once) return args;
  if (tool !== 'reminder' || question.length > 300 || /\p{Nd}/u.test(question)) return args;
  const when = String(args.when ?? '').trim();
  // A span from now ("in two hours") is no time on the clock.
  if (/^in\b(?! the\b)/i.test(when)) return args;
  const english = !!splitWhen(question).whenText || /^\W*remind me\b/i.test(question);
  if (english && !COUNTS.test(question)) return args;
  const get = (system: string, prompt: string, max: number) =>
    ask(prompt, system, max).catch(() => '');
  const own = readWhen(when, now);
  const filled = own && !own.allDay ? minutesOf(own.at) : null;
  const said = parseSpokenTime(await get(SPOKEN_TIME_SYSTEM, spokenTimePrompt(question), SPOKEN_TIME_TOKENS)); // prettier-ignore
  // No day it can read, or several: when, not only what time.
  const open = (): Args => {
    const kept = withClock(args, '', question, now);
    return kept ? { ...kept, unsure: 'time' } : { ...args, when: '', unsure: 'when' };
  };
  if (said === null) {
    const day = withNamedDay(args, own, question, now);
    // The start written has words that are no day and that nothing read: perhaps its hour ("o
    // ósmej piętnaście" was lost, and the reminder kept for the whole day).
    // A day in words nobody read ("segunda", "torsdag"), or a week or month beside it: asked,
    // or the reminder would have no date.
    if (day.unsure) return day;
    // An hour's own word ("七時半") that nobody read: its time is asked for.
    if (!english && (!own || own.allDay) && namesHour(question)) return open();
    if (day === args && !own && (when || wrote)) return { ...args, when: '', unsure: 'when' };
    if (day !== args || own) return wordsUnread(wrote || when, now) ? open() : day;
    return args;
  }
  const parts = parseClockParts(
    await get(CLOCK_PARTS_SYSTEM, clockPartsPrompt(question), CLOCK_PARTS_TOKENS),
  );
  if (!parts) return open();
  const face = parts.at % FACE;
  // The parts and one more reading: the English words, or the argument step's time. English says
  // a half its own way ("half past nine" for "halb neun"), so a half stands on the hour named,
  // on the side the parts' language counts it, and on a third reading that it is a half.
  const bareHalf = parts.half && !parts.beside;
  // Another hour named is another time: "half before five" with parts for six was set for 5:30.
  const sameHalf = !!said?.half && bareHalf && (said.at === face || said.named === parts.hour % 12);
  const agree = said?.at === face || sameHalf || (filled !== null && filled % FACE === face);
  if (!agree) return open();
  // Minutes both readings give are settled; a half, or an hour alone (minutes dropped by both),
  // needs a third.
  if (said?.at !== face || bareHalf || face % 60 === 0) {
    const kind = parseClockKind(
      await get(CLOCK_CHECK_SYSTEM, clockCheckPrompt(question), CLOCK_CHECK_TOKENS),
    );
    if (!kind || kind.whole !== (face % 60 === 0)) return open();
    if (bareHalf && (kind.kind !== 'half' || kind.before !== parts.before)) return open();
    if (face % 30 !== 0 && !parts.half && kind.kind === 'half') return open();
  }

  // The half of the day: as the request says it, else as the argument step wrote that hour.
  const h = Math.floor(face / 60) || 12;
  const halves = hoursByMarks(h, marksIn(question));
  const byWords = said ? hourByWords(h, said.words) : null;
  // The English words' part of the day where the locale data has none, unless the argument step
  // wrote the other half of that hour ("imorgon bitti klockan sju", said as seven in the evening).
  const wroteHalf = filled !== null && filled % FACE === face ? Math.floor(filled / 60) : null;
  if (byWords !== null && !halves.size && wroteHalf !== null && wroteHalf !== byWords)
    return open();
  if (byWords !== null) halves.add(byWords);
  if (parts.hour > 12) halves.add(Math.floor(parts.at / 60));
  if (halves.size > 1) return open();
  // Not said in words the locale data has: the argument step's "tonight", or the hour it wrote
  // when that is within two of this one.
  if (!halves.size) {
    const byWhen = hourByWords(h, when.toLowerCase());
    const f = filled === null ? null : Math.floor(filled / 60);
    const gap = f === null ? 12 : Math.abs((f % 12) - (h % 12));
    if (byWhen !== null) halves.add(byWhen);
    else if (f !== null && Math.min(gap, 12 - gap) <= 2) halves.add((h % 12) + (f >= 12 ? 12 : 0));
    else {
      const hour = await open_?.hour(h, face);
      if (hour == null) return open();
      halves.add(hour);
    }
  }
  const [hour] = halves;
  const clock = clockWords(hour * 60 + (face % 60));
  const at = withClock(args, clock, question, now);
  const day = at ? null : await open_?.day(clock);
  return at ?? (day ? { ...args, when: day } : open());
}

/** Whether [when] holds a word of four letters or more that neither reader of times knows. */
function wordsUnread(when: string, now: Date): boolean {
  if (!when || readWhen(when, now)) return false;
  let t = when.normalize('NFKC');
  for (const m of marksIn(when).reverse()) t = `${t.slice(0, m.a)} ${t.slice(m.b)}`;
  return /\p{L}{4,}|[\p{Script=Han}]{2,}/u.test(t);
}

/** A one-off with no clock said, on the day the request names ("übermorgen", written "tomorrow"). */
function withNamedDay(
  args: Args,
  own: ReturnType<typeof readWhen>,
  question: string,
  now: Date,
): Args {
  // prettier-ignore
  const named = dayNamed(question, dayIn(String(args.when ?? ''), own), now);
  if (named === null) return { ...args, when: '', unsure: 'when' };
  if (!named || args.repeat || (own && !own.allDay)) return args;
  return { ...args, when: dayWords(named) };
}

/** The reply to "What time should I remind you?" ([got]) put with the day kept; null: no time. */
export function timeAnswered(kept: Args, got: Args, now = new Date()): Args | null {
  if (got.unsure) return null;
  const own = readWhen(String(got.when ?? ''), now);
  if (!own || own.allDay) return null;
  const day = String(kept.when ?? '').trim();
  const clock = clockWords(minutesOf(own.at));
  if (day || kept.repeat) return { ...kept, when: `${day} ${clock}`.trim() };
  return { ...kept, when: `${dayWords(own.at)} ${clock}` };
}

/** The reply to a question for the day ([got]), with the clock time already said kept; null: no day or time. */
export function dayAnswered(kept: Args, got: Args, now = new Date()): Args | null {
  const said = String(got.when ?? '').trim();
  if (!said || typeof got.unsure === 'string') return null;
  const read = readWhen(said, now);
  const clock = String(kept.when ?? '').trim();
  const when = read?.allDay && isSettledWhen(clock) ? `${dayWords(read.at)} ${clock}` : said;
  const { when: _when, ...rest } = kept;
  const had = Object.fromEntries(Object.entries(rest).filter(([, v]) => v !== undefined && v !== null && v !== '')); // prettier-ignore
  return { ...got, ...had, when };
}
