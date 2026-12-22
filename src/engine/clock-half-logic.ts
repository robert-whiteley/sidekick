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
 * against the digits the request says ([clockAtOdds]), and a time said in words read a second
 * time ([secondReadingAgrees]).
 * Pure but for the second reading's model call it is given; tested in __tests__/clock-half-test.ts.
 */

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
 * A time said in words only (no digits, any language: "twenty to eight", "half acht") cannot be
 * checked against the request's numbers ([clockAtOdds]), and the argument pass dropped the minutes
 * of some ("twenty to eight" as 8:00; fill bench, 22 Dec). Such an alarm set is read a second time,
 * by a short pass that writes only the time in digits; when the two readings differ, the person is
 * asked, never one of them guessed. A span from now and the other operations are not read again.
 */
export function wantsSecondReading(args: Record<string, unknown>, question: string): boolean {
  if (num(args.hour) === null || num(args.in_minutes) !== null) return false;
  if (args.do != null && args.do !== 'set') return false;
  return !numbersSaid(question).length;
}

export const CLOCK_READ_SYSTEM =
  'You read the clock time an alarm request asks for. Reply with the time in digits only.';

export const CLOCK_READ_TOKENS = 8;

/**
 * The second reading's prompt ([wantsSecondReading]): the request alone, no clock beside it, read
 * as its own language reads a time (asked with worked examples in English, a time said as half
 * the next hour in Dutch or Polish came back as that next hour; fill bench probe, 22 Dec).
 */
export const clockReadPrompt = (question: string) =>
  `Request: ${JSON.stringify(question)}
The clock time it asks for, as a speaker of the request's language reads it, as H:MM:`;

/** "7:40", "07.40", "19h40", "0740" in the second reading's reply: the hour and minute, or null. */
export function parseClockRead(reply: string): { h: number; m: number; whole: boolean } | null {
  const t = reply.normalize('NFKC');
  // "0630": a reply of only the four digits of a clock, no colon.
  const r = /(\d{1,2})\s*[:.h]\s*(\d{2})/i.exec(t) ?? /^\s*(\d{1,2})(\d{2})\s*$/.exec(t);
  if (!r || +r[1] > 24 || +r[2] > 59) return null;
  // "06:30" or "18:30" says its half of the day; "6:30" may not.
  return { h: +r[1], m: +r[2], whole: r[1].length === 2 };
}

/**
 * Whether the second reading agrees with the filled [time] ("HH:MM"): the same minute and the same
 * hour, on the 24-hour clock when the reading writes two digits for it ("06:30" against an 18:30
 * the first reading gave from a pm the request never said: "halb sieben" with "morgen"), on the
 * clock face when it writes one ("6:30").
 * A reply that gives no time agrees (nothing to weigh against the first).
 */
export function readingsAgree(time: string, reply: string): boolean {
  const read = parseClockRead(reply);
  const t = /^(\d{2}):(\d{2})$/.exec(time);
  if (!read || !t) return true;
  if (read.m !== +t[2]) return false;
  return read.whole ? read.h % 24 === +t[1] : read.h % 12 === +t[1] % 12;
}

/** The second reading of an alarm set said in words ([wantsSecondReading]); true when they agree. */
export async function secondReadingAgrees(
  args: Record<string, unknown>,
  time: unknown,
  question: string,
  ask: (prompt: string, system: string, maxTokens: number) => Promise<string>,
): Promise<boolean> {
  if (typeof time !== 'string' || !wantsSecondReading(args, question)) return true;
  const reply = await ask(clockReadPrompt(question), CLOCK_READ_SYSTEM, CLOCK_READ_TOKENS).catch(
    () => '',
  );
  return readingsAgree(time, reply);
}
