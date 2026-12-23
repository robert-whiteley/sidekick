/**
 * The new time of an event's move, read when the time reader cannot read it as written: a bare
 * hour ("4"), or the words of another language ("um 16 Uhr", "a las 4", "4時"). The move then asked
 * for a day and time that had been given (emulator, 23 Dec). Read by the platform's own words for
 * days and hours (moment-words.ts), with no word lists here.
 *
 * And whether the new time names a day at all: "move the dentist to 4" keeps the dentist's own
 * day, which was moved to today or tomorrow with it (actions.ts moveEventTo).
 * Pure but for the model call it is given; tested in __tests__/move-time-test.ts.
 */
import { parseWhen } from '@/memory/followup-logic';
import { hourIn, hourOrLength, marksIn, plainText } from '@/memory/moment-words';
import { clockAtOdds } from './clock-half-logic';
import {
  HOUR_OR_LENGTH_SYSTEM,
  HOUR_OR_LENGTH_TOKENS,
  hourOrLengthPrompt,
  parseHourOrLength,
  readWhenWords,
  type WhenAsk,
  whenWords,
} from './when-neutral-logic';

const two = (n: number) => String(n).padStart(2, '0');

/** An hour standing alone, with at most a short word before it ("to 4", "a las 4", "alle 13"). */
const BARE_HOUR = /^(?:\p{L}{1,4}\s+){0,2}(\d{1,2})\W*$/u;

/** "at 4:00pm": a clock with no day, as the time reader reads it; 1 to 6 are the afternoon. */
function clockWords(c: { h: number; m: number }, half: 'am' | 'pm' | null): string {
  const said = half ?? ((c.h >= 1 && c.h <= 6) || c.h === 12 ? 'pm' : 'am');
  const h = hourIn({ ...c, half: null }, said);
  return `at ${h % 12 || 12}:${two(c.m)}${h < 12 ? 'am' : 'pm'}`;
}

/** [to] as words the time reader reads: itself when it does, null when it holds no time. */
export async function moveTime(
  to: string,
  question: string,
  now: Date,
  ask: WhenAsk,
): Promise<string | null> {
  const text = to.trim();
  if (!text) return null;
  if (parseWhen(text, now)) return text;
  const bare = BARE_HOUR.exec(plainText(text).trim());
  let clock = bare && +bare[1] <= 24 ? { h: +bare[1] % 24, m: 0 } : null;
  let half: 'am' | 'pm' | null = null;
  if (!clock) {
    const read = readWhenWords(text, now);
    if (!read) return null;
    if (read.kind === 'span') {
      // "16h", "13 uur": the hour of the clock, or that many hours; the model says which.
      const h = hourOrLength(text);
      if (h === null || h * 60 !== read.minutes) return null;
      const said = await ask(hourOrLengthPrompt(question, h), HOUR_OR_LENGTH_SYSTEM, HOUR_OR_LENGTH_TOKENS).catch(() => ''); // prettier-ignore
      if (!parseHourOrLength(said)) return null;
      clock = { h: h % 24, m: 0 };
    } else if (read.day !== null || !read.clock) {
      // With a day: the day and the time, as the reader of every other `when` writes them.
      if (read.clock && clockAtOdds(read.clock.h, read.clock.m, question)) return null;
      return whenWords(read, now, read.half) || null;
    } else {
      clock = read.clock;
      half = read.half;
    }
  }
  // An hour the request never says is no reading of it.
  return clockAtOdds(clock.h, clock.m, question) ? null : clockWords(clock, half);
}

/**
 * Whether [to] is only a time of day, naming no day: what is left of it without its digits and
 * clock marks holds no day's name and nothing else the time reader would take a day from.
 */
export function onlyTimeOfDay(to: string, now: Date): boolean {
  const read = parseWhen(to, now);
  if (!read || read.allDay) return false;
  const marks = marksIn(to);
  if (marks.some((m) => m.kind !== 'clock')) return false;
  let rest = plainText(to);
  for (const m of [...marks].sort((x, y) => y.a - x.a)) rest = `${rest.slice(0, m.a)} ${rest.slice(m.b)}`; // prettier-ignore
  return !(rest.replace(/[\d:.]+/g, ' ').match(/\p{L}+/gu) ?? []).some((w) => w.length > 2);
}
