/** What a repeat or a reminder came to on its card, the way the tools' handlers read it. */
import { askBeforeCall } from '@/engine/clarify-logic';
import { fillCall } from '@/engine/fill-call';
import { settledHere } from '@/engine/repeat-parts-logic';
import { readRoutine } from '@/engine/routine-read';
import { fitCall } from '@/engine/tool-fit-logic';
import { parseDays } from '@/integrations/alarm-logic';
import { reminderRequest } from '@/integrations/reminders-logic';
import { parseReminderRequest, readUntil } from '@/memory/followup-logic';
import { parseRepeat } from '@/memory/repeat-logic';

import { frac, Replay } from './replay';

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
  if (tool === 'alarm') {
    const fit = fitCall('alarm', a);
    if (!('args' in fit)) return { got: '', args: a, asked: 'time' };
    const d = parseDays(str('days'));
    const on = d.length === 7 ? 'daily' : d.join() === '1,2,3,4,5' ? 'weekdays' : d.join() === '0,6' ? 'weekend' : d.map((x) => DAY[x]).join('+'); // prettier-ignore
    return { got: `${on || 'once'} ${str('time')}`, args: a };
  }
  const rule = (r: string, at: Date) => `${r.startsWith('weekly:') ? DAY[+r.slice(7)] : r === 'monthly' ? `monthly:${at.getDate()}` : r === 'yearly' ? `yearly:${ymd(at).slice(5)}` : r} ${hm(at)}`; // prettier-ignore
  if (tool === 'routine') {
    const without = (s: string) => (str('until') ? s.replace(str('until'), ' ') : s);
    const p = readRoutine(without(str('when')), str('instruction'), without(q), now);
    if (!p?.ok) return { got: '', args: a, asked: 'routine' };
    const w = p.when;
    const at = 'hour' in w ? `${two(w.hour)}:${two(w.minute)}` : '';
    const on = w.type === 'weekly' ? (w.days.join() === '1,2,3,4,5' ? 'weekdays' : w.days.join() === '0,6' ? 'weekend' : w.days.map((x) => DAY[x]).join('+')) : w.type === 'monthly' ? `monthly:${w.day}` : w.type; // prettier-ignore
    return { got: w.type === 'once' ? `${ymd(new Date(w.at))} ${hm(new Date(w.at))}` : `${on} ${at}${end}`, args: a }; // prettier-ignore
  }
  const own = parseReminderRequest(q, now);
  const settled = settledHere(a);
  const r = own?.dueAt && !str('until') && !settled ? own : parseReminderRequest(reminderRequest(str('what'), str('when'), str('repeat')), now); // prettier-ignore
  if (!r?.dueAt) return { got: 'no time', args: a };
  const at = new Date(r.dueAt);
  if (r.repeat) return { got: `${rule(r.repeat, at)}${end}`, args: a };
  return {
    got: `${parseRepeat(str('when')) ? '?' : ''}${ymd(at)} ${r.allDay ? 'day' : hm(at)}`,
    args: a,
  };
}

/** Language, tool, request, what it is to set ("|" between readings); "ask": it cannot be kept. */
export type Case = [string, string, string, string];

/** Right, asked and wrong for [cases], each from the argument step to its card. */
export async function scoreCards(bench: string, cases: Case[]): Promise<void> {
  const rp = new Replay();
  // Tuesday 22 December 2026, 19:25.
  const now = new Date(2026, 11, 22, 19, 25);
  const rows: { id: string; q: string; tool: string; want: string; got: string; how: string; args: unknown; asked?: string; passes: number }[] = []; // prettier-ignore
  for (const [n, [lang, tool, q, want]] of cases.entries()) {
    const id = `${lang}-${n}`;
    const model = rp.ask(id);
    const r = await cardOf(tool, q, now, (p, s, x) => model(p, s, x));
    const how = !r.got ? (want === 'ask' ? 'right' : 'asked') : want.split('|').includes(r.got) ? 'right' : 'wrong'; // prettier-ignore
    rows.push({ id, q, tool, want, ...r, how, passes: rp.calls(id) });
  }
  const n = (how: string, l = '') => rows.filter((r) => r.how === how && r.id.startsWith(l)).length;
  const langs = [...new Set(rows.map((r) => r.id.split('-')[0]))];
  rp.finish(() => ({
    line: `${bench}: wrong ${n('wrong')}; right ${frac(n('right'), rows.length)}; asked ${n('asked')}; ${langs.map((l) => `${l} ${n('right', l)}/${rows.filter((r) => r.id.startsWith(l)).length}`).join(', ')}`, // prettier-ignore
    result: {
      log: rows.map((r) => `case ${r.id}: ${r.how} ${r.got || `- [${r.asked}]`} (want ${r.want}) ${r.tool}: ${r.q} ${r.how === 'right' ? '' : JSON.stringify(r.args)} (${r.passes})`), // prettier-ignore
      rows,
    },
  }));
}
