/**
 * What a reminder call sets, worked out once. The card shows this value and the handler keeps this
 * value (tools.ts), so a card can never show another time than the one set.
 */
import {
  namedList,
  reminderRequest,
  thingsToAdd,
  withListMark,
} from '@/integrations/reminders-logic';
import {
  type Followup,
  namesSeveralDays,
  parseReminderRequest,
  parseWhen,
  readUntil,
  splitWhen,
} from '@/memory/followup-logic';
import { momentCount } from '@/memory/moment-words';
import { parseRepeat } from '@/memory/repeat-logic';
import { STAND_IN } from './clarify-logic';
import { pastedItems } from './pasted-list';
import { settledHere } from './spoken-when';

export type ReminderSet = Pick<
  Followup,
  'kind' | 'title' | 'dueAt' | 'allDay' | 'whenText' | 'repeat'
> & { until?: number | null };

type Args = Record<string, unknown>;
const str = (v: unknown) => (typeof v === 'string' ? v.trim() : '');

/**
 * The reminders of a reminder call, or of adding to the to-do list; none for any other call, or
 * when the reader makes nothing of it. [routine]: the arguments alone are read, as the routine's
 * own words hold its schedule.
 */
export function remindersToSet(
  tool: string,
  a: Args,
  question: string,
  now: Date,
  routine = false,
): ReminderSet[] {
  if (tool === 'todo_list' && a.do === 'add' && str(a.title)) {
    const list = namedList(question) ?? namedList(str(a.title));
    const things = thingsToAdd(str(a.title), question, now);
    const marked = things.map((t) => (list ? withListMark(t, list) : t));
    const plain = (title: string): ReminderSet => ({
      kind: 'todo',
      title,
      dueAt: null,
      allDay: false,
      whenText: '',
    });
    // The things of a pasted list are kept as they stand unless one names a day or a time: read
    // as a request, "sun cream" was due on Sunday and "monthly bus pass" repeated.
    const own = pastedItems(question);
    const pasted =
      !!own &&
      str(a.title)
        .split('\n')
        .every((t) => own.includes(t));
    if (marked.length > 1)
      return marked.map((m) =>
        pasted && !momentCount(m, now)
          ? plain(m)
          : (parseReminderRequest(`remind me to ${m} ${str(a.when)}`.trim(), now) ?? plain(m)),
      );
    return remindersToSet('reminder', { what: marked[0] ?? '', when: str(a.when) }, question, now);
  }
  if (tool !== 'reminder') return [];
  const until = str(a.until) ? readUntil(str(a.until), now) : null;
  const one = parseReminderRequest(textToRead(a, question, now, routine, until), now);
  return one ? [{ ...one, ...(until != null && one.repeat ? { until } : {}) }] : [];
}

/** The request the reminder reader gets: the person's own words, or the call's arguments. */
export function textToRead(
  a: Args,
  question: string,
  now: Date,
  routine: boolean,
  until: number | null,
): string {
  // "Remind me in 2 minutes to stretch" came with the time inside the thing and no when, so it
  // was an undated to-do (h2h D04): the request's own words say when.
  const own = routine ? null : parseReminderRequest(question, now);
  // More than one day named: the request's own words don't say which is the reminder's (the first
  // one won, blind round 14 Dec, f-024). With an end, the reader would take it for the first
  // time. A time settled from its words is in the arguments (spoken-when.ts).
  if (own?.dueAt && until == null && !namesSeveralDays(question, now) && !settledHere(a)) {
    // The request's own subject is a pronoun the model resolved from the chat ("remind me about
    // that tomorrow"): the resolved subject is kept, never the pronoun.
    return STAND_IN.test(own.title.trim())
      ? reminderRequest(str(a.what), str(a.when) || own.whenText, str(a.repeat))
      : question.trim();
  }
  // The time is the when's alone: other day words in the thing ("before the March renewal") were
  // read first by the reminder reader, which then takes them all out of the title anyway.
  const what =
    parseWhen(str(a.when), now) && !parseRepeat(str(a.what))
      ? splitWhen(str(a.what)).rest || str(a.what)
      : str(a.what);
  return reminderRequest(what, str(a.when), str(a.repeat));
}
