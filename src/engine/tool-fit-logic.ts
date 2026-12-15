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

export type Fit = { args: Record<string, unknown> } | { reply: string };

const CLOCK = /^(\d{1,2})[:.](\d{2})$/;
const validClock = (t: unknown): boolean => {
  const m = typeof t === 'string' ? CLOCK.exec(t.trim()) : null;
  return !!m && +m[1] <= 23 && +m[2] <= 59;
};

export const ASK_ALARM_TIME = 'What time should the alarm ring?';

export function fitCall(
  tool: string,
  args: Record<string, unknown>,
  tools: ToolSpec[] = TOOLS,
): Fit {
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
  // No operation and no time at all: the handler's own path decides (it may be a state question).
  if (!op && !said) return { args };
  return { reply: ASK_ALARM_TIME };
}
