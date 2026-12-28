/**
 * The day an event is moved to, or a waiting draft is changed to, held against the day the request
 * names, as said-day.ts does for a new one. The argument step writes a draft's day as a weekday or
 * a date: "Sunday 14 February" came back as "sunday", and the card moved the event to the next
 * Sunday, six weeks early (emulator, 28 Dec 2026, row da-w4).
 *
 * A date said with its month is taken as it stands. A day the argument step and the locale data
 * both read is taken with no more passes. Otherwise the model says in plain words which day the
 * thing moves to, and that has to agree with one of the two; what does not is asked about, never
 * guessed. A request may name the day the event is on now as well: the pass tells them apart.
 *
 * Tested in __tests__/move-day-test.ts, scored by the movedate bench.
 */
import { parseWhen } from '@/memory/followup-logic';
import { dayOfMark, marksIn, plainText, type Mark } from '@/memory/moment-words';
import { statedDate } from '@/memory/stated-date';

import { onlyTimeOfDay } from './move-time-logic';
import { draftDay } from './readback-logic';
import { impossibleDate, parseSaidDay, WHICH_DAY } from './said-day';
import { clockWords, dayNamed, dayWords } from './spoken-when';

type Args = Record<string, unknown>;
type Ask = (prompt: string, system: string, maxTokens: number) => Promise<string>;

/** A request longer than this is a text with a request in it: its day is the argument step's. */
const MAX_CHARS = 600;

export const moveDayPrompt = (question: string) =>
  `Request: ${JSON.stringify(question.slice(0, MAX_CHARS))}\nNew day:`;

export const MOVE_DAY_SYSTEM =
  'A request changes something that is already planned. You say in English which day it is moved to, and nothing else: today, tomorrow, the day after tomorrow, a weekday with next or in two weeks if it says so, a date with its month, or in how many days. The day it is on now is not the new day. A clock time or a part of the day is no day. If it names no new day, write none. If it only says later or earlier, write unclear.\n\n' +
  [
    ['Verschieb den Arzt auf morgen um 8', 'tomorrow'],
    ['Move the dentist to 4', 'none'],
    ['Move my Thursday call to 4', 'none'],
    ['Move my Thursday call to Monday', 'Monday'],
    ['Zet de tandarts van dinsdag op 12 mei', '12 May'],
    ['Mets-le au jeudi 8 octobre', '8 October'],
    ['Mejor pasado mañana', 'the day after tomorrow'],
    ['Pasa la clase del lunes a las 9', 'none'],
    ['Sposta la visita di una settimana', 'unclear'],
    ['Push the haircut back a bit', 'unclear'],
    ['Passa o jantar para segunda às 20h', 'Monday'],
    ['Przenieś wizytę ze środy na pojutrze', 'the day after tomorrow'],
    ['会議を来週の火曜日に変えて', 'next Tuesday'],
    ['木曜の会議を10時にして', 'none'],
    ['Make it half past four', 'none'],
    ['Call it Budget and put it on the 3rd of June', '3 June'],
  ]
    .map(([q, x]) => `${moveDayPrompt(q)} ${x}`)
    .join('\n\n');

export const MOVE_DAY_TOKENS = 12;

const dayStart = (at: number) => new Date(at).setHours(0, 0, 0, 0);
const two = (n: number) => String(n).padStart(2, '0');
const isoDay = (at: number) => {
  const d = new Date(at);
  return `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}`;
};

/**
 * The weekday that goes with the date at [d]: the last one before it with one short word between at
 * most ("Saturday the 23rd"), or one right after it ("2月14日日曜日"). [bare]: with no word between.
 */
function weekdayOf(
  question: string,
  d: { a: number; b: number; weekday: number | null },
  marks: Mark[],
): { weekday: number; bare: boolean } | null {
  const t = plainText(question);
  const days = marks.flatMap((m) => (m.kind === 'weekday' ? [m] : []));
  // A short name ("Sat 20 Feb") is read by the date's own reader only.
  if (!days.length) return d.weekday === null ? null : { weekday: d.weekday, bare: true };
  const before = days.filter((m) => m.b <= d.a).at(-1);
  const gap = before ? t.slice(before.b, d.a) : '';
  if (before && /^[\s,.(]*(?:\p{L}{1,3}[\s.]*)?$/u.test(gap))
    return { weekday: before.weekday, bare: !/\p{L}/u.test(gap) };
  const after = days.find((m) => m.a >= d.b && /^[\s,.(（]*$/.test(t.slice(d.b, m.a)));
  return after ? { weekday: after.weekday, bare: true } : null;
}

/**
 * [args] of a move (move_event: `to`) or a change to a draft (draft: `day`) with its day settled,
 * or marked `unsure` with the question to ask (clarify-logic.ts askBeforeCall, actions.ts).
 */
export async function settledMoveDay(
  tool: string,
  question: string,
  args: Args,
  now: Date,
  ask: Ask,
): Promise<Args> {
  const draft = tool === 'draft';
  if ((!draft && tool !== 'move_event') || args.unsure || question.length > MAX_CHARS) return args;
  if (draft && args.do === 'cancel') return args;
  const str = (k: string) => (typeof args[k] === 'string' ? (args[k] as string).trim() : '');
  const value = str(draft ? 'day' : 'to');
  // No day written: it may have been lost beside a new time, never beside new words or a new name.
  if (!value && !(draft && str('time') && !['text', 'subject', 'title', 'place'].some(str)))
    return args;
  const own = draft || !value ? null : parseWhen(value, now);
  if (!draft && (!own || /^in\b(?! the\b)/i.test(value))) return args;
  const clock = own && !own.allDay ? clockWords(new Date(own.at).getHours() * 60 + new Date(own.at).getMinutes()) : ''; // prettier-ignore
  const which = (unsure: string): Args => ({ ...args, ...(draft ? { day: '' } : { to: clock }), unsure }); // prettier-ignore

  const marks = marksIn(question).flatMap((m) =>
    m.kind === 'weekday' || m.kind === 'date' || m.kind === 'relative' ? [m] : [],
  );
  const stated = statedDate(question, now);
  const date = stated?.day ? dayStart(stated.day.getTime()) : undefined;
  const beside = stated ? weekdayOf(question, stated, marks) : null;
  const falls = date === undefined ? null : new Date(date).getDay();
  const impossible = impossibleDate(question, now);
  // "From Friday to 20 February" names two days: only a weekday right beside its date is held to it.
  const twoDays = date !== undefined && stated!.weekday !== null && stated!.weekday !== falls && !(beside?.bare && beside.weekday !== falls); // prettier-ignore
  if (impossible && (!twoDays || impossible.startsWith('There is no'))) return which(impossible);
  // The weekday alone, of a weekday said with its date: the date.
  const dated = (at: number) =>
    date !== undefined && beside?.weekday === falls && falls === new Date(at).getDay()
      ? date
      : dayStart(at);
  const read = draft ? (value ? draftDay(value, now) : null) : onlyTimeOfDay(value, now) ? null : own!.at; // prettier-ignore
  const written = read === null ? undefined : dated(read);
  const named = [...(date === undefined ? [] : [date]), ...marks.map((m) => dated(dayOfMark(m, now)))]; // prettier-ignore
  if (written === undefined && !named.length) return args;
  const local = date ?? dayNamed(question, written, now);
  const several = new Set(named).size > 1;

  let day = written;
  if (
    written === undefined ||
    several ||
    typeof local !== 'number' ||
    dayStart(local) !== written
  ) {
    const reply = await ask(moveDayPrompt(question), MOVE_DAY_SYSTEM, MOVE_DAY_TOKENS).catch(() => ''); // prettier-ignore
    const said = parseSaidDay(reply, now, local === null);
    if (said === undefined) return which(WHICH_DAY);
    if (said === null) {
      // No new day, only a new time: the event keeps its own.
      if (written === undefined) return args;
      if (draft ? !str('time') : !clock) return which(WHICH_DAY);
      return { ...args, ...(draft ? { day: '' } : { to: clock }) };
    }
    day = dated(said);
    if (local !== null && day !== written && !named.includes(day)) return which(WHICH_DAY);
  }
  if (day === undefined || (read !== null && dayStart(read) === day)) return args;
  return { ...args, ...(draft ? { day: isoDay(day) } : { to: `${dayWords(day)} ${clock}`.trim() }) }; // prettier-ignore
}
