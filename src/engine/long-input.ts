/**
 * Long messages (a pasted list of commitments, a long email): every prompt token is read before
 * the first word comes out, and on a CPU-only phone that read is most of the wait (a long message
 * took about 30 s). So a long message is cut to a budget, keeping its start and its end, and the
 * answer is told to pick out the few things worth acting on rather than echo it. Pure; tested in
 * __tests__/long-input-test.ts.
 */
import { formatDue } from '@/memory/followup-logic';
import { type Half, hourIn, momentCount, momentOf, momentsIn } from '@/memory/moment-words';

/** From this many characters a message is long: summarised, not repeated. */
export const LONG_INPUT_CHARS = 1500;
/** The most of it the answer prompt carries (about 800 tokens), head and tail. */
export const ANSWER_BUDGET_CHARS = 3200;
/** The most of it a tool-argument prompt carries (the arguments are short, so is the read). */
export const FILL_BUDGET_CHARS = 1600;
/** Items a summary of a long message names at most. */
export const SUMMARY_ITEMS = 5;
/**
 * The one-off things of a list of commitments its answer keeps, and its card proposes reminders
 * for, at most: a week's worth. At five, the first five in order filled the card and the second
 * half of the week, with the errands easiest to forget, was dropped (blind round 14 Dec, f-013,
 * open after #639).
 */
export const LIST_REMINDER_ITEMS = 8;
/** A thing on this many lines of a list's answer or more is a standing one: it repeats. */
export const REPEATED_LINES = 3;

/** A list of this many items or more is read as a long message too, below LONG_INPUT_CHARS. */
export const LIST_ITEMS = 8;
/**
 * The fewest characters such a list has (eight one-word lines are not a long message). Ten short
 * jobs typed on one line, with a question about them, are about 200: at 300 they were sorted as a
 * to-do card and the question was never answered (phone, 20 Dec).
 */
export const LIST_MIN_CHARS = 160;

/**
 * A text's length as letters of an alphabet would count it: a character of a script that writes
 * a word or a syllable in each (Japanese, Chinese, Korean, Thai) stands for about two and a half
 * letters. A week of plans in Japanese is some ninety characters, and was never long enough to
 * be a list by LIST_MIN_CHARS, which was set on English lists.
 */
export function lengthAsLetters(q: string): number {
  const dense = q.match(/[\u0e00-\u0e7f\u3040-\u30ff\u3400-\u9fff\uac00-\ud7af]/g)?.length ?? 0;
  return q.length + Math.round(dense * 1.5);
}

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
  // A part with a word on it: two letters, or one character of a script that writes a word in
  // each ("卵", "米").
  const words = (p: string) =>
    /\p{L}.*\p{L}|[\u0e00-\u0e7f\u3040-\u30ff\u3400-\u9fff\uac00-\ud7af]/u.test(p);
  const lines = q.split(/\n+/).filter(words);
  if (lines.length > 1) return lines.length;
  const marked = q.split(/;|•|(?:^|\s)\d{1,2}[.)]\s/u).filter(words).length;
  const commas = q.split(/[,，、]/u).filter(words);
  // Lengths as letters (lengthAsLetters): a clause in a dense script is as long as its words
  // would be, not as its few characters.
  const length = lengthAsLetters(q);
  const short = commas.length && length / commas.length <= LIST_ITEM_CHARS;
  // Short sentences, each an item ("Bins out Tuesday. Dentist Thursday 8:40. ..."): a list of
  // commitments typed as sentences was not read as one, and a reminder took one item with every
  // day and time jumbled into its time (blind round 14 Dec, f-013, open after #581). Only when
  // they are as short as a list's items: a story's sentences are longer.
  const sentences = q.split(/(?<=[.!?。！？])\s+/u).filter(words);
  const terse = sentences.length && length / sentences.length <= LIST_ITEM_CHARS;
  return Math.max(marked, short ? commas.length : 0, terse ? sentences.length : 0);
}

/**
 * A message of LIST_MIN_CHARS or more that names this many different days and times is a list of
 * commitments (a week's plans told in one breath), however it is punctuated: no one reminder,
 * event or alarm holds them, and no request asks for so many at once.
 */
export const LIST_MOMENTS = 4;

/**
 * How many different moments [q] names: each day, each clock time, or a day with its time, once,
 * in any of the app's languages and the phone's own (moment-words.ts: the words for the days come
 * from the platform's locale data, digits are read by shape; no word list here). A list of
 * commitments run together with "and" or with clauses too long for a list's items (listItems)
 * was read as one request, and one routine item became a reminder with every day and time
 * jumbled into its when (blind round 14 Dec, f-013, open after #585); told in another language
 * it was not seen as a list at all, while only English day words were read (docs/BENCH.md, 22
 * Dec). The days and times decide, never the words between.
 */
export function momentsNamed(q: string, ref: Date = new Date()): number {
  return momentCount(q, ref);
}

/**
 * A list of commitments or items below LONG_INPUT_CHARS: LIST_ITEMS or more items by its
 * punctuation, or LIST_MOMENTS or more different days and times.
 */
export const isListInput = (q: string): boolean =>
  lengthAsLetters(q) >= LIST_MIN_CHARS &&
  (listItems(q) >= LIST_ITEMS || momentsNamed(q) >= LIST_MOMENTS);

/**
 * A long message: past LONG_INPUT_CHARS, or a list of LIST_ITEMS or more (blind round 14 Dec,
 * f-013, open after #543: a list of a dozen commitments, shorter than LONG_INPUT_CHARS, was
 * sorted as a request and one routine item became a to-do; as a long message it is read and the
 * easy-to-forget items are picked out). The length is counted as letters (lengthAsLetters), so a
 * pasted page in Japanese or Chinese, a third as many characters as its English, is long too.
 */
export const isLongInput = (q: string) => lengthAsLetters(q) > LONG_INPUT_CHARS || isListInput(q);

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
  // is written with its day or time first, as the message says it, which code reads (listedLines).
  if (listHasMoments(q))
    // What is done as usual or on a weekly pattern (training on set days, regular classes, work
    // hours) is routine. Told to leave it out, the model still listed it: one such item picked
    // as easy to forget (f-013, open after #598), and with "at most five, never the usual ones"
    // every item of a week of seven came back numbered, as it did when given a line of its own
    // for the usual ones (probes, 22 Dec). So the model lists the things, and which of them are
    // regular is asked of it one thing at a time afterwards (withoutRegular), where it is right.
    // "One thing a line": a day's shift and what came after it were written as one line, and the
    // reminder made of it had both in its title and neither's time (probe, 22 Dec; f-013).
    return `The message is long. Unless it asks for something else, do not repeat it: say in one sentence what it is, then a numbered list of the things in it, one thing a line (two things on one day are two lines), each line as "day and time: the thing" with the day and time in the message’s own words, the soonest first. Do not count the items or say how many there are. It is a list to read: set nothing. Do not offer reminders: a card after your answer does.\n`;
  return `The message is long. Unless it asks for something else, do not repeat it: say in one sentence what it is, then list the ${SUMMARY_ITEMS} or fewer one-off things that are easiest to forget or miss (an appointment, a deadline, something to bring, post or book), what and by when if it says, most urgent first. Leave out what they do every week or as usual (work, regular classes, training): they will not forget those. Do not count the items or say how many there are. It is a list to read: set nothing. When it asks for reminders, end by saying they can ask for each one ("remind me to … on …").\n`;
}

/**
 * One question about one thing of a list's answer: what kind of thing it is. Asked a line at a
 * time after the answer (withoutRegular): in the answer's own prompt the 2B model listed the usual
 * things with the rest whatever it was told, and asked for the numbers of the regular lines in one
 * reply it named one-off ones (5 of 5 lines of one list; probes, 22 Dec); one thing and two
 * letters it got right for 44 of 45 lines of seven answers, the other a letter that is neither
 * (kept). Two letters could not say which one-off things need a reminder: the card proposed the
 * appointments and gatherings at the hour they start and left out what the person had to do,
 * tell or buy for them (blind round 14 Dec, f-013, open after #643). So the one-off things are
 * told apart: something to turn up for (B), something to do (C), and both on one line (D); the
 * card proposes C and D first (listedReminders). Four letters read 37 of 43 made-up lines in five
 * languages as written here, every regular one but one as A (probe, 22 Dec). The worked cases
 * are made up.
 */
export const REGULAR_SYSTEM =
  'You read a message that lists things a person has on, and one thing from it. You do not answer the message.\n' +
  'A: the message says the person does this thing regularly: every week, every day, "as usual", "like always", or it is their standing work, class, training, weekly shop or weekly call.\n' +
  'B: only something to turn up for at its time: an appointment, a visit or delivery, a meeting, a meal, a party.\n' +
  'C: only a thing they must do themselves and could forget: ring or tell someone, post, pay, hand in, collect, return, buy or book something.\n' +
  'D: both: something to turn up for, and with it a thing to bring, buy, tell, sign, book or get ready for it.\n' +
  'One letter.\n\n' +
  (() => {
    const en =
      "Busy one: choir on Tuesday like every week, the dentist Wednesday at 3, my usual Friday shift, I must post the visa form by Thursday, and Saturday at 6 dinner at Li's, I said I would bring dessert.";
    const de =
      'Diese Woche: montags wie immer Training, Dienstag um 10 der Schornsteinfeger, Freitag die Steuer abgeben, Samstag um 16 Uhr Taufe, die Karte muss ich noch besorgen.';
    return [
      [en, 'Tuesday: choir', 'A'],
      [en, 'Wednesday at 3: dentist', 'B'],
      [en, 'Thursday: post the visa form', 'C'],
      [en, "Saturday at 6: dinner at Li's, bring dessert", 'D'],
      [de, 'Freitag: Steuer abgeben', 'C'],
      [de, 'Montag: Training', 'A'],
      [de, 'Samstag 16 Uhr: Taufe, Karte besorgen', 'D'],
      [de, 'Dienstag um 10: Schornsteinfeger', 'B'],
    ] as const;
  })()
    .map(([m, t, x]) => `Message: ${JSON.stringify(m)}\nThing: ${JSON.stringify(t)}\nLetter: ${x}`)
    .join('\n\n');

/**
 * What a one-off thing of a list is (REGULAR_SYSTEM): something to turn up for ('event'),
 * something to do ('todo'), or something to do for a thing to turn up for on the same line
 * ('prep'). A regular thing is taken out and has no kind.
 */
export type ListKind = 'event' | 'todo' | 'prep';

/** The kinds the model gave a list's lines (withoutRegular), by the line's text. */
export type ListKinds = ReadonlyMap<string, ListKind>;

/** The kind check's letter: 'regular' (A), a one-off's kind (B, C, D), or null (not clear). */
export function parseListKind(reply: string): 'regular' | ListKind | null {
  const m = /^\W*([ABCD])\b/.exec(reply.trim());
  return m ? ({ A: 'regular', B: 'event', C: 'todo', D: 'prep' } as const)[m[1] as 'A'] : null;
}

export const regularPrompt = (question: string, thing: string) =>
  `Message: ${JSON.stringify(question.slice(0, 2000))}\nThing: ${JSON.stringify(thing.slice(0, 200))}\nLetter:`;

/** The most lines of a list's answer asked about: the first ones, which the answer put soonest. */
export const REGULAR_ASKED = 14;

const ITEM_LINE = /^(\s*)(\p{Nd}{1,2}[.)]|[-*•])\s+(.+)$/u;
/** "Thursday at 9: the roofer comes": the when before a colon or a dash, then the thing. */
const WHEN_THING = /^(.{2,48}?)\s*(?:[:：](?!\p{Nd})|\s[–—-])\s+(.{3,})$/u;

/** The words of a thing (three letters or more, any script), for telling it on several lines. */
const thingWords = (line: string): Set<string> => {
  const plain = line.replace(/[*_`]+/g, '').trim();
  const thing = WHEN_THING.exec(plain)?.[2] ?? plain;
  return new Set(thing.toLowerCase().match(/\p{L}{3,}/gu) ?? []);
};

/**
 * Which of [things] are on REPEATED_LINES or more lines: every word of the shorter is in the
 * longer ("shift", "shift at the depot"). A thing the list itself holds day after day is a
 * standing one whether or not the message calls it usual: work shifts told with no "as usual"
 * were asked about one at a time, kept, and filled the card (f-013). Two visits of a kind in one
 * week are still two one-offs.
 */
export function repeatedThings(things: string[]): boolean[] {
  const words = things.map(thingWords);
  const same = (a: Set<string>, b: Set<string>) => {
    const [few, many] = a.size <= b.size ? [a, b] : [b, a];
    return few.size > 0 && [...few].every((w) => many.has(w));
  };
  return words.map((w) => words.filter((o) => same(w, o)).length >= REPEATED_LINES);
}

/**
 * A list's answer without the things the person does regularly, and with at most
 * LIST_REMINDER_ITEMS things: a thing the answer holds on REPEATED_LINES lines or more goes out
 * unasked (repeatedThings), each other numbered or bulleted line is asked about once
 * (REGULAR_SYSTEM), a clear A takes it out, anything else keeps it, and the lines kept are
 * numbered again. Of more one-off things than LIST_REMINDER_ITEMS, the things to do stay before
 * the things to turn up for: cut by their order alone, the week's second half went, with what
 * was easiest to forget. An answer with fewer than two such lines, or with every line regular,
 * stays as it is. Only for a list that names days or times (listHasMoments). [kinds] gets the
 * kind the model gave each line kept, for the card (listedReminders).
 */
export async function withoutRegular(
  answer: string,
  question: string,
  ask: (prompt: string, system: string, maxTokens: number) => Promise<string>,
  now: Date = new Date(),
  kinds?: Map<string, ListKind>,
): Promise<string> {
  if (!listHasMoments(question, now)) return answer;
  const lines = answer.split('\n');
  const at = lines.flatMap((l, i) => (ITEM_LINE.test(l) ? [i] : []));
  if (at.length < 2) return answer;
  const drop = new Set<number>();
  const repeated = repeatedThings(at.map((i) => ITEM_LINE.exec(lines[i])![3]));
  const keptAt: { i: number; kind: ListKind }[] = [];
  for (const [n, i] of at.entries()) {
    if (repeated[n] || n >= REGULAR_ASKED) {
      drop.add(i);
      continue;
    }
    const thing = ITEM_LINE.exec(lines[i])![3]
      .replace(/[*_`]+/g, '')
      .trim();
    const reply = await ask(regularPrompt(question, thing), REGULAR_SYSTEM, 2).catch(() => '');
    const kind = parseListKind(reply);
    if (kind === 'regular') drop.add(i);
    else {
      keptAt.push({ i, kind: kind ?? 'event' });
      kinds?.set(thing, kind ?? 'event');
    }
  }
  // More than a week's worth: the things to do first, then the things to turn up for.
  const room = [...keptAt]
    .sort((a, b) => +(a.kind === 'event') - +(b.kind === 'event'))
    .slice(LIST_REMINDER_ITEMS);
  for (const { i } of room) drop.add(i);
  const kept = keptAt.length - room.length;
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
 * Which half of the day one thing of a list's answer is in, when its hour is written with no am
 * or pm, no 24-hour clock and no words for the part of the day that code can read ("Thursday at
 * 7: dinner with Ana"). Read as a clock reads it, such an hour was the morning, and an evening
 * thing got its reminder twelve hours early (blind round 14 Dec, f-013). The model reads the
 * message, in any language; one letter. Asked a line at a time, as the regular things are, and
 * only for lines the card would propose. The worked cases are made up.
 */
export const HALF_SYSTEM =
  'You read a message that lists things a person has on, and one thing from it with its hour. You do not answer the message.\n' +
  'A: that thing is in the morning, before noon.\n' +
  'B: that thing is in the afternoon, in the evening or at night.\n' +
  'C: the message does not let you tell.\n' +
  'One letter.\n\n' +
  (
    [
      [
        'Friday is packed: the boiler check at 8, then I collect the cake at 4, and the quiz starts at 7.',
        'Friday at 7: the quiz',
        'B',
      ],
      [
        'Friday is packed: the boiler check at 8, then I collect the cake at 4, and the quiz starts at 7.',
        'Friday at 8: boiler check',
        'A',
      ],
      [
        'Samedi : le marché à 9, déjeuner chez Lucie à 1, et le concert à 8.',
        'Samedi à 8 : le concert',
        'B',
      ],
      ['Call the bank on Monday at 10 or so.', 'Monday at 10: call the bank', 'A'],
    ] as const
  )
    .map(([m, t, x]) => `Message: ${JSON.stringify(m)}\nThing: ${JSON.stringify(t)}\nLetter: ${x}`)
    .join('\n\n');

export const halfPrompt = (question: string, thing: string) =>
  `Message: ${JSON.stringify(question.slice(0, 2000))}\nThing: ${JSON.stringify(thing.slice(0, 200))}\nLetter:`;

/** The reply's half of the day; null when it gave neither letter (asked, and not clear). */
export function parseHalf(reply: string): Half | null {
  const m = /^[\s"'`*([]*([AB])(?![a-z])/i.exec(reply.normalize('NFKC'));
  return m ? (m[1].toUpperCase() === 'A' ? 'am' : 'pm') : null;
}

/** The halves of the day the model gave for a list's lines (listHalves), by the line's text. */
export type ListHalves = ReadonlyMap<string, Half | null>;

type ListedLine = {
  /** The line's own text, without its number and marks. */
  plain: string;
  title: string;
  whenText: string;
  /** The start of its day. */
  day: number;
  clock: { h: number; m: number } | null;
  /** The half of the day its own digits or words, or the message's, give; null: not said. */
  half: Half | null;
};

/**
 * The dated lines of a list's answer, as moment-words.ts reads them: each numbered or bulleted
 * line with one day, and its clock time when written in digits. "Thursday at 9: the roofer
 * comes", as the prompt asks for it: the part before the colon or dash is the when, the rest the
 * thing. Written another way ("post the forms by Friday"), the line is the thing and its day is
 * read from it. A line with two days or two times is left out: it is never guessed.
 */
function listedLines(answer: string, question: string, now: Date): ListedLine[] {
  // The message's own times, for an hour the answer wrote without its half ("7pm" as "7:00"):
  // the same hour on the same day, with the half the message says.
  const said = momentsIn(question, now).filter((m) => m.clock && m.half);
  const out: ListedLine[] = [];
  for (const line of answer.split('\n')) {
    const item = /^\s*(?:\p{Nd}{1,2}[.)]|[-*•])\s+(.+)$/u.exec(line)?.[1];
    if (!item) continue;
    // The answer's own marks (bold) are no part of the thing.
    const plain = item.replace(/[*_`]+/g, '').trim();
    const split = WHEN_THING.exec(plain);
    const head = split ? momentOf(split[1], now) : null;
    const when = head ?? momentOf(plain, now);
    if (!when) continue;
    // A line with only a clock time is today's.
    const day = when.day ?? dayOf(now.getTime());
    // Written another way, a number standing alone is not known to be an hour: only a clock in
    // digits is read ("at 15:30", "3pm").
    const clock = head || when.clock?.half || when.clock?.m || when.half ? when.clock : null;
    const mine = clock
      ? said.find(
          (m) =>
            (m.day === null || m.day === day) &&
            m.clock!.h % 12 === clock.h % 12 &&
            m.clock!.m === clock.m,
        )
      : undefined;
    out.push({
      plain,
      title: head ? split![2] : plain,
      whenText: head ? split![1] : '',
      day,
      clock: clock && { h: clock.h, m: clock.m },
      half: clock ? (when.half ?? mine?.half ?? null) : null,
    });
  }
  return out;
}

/**
 * An hour said with no half of the day and not asked about (no model at hand): in the day, 7:00
 * to 18:59, as an appointment mostly is.
 */
const dayHalf = (h: number): Half => (h % 12 >= 7 ? 'am' : 'pm');

/**
 * The most reminders a list's card proposes while any of them is for a thing only to turn up
 * for: the things to do come first and may fill the card to LIST_REMINDER_ITEMS, the others only
 * to this many in all.
 */
export const LIST_EVENT_ROOM = 5;
/** The hour a reminder to get something ready is for on the evening before. */
export const PREP_EVENING_HOUR = 18;

/**
 * The reminders the answer to a list of commitments names: its dated lines (listedLines) whose
 * moment is still ahead, on a day the message itself names (a day the model made up is never
 * proposed). Code only reads their days and digits, in any language, and never proposes an item
 * it cannot date. An hour with no half of the day takes the one the model gave for that line
 * ([halves], listHalves); asked and not clear, the reminder is for the day with no time, never a
 * guessed half. Each thing once, at most LIST_REMINDER_ITEMS.
 *
 * With the kinds the model gave the lines ([kinds], withoutRegular): the things to do come
 * first, then the things only to turn up for, and those only while the card holds fewer than
 * LIST_EVENT_ROOM. A card of eight was mostly appointments and gatherings at the hour they
 * start, and left out what had to be told or bought for them (blind round 14 Dec, f-013). A
 * thing to get ready for something on the same line ('prep') is reminded of before it, never at
 * its start, when it is too late: the morning of that day, or the evening before when the thing
 * is before noon; its title keeps the hour of the thing itself.
 */
export function listedReminders(
  answer: string,
  question: string,
  now: Date,
  halves?: ListHalves,
  kinds?: ListKinds,
): ListedReminder[] {
  const days = new Set<number>();
  for (const m of momentsIn(question, now)) days.add(m.day ?? dayOf(now.getTime()));
  const found: { is: ListKind; r: ListedReminder }[] = [];
  for (const l of listedLines(answer, question, now)) {
    if (!days.has(l.day)) continue;
    const kind = kinds?.get(l.plain) ?? 'event';
    const asked = halves?.has(l.plain) ? halves.get(l.plain) : undefined;
    const half = l.clock ? (l.half ?? (asked === undefined ? dayHalf(l.clock.h) : asked)) : null;
    const morning = new Date(l.day).setHours(9, 0, 0, 0);
    let allDay = !l.clock || !half;
    // A reminder for a day is for its morning, as the reminder reader has it (9:00).
    let dueAt = allDay
      ? morning
      : new Date(l.day).setHours(hourIn({ ...l.clock!, half: null }, half!), l.clock!.m, 0, 0);
    // The hour of the thing itself, as the phone writes a time, kept in a title moved before it;
    // with its weekday when the reminder is for the evening before.
    let starts = '';
    if (kind === 'prep' && !allDay) {
      const itself = new Date(dueAt);
      const hour = itself.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
      const before = new Date(l.day).setHours(PREP_EVENING_HOUR - 24, 0, 0, 0);
      const early = itself.getHours() < 12 && before > now.getTime();
      starts = early
        ? `${itself.toLocaleDateString(undefined, { weekday: 'short' })} ${hour}`
        : hour;
      allDay = !early;
      dueAt = early ? before : morning;
    }
    if (dueAt <= now.getTime()) continue;
    const thing = l.title.replace(/^[\s\p{P}]+|[\s\p{P}]+$/gu, '');
    if (thing.length < 3) continue;
    // Moved before its hour: the title says when the thing itself is.
    const title = starts ? `${thing} (${starts})` : thing;
    if (found.some((o) => o.r.title.toLowerCase() === title.toLowerCase())) continue;
    found.push({
      is: kind,
      r: {
        kind: 'reminder',
        title: title.charAt(0).toUpperCase() + title.slice(1),
        dueAt,
        allDay,
        whenText: l.whenText,
      },
    });
  }
  const todo = found.filter((f) => f.is !== 'event').slice(0, LIST_REMINDER_ITEMS);
  const room = kinds?.size ? Math.max(LIST_EVENT_ROOM - todo.length, 0) : LIST_REMINDER_ITEMS;
  return [...todo, ...found.filter((f) => f.is === 'event').slice(0, room)].map((f) => f.r);
}

/**
 * The half of the day of each line of a list's answer whose hour does not say it (HALF_SYSTEM),
 * asked of the model one line at a time: at most LIST_REMINDER_ITEMS lines, only those the card would
 * propose. A list whose hours all say their half is asked nothing.
 */
export async function listHalves(
  answer: string,
  question: string,
  ask: (prompt: string, system: string, maxTokens: number) => Promise<string>,
  now: Date = new Date(),
): Promise<Map<string, Half | null>> {
  const out = new Map<string, Half | null>();
  if (!listHasMoments(question, now)) return out;
  const days = new Set<number>();
  for (const m of momentsIn(question, now)) days.add(m.day ?? dayOf(now.getTime()));
  for (const l of listedLines(answer, question, now)) {
    if (out.size === LIST_REMINDER_ITEMS) break;
    if (!l.clock || l.half || !days.has(l.day) || out.has(l.plain)) continue;
    // Ten and eleven with nothing said are the morning's: asked, the model put a Saturday errand
    // "at 11" at night (neutral bench, 22 Dec), and a plan that late is said with its half.
    // One to six with nothing said are the afternoon's (dayHalf): asked, the model put a garage
    // visit "at 4" before dawn (probe, 22 Dec), and a plan that early is said with its half.
    if (l.clock.h >= LATE_MORNING || l.clock.h % 12 < EARLY_MORNING) continue;
    const reply = await ask(halfPrompt(question, l.plain), HALF_SYSTEM, 2).catch(() => '');
    out.set(l.plain, parseHalf(reply));
  }
  return out;
}

/** From this hour a bare hour is not asked about: it is the morning's ([dayHalf]). */
export const LATE_MORNING = 10;
/** Before this hour a bare hour is not asked about: it is the afternoon's ([dayHalf]). */
export const EARLY_MORNING = 7;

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
  halves?: ListHalves,
  kinds?: ListKinds,
): { text: string; reminders: ListedReminder[] } | null {
  if (!listHasMoments(question, now) || !answer.trim()) return null;
  const reminders = listedReminders(answer, question, now, halves, kinds);
  const line = reminders.length ? LIST_REMINDERS_LINE : LIST_REMINDERS_ASK;
  return { text: `${answer.trim()}\n\n${line}`, reminders };
}
