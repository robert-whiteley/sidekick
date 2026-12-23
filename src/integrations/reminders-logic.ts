/**
 * Reminders and to-dos in one shape, whichever list holds them: Sidekick's own (memory/
 * followups.ts, synced to Google Tasks on Android) or the iPhone's Reminders app
 * (apple-reminders.ts). The pure part: where new ones go, how the list is written out for the
 * model, the recurrence a repeat becomes in Apple Reminders, and the words of the delete card.
 *
 * Tested in __tests__/reminders-test.ts.
 */
import { parseReminderRequest } from '@/memory/followup-logic';
import type { Repeat } from '@/memory/repeat-logic';

/** Where new reminders and to-dos go (the reminders_list setting). */
export type RemindersIn = 'sidekick' | 'apple';

export type ReminderItem = {
  /** The list's own id (a number as text for Sidekick's list). */
  id: string;
  title: string;
  /** When it is due (ms), or null for a to-do with no time. */
  dueAt: number | null;
  allDay: boolean;
  done: boolean;
  /** A repeat, in words ("every day"), if it has one. */
  repeats?: string;
};

/** Apple Reminders is used only on an iPhone, and only when chosen. */
export const usesApple = (choice: RemindersIn | undefined, os: string) =>
  os === 'ios' && choice === 'apple';

export const LIST_NAME: Record<RemindersIn, string> = {
  sidekick: 'your Sidekick to-dos',
  apple: 'Apple Reminders',
};

/** Words that name the to-do list itself, not a list of its own. */
const PLAIN_LIST = /^(to-?do|todo|to do|tasks?|reminders?|sidekick|own|whole|full|entire)$/;

/**
 * A list of its own named in [text] ("my shopping list" → "shopping"), kept in the to-do list as
 * a mark on each item ("Eggs (shopping list)"); null for the to-do list itself or no list.
 */
export function namedList(text: string): string | null {
  const m = /\b(?:my|the|our|a)\s+((?:[a-z][a-z'-]*\s+){0,2}?[a-z][a-z'-]*)\s+list\b/i.exec(text);
  if (!m) return null;
  const name = m[1].toLowerCase().replace(/\s+/g, ' ').trim();
  if (PLAIN_LIST.test(name) || name.split(' ').every((w) => PLAIN_LIST.test(w))) return null;
  return name;
}

/** The mark an item on a named list carries in its title. */
export const listMark = (list: string) => `(${list} list)`;

/** The mark at the end of a title, and the list's name in it. */
export const LIST_MARK = /\s*\(([^()]+) list\)\s*$/i;

export const onList = (title: string, list: string) =>
  title.toLowerCase().includes(listMark(list).toLowerCase());

/** [title] with its list's mark, once. */
export const withListMark = (title: string, list: string) =>
  onList(title, list) ? title : `${title} ${listMark(list)}`;

const two = (n: number) => String(n).padStart(2, '0');

/** "2026-11-30 09:00" in the phone's time, or the day alone. */
export function dueText(dueAt: number | null, allDay: boolean): string {
  if (dueAt == null) return 'no time';
  const d = new Date(dueAt);
  const day = `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}`;
  return allDay ? day : `${day} ${two(d.getHours())}:${two(d.getMinutes())}`;
}

/** One reminder as a line of raw data for the model. */
export function reminderLine(r: ReminderItem): string {
  return `${r.title} (${[
    r.dueAt == null ? 'no time' : `due ${dueText(r.dueAt, r.allDay)}`,
    r.repeats,
    r.done ? 'done' : 'not done',
  ]
    .filter(Boolean)
    .join(', ')})`;
}

export const repeatWords = (r: Repeat | null | undefined): string | undefined => {
  if (!r) return undefined;
  if (r === 'daily') return 'every day';
  if (r === 'weekdays') return 'every weekday';
  if (r === 'monthly') return 'every month';
  if (r === 'yearly') return 'every year';
  if (r.startsWith('monthly:')) return `on day ${r.slice(8)} of every month`;
  const days = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  return `every ${days[Number(r.slice(7))] ?? 'week'}`;
};

/**
 * A Sidekick repeat as an EventKit recurrence (expo-calendar's RecurrenceRule; its days run
 * 1 = Sunday … 7 = Saturday).
 */
export function appleRecurrence(
  r: Repeat | null | undefined,
  until?: number | null,
): {
  frequency: 'daily' | 'weekly' | 'monthly' | 'yearly';
  interval: number;
  daysOfTheWeek?: { dayOfTheWeek: number }[];
  daysOfTheMonth?: number[];
  endDate?: Date;
} | null {
  if (!r) return null;
  // The end of the repeat ("until June"): EventKit's recurrence end.
  const end = until != null ? { endDate: new Date(until) } : {};
  if (r === 'daily') return { frequency: 'daily', interval: 1, ...end };
  if (r === 'yearly') return { frequency: 'yearly', interval: 1, ...end };
  if (r === 'monthly') return { frequency: 'monthly', interval: 1, ...end };
  if (r.startsWith('monthly:'))
    return { frequency: 'monthly', interval: 1, daysOfTheMonth: [Number(r.slice(8))], ...end };
  const days = r === 'weekdays' ? [1, 2, 3, 4, 5] : [Number(r.slice(7))];
  return {
    frequency: 'weekly',
    interval: 1,
    daysOfTheWeek: days.map((d) => ({ dayOfTheWeek: d + 1 })),
    ...end,
  };
}

const quoted = (items: ReminderItem[], max = 5) => {
  const shown = items.slice(0, max).map((r) => `“${r.title}”`);
  const more = items.length - shown.length;
  return `${shown.join(', ')}${more > 0 ? ` and ${more} more` : ''}`;
};

const count = (n: number) => `${n} reminder${n === 1 ? '' : 's'}`;

/** The confirmation card before a delete: exactly what, how many and from where. */
export function deleteCard(
  items: ReminderItem[],
  where: RemindersIn,
): { card: string; button: string } {
  return {
    card: `Delete ${count(items.length)} from ${LIST_NAME[where]}: ${quoted(items, 8)}? This can’t be undone.`,
    button: items.length === 1 ? 'Delete' : `Delete ${items.length}`,
  };
}

export function deleteAsk(items: ReminderItem[], where: RemindersIn): string {
  return `That is ${count(items.length)} in ${LIST_NAME[where]}: ${quoted(items)}. Tap Delete below to remove ${items.length === 1 ? 'it' : 'them'}.`;
}

export function deletedLine(deleted: number, failed: number, where: RemindersIn): string {
  if (!deleted) return `Nothing was deleted from ${LIST_NAME[where]}.`;
  return `Deleted ${count(deleted)} from ${LIST_NAME[where]}${failed ? `; ${failed} could not be deleted` : ''}.`;
}

export function doneLine(items: ReminderItem[], where: RemindersIn): string {
  return `Marked ${quoted(items)} as done in ${LIST_NAME[where]}.`;
}

// --- Several things in one add, and which item a request names ---

/**
 * The things in one add ("apples, bread and cheese" → three; the tool's title argument asks for
 * them separated by commas). A plain "and" with no comma stays one thing ("salt and pepper",
 * "fish and chips"), as the model gave it.
 */
export function splitListItems(title: string): string[] {
  // One thing a line, as the things pass names them (clarify-logic.ts THINGS_SYSTEM): each line is
  // a thing as it stands, with no word read as a separator ("salt and vinegar crisps").
  if (title.includes('\n'))
    return title
      .split(/\n+/)
      .map((p) => p.replace(/\s+/g, ' ').trim())
      .filter(Boolean);
  const t = title.replace(/\s+/g, ' ').trim();
  const parts = t.split(/\s*[,;]\s*/).filter(Boolean);
  if (parts.length < 2) return t ? [t] : [];
  const last = parts.pop()!;
  const tail = last.replace(/^(?:and|&)\s+/i, '').split(/\s+(?:and|&)\s+/i);
  return [...parts.map((p) => p.replace(/^(?:and|&)\s+/i, '')), ...tail]
    .map((p) => p.trim())
    .filter(Boolean);
}

/** Words that say which list or how many, not which thing ("all", "items", "reminder"). */
const NOT_THE_THING = new Set(
  (
    'a an the my our your some any all every everything each it its them those these this that ' +
    'one ones item items thing things entry entries list lists reminder reminders todo todos ' +
    'to-do to-dos task tasks on off from in of to for please'
  ).split(' '),
);

const stem = (w: string) =>
  w.length > 4 && w.endsWith('ies')
    ? `${w.slice(0, -3)}y`
    : w.length > 4 && /(?:ch|sh|x|s|z)es$/.test(w)
      ? w.slice(0, -2)
      : w.length > 3 && w.endsWith('s') && !w.endsWith('ss')
        ? w.slice(0, -1)
        : w;

/** The words that name a thing, list marks and words like "all" or "item" left out. */
function thingWords(text: string, list: string | null): string[] {
  const listWords = new Set((list ?? '').toLowerCase().split(/\s+/).filter(Boolean));
  return text
    .toLowerCase()
    .replace(/\([^)]*\blist\)/g, ' ')
    .replace(/[’']/g, '')
    .split(/[^a-z0-9-]+/)
    .filter((w) => w && !NOT_THE_THING.has(w) && !listWords.has(w))
    .map(stem);
}

function editDistance(a: string, b: string): number {
  const d = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    let prev = d[0];
    d[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const cur = d[j];
      d[j] = Math.min(d[j] + 1, d[j - 1] + 1, prev + (a[i - 1] === b[j - 1] ? 0 : 1));
      prev = cur;
    }
  }
  return d[b.length];
}

/** One word heard as another: the same, or one letter apart in a longer word ("chese"). */
const sameWord = (a: string, b: string) =>
  a === b || (Math.min(a.length, b.length) >= 5 && editDistance(a, b) <= 1);

/**
 * Whether [said] (the thing a request names: "test bread") is the item [title], exactly or
 * nearly: every word that names the thing is in the item, or every word of the item is in what
 * was said ("bread" for "Test bread" does not match "Test cheese"; "Remove the milk" matches
 * "Milk (shopping list)"). Null when [said] names no thing at all ("all of them", "it"): then
 * the request's own pick stands.
 */
export function namesItem(said: string, title: string, list: string | null = null): boolean | null {
  const s = thingWords(said, list);
  // Nothing that names a thing, or a time ("my 5pm one"): which item is the request's own pick.
  if (!s.length || s.some((w) => /\d/.test(w))) return null;
  const t = thingWords(title, list);
  if (!t.length) return false;
  const inT = (w: string) => t.some((x) => sameWord(w, x));
  const inS = (w: string) => s.some((x) => sameWord(w, x));
  return s.every(inT) || t.every(inS);
}

/**
 * Whether [title] holds at least half of the words in [said] that name a thing (and at least one),
 * as namesItem reads words. Looser than namesItem, for checking a pick the model made itself:
 * "the test locker code I told you" has "test", "locker" and "code" of "My test locker code is
 * 2468", while "told" and "you" are not in it, so namesItem says no (phone, vc18). Words in
 * common with nothing that names the thing ("what my wifi password is" and "… code is 2468"
 * share only "is") are not enough.
 */
export function sharesTwoWords(said: string, title: string, list: string | null = null): boolean {
  const s = thingWords(said, list);
  const t = thingWords(title, list);
  return (
    s.filter((w) => t.some((x) => sameWord(w, x))).length >= 2 && sharesThing(said, title, list)
  );
}

/** How many of the thing's words the title has (word forms matched as in [sharesTwoWords]). */
export function sharedWords(said: string, title: string, list: string | null = null): number {
  const t = thingWords(title, list);
  return thingWords(said, list).filter((w) => t.some((x) => sameWord(w, x))).length;
}

/** (see sharesThing) */
export function sharesThing(said: string, title: string, list: string | null = null): boolean {
  const s = thingWords(said, list);
  const t = thingWords(title, list);
  const shared = s.filter((w) => t.some((x) => sameWord(w, x))).length;
  return shared > 0 && shared * 2 >= s.length;
}

/** "Test apples, Test bread and Test cheese" for a read-back, the titles exactly as kept. */
export function listOut(titles: string[]): string {
  if (titles.length <= 1) return titles[0] ?? '';
  return `${titles.slice(0, -1).join(', ')} and ${titles[titles.length - 1]}`;
}

/**
 * The things to add, from the tool's title argument ([thing]) and the request: the title's
 * items, or, when the model gave fewer than the request itself lists and each of them is among
 * those ("cheese" for "Add apples, bread and cheese to my shopping list"), the request's items,
 * read by the same reader as a typed "add … to my list".
 */
export function addedThings(thing: string, question: string, now: Date): string[] {
  const given = splitListItems(thing);
  const asked = parseReminderRequest(question, now);
  const listed = asked?.kind === 'todo' ? splitListItems(asked.title) : [];
  const among = (g: string) => listed.some((l) => namesItem(g, l) === true);
  if (listed.length > given.length && given.every(among)) return listed;
  return given;
}

/**
 * The things a list add adds, from the tool's title argument ([given]) and the request: the
 * reminder reader takes the thing out of a title that is a request itself ("Put eggs on my to-do
 * list"), or out of the whole request when the title is that thing with the request's own command
 * in front ("Add water the test plants"; Pixel 5, 8 Dec), and several things are each their own
 * (addedThings). One reading for the card and for what is added, so the card shows the items as
 * they will be kept (blind round 14 Dec, f-029: one entry was shown holding them all).
 */
export function thingsToAdd(given: string, question: string, now: Date): string[] {
  if (given.includes('\n')) return splitListItems(given);
  const asked = parseReminderRequest(question, now)?.title;
  const thing =
    parseReminderRequest(given, now)?.title ??
    (asked && given.length > asked.length && given.toLowerCase().endsWith(asked.toLowerCase())
      ? asked
      : given);
  const things = addedThings(thing, question, now);
  return things.length ? things : thing.trim() ? [thing.trim()] : [];
}

/** The values of a reminder's `repeat` argument and the words the reminder reader takes for them. */
export const REMINDER_REPEATS = ['daily', 'weekdays', 'weekly', 'monthly', 'yearly'] as const;
const REPEAT_REQUEST: Record<string, string> = {
  daily: 'every day',
  weekdays: 'every weekday',
  weekly: 'every week',
  monthly: 'every month',
  yearly: 'every year',
};

/**
 * The request the reminder reader gets for a reminder tool call: the thing, the repeat (a field of
 * its own, so recurrence is never lost in the wording) and the time.
 */
export function reminderRequest(what: string, when: string, repeat?: string): string {
  const every = repeat ? REPEAT_REQUEST[repeat] : undefined;
  // Its day and clock written by code: kept apart from the thing's own words.
  if (
    what.trim() &&
    /(?:^| )at \d{1,2}:\d{2}(?:am|pm)$|^[A-Z][a-z]+day \d{1,2} [A-Z][a-z]+ \d{4}$/.test(when)
  )
    return `remind me [${`${every ?? ''} ${when}`.trim()}] to ${what}`.replace(/\s+/g, ' ').trim();
  return `remind me to ${what}${every ? ` ${every}` : ''} ${when}`.replace(/\s+/g, ' ').trim();
}
