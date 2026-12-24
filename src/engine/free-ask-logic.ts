/**
 * Whether a question sorted to the calendar asks for free time or for what is on, read once more
 * when the argument pass came back with events: "Am I free tomorrow afternoon?" and "Wann habe ich
 * morgen Zeit?" did, 3 of 3 each, and the day's events were listed (emulator, 23 Dec). The argument
 * pass chooses it among eight arguments; here it is the only thing asked, from the request alone,
 * in any language. The part of the day is a question of its own, asked only of free time with no
 * hours: in one letter with the first, any part named read as free time (24 Dec). A briefing takes
 * no pass; no clear letter leaves the call as it was.
 * Pure but for the model call it is given; tested in __tests__/free-ask-test.ts.
 */
import type { DayPart } from './tools-logic';

const kindCase = (request: string) =>
  `Request: ${JSON.stringify(request)}\nFree time or events? Answer with one letter, A or B.`;
const partCase = (request: string) =>
  `Request: ${JSON.stringify(request)}\nWhich part of the day? Answer with one letter, A to D.`;
const cases = (of: (q: string) => string, list: [string, string][]) =>
  list.map(([q, x]) => `${of(q)}\n${x}`).join('\n\n');

/** Whether it is about free time: made-up cases, none of them a bench line. */
export const FREE_SYSTEM =
  'You do not answer requests. You only say what a question about my calendar asks for, with one ' +
  'letter. The question may be in any language, and may name a day or a part of the day.\n' +
  'A: whether or when I am free or busy, have time, or could fit something in\n' +
  'B: what is on: which events, meetings or appointments there are, or when one of them is\n\n' +
  cases(kindCase, [
    ['When could I see a friend on Monday?', 'A'],
    ['Read me my appointments for Sunday', 'B'],
    ['Habe ich am Sonntag in der Früh etwas Luft?', 'A'],
    ['When is the parents evening?', 'B'],
    ['¿Tengo un hueco el lunes después de comer?', 'A'],
    ['Hai impegni per me domenica sera?', 'B'],
    ['Any time open on Monday night?', 'A'],
    ['Which meetings are there on Sunday evening?', 'B'],
    ['日曜の夜に時間ある?', 'A'],
    ['¿Qué tengo apuntado el lunes por la tarde?', 'B'],
    ['Was steht am Montag in der Früh an?', 'B'],
    ['Je peux caser un café lundi ?', 'A'],
  ]);

/** Which part of the day it names, asked only of free time with no hours yet. */
export const PART_SYSTEM =
  'You do not answer requests. You only say which part of the day a request names, with one ' +
  'letter. The request may be in any language.\n' +
  'A: the morning\nB: the afternoon\nC: the evening or the night\nD: none of these named\n\n' +
  cases(partCase, [
    ['Any time open on Monday night?', 'C'],
    ['Habe ich am Sonntag in der Früh etwas Luft?', 'A'],
    ['When could I see a friend on Monday?', 'D'],
    ['¿Tengo un hueco el lunes después de comer?', 'B'],
    ['日曜に時間ある?', 'D'],
    ['Lundi après-midi, je peux caser un café ?', 'B'],
    ['Wann passt es morgen?', 'D'],
    ['Domani hai un momento per me?', 'D'],
  ]);

export const FREE_TOKENS = 2;

const clip = (request: string) => request.slice(0, 300);
export const freePrompt = (request: string) => kindCase(clip(request));
export const partPrompt = (request: string) => partCase(clip(request));

const letterOf = (reply: string): string | undefined =>
  /^[\s"'`*([]*([A-D])(?![a-z])/i.exec(reply.normalize('NFKC'))?.[1].toUpperCase();

/** True: free time; false: events; null: no clear letter. */
export function parseFree(reply: string): boolean | null {
  const x = letterOf(reply);
  return x === 'A' ? true : x === 'B' ? false : null;
}

/** The part of the day named, if any. */
export const parsePart = (reply: string): DayPart | undefined =>
  (({ A: 'morning', B: 'afternoon', C: 'evening' }) as Record<string, DayPart>)[
    letterOf(reply) ?? ''
  ];

/** Whether the calendar call [args] is one to ask about: events, and no briefing. */
export const asksEvents = (args: Record<string, unknown>): boolean =>
  args.free !== true && args.brief !== true;

/** Whether free time as filled has no hours, so the part of the day is still to be read. */
export const noHours = (args: Record<string, unknown>): boolean => !args.after && !args.before;
