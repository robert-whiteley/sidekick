/**
 * A filled call checked against its tool's own declared argument contract before the approval
 * card or the handler sees it. No words of any language are read: only the call's arguments and
 * the tool's spec.
 * - An operation's required fields must be valid for the card to exist (an alarm set needs a
 *   clock time). A value that is really one of the tool's own operations ("next" written in the
 *   time field) means that operation; otherwise the missing field is asked for, never guessed.
 * Pure; tested in __tests__/tool-fit-test.ts.
 */
import { TOOLS, type ToolSpec } from './tools-logic';

export type Fit =
  | { args: Record<string, unknown> }
  | { reply: string }
  /** No card: the request is answered in words from these rows (what was not done, and what helps). */
  | { advise: string };

const CLOCK = /^(\d{1,2})[:.](\d{2})$/;
const validClock = (t: unknown): boolean => {
  const m = typeof t === 'string' ? CLOCK.exec(t.trim()) : null;
  return !!m && +m[1] <= 23 && +m[2] <= 59;
};

/**
 * The rows a route is answered from when its request tells of a place the map cannot be given
 * (only described, its name or whereabouts not known) or of no signal: a card that opens the map
 * with such words waits for a tap and solves nothing, and the person asked how to get there
 * (blind round 14 Dec, f-005: "navigate to <a vague place>" on a card, no advice, nothing about
 * going back the way they came or an emergency call). The model says what was not done and then
 * what helps, in the person's language, fitted to their message; what helps to find a place is
 * the tool's own knowledge, like the rows for a car whose place was not kept (parked-rows.ts).
 */
export function routeUnknownRows(destination: string): string {
  const what = destination.trim() ? ` to "${destination.trim().slice(0, 80)}"` : '';
  return (
    `Directions${what} were not started: the map needs a name or an address it can find, and it needs signal to look one up.\n` +
    'Say that in one sentence, then give a few numbered practical ways to get there or find it, fitted to what the message says, the likeliest first: ' +
    'ask whoever told them about the place, or someone nearby, for its name, its street or a landmark beside it; ' +
    'look for a message, a booking, a ticket or a photo that names it or shows where it is; ' +
    'for something they left somewhere (a car, a bike), walk back in order through the last places they remember; ' +
    'with no signal: the map still shows where they are, a map saved for offline use still works, and signal often comes back on higher ground, by a road or near buildings; ' +
    'if they are lost, go back the way they came to the last place they knew, and stay on paths and roads; ' +
    'if they are in danger or stuck outdoors, call the emergency number (112): an emergency call can go through another network when theirs has no signal. ' +
    'End with: once they have a name or an address, they can say "take me to …".\n'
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
    // The model's own mark that the request cannot name the place or says there is no signal
    // (ToolSpec navigate `known`): no route card, the practical ways to get there in words. The
    // mark is no argument of the route: the card never shows it.
    const { known, ...rest } = args;
    const where = typeof rest.destination === 'string' ? rest.destination : '';
    return typeof known === 'string' && known.trim().toLowerCase() === 'no'
      ? { advise: routeUnknownRows(where) }
      : { args: rest };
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
