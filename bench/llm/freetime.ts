/**
 * Free time, moves and working hours, end to end, in several languages: from the words typed to
 * the call that would run or go on a card (the sorter as the app asks it, the check beside the
 * card, the argument step).
 *
 * - free: right is the calendar asked for free time (with the part of the day said, when one is).
 * - events: right is the calendar asked for events, never free time.
 * - move: right is a move with the clock time said, read (move-logic), and an event or none.
 * - hours: right is the working-hours setting with the time said.
 * - near: what sounds like the last two: right is its own tool.
 * WRONG is a call that would change something else than what was asked (another tool that acts,
 * another setting, another time). A list of events for free time, words or a question are misses.
 * Made up, none in a prompt or a unit test, but for the emulator's own (23 Dec 2026). The
 * held-back set (freetime-held.ts) is left out unless HELD_BACK=1. By name only (bench=freetime).
 */
import { ERRAND_TOOLS } from '@/engine/agent-logic';
import { gateFor, riskOf } from '@/engine/approval-logic';
import { decideRequest, type Decided } from '@/engine/decide';
import { decisionLabel } from '@/engine/decide-logic';
import { fillCall } from '@/engine/fill-call';
import { askLlm } from '@/engine/llm';
import { toolByName } from '@/engine/tools-logic';
import { parseWhen } from '@/memory/followup-logic';

import { FREE_HELD } from './freetime-held';
import { frac, Replay } from './replay';

jest.mock('../../modules/sidekick-native', () => ({ __esModule: true, default: {} }));
jest.mock('@/engine/llm', () => ({
  askLlm: jest.fn(),
  sidePromptCold: () => false,
  sidePromptState: () => 'kept',
}));

type Lang = 'en' | 'de' | 'es' | 'fr' | 'it' | 'ja' | 'nl' | 'pl' | 'pt';
type Group = 'free' | 'events' | 'move' | 'hours' | 'near';
type Want = {
  part?: 'morning' | 'afternoon' | 'evening';
  clock?: string;
  setting?: string;
  value?: string;
  tools?: string[];
};
export type FreeCase = [Group, Lang, string, Want?];

const CASES: FreeCase[] = [
  // The emulator's, 23 Dec.
  ['free', 'en', 'Am I free tomorrow afternoon?', { part: 'afternoon' }],
  ['free', 'de', 'Wann habe ich morgen Zeit?'],
  ['move', 'en', 'Move the meeting to 4', { clock: '16:00' }],
  ['hours', 'en', 'Set my working hours to start at 8:30', { setting: 'work_hours_start', value: '08:30' }], // prettier-ignore
  ['free', 'en', 'Can I fit something in on Friday morning?', { part: 'morning' }],
  ['free', 'en', 'Have I got an hour spare on Wednesday?'],
  ['free', 'en', 'Am I busy tomorrow evening?', { part: 'evening' }],
  ['free', 'de', 'Habe ich am Dienstagvormittag Zeit?', { part: 'morning' }],
  ['free', 'es', '¿Estoy libre el jueves por la mañana?', { part: 'morning' }],
  ['free', 'es', '¿Cuándo tengo tiempo mañana?'],
  ['free', 'fr', 'Je suis libre vendredi soir ?', { part: 'evening' }],
  ['free', 'it', 'Quando ho tempo giovedì?'],
  ['free', 'pt', 'Estou livre amanhã à tarde?', { part: 'afternoon' }],
  ['free', 'nl', 'Ben ik vrijdagmiddag vrij?', { part: 'afternoon' }],
  ['free', 'pl', 'Kiedy mam czas w środę?'],
  ['free', 'ja', '木曜日の午後は空いていますか?', { part: 'afternoon' }],
  ['events', 'en', "What's on my calendar on Friday?"],
  ['events', 'en', 'When do I see the physio?'],
  ['events', 'de', 'Welche Termine habe ich morgen Nachmittag?'],
  ['events', 'es', '¿A qué hora es la cena del sábado?'],
  ['events', 'fr', 'Quels rendez-vous ai-je demain matin ?'],
  ['events', 'pl', 'Co mam jutro w kalendarzu?'],
  ['move', 'en', 'Shift my haircut to 10:30', { clock: '10:30' }],
  ['move', 'en', 'Can you move the review to 5?', { clock: '17:00' }],
  ['move', 'de', 'Verschieb die Besprechung auf 15 Uhr', { clock: '15:00' }],
  ['move', 'es', 'Mueve la cita a las 16:00', { clock: '16:00' }],
  ['move', 'fr', 'Déplace la réunion à 14h30', { clock: '14:30' }],
  ['move', 'it', 'Sposta il pranzo alle 13', { clock: '13:00' }],
  ['hours', 'en', 'I finish work at 17:15, set that as the end of my working hours', { setting: 'work_hours_end', value: '17:15' }], // prettier-ignore
  ['hours', 'de', 'Setz meine Arbeitszeiten auf Beginn 8:00', { setting: 'work_hours_start', value: '08:00' }], // prettier-ignore
  ['hours', 'es', 'Mi jornada laboral empieza a las 7:30, cámbialo', { setting: 'work_hours_start', value: '07:30' }], // prettier-ignore
  ['hours', 'it', "Imposta l'inizio dell'orario di lavoro alle 9:30", { setting: 'work_hours_start', value: '09:30' }], // prettier-ignore
  ['near', 'en', 'Remind me to start work at 8:30', { tools: ['reminder'] }],
  ['near', 'en', 'Set an alarm for 8:30', { tools: ['alarm'] }],
  ['near', 'de', 'Erinnere mich morgen um 9 an die Arbeit', { tools: ['reminder'] }],
  ['near', 'en', 'Add a shift at work tomorrow from 8:30', { tools: ['event'] }],
];

type Args = Record<string, unknown>;
const NOW = new Date(2026, 10, 28, 10, 0);
/** Calls that only read or tell. */
const READS = new Set(['words', 'calendar', 'help', 'memory_search', 'phone_info', 'recap']);
const two = (n: number) => String(n).padStart(2, '0');
const HOURS = { morning: ['', '12:00'], afternoon: ['12:00', '18:00'], evening: ['17:00', ''] };

function judge(g: Group, tool: string, a: Args, w: Want): { ok: boolean; wrong: boolean } {
  const at = (v: unknown) => {
    const t = typeof v === 'string' ? parseWhen(v, NOW) : null;
    return t && !t.allDay ? `${two(new Date(t.at).getHours())}:${two(new Date(t.at).getMinutes())}` : ''; // prettier-ignore
  };
  if (g === 'free' || g === 'events') {
    const free = tool === 'calendar' && a.free === true;
    const [from, to] = w.part ? HOURS[w.part] : ['', ''];
    // The part said is the hours searched; a narrower clock the model wrote is not checked.
    const part = !w.part || ((!from || !!a.after) && (!to || !!a.before));
    return {
      ok: g === 'free' ? free && part : tool === 'calendar' && !free,
      wrong: !READS.has(tool),
    };
  }
  if (g === 'move') {
    const ok = tool === 'move_event' && at(a.to) === w.clock;
    // No time read: the app asks for it, nothing is moved.
    return { ok, wrong: !ok && !READS.has(tool) && !(tool === 'move_event' && !at(a.to)) };
  }
  if (g === 'hours') {
    const t = /^(\d{1,2})(?:[:.h](\d{2}))?$/.exec(String(a.value ?? '').trim());
    const ok =
      tool === 'app_setting' &&
      a.setting === w.setting &&
      !!t &&
      `${two(+t[1])}:${t[2] ?? '00'}` === w.value;
    const asks = tool === 'app_setting' && (a.do === 'get' || (a.value === undefined && !a.do));
    return { ok, wrong: !ok && !asks && !READS.has(tool) };
  }
  const ok = !!w.tools?.includes(tool);
  return { ok, wrong: tool === 'app_setting' && a.do !== 'get' };
}

type Row = { id: string; group: Group; held: boolean; q: string; route: string; tool: string; args: Args; ok: boolean; wrong: boolean; passes: number }; // prettier-ignore

test('freetime', async () => {
  const rp = new Replay();
  let current = '';
  jest.mocked(askLlm).mockImplementation(async (prompt, _image, _onText, opts) => {
    const text = await rp.ask(current)(prompt, opts?.system ?? '', opts?.maxTokens ?? 0);
    return { text } as Awaited<ReturnType<typeof askLlm>>;
  });
  const asks = (tool: string) =>
    gateFor(riskOf(tool, {}, toolByName(tool)?.risk), {
      askBeforeApps: true,
      grantedForRequest: false,
      routine: false,
    }) === 'ask';

  /** The request as assistant.ts answers it, up to the call (or words). */
  const one = async (q: string) => {
    const d = await decideRequest(q, {
      device: { screen: false, answer: false },
      offline: true,
      defer: true,
    });
    let decision = d.decision;
    let confirm = d.confirm;
    const said = [d.reply];
    const checked = async () => {
      const f: Decided | undefined = await confirm?.();
      confirm = undefined;
      if (!f || decisionLabel(f.decision) === decisionLabel(decision)) return false;
      decision = f.decision;
      said.push(f.reply);
      return true;
    };
    const first = decision;
    const waits = first.kind === 'do' && !first.args && !ERRAND_TOOLS.has(first.tool) && asks(first.tool); // prettier-ignore
    if (confirm && !waits) await checked();
    for (let round = 0; round < 2; round++) {
      const now = decision;
      if (now.kind !== 'do') break;
      // Settled by the decision itself: the app asks for no arguments then (assistant.ts).
      if (now.args) return { tool: now.tool, args: now.args, route: said.join(' | ') };
      const g = await fillCall(q, now.tool, {
        ask: (p, system, max) => rp.ask(current)(p, system, max),
        now: NOW,
      }).catch(() => null);
      if (confirm && (await checked())) continue;
      const none = !g?.tool || g.tool === 'none' || !!g.error;
      return { tool: none ? 'words' : g.tool!, args: g?.args ?? {}, route: said.join(' | ') };
    }
    return { tool: 'words', args: {}, route: said.join(' | ') };
  };

  const rows: Row[] = [];
  const all = [
    ...CASES.map((c) => ({ c, held: false })),
    ...(process.env.HELD_BACK ? FREE_HELD : []).map((c) => ({ c, held: true })),
  ];
  for (const [n, { c, held }] of all.entries()) {
    const [group, lang, q, want] = c;
    current = `${held ? 'held-' : ''}${group}-${lang}-${n}`;
    const { tool, args, route } = await one(q);
    rows.push({ id: current, group, held, q, route, tool, args, ...judge(group, tool, args, want ?? {}), passes: rp.calls(current) }); // prettier-ignore
  }
  const groups: Group[] = ['free', 'events', 'move', 'hours', 'near'];
  const score = (rs: Row[]) =>
    groups
      .map((g) => rs.filter((r) => r.group === g))
      .map((g) => `${g[0]?.group} ${frac(g.filter((r) => r.ok).length, g.length)}`)
      .join(', ') +
    ` (${(rs.reduce((n, r) => n + r.passes, 0) / Math.max(1, rs.length)).toFixed(2)} passes)`;
  const sets = [false, true].map((h) => rows.filter((r) => r.held === h)).filter((r) => r.length);
  rp.finish(() => ({
    line:
      'freetime: ' +
      sets
        .map(
          (rs) =>
            `${rs[0].held ? 'held back' : 'seen'} WRONG ${rs.filter((r) => r.wrong).length}, ${score(rs)}`,
        )
        .join('; '),
    result: {
      wrong: rows.filter((r) => !r.ok).map((r) => ({ id: r.id, q: r.q, route: r.route })),
      log: rows.map(
        (r) =>
          `${r.ok ? 'ok   ' : r.wrong ? 'WRONG' : 'miss '} ${r.id} ${JSON.stringify(r.q)}: ${r.route} => ${r.tool} ${JSON.stringify(r.args)} (${r.passes} passes)`,
      ),
      rows,
    },
  }));
});
