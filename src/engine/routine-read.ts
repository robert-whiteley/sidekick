/** A routine's schedule and action, read from its arguments. Pure (routines-tool.ts uses it). */
import { reminderRequest } from '@/integrations/reminders-logic';
import { parseReminderRequest } from '@/memory/followup-logic';
import { parseRepeat } from '@/memory/repeat-logic';

import { parseRoutine, scheduleOf, type ParseResult } from './routines-logic';

/**
 * The schedule and action of a routine to set up, from the argument step's when and instruction,
 * else the request. A repeat rule the routine reader does not read ("on the 1st of every month")
 * is read as a reminder's is (repeat-logic.ts) and its first time by the reminder reader.
 */
export function readRoutine(
  when: string,
  instruction: string,
  question: string,
  now: Date,
): ParseResult {
  const action = instruction.trim();
  const byRepeat = (): ParseResult => {
    const rep = parseRepeat(when);
    if (!rep || !action) return null;
    const r = parseReminderRequest(reminderRequest(action, when), now);
    const sched = r?.repeat && r.dueAt != null ? scheduleOf(r.repeat, r.dueAt) : null;
    return sched ? { ok: true, when: sched, action } : null;
  };
  // A monthly rule first: the routine reader has no monthly schedule, so it would read the rest
  // of the words as something else.
  const rule = parseRepeat(when)?.repeat;
  if (rule && (rule === 'monthly' || rule.startsWith('monthly:'))) {
    const p = byRepeat();
    if (p) return p;
  }
  const words = `${when} ${instruction}`.trim();
  return (words ? parseRoutine(words, now) : null) ?? parseRoutine(question, now) ?? byRepeat();
}
