/**
 * An alarm's clock time from the argument pass: the hour, the minute and, apart, whether it is am
 * or pm. Asked for "HH:MM, 24-hour", the model did the am/pm itself and an early alarm said with
 * no am/pm came back in the evening (phone comparison, 21 Dec, T01: 17:30 for an early-morning
 * wake-up). Asked for "H:MM" with the prompt's clock beside it, it wrote the hour it was ("ten
 * past six" at 16:20 as 16:06). Now the alarm's pass shows no clock (tools-logic.ts clockFree),
 * writes the hour, the minute, `ampm` only when the request says or means a half of the day (the
 * model reads the words of any language, no word lists here) and a span from now apart, and code
 * puts them together:
 * - pm with an hour under 12: 12 hours on (6 and pm: 18:00);
 * - am with 12: 00 (midnight hour), am with an hour past 12 (the model added 12 anyway): 12 off;
 * - no half said: the time as said, read as a clock reads it (5:30 is 05:30; 17:30 stays).
 * Two checks before the card, so a wrong time is asked about rather than set: the hour and minute
 * against the digits the request says ([clockAtOdds]), and a time said in words taken apart by a
 * pass of its own, with the sum done in code ([settledClock]).
 * Pure but for that pass's model call it is given; tested in __tests__/clock-half-test.ts.
 */

import { clockLeadWords, marksIn, plainText } from '@/memory/moment-words';

export const HALVES = ['am', 'pm'] as const;
export type Half = (typeof HALVES)[number];

const CLOCK = /^\s*(\d{1,2})\s*[:.h]\s*(\d{2})\s*$/i;
const HOUR = /^\s*(\d{1,2})\s*$/;

const two = (n: number) => String(n).padStart(2, '0');

/**
 * [time] as written ("5:30", "05:30", "17:30", "7") with [half] ("am", "pm", or none) → "HH:MM",
 * or null when [time] is no clock time.
 */
export function clockWithHalf(time: string, half?: string | null): string | null {
  const m = CLOCK.exec(time) ?? HOUR.exec(time);
  if (!m) return null;
  let h = +m[1];
  const min = m[2] ? +m[2] : 0;
  if (h > 24 || min > 59) return null;
  if (h === 24) h = 0;
  const said = typeof half === 'string' ? half.trim().toLowerCase().replace(/\./g, '') : '';
  if (said === 'pm' && h < 12) h += 12;
  else if (said === 'am' && h === 12) h = 0;
  else if (said === 'am' && h > 12) h -= 12;
  return `${two(h)}:${two(min)}`;
}

/** Digits a request says, any script (full-width ones read as plain digits). */
const numbersSaid = (q: string): number[] =>
  (q.normalize('NFKC').match(/\d+/g) ?? []).map(Number).filter((n) => n < 100);

/**
 * Whether the hour and minute read from a request are at odds with the numbers it says in digits:
 * "6:30" read as 10:00 (the prompt's clock), "8 in the evening" as 18:00. The hour must be a number
 * said, on either half of the day, or one less (half seven, quarter to seven: 6:30, 6:45); the
 * minute must be 0, a number said, its rest of the hour (quarter to: 45), or a quarter. A request
 * with no digits (a time in words, any language) is not checked here. Pure, no words read.
 */
export function clockAtOdds(h: number, m: number, question: string): boolean {
  const said = numbersSaid(question);
  if (!said.length) return false;
  const halves = said.filter((n) => n <= 24).map((n) => n % 12);
  const hourOk = said.includes(h) || halves.includes(h % 12) || halves.includes((h + 1) % 12);
  const minuteOk = m === 0 || m % 15 === 0 || said.includes(m) || said.includes(60 - m);
  return !hourOk || !minuteOk;
}

/** The retry's reason for an alarm time at odds with the request's own numbers ([clockAtOdds]). */
export const CLOCK_AT_ODDS =
  'hour and minute are not the time the request says: write the hour and minute as the request says them';

const num = (v: unknown): number | null => {
  const n = typeof v === 'string' ? Number(v.trim()) : v;
  return typeof n === 'number' && Number.isInteger(n) ? n : null;
};

/**
 * An alarm's arguments with `time` as the 24-hour clock, from what the argument pass wrote apart
 * (hour, minute, ampm, in_minutes) or a `time` already written; those parts are dropped, so the
 * card, the handler and the benches all read the same time:
 * - in_minutes: [now] plus that many minutes (a time said as a span from now);
 * - an hour of 13 to 23, or 0: a 24-hour time, as said;
 * - am or pm said: that half (pm adds 12 to hours under 12, am turns 12 into 0);
 * - neither: as said, as a clock reads it (5:30 is 05:30). Not the next of the two on the clock:
 *   the pass leaves the half out of most wake-ups ("wake me at 6:45 on weekdays"), which then rang
 *   at 18:45, and a cancel of "my 6:30 alarm" looked for 18:30 (fill bench, 22 Dec).
 * A `time` written as a clock (a fast path's own reading) is only padded: it is already read.
 * Anything that is no clock time stays, for the tool's own checks (tool-fit-logic.ts) to ask.
 */
export function withAlarmHalf(args: Record<string, unknown>, now?: Date): Record<string, unknown> {
  const { hour, minute, ampm, in_minutes, ...rest } = args;
  const half = typeof ampm === 'string' ? ampm.trim().toLowerCase().replace(/\./g, '') : '';
  const span = num(in_minutes);
  if (span !== null && span > 0 && now) {
    const at = new Date(now.getTime() + span * 60_000);
    return { ...rest, time: `${two(at.getHours())}:${two(at.getMinutes())}` };
  }
  const h = num(hour);
  if (h !== null) {
    const m = num(minute) ?? 0;
    if (h < 0 || h > 24 || m < 0 || m > 59) return rest;
    let h24 = h === 24 ? 0 : h;
    if (half === 'pm' && h24 < 12) h24 += 12;
    else if (half === 'am' && h24 === 12) h24 = 0;
    else if (half === 'am' && h24 > 12) h24 -= 12;
    return { ...rest, time: `${two(h24)}:${two(m)}` };
  }
  if (typeof rest.time !== 'string') return rest;
  const t = clockWithHalf(rest.time, half || null);
  return t ? { ...rest, time: t } : rest;
}

/**
 * A filled alarm whose hour and minute are at odds with the request's own digits
 * ([clockAtOdds]); a span from now is not checked. The argument pass asks once more with
 * [CLOCK_AT_ODDS]; still at odds, the time is left out and the person is asked (tool-fit-logic.ts),
 * never guessed between two readings.
 */
export function alarmAtOdds(args: Record<string, unknown>, question: string): boolean {
  const h = num(args.hour);
  if (h === null || num(args.in_minutes) !== null) return false;
  return clockAtOdds(h, num(args.minute) ?? 0, question);
}

/** [args] with the time parts left out and the set kept, so the alarm asks for its time. */
export function withoutClock(args: Record<string, unknown>): Record<string, unknown> {
  const { hour: _h, minute: _m, ampm: _a, time: _t, ...rest } = args;
  return { ...rest, do: rest.do ?? 'set' };
}

/**
 * A `time` the model wrote although the tool asks for the hour and minute apart ("6:30", "7"):
 * those parts, so nothing it said is lost; with its am or pm when no parts came beside it. One of the tool's own operations written there
 * ("next") is that operation. No words read.
 */
export function alarmTimeParts(
  args: Record<string, unknown>,
  ops: string[],
): Record<string, unknown> {
  const t = typeof args.time === 'string' ? args.time.trim() : '';
  if (!t) return args;
  const m = /^(\d{1,2})(?:\s*[:.h]\s*(\d{2}))?$/i.exec(t);
  const { time: _t, ...rest } = args;
  // Beside the parts, a whole time is the later reading (a retry's, put together already, merged
  // over the first reply's parts): it wins, its half included.
  if (m) {
    const { hour: _h, minute: _m, ampm, ...others } = rest;
    return {
      ...others,
      hour: +m[1],
      minute: m[2] ? +m[2] : 0,
      ...(args.hour == null && ampm != null ? { ampm } : {}),
    };
  }
  if (args.hour != null) return rest;
  if (ops.includes(t.toLowerCase()) && rest.do == null) return { ...rest, do: t.toLowerCase() };
  return args;
}

/**
 * A time said with words around it ("half negen", "twenty to eight", "wpol do 8") cannot be
 * checked against the request's digits ([clockAtOdds]), and the argument pass gets many of them
 * wrong: the hour to come for the hour gone, the minutes dropped (docs/BENCH.md, Spoken times: 13
 * of 55 wrong on the card). A second pass that wrote the same time again made the same mistakes,
 * so both agreed on 09:30 for a Dutch 08:30 (Pixel 5, 22 Dec). So the model does not work the
 * time out here: it takes the words apart ([CLOCK_PARTS_SYSTEM]: the language, the hour named,
 * what stands beside it), which it does well with and without accents, and code does the sum.
 *
 * Asked for an alarm set whose time is not all in digits. A span from now and the other
 * operations are not read again.
 */
export function wantsClockParts(args: Record<string, unknown>, question: string): boolean {
  if (num(args.hour) === null || num(args.in_minutes) !== null) return false;
  if (args.do != null && args.do !== 'set') return false;
  return !clockInDigits(question);
}

/**
 * Whether [question] says its time in digits alone: with its minutes ("6:30"), or an hour that
 * stands alone or right after the word a language puts before a clock ("at 7", "um 7", as the
 * platform's own dates write it). Any other word before it may change it ("half 7", "wpol do 7"),
 * and so may one after it ("7時半", "6 y media") that is no day or part of the day.
 */
export function clockInDigits(question: string): boolean {
  const t = plainText(question);
  if (/(?<!\d)([01]?\d|2[0-4])\s?[:.h]\s?[0-5]\d(?!\d)/.test(t)) return true;
  const hours = [...t.matchAll(/(?<!\d)(\d{1,2})(?!\d)/g)].filter((m) => +m[1] <= 24);
  if (!hours.length) return false;
  const lead = clockLeadWords();
  return hours.every((m) => {
    const before = t.slice(0, m.index).trimEnd();
    const word = /[\p{L}\p{M}]+$/u.exec(before)?.[0];
    if (word ? !lead.has(word) : /[\p{L}\p{N}]$/u.test(before)) return false;
    let after = t.slice(m.index + m[1].length);
    // Day and part-of-the-day words, as the platform has them, change nothing about the hour.
    for (const k of marksIn(question))
      if (k.b > m.index)
        after = blank(after, k.a - m.index - m[1].length, k.b - m.index - m[1].length);
    return !/\p{L}/u.test(after);
  });
}

const blank = (t: string, a: number, b: number) =>
  t.slice(0, Math.max(0, a)) +
  ' '.repeat(Math.max(0, b - Math.max(0, a))) +
  t.slice(Math.max(0, b));

/**
 * Languages that count a half towards the hour named: half nine is 8:30 there, 9:30 elsewhere.
 * The platform's locale data does not say, so they are listed: the code the parts are asked for,
 * and the name the check gives ([CLOCK_CHECK_SYSTEM]).
 */
const HALF_BEFORE = new Set(
  (
    'de nl af lb nds pl cs sk sl hr sr bs ru uk be hu sv da no nb nn is fi et lv lt ' +
    'german dutch afrikaans luxembourgish polish czech slovak slovenian croatian serbian bosnian ' +
    'russian ukrainian belarusian hungarian swedish danish norwegian icelandic finnish estonian ' +
    'latvian lithuanian'
  ).split(' '),
);

/**
 * How the parts are asked for. The worked requests are made up, in several languages, typed with
 * and without accents; they show the forms, not the sum.
 */
export const CLOCK_PARTS_SYSTEM =
  'You take apart the clock time in an alarm request. You do not work the time out.\n' +
  'Reply with three things: the language of the request; the hour it names, in digits; and what it says beside that hour: half, a number of minutes before or after it, or 0.\n\n' +
  [
    ['Weck mich um halb vier', 'de; 4; half'],
    ['Wek me om half vier', 'nl; 4; half'],
    ['Obudź mnie o wpół do czwartej', 'pl; 4; half'],
    ['Wake me at half four', 'en; 4; half'],
    ['Budzik na wpol do 3', 'pl; 3; half'],
    ['Wecker um zwei Uhr dreißig', 'de; 2; 30 after'],
    ['Wek me om half 11', 'nl; 11; half'],
    ['Wek me om twee uur', 'nl; 2; 0'],
    ['Wecker auf zehn nach halb elf', 'de; 11; half, 10 after'],
    ['Zet de wekker op vijf voor half drie', 'nl; 3; half, 5 before'],
    ['Zet de wekker op kwart over drie', 'nl; 3; 15 after'],
    ['Budzik za dziesięć druga', 'pl; 2; 10 before'],
    ['Obudz mnie za kwadrans jedenasta', 'pl; 11; 15 before'],
    ['Ustaw budzik za dwadzieścia czwarta', 'pl; 4; 20 before'],
    ['Alarm for five to three', 'en; 3; 5 before'],
    ['Alarm for five and twenty to ten', 'en; 10; 25 before'],
    ['Réveille-moi à trois heures moins cinq', 'fr; 3; 5 before'],
    ['Alarma a las diez y veinte', 'es; 10; 20 after'],
    ['Sveglia alle quattro e mezza', 'it; 4; half'],
    ['Üçü çeyrek geçe uyandır', 'tr; 3; 15 after'],
    ['Alarmı üç buçuğa kur', 'tr; 3; half'],
    ['四時十分前に起こして', 'ja; 4; 10 before'],
    ['Wake me at ten past two', 'en; 2; 10 after'],
    ['Despiértame a las once', 'es; 11; 0'],
  ]
    .map(([q, parts]) => `${clockPartsPrompt(q)} ${parts}`)
    .join('\n\n');

export const CLOCK_PARTS_TOKENS = 16;

export function clockPartsPrompt(question: string): string {
  return `Request: ${JSON.stringify(question)}\nParts:`;
}

/** The time the parts make, in minutes of the day as the hour is named (1 to 12, or 0 to 24). */
export type ClockParts = {
  hour: number;
  half: boolean;
  /** The half counts towards the hour named, by the language given. */
  before: boolean;
  /** Minutes beside the hour, or beside the half. */
  beside: number;
  at: number;
};

/** The parts pass's reply ("nl; 9; half") with the sum done; null when it is no such reply. */
export function parseClockParts(reply: string): ClockParts | null {
  const m = /^\W*(?:parts:\s*)?(\p{L}+)\W+(\d{1,2})\b[^\p{L}\d]*(.*)$/u.exec(
    reply.normalize('NFKC').trim().split('\n')[0].toLowerCase(),
  );
  if (!m || +m[2] > 24) return null;
  const hour = +m[2];
  const rest = m[3].trim();
  const half = /\bhalf\b/.test(rest);
  const before = HALF_BEFORE.has(m[1]);
  const from = hour * 60 + (half ? (before ? -30 : 30) : 0);
  let beside = 0;
  let read = half || /^0?\W*$/.test(rest);
  for (const x of rest.matchAll(/(\d{1,2}) (before|after)/g)) {
    if (+x[1] > 59) return null;
    beside += x[2] === 'after' ? +x[1] : -x[1];
    read = true;
  }
  return read ? { hour, half, before, beside, at: (from + beside + DAY_MIN) % DAY_MIN } : null;
}
const DAY_MIN = 24 * 60;
const FACE = 12 * 60;

/**
 * The time to put on the card, from the argument pass's [time] ("HH:MM") and the parts, or null:
 * the two do not fit together, so the person is asked and nothing is guessed. They fit when
 * - they are the same time on the clock face;
 * - both have the same half beside the same hour and only its side differs: the language settles
 *   that, so the parts' sum stands (with minutes beside the half, the half must be the same);
 * - the argument pass has that hour (or the one before it) and dropped the minutes the parts have,
 *   or wrote a half in their place.
 * Which half of the day is the argument pass's, as before.
 */
export function clockFromParts(time: string, parts: ClockParts | null): string | null {
  const t = /^(\d{2}):(\d{2})$/.exec(time);
  if (!t || !parts) return null;
  const [h, m] = [+t[1], +t[2]];
  const written = h * 60 + m;
  if ((written - parts.at) % FACE === 0) return time;
  const near = h % 12 === parts.hour % 12 || (h + 1) % 12 === parts.hour % 12;
  // Minutes beside a half ("five to half ten"): the half itself must be the one written.
  const halfToo = m === 30 && parts.half;
  const same = (written - (parts.at - parts.beside)) % FACE === 0;
  // A half written for minutes beside that very hour ("quarter to six" as 6:30): the check's
  // reading that it is minutes must agree with the parts (settledClock).
  const minutes = m === 30 && !parts.half && parts.at % 30 !== 0 && h % 12 === parts.hour % 12;
  if (!near || !(m === 0 || minutes || (halfToo && (!parts.beside || same)))) return null;
  // The same half of the day as the hour written, or the hour as the parts name it past 12.
  const at = parts.hour > 12 ? parts.at : (parts.at % FACE) + (h >= 12 ? FACE : 0);
  return `${two(Math.floor(at / 60))}:${two(at % 60)}`;
}

/** An alarm's [time] settled against its parts ([wantsClockParts]); null: ask for the time. */
export async function settledClock(
  args: Record<string, unknown>,
  time: unknown,
  question: string,
  ask: (prompt: string, system: string, maxTokens: number) => Promise<string>,
): Promise<string | null> {
  if (typeof time !== 'string') return null;
  if (!wantsClockParts(args, question)) return time;
  const get = (system: string, prompt: string, max: number) =>
    ask(prompt, system, max).catch(() => '');
  const parts = parseClockParts(
    await get(CLOCK_PARTS_SYSTEM, clockPartsPrompt(question), CLOCK_PARTS_TOKENS),
  );
  let at = clockFromParts(time, parts);
  if (!at || !parts || !(saysHalf(question, at) || parts.hour > 12)) return null;
  // Two readings that agree can share a mistake ("las seis y cuarto" was a half in both, and rang
  // at 06:30): a change, a half, or a time with no digits said needs a third reading that names
  // the language and the kind of time, or the person is asked.
  const bareHalf = parts.half && !parts.beside;
  if (at !== time || bareHalf || !numbersSaid(question).length) {
    const kind = parseClockKind(
      await get(CLOCK_CHECK_SYSTEM, clockCheckPrompt(question), CLOCK_CHECK_TOKENS),
    );
    if (!kind || kind.whole !== (parts.at % 60 === 0)) return null;
    if (bareHalf && kind.kind !== 'half') return null;
    if (parts.at % 30 !== 0 && !parts.half && kind.kind === 'half') return null;
    // Minutes beside the half that only the parts have ("half, 9 before" for "halb zehn", 28 Dec).
    if (at !== time && parts.half && parts.beside && kind.kind === 'half') return null;
    // A half on the other side by that reading's language: right only as first written.
    if (parts.half && kind.before !== parts.before) {
      const other = parts.at + (kind.before ? -60 : 60);
      at = (toMin(time) - other) % FACE === 0 ? time : null;
    }
  }
  return at;
}

const toMin = (t: string) => +t.slice(0, 2) * 60 + +t.slice(3);

/** The check's prompt ([settledClock]): made-up requests, whichever kinds and languages. */
export const CLOCK_CHECK_SYSTEM =
  'Name the language of an alarm request, then what clock time it says: a whole hour, a half (half an hour beside an hour), or minutes (a quarter, or any number of minutes, beside an hour).\n\n' +
  [
    ['Weck mich um halb vier', 'German; half'],
    ['Wek me om drie uur', 'Dutch; whole hour'],
    ['Budzik na wpol do 3', 'Polish; half'],
    ['Obudź mnie o drugiej', 'Polish; whole hour'],
    ['Alarm for five to three', 'English; minutes'],
    ['Sveglia alle quattro e mezza', 'Italian; half'],
    ['Alarmı üçe kur', 'Turkish; whole hour'],
    ['Wake me at half four', 'English; half'],
    ['Despiértame a las once', 'Spanish; whole hour'],
    ['Wecker auf drei', 'German; whole hour'],
    ['四時十分前に起こして', 'Japanese; minutes'],
    ['Budzik za dziesięć druga', 'Polish; minutes'],
    ['Zet de wekker op kwart over drie', 'Dutch; minutes'],
    ['Üç buçukta uyandır', 'Turkish; half'],
  ]
    .map(([q, kind]) => `${clockCheckPrompt(q)} ${kind}`)
    .join('\n\n');

export const CLOCK_CHECK_TOKENS = 10;

export function clockCheckPrompt(question: string): string {
  return `Request: ${JSON.stringify(question)}\nAnswer:`;
}

/** The check's reply: whether the hour is whole, and the side a half counts to in its language. */
export function parseClockKind(
  reply: string,
): { kind: string; whole: boolean; before: boolean } | null {
  const m = /^\W*(?:answer:\s*)?(\p{L}+)\s*;\s*(\p{L}+)/u.exec(reply.trim().toLowerCase());
  return m ? { kind: m[2], whole: m[2] === 'whole', before: HALF_BEFORE.has(m[1]) } : null;
}

/**
 * Whether an afternoon or evening hour in [at] stands on something said: digits in the request
 * (left as the argument pass read them), noon, or words for a part of the day as the platform's
 * locale data has them. "Alarmi sekiz bucuga kur" came back as 20:30 with no evening said.
 */
function saysHalf(question: string, at: string): boolean {
  if (+at.slice(0, 2) < 13 || numbersSaid(question).length) return true;
  return marksIn(question).some(
    (m) =>
      m.kind === 'period' ||
      (m.kind === 'clock' && !!m.clock.half) ||
      (m.kind === 'relative' && !!m.hours),
  );
}
