/** What a reminder came to on its card, the way the tool's handler reads it (tools.ts). */
import { askBeforeCall } from '@/engine/clarify-logic';
import { fillCall } from '@/engine/fill-call';
import { settledHere } from '@/engine/spoken-when';
import { reminderRequest } from '@/integrations/reminders-logic';
import { namesSeveralDays, parseReminderRequest, parseWhen, readUntil, splitWhen } from '@/memory/followup-logic'; // prettier-ignore
import { parseRepeat } from '@/memory/repeat-logic';

const two = (n: number) => String(n).padStart(2, '0');
const hm = (d: Date) => `${two(d.getHours())}:${two(d.getMinutes())}`;
const ymd = (d: Date) => `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}`;
const DAY = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'];

type Ask = (prompt: string, system: string, maxTokens: number) => Promise<string>;

/**
 * "daily 08:00", "mon 18:30", "weekdays 07:00", "monthly:5 09:00", "2026-12-23 09:00" for a one-off,
 * with " until 2026-12-31" for an end; '' when the app asks (or says it cannot).
 */
export async function cardOf(
  tool: string,
  q: string,
  now: Date,
  ask: Ask,
): Promise<{ got: string; args: unknown; asked?: string }> {
  // prettier-ignore
  const g = await fillCall(q, tool, { ask, now });
  if (!g?.args || g.error) return { got: '', args: g?.args, asked: g?.error ?? 'no call' };
  const a = g.args as Record<string, unknown>;
  const str = (k: string) => (typeof a[k] === 'string' ? (a[k] as string).trim() : '');
  const first = askBeforeCall(tool, a, q, { chatEmpty: true, now });
  if (first) return { got: '', args: a, asked: 'ask' in first ? first.ask : 'who' };
  const until = str('until') ? readUntil(str('until'), now) : null;
  if (str('until') && until === null) return { got: '', args: a, asked: 'until' };
  const end = until !== null ? ` until ${ymd(new Date(until))}` : '';
  const rule = (r: string, at: Date) => `${r.startsWith('weekly:') ? DAY[+r.slice(7)] : r === 'monthly' ? `monthly:${at.getDate()}` : r === 'yearly' ? `yearly:${ymd(at).slice(5)}` : r} ${hm(at)}`; // prettier-ignore
  const own = parseReminderRequest(q, now);
  const settled = settledHere(a);
  const what = parseWhen(str('when'), now) && !parseRepeat(str('what')) ? splitWhen(str('what')).rest || str('what') : str('what'); // prettier-ignore
  const ownStands = own?.dueAt && !str('until') && !settled && !namesSeveralDays(q, now);
  const r = ownStands ? own : parseReminderRequest(reminderRequest(what, str('when'), str('repeat')), now); // prettier-ignore
  if (!r?.dueAt) return { got: 'no time', args: a };
  const at = new Date(r.dueAt);
  if (r.repeat) return { got: `${rule(r.repeat, at)}${end}`, args: a };
  return {
    got: `${parseRepeat(str('when')) ? '?' : ''}${ymd(at)} ${r.allDay ? 'day' : hm(at)}`,
    args: a,
  };
}
