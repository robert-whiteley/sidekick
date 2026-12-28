/**
 * The day a reminder or an event is for, read twice. The argument step writes a start with the date
 * worked out ("23 December 2026 at 2:00pm" for "morgen um 14 Uhr"): when that date was wrong and
 * nothing else read the day, the card said today (emulator, 23 Dec 2026: German and Japanese
 * reminders, German and Dutch events). Here the day written, the day the locale data reads in the
 * request (moment-words.ts) and, where these two do not settle it, the day the model says in plain
 * words have to agree: two that do are taken, two that do not are asked about. A day named and
 * read by nobody is never today.
 *
 * Code does the sum; the model only says which day the words name. Tested in
 * __tests__/said-day-test.ts, scored by the saiddays bench.
 */
import { parseDays } from '@/integrations/alarm-logic';
import { namesSeveralDays, parseWhen, splitWhen } from '@/memory/followup-logic';
import { marksIn, momentsIn, plainText, spanIn } from '@/memory/moment-words';
import { parseRepeat } from '@/memory/repeat-logic';
import { statedDate } from '@/memory/stated-date';

import { parseRepeats, REPEAT_SYSTEM, REPEAT_TOKENS, repeatPrompt } from './clarify-logic';
import {
  clockWords,
  dayIn,
  dayNamed,
  dayWords,
  parseSpokenTime,
  readWhen,
  SPOKEN_TIME_SYSTEM,
  SPOKEN_TIME_TOKENS,
  spokenTimePrompt,
} from './spoken-when';

type Args = Record<string, unknown>;
type Ask = (prompt: string, system: string, maxTokens: number) => Promise<string>;

/** A request longer than this is a text with a request in it: its day is the argument step's. */
const MAX_CHARS = 600;

export const saidDayPrompt = (question: string) =>
  `Request: ${JSON.stringify(question.slice(0, MAX_CHARS))}\nDay:`;

export const SAID_DAY_SYSTEM =
  'You say in English which day a request is to be done or set for, and nothing else: today, tomorrow, the day after tomorrow, a weekday with next or in two weeks if it says so, a date with its month, or in how many days. A clock time or a part of the day is no day. A day that is only told in the thing itself is not the day. If it names no day, write none.\n\n' +
  [
    ['Erinnere mich morgen um 8 an den Arzt', 'tomorrow'],
    ['Erinnere mich morgens an die Tabletten', 'none'],
    ['Trag für übermorgen Zahnarzt ein', 'the day after tomorrow'],
    ['Remind me at 6 to call Tom', 'none'],
    ['Remind me tonight to call Tom', 'today'],
    ['Remind me tomorrow that the rent is due on Friday', 'tomorrow'],
    ['Zet dinsdag om 9 uur de tandarts in mijn agenda', 'Tuesday'],
    ['Rappelle-moi jeudi en huit de payer', 'next Thursday'],
    ['Ajoute la réunion du 14 mars à 10 h', '14 March'],
    ['Recuérdame pasado mañana llamar a Luis', 'the day after tomorrow'],
    ['Recuérdame mañana por la mañana llamar a Luis', 'tomorrow'],
    ['Ricordami tra tre giorni di pagare', 'in 3 days'],
    ['Coloca o jantar na segunda às 20h', 'Monday'],
    ['Przypomnij mi pojutrze o lekarzu', 'the day after tomorrow'],
    ['Dodaj spotkanie w środę o 12', 'Wednesday'],
    ['来週の火曜日に会議を入れて', 'next Tuesday'],
    ['12時に荷物が届くと教えて', 'none'],
    ['明後日の朝に電話するよう教えて', 'the day after tomorrow'],
    ['Yarın saat 9 için toplantı ekle', 'tomorrow'],
    ['Påminn mig på torsdag om tvätten', 'Thursday'],
  ]
    .map(([q, x]) => `${saidDayPrompt(q)} ${x}`)
    .join('\n\n');

export const SAID_DAY_TOKENS = 12;

const dayStart = (at: number) => new Date(at).setHours(0, 0, 0, 0);

/**
 * The pass's reply: the day's start, null for no day, undefined for words that name none it reads.
 * [weeks]: the request says a week beside its weekday, so "next Friday" is next week's, and a bare
 * Friday has left the week out.
 */
export function parseSaidDay(reply: string, now: Date, weeks = false): number | null | undefined {
  const words = reply.trim().split('\n')[0].replace(/^Day:/i, '').replace(/["'.]/g, '').trim();
  if (/^none\b/i.test(words)) return null;
  if (!words || words.length > 40) return undefined;
  if (weeks && !/\b(?:next|weeks?)\b/i.test(words)) return undefined;
  const read = parseWhen(
    weeks ? words.replace(/^(?:on )?next (\w+day)$/i, '$1 next week') : words,
    now,
  );
  return read ? dayStart(read.at) : undefined;
}

/**
 * Whether the request has a number that nothing on the call accounts for: a start with no clock
 * time beside it may have lost one ("morgen om 14 uur", filled with no time at all).
 */
function numberLeft(args: Args, question: string): boolean {
  const q = plainText(question);
  const span = spanIn(question);
  const kept = plainText([args.what, args.title, args.place, args.invite].filter((x) => typeof x === 'string').join(' ')); // prettier-ignore
  const known = [...marksIn(question).filter((m) => m.kind === 'date'), ...(span ? [span] : [])];
  return [...q.matchAll(/\p{Nd}+/gu)].some(
    (n) =>
      !known.some((m) => n.index >= m.a && n.index < m.b) &&
      !new RegExp(`(?<!\\p{Nd})${n[0]}(?!\\p{Nd})`, 'u').test(kept),
  );
}

/**
 * Whether an hour in digits has more said beside it than the start written has ("8時半", put in at
 * eight): the time said again in English is another. A half is the same half from either side, as
 * languages count it from the hour before or after ("half 9").
 */
async function hourAtOdds(args: Args, at: number, question: string, ask: Ask): Promise<boolean> {
  const plain = plainText(question);
  if (!/\p{Nd}/u.test(plain) || /\d\s?[:.h]\s?\d\d(?!\d)/.test(plain)) return false;
  if (splitWhen(question).whenText || clockIsTold(args, question)) return false;
  const marks = marksIn(question).flatMap((m) => (m.kind === 'clock' ? [m.clock] : []));
  if (marks.length > 1 || (marks[0] && (marks[0].m !== 0 || marks[0].h > 12))) return false;
  const said = parseSpokenTime(await ask(spokenTimePrompt(question), SPOKEN_TIME_SYSTEM, SPOKEN_TIME_TOKENS).catch(() => '')); // prettier-ignore
  if (!said) return false;
  const d = new Date(at);
  const face = (d.getHours() % 12) * 60 + d.getMinutes();
  const off = Math.abs(face - (said.at % 720));
  return !(off === 0 || (said.half && d.getMinutes() === 30 && (off === 60 || off === 660)));
}

/**
 * Whether the request's clock time is in the title or the words to remind of ("the train leaves at
 * 14:25"): it is told, not the start. A title that copies the request from its first word holds
 * everything and tells nothing.
 */
function clockIsTold(args: Args, question: string): boolean {
  const kept = plainText(String(args.what ?? args.title ?? '')).trim();
  const first = plainText(question).trim().split(/\s/)[0];
  return !!kept && marksIn(kept).some((m) => m.kind === 'clock') && kept.split(/\s/)[0] !== first;
}

/**
 * The one clock time the locale data reads in the request, in minutes; [sure]: the hour or the words
 * beside it say which half of the day. Null: none, or several.
 */
function saidClock(question: string, now: Date): { min: number; sure: boolean } | null {
  const read = momentsIn(question, now).filter((m) => m.clock);
  const marks = marksIn(question).flatMap((m) => (m.kind === 'clock' ? [m] : []));
  // None read beside a date that does not exist: the clock time is there all the same.
  if (read.length > 1 || marks.length !== 1) return null;
  const clock = read[0]?.clock ?? marks[0].clock;
  const half = read[0]?.half ?? clock.half;
  if (!clock) return null;
  const h = half === 'pm' ? (clock.h % 12) + 12 : half === 'am' ? clock.h % 12 : clock.h;
  return { min: h * 60 + clock.m, sure: !!half || clock.h > 12 || clock.h === 0 };
}

export const everyDayPrompt = (question: string) =>
  `Request: ${JSON.stringify(question.slice(0, MAX_CHARS))}\nWeekday:`;

/**
 * Whether an event is for one weekday or for every such day, in pairs that differ in that alone
 * (clarify-logic.ts repeatPrompt, asked about a reminder's repeat, said no to "jeden Montag").
 */
export const EVERY_DAY_SYSTEM =
  'You say in English which weekday a request is for: on and the weekday, or every and the weekday when it has a word for each, all or every with that day, or the day in a form that means every week.\n\n' +
  [
    ['Trag Dienstag um 9 Uhr Putzen ein', 'on Tuesday'],
    ['Trag jeden Dienstag um 9 Uhr Putzen ein', 'every Tuesday'],
    ['Mets la chorale tous les mardis à 18 h', 'every Tuesday'],
    ['Mets la chorale mardi à 18 h', 'on Tuesday'],
    ['Pon yoga el jueves a las 9:00', 'on Thursday'],
    ['Pon yoga todos los jueves a las 9:00', 'every Thursday'],
    ['Metti yoga venerdì alle 9', 'on Friday'],
    ['Metti yoga ogni venerdì alle 9', 'every Friday'],
    ['Zet elke maandag om 9 uur yoga in de agenda', 'every Monday'],
    ['Zet maandag om 9 uur yoga in de agenda', 'on Monday'],
    ['Dodaj jogę w środę o 9', 'on Wednesday'],
    ['Dodaj jogę w każdą środę o 9', 'every Wednesday'],
    ['Trag dienstags um 9 Uhr Putzen ein', 'every Tuesday'],
    ['Mets la chorale le mardi à 18 h', 'every Tuesday'],
    ['Adiciona ioga na quinta às 9h', 'on Thursday'],
    ['Adiciona ioga todas as quintas às 9h', 'every Thursday'],
    ['Mete ioga com todos na segunda às 9h', 'on Monday'],
    ['毎週木曜日の10時に掃除を入れて', 'every Thursday'],
    ['木曜日の10時に掃除を入れて', 'on Thursday'],
    ['Her cuma saat 9 için yoga ekle', 'every Friday'],
    ['Cuma saat 9 için yoga ekle', 'on Friday'],
  ]
    .map(([q, x]) => `${everyDayPrompt(q)} ${x}`)
    .join('\n\n');

export const EVERY_DAY_TOKENS = 5;

/** The pass's reply: true for every week, false for one day, null for neither. */
export function parseEveryDay(reply: string): boolean | null {
  const m = /^\W*(on|every) \w+day\b/i.exec(reply.trim());
  return m ? m[1].toLowerCase() === 'every' : null;
}

/** How a question about a date that cannot be ends (asked-back.ts keeps it for the reply). */
export const WHICH_DAY = 'Which day do you mean?';

/**
 * The question for a date the request gives that no year has (30 February), that the coming one has
 * not (29 February), or that is another weekday than the one said with it; null: none of these.
 */
export function impossibleDate(question: string, now: Date): string | null {
  const s = statedDate(question, now);
  if (!s) return null;
  const plain = plainText(question);
  const said = (plain.length === question.length ? question : plain).slice(s.a, s.b).trim();
  // With no year said, a date that is not in the next twelve months is not in the coming year.
  const far = !!s.day && !/\d{4}/.test(said) && s.day.getTime() - now.getTime() > 367 * 86_400_000;
  if (!s.day || far) return `There is no ${said} ${far ? 'in the coming year' : ''}`.trim() + `. ${WHICH_DAY}`; // prettier-ignore
  if (s.weekday === null || s.weekday === s.day.getDay()) return null;
  const day = s.day.toLocaleDateString('en', { weekday: 'long' });
  return `${said} is a ${day}. ${WHICH_DAY}`;
}

/**
 * [args] of a reminder or an event with its day settled, or marked `unsure` to be asked about
 * (clarify-logic.ts askBeforeCall): 'when' for the day, 'time' with the day kept, or the question
 * itself for a date that cannot be.
 */
export async function settledDay(
  tool: string,
  question: string,
  args: Args,
  now: Date,
  ask: Ask,
): Promise<Args> {
  if ((tool !== 'reminder' && tool !== 'event') || question.length > MAX_CHARS) return args;
  const when = String(args.when ?? '').trim();
  const own = readWhen(when, now);
  const wrote = !!own && !own.allDay;
  // No clock time written, though the request gives one in digits ("morgen om 14 uur"): that one.
  const heard = wrote || clockIsTold(args, question) ? null : saidClock(question, now);
  const clock = wrote ? clockWords(new Date(own.at).getHours() * 60 + new Date(own.at).getMinutes()) : heard ? clockWords(heard.min) : ''; // prettier-ignore
  // Before anything else, for a repeat too: the date never rolls over to a day nobody said. The
  // clock time is kept for the day the person gives.
  const impossible = impossibleDate(question, now);
  if (impossible) return { ...args, when: clock, unsure: impossible };
  if (args.unsure === 'time') {
    // Its time is asked for: the day kept beside it has to be the one named all the same.
    const { unsure: _time, ...rest } = args;
    const day = await settledDay(tool, question, rest, now, ask);
    return day.unsure ? day : { ...day, unsure: 'time' };
  }
  // How often is asked about already.
  if (args.unsure) return args;
  // A reminder's repeat has its own reading; so has a choice among several days.
  if (tool === 'reminder' && (args.repeat || parseRepeat(when) || parseRepeat(question))) return args; // prettier-ignore
  if (namesSeveralDays(question, now)) return args;
  // A length of time from now is no day to name.
  if (/^in\b(?! the\b)/i.test(when) && own) return args;
  const today = dayStart(now.getTime());
  const at = dayIn(when, own);
  // Today for want of a day in words nobody read ("Yarın saat 14:00") is no reading of the day.
  const unreadDay = at !== undefined && dayStart(at) === today && !saysDay(when);
  const written = at === undefined || unreadDay ? undefined : dayStart(at);
  // A date said with its month is the day, whatever weekday stands beside it (stated-date.ts).
  const stated = statedDate(question, now);
  const read = stated?.day?.getTime() ?? dayNamed(question, at, now);
  const local = typeof read === 'number' ? dayStart(read) : read;
  const unread: Args = { ...args, when: clock, unsure: 'when' };

  let day: number | undefined;
  // The one day in the request is a date with its month, read by its own words and digits.
  const days = marksIn(question).filter((m) => m.kind === 'weekday' || m.kind === 'date' || m.kind === 'relative'); // prettier-ignore
  const dateAlone = !!stated?.day && days.every((m) => m.kind === 'date' || (m.kind === 'weekday' && m.weekday === stated.weekday)); // prettier-ignore
  if (typeof local === 'number' && (dateAlone || local === written)) day = local;
  else {
    const said = parseSaidDay(await ask(saidDayPrompt(question), SAID_DAY_SYSTEM, SAID_DAY_TOKENS).catch(() => ''), now, local === null); // prettier-ignore
    if (said === undefined) return unread;
    if (said === null) {
      // No day in the request: a day written must be the next such time, not one made up.
      if (local !== undefined) return unread;
      if (written !== undefined && written !== today && !(own && isNext(own, now))) return unread;
    } else {
      const readings = [written, local].filter((d) => d !== undefined && d !== null);
      // The week beside a weekday is seen by the locale data and said by the pass: two readings.
      if (local !== null && readings.length && !readings.includes(said)) return unread;
      day = said;
    }
  }

  let out = args;
  // An event on a weekday, in words the English reader does not read: once, or every such day
  // ("jeden Montag" was put in once)?
  if (
    tool === 'event' &&
    !args.repeat &&
    day !== undefined &&
    !parseRepeat(question) &&
    !splitWhen(question).whenText &&
    marksIn(question).some((m) => m.kind === 'weekday')
  ) {
    const every = parseEveryDay(await ask(everyDayPrompt(question), EVERY_DAY_SYSTEM, EVERY_DAY_TOKENS).catch(() => '')); // prettier-ignore
    if (every) out = { ...args, repeat: 'weekly' };
  }
  if (heard) {
    // A choice between two readings of its hour, with the first of them gone by: asked.
    const on = day ?? written;
    const said = on === undefined ? '' : dayWords(on);
    if (!heard.sure && (on ?? today) + heard.min * 60_000 < now.getTime()) return { ...out, when: said, unsure: 'time' }; // prettier-ignore
    out = { ...out, when: `${said} ${clock}`.trim() };
  } else if (day !== undefined && day !== written) out = { ...out, when: `${dayWords(day)} ${clock}`.trim() }; // prettier-ignore
  if (wrote && (await hourAtOdds(args, own.at, question, ask)))
    return { ...out, when: dayWords(day ?? own.at), unsure: 'time' };
  const start = readWhen(String(out.when ?? ''), now);
  if ((!start || start.allDay) && numberLeft(args, question))
    return start && day !== undefined ? { ...out, unsure: 'time' } : unread;
  // Never in the past unasked: today at an hour gone by, or a day made up.
  if (start && (start.allDay ? dayStart(start.at) < today : start.at < now.getTime()))
    return day === undefined ? unread : { ...args, when: dayWords(day), unsure: start.allDay ? 'when' : 'time' }; // prettier-ignore
  return out;
}

/** The question an alarm for a later day ends in; a yes makes the reminder's card (asked-back.ts). */
export const INSTEAD = 'Shall I set a reminder';

/**
 * [args] of an alarm with the day the request names held against the one it would ring on. The
 * phone's clock takes no date: an alarm for the day after tomorrow rang tomorrow, and one "for
 * Saturday" every Saturday. A day that is not the next ring is told, never set for another.
 */
export async function settledAlarmDay(
  question: string,
  args: Args,
  now: Date,
  ask: Ask,
): Promise<Args> {
  const time = /^(\d{1,2}):(\d{2})$/.exec(String(args.time ?? ''));
  const days = parseDays(String(args.days ?? ''));
  // Its days written, and read as no repeat (repeat-parts-logic.ts): settled here by a third.
  const open = args.unsure === 'alarm_day' || ((args.unsure === 'repeat' || args.unsure === 'day') && days.length === 1); // prettier-ignore
  if (!time || (args.unsure && !open) || (args.do && args.do !== 'set')) return args;
  if (question.length > MAX_CHARS || parseRepeat(question)) return args;
  const impossible = impossibleDate(question, now);
  if (impossible) return { ...args, unsure: impossible };
  if (days.length > 1 || namesSeveralDays(question, now)) return args;
  let out = args;
  if (args.days && !days.length) {
    // "tomorrow" is no day it repeats on.
    const { days: _none, ...rest } = args;
    out = rest;
  }
  if (days.length) {
    const once = parseRepeats(await ask(repeatPrompt(question), REPEAT_SYSTEM, REPEAT_TOKENS).catch(() => '')); // prettier-ignore
    if (once !== false) return args;
    const { days: _days, unsure: _open, ...rest } = args;
    out = rest;
  }
  let named = statedDate(question, now)?.day?.getTime() ?? dayNamed(question, undefined, now);
  // A day in words nobody here reads: the model says it. An English request has been read whole.
  if (typeof named !== 'number' && !splitWhen(question).whenText)
    named = parseSaidDay(await ask(saidDayPrompt(question), SAID_DAY_SYSTEM, SAID_DAY_TOKENS).catch(() => ''), now); // prettier-ignore
  if (typeof named !== 'number') return out;
  const ring = new Date(now);
  ring.setHours(+time[1], +time[2], 0, 0);
  if (ring.getTime() <= now.getTime()) ring.setDate(ring.getDate() + 1);
  if (dayStart(named) === dayStart(ring.getTime())) return out;
  const day = new Date(named).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' }); // prettier-ignore
  return {
    ...out,
    // What a yes sets (asked-back.ts).
    instead: `${dayWords(dayStart(named))} ${clockWords(+time[1] * 60 + +time[2])}`,
    unsure: `An alarm can only be set for the next 24 hours, or to repeat. ${INSTEAD} for ${day} at ${time[0].padStart(5, '0')} instead?`,
  };
}

/** Whether the start written says a day at all, in English (as it is asked for) or in words the locale data reads. */
const saysDay = (when: string): boolean =>
  /\b(?:today|tonight|this)\b/i.test(when) ||
  marksIn(when).some((m) => m.kind === 'weekday' || m.kind === 'date' || m.kind === 'relative');

/** Whether a clock time read is the next one from now. */
const isNext = (own: { at: number; allDay: boolean }, now: Date): boolean =>
  !own.allDay && own.at > now.getTime() && own.at - now.getTime() <= 86_400_000;
