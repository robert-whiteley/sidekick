/**
 * Long messages (a pasted list of commitments, a long email): every prompt token is read before
 * the first word comes out, and on a CPU-only phone that read is most of the wait (a long message
 * took about 30 s). So a long message is cut to a budget, keeping its start and its end, and the
 * answer is told to pick out the few things worth acting on rather than echo it. Pure; tested in
 * __tests__/long-input-test.ts.
 */
import { formatDue, parseReminderRequest, parseWhen, timeRuns } from '@/memory/followup-logic';

/** From this many characters a message is long: summarised, not repeated. */
export const LONG_INPUT_CHARS = 1500;
/** The most of it the answer prompt carries (about 800 tokens), head and tail. */
export const ANSWER_BUDGET_CHARS = 3200;
/** The most of it a tool-argument prompt carries (the arguments are short, so is the read). */
export const FILL_BUDGET_CHARS = 1600;
/** Items a summary of a long message names at most. */
export const SUMMARY_ITEMS = 5;

/** A list of this many items or more is read as a long message too, below LONG_INPUT_CHARS. */
export const LIST_ITEMS = 8;
/**
 * The fewest characters such a list has (eight one-word lines are not a long message). Ten short
 * jobs typed on one line, with a question about them, are about 200: at 300 they were sorted as a
 * to-do card and the question was never answered (phone, 20 Dec).
 */
export const LIST_MIN_CHARS = 160;

/** The longest a comma-separated part may be, on average, to be a list's item, not a clause. */
export const LIST_ITEM_CHARS = 45;

/**
 * The items of a pasted list: its lines with words on them, or, on one line, the parts between
 * semicolons, bullets or item numbers ("1." "2)"), or between commas when the parts are short
 * (a list typed on one line: "the bins, dentist Thursday, pay the tax by Friday, ..."; blind round
 * 14 Dec, f-013, open after #558: such a list was split into requests and one item became a
 * to-do). Punctuation and length decide, never the words; a sentence's few commas hold longer
 * clauses than a list's items.
 */
export function listItems(q: string): number {
  const words = (p: string) => /\p{L}.*\p{L}/u.test(p);
  const lines = q.split(/\n+/).filter(words);
  if (lines.length > 1) return lines.length;
  const marked = q.split(/;|•|(?:^|\s)\d{1,2}[.)]\s/u).filter(words).length;
  const commas = q.split(/[,，、]/u).filter(words);
  const short = commas.length && q.length / commas.length <= LIST_ITEM_CHARS;
  // Short sentences, each an item ("Bins out Tuesday. Dentist Thursday 8:40. ..."): a list of
  // commitments typed as sentences was not read as one, and a reminder took one item with every
  // day and time jumbled into its time (blind round 14 Dec, f-013, open after #581). Only when
  // they are as short as a list's items: a story's sentences are longer.
  const sentences = q.split(/(?<=[.!?。！？])\s+/u).filter(words);
  const terse = sentences.length && q.length / sentences.length <= LIST_ITEM_CHARS;
  return Math.max(marked, short ? commas.length : 0, terse ? sentences.length : 0);
}

/**
 * A message of LIST_MIN_CHARS or more that names this many different days and times is a list of
 * commitments (a week's plans told in one breath), however it is punctuated: no one reminder,
 * event or alarm holds them, and no request asks for so many at once.
 */
export const LIST_MOMENTS = 4;

/**
 * How many different moments [q] names: its runs of time words (followup-logic.ts timeRuns) that
 * the time reader reads, counted once each. A list of commitments run together with "and" or
 * with clauses too long for a list's items (listItems) was read as one request, and one routine
 * item became a reminder with every day and time jumbled into its when (blind round 14 Dec,
 * f-013, open after #585). The time reader decides, never the words between.
 */
export function momentsNamed(q: string, ref: Date = new Date()): number {
  const seen = new Set<number>();
  for (const [a, b] of timeRuns(q)) {
    const when = parseWhen(q.slice(a, b), ref);
    if (when) seen.add(when.at);
  }
  return seen.size;
}

/**
 * A list of commitments or items below LONG_INPUT_CHARS: LIST_ITEMS or more items by its
 * punctuation, or LIST_MOMENTS or more different days and times.
 */
export const isListInput = (q: string): boolean =>
  q.length >= LIST_MIN_CHARS && (listItems(q) >= LIST_ITEMS || momentsNamed(q) >= LIST_MOMENTS);

/**
 * A long message: past LONG_INPUT_CHARS, or a list of LIST_ITEMS or more (blind round 14 Dec,
 * f-013, open after #543: a list of a dozen commitments, shorter than LONG_INPUT_CHARS, was
 * sorted as a request and one routine item became a to-do; as a long message it is read and the
 * easy-to-forget items are picked out).
 */
export const isLongInput = (q: string) => q.length > LONG_INPUT_CHARS || isListInput(q);

/**
 * [q] cut to [max] characters: about two thirds from the start, the rest from the end, each cut
 * at a sentence or line end when one is near, with a note between of how much was left out.
 */
export function budgetText(q: string, max: number): string {
  if (q.length <= max) return q;
  const headMax = Math.floor(max * 0.65);
  const tailMax = max - headMax;
  // The head ends at the last sentence or line end in its final fifth; the tail starts after the
  // first one in its first fifth: a cut is not mid-sentence when a better place is near.
  const headRaw = q.slice(0, headMax);
  const tailRaw = q.slice(q.length - tailMax);
  const ends = (s: string) => [...s.matchAll(/[.!?\n]\s/g)].map((m) => m.index! + 1);
  const lastEnd = ends(headRaw)
    .filter((i) => i >= headRaw.length * 0.8)
    .pop();
  const firstEnd = ends(tailRaw).find((i) => i <= tailRaw.length * 0.2);
  const head = (lastEnd ? headRaw.slice(0, lastEnd) : headRaw).trimEnd();
  const tail = (firstEnd ? tailRaw.slice(firstEnd) : tailRaw).trimStart();
  const cut = q.length - head.length - tail.length;
  return `${head}\n[… ${cut} characters left out to keep the reply quick …]\n${tail}`;
}

/** The answer prompt's version of a question: whole when short, within the budget when long. */
export const budgetQuestion = (q: string) => budgetText(q, ANSWER_BUDGET_CHARS);

/** Whether a message is a list whose items have a when: reminders are offered for its answer. */
export const listHasMoments = (q: string, ref: Date = new Date()): boolean =>
  isListInput(q) && momentsNamed(q, ref) > 0;

/**
 * A line for the answer prompt with a long message. "Unless asked for something else" keeps a
 * translation or a rewrite of a long text what it was asked to be.
 */
export function longInputLine(q: string): string {
  if (!isLongInput(q)) return '';
  // No count of the items, and none asked of the model: told how many the list holds and to "say
  // how many more were left out", the answer ended in a line of its own with a wrong count ("you
  // have 5 items listed", "five were left out"; blind round 14 Dec, f-013, open after #618; the
  // model had counted a list of eleven as five before: probe run 49604664615).
  // A message that names days or times: reminders for the items the answer names are offered by
  // code after it (listReminderTail), on one card, so the model neither offers nor tells the
  // person to ask again for each one (f-013: a reminder was offered and none proposed). Each item
  // is written with its day or time first, as the message says it, which the time reader reads.
  if (listHasMoments(q))
    // What is done as usual or on a weekly pattern (training on set days, regular classes, work
    // hours) is routine. Told to leave it out, the model still listed it: one such item picked
    // as easy to forget (f-013, open after #598), and with "at most five, never the usual ones"
    // every item of a week of seven came back numbered, as it did when given a line of its own
    // for the usual ones (probes, 22 Dec). So the model lists the things, and which of them are
    // regular is asked of it one thing at a time afterwards (withoutRegular), where it is right.
    return `The message is long. Unless it asks for something else, do not repeat it: say in one sentence what it is, then a numbered list of the things in it, each line as "day and time: the thing" with the day and time in the message’s own words, the soonest first. Do not count the items or say how many there are. It is a list to read: set nothing. Do not offer reminders: a card after your answer does.\n`;
  return `The message is long. Unless it asks for something else, do not repeat it: say in one sentence what it is, then list the ${SUMMARY_ITEMS} or fewer one-off things that are easiest to forget or miss (an appointment, a deadline, something to bring, post or book), what and by when if it says, most urgent first. Leave out what they do every week or as usual (work, regular classes, training): they will not forget those. Do not count the items or say how many there are. It is a list to read: set nothing. When it asks for reminders, end by saying they can ask for each one ("remind me to … on …").\n`;
}

/**
 * One question about one thing of a list's answer: whether the message says the person does it
 * regularly. Asked a line at a time after the answer (withoutRegular): in the answer's own prompt
 * the 2B model listed the usual things with the rest whatever it was told, and asked for the
 * numbers of the regular lines in one reply it named one-off ones (5 of 5 lines of one list;
 * probes, 22 Dec); one thing and two letters it got right for 44 of 45 lines of seven answers, the
 * other a letter that is neither (kept). The worked cases are made up.
 */
export const REGULAR_SYSTEM =
  'You read a message that lists things a person has on, and one thing from it. You do not answer the message.\n' +
  'A: the message says the person does this thing regularly: every week, every day, "as usual", "like always", or it is their standing work, class, training, weekly shop or weekly call.\n' +
  'B: a one-off: an appointment, a visit or delivery, a deadline, something to bring, hand in, post, pay, collect, return or book, a party, or anything the message does not say is regular.\n' +
  'One letter.\n\n' +
  (
    [
      [
        'Busy one: choir on Tuesday like every week, the dentist Wednesday at 3, my usual Friday shift, and I must post the visa form by Thursday.',
        'Tuesday: choir',
        'A',
      ],
      [
        'Busy one: choir on Tuesday like every week, the dentist Wednesday at 3, my usual Friday shift, and I must post the visa form by Thursday.',
        'Wednesday at 3: dentist',
        'B',
      ],
      [
        'Diese Woche: montags wie immer Training, Dienstag um 10 der Schornsteinfeger, Freitag die Steuer abgeben.',
        'Freitag: Steuer abgeben',
        'B',
      ],
      [
        'Diese Woche: montags wie immer Training, Dienstag um 10 der Schornsteinfeger, Freitag die Steuer abgeben.',
        'Montag: Training',
        'A',
      ],
    ] as const
  )
    .map(([m, t, x]) => `Message: ${JSON.stringify(m)}\nThing: ${JSON.stringify(t)}\nLetter: ${x}`)
    .join('\n\n');

export const regularPrompt = (question: string, thing: string) =>
  `Message: ${JSON.stringify(question.slice(0, 2000))}\nThing: ${JSON.stringify(thing.slice(0, 200))}\nLetter:`;

/** The most lines of a list's answer asked about: the first ones, which the answer put soonest. */
export const REGULAR_ASKED = 12;

const ITEM_LINE = /^(\s*)(\p{Nd}{1,2}[.)]|[-*•])\s+(.+)$/u;

/**
 * A list's answer without the things the person does regularly, and with at most SUMMARY_ITEMS
 * things: each numbered or bulleted line is asked about once (REGULAR_SYSTEM), a clear A takes
 * it out, anything else keeps it, and the lines kept are numbered again. An answer with fewer
 * than two such lines, or with every line regular, stays as it is. Only for a list that names
 * days or times (listHasMoments).
 */
export async function withoutRegular(
  answer: string,
  question: string,
  ask: (prompt: string, system: string, maxTokens: number) => Promise<string>,
  now: Date = new Date(),
): Promise<string> {
  if (!listHasMoments(question, now)) return answer;
  const lines = answer.split('\n');
  const at = lines.flatMap((l, i) => (ITEM_LINE.test(l) ? [i] : []));
  if (at.length < 2) return answer;
  const drop = new Set<number>();
  let kept = 0;
  for (const [n, i] of at.entries()) {
    if (kept === SUMMARY_ITEMS || n >= REGULAR_ASKED) {
      drop.add(i);
      continue;
    }
    const thing = ITEM_LINE.exec(lines[i])![3]
      .replace(/[*_`]+/g, '')
      .trim();
    const reply = await ask(regularPrompt(question, thing), REGULAR_SYSTEM, 2).catch(() => '');
    if (/^\W*A\b/.test(reply.trim())) drop.add(i);
    else kept += 1;
  }
  if (!drop.size || !kept) return answer;
  let n = 0;
  return lines
    .flatMap((l, i) => {
      if (drop.has(i)) return [];
      const m = ITEM_LINE.exec(l);
      if (!m || !/\p{Nd}/u.test(m[2])) return [l];
      n += 1;
      return [`${m[1]}${n}${m[2].slice(-1)} ${m[3]}`];
    })
    .join('\n');
}

/** One reminder the answer to a list names: a row ready to keep (followups.ts addFollowup). */
export type ListedReminder = {
  kind: 'reminder';
  title: string;
  dueAt: number;
  allDay: boolean;
  whenText: string;
};

const dayOf = (at: number) => new Date(at).setHours(0, 0, 0, 0);

/**
 * The reminders the answer to a list of commitments names: its numbered or bulleted lines whose
 * day or time the reminder reader reads to a moment still ahead, on a day the message itself
 * names (a day the model made up is never proposed). The model chose which items are worth one
 * (longInputLine); code only reads them, as it reads a typed "remind me to …", and never an item
 * the reader cannot date. At most SUMMARY_ITEMS, each thing once.
 */
export function listedReminders(answer: string, question: string, now: Date): ListedReminder[] {
  const days = new Set<number>();
  for (const [a, b] of timeRuns(question)) {
    const when = parseWhen(question.slice(a, b), now);
    if (when) days.add(dayOf(when.at));
  }
  const ahead = (at: number) => at > now.getTime() && days.has(dayOf(at));
  // The message's own clock times. The answer may write "7pm" as "7:00", which reads as the
  // morning: a time of the answer that is a time of the message on that day, twelve hours apart
  // or none, is the message's.
  const said: number[] = [];
  for (const [a, b] of timeRuns(question)) {
    const when = parseWhen(question.slice(a, b), now);
    if (when && !when.allDay) said.push(when.at);
  }
  const HALF_DAY = 12 * 3_600_000;
  const asSaid = (at: number) =>
    said.includes(at)
      ? at
      : (said.find((s) => Math.abs(s - at) === HALF_DAY && dayOf(s) === dayOf(at)) ?? at);
  const out: ListedReminder[] = [];
  for (const line of answer.split('\n')) {
    const item = /^\s*(?:\p{Nd}{1,2}[.)]|[-*•])\s+(.+)$/u.exec(line)?.[1];
    if (!item) continue;
    // The answer's own marks (bold) are no part of the thing.
    const plain = item.replace(/[*_`]+/g, '').trim();
    // "Thursday at 9: the roofer comes", as the prompt asks for it: the part before the colon or
    // dash is the when, read whole or by its first time words; the rest is the thing.
    const split = /^(.{2,48}?)\s*(?:[:：]|\s[–—-])\s+(.{3,})$/u.exec(plain);
    const head = split?.[1] ?? '';
    const run = timeRuns(head)[0];
    const when = head
      ? (parseWhen(head, now) ?? (run ? parseWhen(head.slice(run[0], run[1]), now) : null))
      : null;
    // Written another way ("post the forms by Friday"): the reminder reader reads it, as it
    // reads a typed "remind me to …".
    const read = when ? null : parseReminderRequest(`remind me to ${plain}`, now);
    const f = when
      ? { title: split![2], dueAt: when.at, allDay: when.allDay, whenText: head }
      : read && read.dueAt != null
        ? { title: read.title, dueAt: read.dueAt, allDay: read.allDay, whenText: read.whenText }
        : null;
    if (!f || !ahead(f.dueAt)) continue;
    const title = f.title.replace(/^[\s\p{P}]+|[\s\p{P}]+$/gu, '');
    if (title.length < 3 || out.some((o) => o.title.toLowerCase() === title.toLowerCase()))
      continue;
    out.push({
      kind: 'reminder',
      title: title.charAt(0).toUpperCase() + title.slice(1),
      dueAt: f.allDay ? f.dueAt : asSaid(f.dueAt),
      allDay: f.allDay,
      whenText: f.whenText,
    });
    if (out.length === SUMMARY_ITEMS) break;
  }
  return out;
}

/** The buttons of the card that proposes a list's reminders. */
export const LIST_REMINDERS_ADD = 'Set them';
export const LIST_REMINDERS_NO = 'No thanks';

/** The card that proposes the reminders of a list's answer: each with its time, one tap for all. */
export function listRemindersCard(items: ListedReminder[], now: Date): string {
  const head = items.length === 1 ? 'Set this reminder?' : `Set these ${items.length} reminders?`;
  return `${head}\n${items.map((f) => `• ${f.title} (${formatDue(f, now)})`).join('\n')}`;
}

/** Said after a list's answer when its reminders are on a card. */
export const LIST_REMINDERS_LINE =
  'I can set reminders for these: they are on the card below, and nothing is set until you tap.';
/** Said after a list's answer when the reader could date none of its items. */
export const LIST_REMINDERS_ASK =
  'I can set a reminder for any of these: tell me which one and when.';

/**
 * What follows the answer to a list that names days or times, decided by code: the reminders the
 * answer names, to propose on one card, and the line that says so; with none the reader can date,
 * the line that says a reminder can be asked for. Null for any other message.
 */
export function listReminderTail(
  answer: string,
  question: string,
  now: Date,
): { text: string; reminders: ListedReminder[] } | null {
  if (!listHasMoments(question, now) || !answer.trim()) return null;
  const reminders = listedReminders(answer, question, now);
  const line = reminders.length ? LIST_REMINDERS_LINE : LIST_REMINDERS_ASK;
  return { text: `${answer.trim()}\n\n${line}`, reminders };
}
