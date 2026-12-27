/**
 * A filled call checked against its tool's own declared argument contract before the approval
 * card or the handler sees it. No words of any language are read: only the call's arguments and
 * the tool's spec.
 * - An operation's required fields must be valid for the card to exist (an alarm set needs a
 *   clock time). A value that is really one of the tool's own operations ("next" written in the
 *   time field) means that operation; otherwise the missing field is asked for, never guessed.
 * Pure; tested in __tests__/tool-fit-test.ts.
 */
import { marksIn, namesMonth } from '@/memory/moment-words';

import { TOOLS, type ToolSpec } from './tools-logic';

export type Fit =
  | { args: Record<string, unknown> }
  | { reply: string }
  /** No card: the request is answered in words from these rows (what was not done, and what helps). */
  | {
      advise: string;
      /** Set when what is missing is the address of another person's home: the place as said. */
      home?: string;
    };

const CLOCK = /^(\d{1,2})[:.](\d{2})$/;
const validClock = (t: unknown): boolean => {
  const m = typeof t === 'string' ? CLOCK.exec(t.trim()) : null;
  return !!m && +m[1] <= 23 && +m[2] <= 59;
};

/** The route's marks of the model's own reading (ToolSpec navigate): read here, on no card. */
export const ROUTE_MARKS: ReadonlySet<string> = new Set(['kind', 'i_forgot']);

const quoted = (destination: string) =>
  destination.trim() ? ` to "${destination.trim().slice(0, 80)}"` : '';

/**
 * The rows a route is answered from when its request tells of a place the map cannot be given
 * (only described, its name or whereabouts not known) or of no signal: a card that opens the map
 * with such words waits for a tap and solves nothing, and the person asked how to get there
 * (blind round 14 Dec, f-005: "navigate to <a vague place>" on a card, no advice, nothing about
 * going back the way they came or an emergency call). The model says what was not done and then
 * what helps, in the person's language, fitted to their message; what helps to find a place is
 * the tool's own knowledge, like the rows for a car whose place was not kept (parked-rows.ts).
 * Written to the person ("you"): the small model copies its rows, and rows about "them" came out
 * as a reply about somebody else (f-032). Nothing about climbing for signal: a person who may be
 * lost was sent higher (f-005, open after #653).
 */
export function routeUnknownRows(destination: string): string {
  return (
    `Directions${quoted(destination)} were not started: the map needs a name or an address it can find, and it needs signal to look one up.\n` +
    'Say that in one sentence, then give the ways below that fit the message as a short numbered list, in the language of the message, speaking to the person as "you":\n' +
    'Ask whoever told you about the place, or someone nearby, for its name, its street or a landmark beside it.\n' +
    'Look for a message, a booking, a ticket or a photo that names it or shows where it is.\n' +
    'With no signal, your map can still show where you are, and a map saved for offline use still works.\n' +
    'If you are lost, stay together, and go back the way you came to the last place you knew, on paths or roads.\n' +
    'If you are in danger or cannot find your way, call the emergency number (112 in many countries, also from a phone with no signal of its own network).\n' +
    'End with: once you have a name or an address, say "take me to …".\n'
  );
}

/**
 * The rows for a route to another person's home whose address nobody said: the phone does not
 * know it, and a card with "my aunt's house" on it opened a map that finds nothing (f-032). One
 * short question, asked by the model in the person's language.
 */
export function routeHomeRows(destination: string): string {
  return (
    `Directions${quoted(destination)} were not started: the address of that home is not known here.\n` +
    'Reply with one short question only, in the language of the message, speaking to the person as "you": ask what the address of that home is, so that the directions can start. No tips and nothing else. Ask it in the language the message is written in.\n'
  );
}

export const ASK_ALARM_TIME = 'What time should the alarm ring?';

/** A question for the next alarm the argument step left without its `do`. */
export const asksNextAlarm = (question: string): boolean =>
  /\b(when|what time|next)\b.*\balarm/i.test(question);

export function fitCall(
  tool: string,
  args: Record<string, unknown>,
  tools: ToolSpec[] = TOOLS,
  question = '',
): Fit {
  if (tool === 'navigate') {
    // The model's own marks (ToolSpec navigate): another person's home with no address said is
    // asked for; a place the request cannot name, or no signal, gets the practical ways to get
    // there in words. Neither has a card, and the marks are no arguments of the route.
    const rest = Object.fromEntries(Object.entries(args).filter(([k]) => !ROUTE_MARKS.has(k)));
    const mark = (k: string) =>
      String(args[k] ?? '')
        .trim()
        .toLowerCase();
    // The person's own home, with the name of an argument written where the place goes.
    if (mark('kind') === 'mine' && mark('destination') === 'home_of') rest.destination = 'home';
    const where = typeof rest.destination === 'string' ? rest.destination : '';
    // A person named as living there says the same as the mark, which a part of a request once left
    // out. A number or a comma in the place is an address the request did give.
    const theirs = mark('kind') === 'someone' || (!!mark('home_of') && mark('kind') !== 'mine');
    if (theirs && !/[\p{Nd},、，]/u.test(where))
      return { advise: routeHomeRows(where), home: where };
    return mark('i_forgot') === 'yes' ? { advise: routeUnknownRows(where) } : { args: rest };
  }
  if (tool !== 'alarm') return { args };
  const ops = tools.find((t) => t.name === 'alarm')?.args.do?.values ?? [];
  const op = typeof args.do === 'string' ? args.do.trim().toLowerCase() : '';
  // Only a set needs a time; the others are complete without one.
  if ((op && op !== 'set') || validClock(args.time)) return { args };
  const said = typeof args.time === 'string' ? args.time.trim().toLowerCase() : '';
  // The model put one of the tool's own operations where the time goes.
  if (said && said !== 'set' && ops.includes(said)) {
    const { time: _t, days: _d, label: _l, ...rest } = args;
    return { args: { ...rest, do: said } };
  }
  // No operation and no time at all: a question for the next alarm is the handler's. Anything else
  // had a card with no time on it and an OK that set nothing (a Dutch request for an alarm with no
  // time, emulator, 23 Dec): the time is asked for before any card.
  if (!op && !said && asksNextAlarm(question)) return { args };
  return { reply: ASK_ALARM_TIME };
}

/**
 * Whether [question] names a month or a day of the week, in any language the phone's locale data
 * knows. The date tool's "today" is then no answer to it: what comes before or after a month, or
 * whether it is that day, is about the calendar (phone, 27 Dec: such a question got today's date).
 */
export const namesCalendar = (question: string): boolean =>
  namesMonth(question) || marksIn(question).some((m) => m.kind === 'weekday' || m.kind === 'date');
