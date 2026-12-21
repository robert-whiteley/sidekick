/**
 * An alarm's clock time from the argument pass: the hour as said and, apart, whether it is am or
 * pm. Asked for "HH:MM, 24-hour", the model did the am/pm itself and an early alarm said with no
 * am/pm came back in the evening (phone comparison, 21 Dec, T01: 17:30 for an early-morning
 * wake-up). Now it writes the time as said and `ampm` only when the request says or means a half
 * of the day (am or pm, or words for morning, evening, night in any language: the model reads
 * them, no word lists here), and code turns the two into the 24-hour time:
 * - pm with an hour under 12: 12 hours on (6 and pm: 18:00);
 * - am with 12: 00 (midnight hour), am with an hour past 12 (the model added 12 anyway): 12 off;
 * - no half said: the time as said, read as a clock reads it (5:30 is 05:30; 17:30 stays). An
 *   alarm said with no half of the day is not moved to the evening because of the clock now.
 * Pure; tested in __tests__/clock-half-test.ts.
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

/**
 * An alarm's arguments with `time` as the 24-hour clock and `ampm` taken into it (and dropped):
 * the card, the handler and the benches all read the same time. A time that is no clock time
 * stays as written, for the tool's own checks (tool-fit-logic.ts) to ask about.
 */
export function withAlarmHalf(args: Record<string, unknown>): Record<string, unknown> {
  if (!('ampm' in args)) {
    if (typeof args.time !== 'string') return args;
    const t = clockWithHalf(args.time);
    return t && t !== args.time ? { ...args, time: t } : args;
  }
  const { ampm, ...rest } = args;
  if (typeof rest.time !== 'string') return rest;
  const t = clockWithHalf(rest.time, typeof ampm === 'string' ? ampm : null);
  return t ? { ...rest, time: t } : rest;
}
