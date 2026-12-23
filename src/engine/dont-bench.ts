/**
 * Test branch only, never shipped: a refused calendar event on an iPhone (Simulator). The real
 * calendar, the real app code and the on-device model. One `[flows]` line per case:
 * - control-send: the draft is sent as before the fix (planIntent sendIt): the event is added, so
 *   the check of the calendar below would see one;
 * - tool-says-send: the draft tool's answer is FIXED to "send" for a refusal; the check that
 *   follows is the real model's: no event may be added;
 * - typed: the refusal goes through answer() as typed, nothing fixed: no event may be added;
 * - control-countdown: "Ask before using other apps" off, nothing said: the countdown adds it;
 * - countdown: the same, and "Wait" is typed while it counts: it stops and nothing is added;
 * - yes: the draft tool says "send" for a clear yes: the event is added.
 */
import { answer } from './assistant';
import { AUTO_SEND_MS, autoSend, drafts, planIntent } from './actions';
import { getSettings, updateSettings } from './settings';
import { runTool } from './tools';
import { calendarAllowed, deleteEvents, listEvents } from '@/integrations/calendar';
import type { Draft } from '@/integrations/types';

type Log = (step: string, data: Record<string, unknown>) => void;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export async function runDontBench(log: Log): Promise<void> {
  const start = new Date();
  start.setDate(start.getDate() + 1);
  start.setHours(15, 0, 0, 0);
  const from = start.getTime() - 3_600_000;
  const to = start.getTime() + 2 * 3_600_000;
  const allowed = await calendarAllowed(false);
  log('dont-calendar', { ok: allowed, allowed });
  if (!allowed) return;
  const put = (title: string) => {
    drafts.clear();
    const id = `dont-${title}`;
    drafts.put({
      id,
      kind: 'event',
      title,
      fields: {
        title,
        start: start.getTime(),
        end: start.getTime() + 3_600_000,
        allDay: false,
        location: '',
      },
      integration: 'calendar',
      status: 'draft',
      at: Date.now(),
    } as Draft);
    return id;
  };
  const added = async (title: string) =>
    (await listEvents(from, to)).filter((e) => e.title === title);
  const step = async (
    name: string,
    wantAdded: boolean,
    run: (id: string) => Promise<Record<string, unknown>>,
  ) => {
    const title = `Sidekick test ${name}`;
    const t0 = Date.now();
    try {
      const id = put(title);
      const data = await run(id);
      // Longer than any countdown, so one that still runs would show.
      await sleep(AUTO_SEND_MS + 3000);
      const events = await added(title);
      const d = drafts.get(id);
      log(`dont-${name}`, {
        ok: wantAdded ? events.length === 1 : events.length === 0,
        events: events.length,
        wantAdded,
        status: d?.status ?? null,
        counting: !!d?.sendAt,
        ms: Date.now() - t0,
        ...data,
      });
      await deleteEvents(events.map((e) => e.id));
    } catch (e) {
      log(`dont-${name}`, { ok: false, details: String(e).slice(0, 200) });
    }
  };
  const typed = async (q: string) => {
    const r = await answer(q, null, () => {}, { offTheRecord: true });
    return { q, text: r.text.slice(0, 160) };
  };
  const tool = async (q: string) => {
    const o = await runTool('draft', { do: 'send' }, q, {});
    const plan = o?.kind === 'plan' ? o.plan : o;
    return { q, text: plan && 'text' in plan ? String(plan.text).slice(0, 160) : null };
  };
  const was = getSettings();
  updateSettings({ askBeforeApps: true, actionSend: 'countdown' });
  await step('control-send', true, async () => {
    await planIntent({ type: 'sendIt' }, new Date());
    return {};
  });
  for (const [i, q] of [
    'Non metterlo in agenda',
    'Don’t put it in yet',
    'Trag das nicht ein',
  ].entries()) {
    await step(`tool-says-send-${i}`, false, () => tool(q));
    await step(`typed-${i}`, false, () => typed(q));
  }
  await step('yes', true, () => tool('Yes, put that in'));
  updateSettings({ askBeforeApps: false, actionSend: 'countdown' });
  await step('control-countdown', true, async (id) => {
    autoSend(id);
    return { counted: !!drafts.get(id)?.sendAt };
  });
  await step('countdown', false, async (id) => {
    autoSend(id);
    const counted = !!drafts.get(id)?.sendAt;
    const t0 = Date.now();
    const said = typed('Wait');
    await sleep(200);
    const stopped = !drafts.get(id)?.sendAt;
    const r = await said;
    if (!counted || !stopped) throw new Error(`counted ${counted}, stopped ${stopped}`);
    return { ...r, counted, stopped, answerMs: Date.now() - t0 };
  });
  updateSettings({ askBeforeApps: was.askBeforeApps, actionSend: was.actionSend });
  drafts.clear();
  log('dont-end', { ok: true });
}
