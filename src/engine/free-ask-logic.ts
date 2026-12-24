/**
 * Whether a question sorted to the calendar asks for free time or for what is on, read once more
 * when the argument pass came back with events: "Am I free tomorrow afternoon?" and "Wann habe ich
 * morgen Zeit?" did, 3 of 3 each, and the day's events were listed (emulator, 23 Dec). The argument
 * pass chooses it among eight arguments; here it is the only thing asked, from the request alone,
 * in any language, with the part of the day in the same letter. A question filled as free time
 * already, and a briefing, take no pass; no clear letter leaves the call as it was.
 * Pure but for the model call it is given; tested in __tests__/free-ask-test.ts.
 */
import type { DayPart } from './tools-logic';

const QUESTION = 'Which is it? Answer with one letter, A to E.';
const freeCase = (request: string) => `Request: ${JSON.stringify(request)}\n${QUESTION}`;

/** Made up, none of them a bench line. */
const CASES: [string, string][] = [
  ['When could I see a friend on Monday?', 'A'],
  ['Read me my appointments for Sunday', 'E'],
  ['Habe ich am Sonntag in der Früh etwas Luft?', 'B'],
  ['When is the parents evening?', 'E'],
  ['¿Tengo un hueco el lunes después de comer?', 'C'],
  ['Hai impegni per me domenica?', 'E'],
  ['Any time open on Monday night?', 'D'],
  ['Which meetings are there on Sunday evening?', 'E'],
  ['日曜に時間ある?', 'A'],
  ['¿Qué tengo apuntado el lunes por la tarde?', 'E'],
  ['Um wie viel Uhr ist das Konzert am Montagabend?', 'E'],
];

export const FREE_SYSTEM =
  'You do not answer requests. You only say what a question about my calendar asks for, with one ' +
  'letter. The question may be in any language.\n' +
  'A: whether or when I am free, have time or could fit something in, with no part of the day said\n' +
  'B: the same, for a morning\n' +
  'C: the same, for an afternoon\n' +
  'D: the same, for an evening or night\n' +
  'E: what is on: which events, meetings or appointments there are, or when one of them is, ' +
  'also with a part of the day said\n\n' +
  CASES.map(([q, x]) => `${freeCase(q)}\n${x}`).join('\n\n');

export const FREE_TOKENS = 2;

export const freePrompt = (request: string) => freeCase(request.slice(0, 300));

export type FreeRead = { free: boolean; part?: DayPart };

/** The letter as what is asked; null when it is no clear one of the five. */
export function parseFree(reply: string): FreeRead | null {
  const m = /^[\s"'`*([]*([A-E])(?![a-z])/i.exec(reply.normalize('NFKC'));
  switch (m?.[1].toUpperCase()) {
    case 'A':
      return { free: true };
    case 'B':
      return { free: true, part: 'morning' };
    case 'C':
      return { free: true, part: 'afternoon' };
    case 'D':
      return { free: true, part: 'evening' };
    case 'E':
      return { free: false };
    default:
      return null;
  }
}

/** Whether the calendar call [args] is one to ask about: events, and no briefing. */
export const asksEvents = (args: Record<string, unknown>): boolean =>
  args.free !== true && args.brief !== true;
