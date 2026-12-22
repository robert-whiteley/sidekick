/**
 * Long messages (a pasted list of commitments, a long email): every prompt token is read before
 * the first word comes out, and on a CPU-only phone that read is most of the wait (a long message
 * took about 30 s). So a long message is cut to a budget, keeping its start and its end, and the
 * answer is told to pick out the few things worth acting on rather than echo it. Pure; tested in
 * __tests__/long-input-test.ts.
 */
import { parseWhen, timeRuns } from '@/memory/followup-logic';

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

/**
 * A line for the answer prompt with a long message. "Unless asked for something else" keeps a
 * translation or a rewrite of a long text what it was asked to be.
 */
export function longInputLine(q: string): string {
  if (!isLongInput(q)) return '';
  // The count is the code's (listItems): the model counted a list of eleven as five, "none left
  // out" (probe run 49604664615).
  const n = listItems(q);
  const count = n >= LIST_ITEMS ? ` It holds ${n} items.` : '';
  // A message that names days or times: its items have a when, so a reminder is offered for them,
  // decided here by the time reader, never left to the model ("when it asks for reminders"): a
  // week of plans asking for help not to forget got the items and no offer (blind round 14 Dec,
  // f-013, open after #598).
  const offer =
    momentsNamed(q) > 0
      ? ' Last, ask in one line whether they want a reminder for any of them, and say they can ask for one ("remind me to … on …").'
      : ' When it asks for reminders, end by saying they can ask for each one ("remind me to … on …").';
  // Something done as usual or on a weekly pattern (training on set days, regular classes, work
  // hours) is routine: one such item was picked as easy to forget (f-013, open after #598).
  return `The message is long.${count} Unless it asks for something else, do not repeat it: say in one sentence what it is, then list the ${SUMMARY_ITEMS} or fewer one-off things that are easiest to forget or miss (an appointment, a deadline, something to bring, post or book), what and by when if it says, most urgent first, and say how many more were left out. Leave out what they do every week or as usual (work, regular classes, training): they will not forget those. It is a list to read: set nothing.${offer}\n`;
}
