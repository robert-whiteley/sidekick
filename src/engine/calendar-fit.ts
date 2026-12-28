/**
 * Whether the line the date tool worked out is what was asked. The tool is picked for anything
 * with a day or a month in it, and its arguments then name the nearest sum it can do: a question
 * how long a week is came back as today's date, and one for the month after another as the days
 * until it (Pixel 5, 27 Dec). So:
 *  - today's date is never the whole answer: the question is answered in words, with that line
 *    beside it (the answer pass knows the date too);
 *  - a question with a figure in it asked for a sum on that figure: the line stands;
 *  - any other line is read against the question by the model, in any language. Not the answer, the
 *    question is answered in words with the line beside it.
 * Pure; tested in __tests__/calendar-fit-test.ts.
 */
import { parseAB } from './care-logic';

/** On made-up questions held back until the end, in several languages: 18 of 20 right (docs/BENCH.md). */
// Read when it is asked, not kept ahead: rarely asked, short, and the room for saved prompts is full
// (KvPersist MAX_SIDE_BYTES).
export const CALENDAR_FIT_SYSTEM =
  'A person asked a question, in any language, and a calendar calculator returned a line. Decide if that line is the answer. Reply A if it is the answer to exactly what was asked: how long until or since a day, the date some time from now or ago, or a fact about the one month, year or date asked about. Reply B if the person asked for something the line does not say, such as which month or day comes before or after another, how many days or weeks something has, or what a word means, even if both are about days or dates. One letter.';
export const CALENDAR_FIT_TOKENS = 2;

export const calendarFitPrompt = (question: string, line: string) =>
  `Question: ${question.trim()}\nLine: ${line}`;

/** Whether [line], worked out for the tool's [ask], may be said as the answer to [question]. */
export async function calendarFits(
  question: string,
  ask: string,
  line: string,
  model: (prompt: string, system: string, maxTokens: number) => Promise<string>,
): Promise<boolean> {
  if (ask === 'today') return false;
  if (/\p{Nd}/u.test(question)) return true;
  const said = await model(
    calendarFitPrompt(question, line),
    CALENDAR_FIT_SYSTEM,
    CALENDAR_FIT_TOKENS,
  ).catch(() => '');
  // No clear letter: the line goes to the answer, which may still use it.
  return parseAB(said) === true;
}

/** The line as the answer pass is given it. */
export const workedLine = (line: string) =>
  `Worked out by the phone's calendar, exact; use it only if it is what is asked: ${line}\n`;
