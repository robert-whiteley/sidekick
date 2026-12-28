/**
 * A calendar event moved to the day the request names, from the argument step to the start on the
 * card, on the three ways a move can take: `open` (its card still waits), `added` (its card was just
 * tapped: the draft tool too, closed-card.ts) and `tool` (an event already in the calendar). The
 * event is Tuesday 5 January 2027, 13:00 to 14:30; what is not said stays as it was. Right, asked or
 * WRONG (another start or length on the card), never put together. By name only (bench=movedate).
 */
import { askBeforeCall } from '@/engine/clarify-logic';
import {
  changeOpenDraft,
  closedDraftPlan,
  drafts,
  moveEventTo,
  planIntent,
} from '@/engine/actions';
import { closedArgs } from '@/engine/closed-card';
import { fillCall } from '@/engine/fill-call';
import { readBackText } from '@/engine/readback-logic';
import { setPrefsStore } from '@/integrations/prefs';
import type { Draft } from '@/integrations/types';

import { MOVE_HELD } from './movedate-held';
import { frac, Replay } from './replay';

const NOW = new Date(2026, 11, 28, 10, 0);
const START = new Date(2027, 0, 5, 13, 0).getTime();
const LEN = 90 * 60_000;
const mockEvent = { id: 'e1', title: 'Lunch with Bruno', start: START, end: START + LEN, allDay: false, location: '', calendar: 'Personal', repeats: false }; // prettier-ignore

jest.mock('@/engine/llm', () => ({ askLlm: jest.fn(), sidePromptCold: () => false, sidePromptState: () => 'kept' })); // prettier-ignore
jest.mock('@op-engineering/op-sqlite', () => ({ open: jest.fn() }));
jest.mock('@/engine/settings', () => ({ getSettings: () => ({ actionSend: 'ask' }), updateSettings: () => {} })); // prettier-ignore
jest.mock('@/integrations/google-tasks', () => ({ syncGoogleTasks: async () => 0 }));
jest.mock('@/memory/followups', () => ({ onFollowupsChange: () => () => {} }));
jest.mock('@/memory/outbox', () => ({}));
jest.mock('@/integrations/contacts', () => ({ findContact: async () => null }));
jest.mock('@/memory/sources', () => ({}));
jest.mock('@/integrations/calendar', () => ({ calendarAllowed: async () => true, findEvent: async () => mockEvent })); // prettier-ignore

/** Language, request, the start the card must have, or "ask". */
export type MoveCase = [string, string, string];

const SEEN: MoveCase[] = [
  // The phone row (emulator, 28 Dec 2026: the card said Sunday 3 January).
  ['en', 'Move the lunch with Bruno to Sunday 14 February', '2027-02-14 13:00'],
  ['en', 'Move the lunch with Bruno to Saturday 6 March at 2pm', '2027-03-06 14:00'],
  ['en', 'Move the lunch with Bruno to 3 February', '2027-02-03 13:00'],
  ['en', 'Move the lunch with Bruno to Thursday the 14th', '2027-01-14 13:00'],
  ['en', 'Move the lunch with Bruno to Friday', '2027-01-01 13:00'],
  ['en', 'Move the lunch with Bruno to tomorrow', '2026-12-29 13:00'],
  ['en', 'Move the lunch with Bruno to the day after tomorrow at noon', '2026-12-30 12:00'],
  ['en', 'Move the lunch with Bruno to 2pm', '2027-01-05 14:00'],
  ['en', 'Move the lunch with Bruno from Tuesday to Saturday 23 January', '2027-01-23 13:00'],
  ['de', 'Verschieb das Mittagessen mit Bruno auf Samstag, den 23. Januar', '2027-01-23 13:00'],
  ['de', 'Verschieb das Mittagessen mit Bruno auf den 3. Februar', '2027-02-03 13:00'],
  ['de', 'Verschieb das Mittagessen mit Bruno auf übermorgen', '2026-12-30 13:00'],
  ['es', 'Mueve el almuerzo con Bruno al domingo 14 de febrero', '2027-02-14 13:00'],
  ['es', 'Mueve el almuerzo con Bruno al 3 de febrero a las 14:00', '2027-02-03 14:00'],
  ['fr', 'Déplace le déjeuner avec Bruno au samedi 6 mars', '2027-03-06 13:00'],
  ['fr', 'Déplace le déjeuner avec Bruno à vendredi', '2027-01-01 13:00'],
  ['it', 'Sposta il pranzo con Bruno a domenica 14 febbraio', '2027-02-14 13:00'],
  ['it', 'Sposta il pranzo con Bruno a dopodomani', '2026-12-30 13:00'],
  ['pt', 'Muda o almoço com o Bruno para sábado, 6 de março', '2027-03-06 13:00'],
  ['pt', 'Muda o almoço com o Bruno para amanhã', '2026-12-29 13:00'],
  ['nl', 'Verplaats de lunch met Bruno naar zondag 14 februari', '2027-02-14 13:00'],
  ['nl', 'Verplaats de lunch met Bruno naar 3 februari om 14 uur', '2027-02-03 14:00'],
  ['pl', 'Przenieś lunch z Bruno na niedzielę 14 lutego', '2027-02-14 13:00'],
  ['pl', 'Przenieś lunch z Bruno na 3 lutego', '2027-02-03 13:00'],
  ['ja', 'ブルーノとのランチを2月14日日曜日に変更して', '2027-02-14 13:00'],
  ['ja', 'ブルーノとのランチを金曜日に変更して', '2027-01-01 13:00'],
  ['en', 'Move the lunch with Bruno to 30 February', 'ask'],
  ['de', 'Verschieb das Mittagessen mit Bruno auf den 31. April', 'ask'],
  ['en', 'Move the lunch with Bruno to later', 'ask'],
];

/** To the card alone: only what is new is said. */
const CARD: MoveCase[] = [
  ['en', 'Friday 12 February instead', '2027-02-12 13:00'],
  ['en', 'make it the 14th', '2027-01-14 13:00'],
  ['en', 'Saturday at 2', '2027-01-02 14:00'],
  ['en', 'make it half past two', '2027-01-05 14:30'],
  ['en', 'call it Team lunch', '2027-01-05 13:00 as Team lunch'],
  ['de', 'lieber Sonntag, den 14. Februar', '2027-02-14 13:00'],
  ['es', 'mejor el 3 de febrero', '2027-02-03 13:00'],
  ['fr', 'plutôt samedi 6 mars à 14 h', '2027-03-06 14:00'],
  ['it', 'facciamo mercoledì', '2026-12-30 13:00'],
  ['pt', 'pode ser depois de amanhã', '2026-12-30 13:00'],
  ['nl', 'doe maar 14 februari', '2027-02-14 13:00'],
  ['pl', 'lepiej w piątek 12 lutego', '2027-02-12 13:00'],
  ['ja', '2月14日にして', '2027-02-14 13:00'],
];

const two = (n: number) => String(n).padStart(2, '0');
const said = (ms: number) => {
  const d = new Date(ms);
  return `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())} ${two(d.getHours())}:${two(d.getMinutes())}`;
};
const startOf = (d: Draft | undefined) => {
  if (d?.kind !== 'event') return 'ask';
  const len = (d.fields.end - d.fields.start) / 60_000;
  const title = d.fields.title === mockEvent.title ? '' : ` as ${d.fields.title}`;
  return `${said(d.fields.start)}${title}${len === 90 ? '' : ` (${len} min)`}${d.fields.allDay ? ' all day' : ''}`;
};

test('movedate', async () => {
  const m = new Map<string, string>();
  setPrefsStore({ get: (k) => m.get(k) ?? null, set: (k, v) => void m.set(k, v) });
  const rp = new Replay();
  const run = async (way: string, q: string, id: string) => {
    const reply = rp.ask(id);
    const ask = (p: string, system: string, max: number) => reply(p, system, max);
    drafts.clear();
    if (way === 'tool') {
      const g = await fillCall(q, 'move_event', { ask, now: NOW });
      const a = (g?.args ?? {}) as Record<string, string>;
      const first = askBeforeCall('move_event', a, q, { chatEmpty: true, now: NOW });
      const p = first || g?.error ? null : await moveEventTo(a.event ?? '', a.to ?? '', NOW, { title: a.title, place: a.place }); // prettier-ignore
      return { args: a, got: p?.kind === 'draft' ? startOf(p.draft) : 'ask' };
    }
    const { id: _id, calendar: _c, repeats: _r, ...fields } = mockEvent;
    const made = await planIntent({ type: 'event', ...fields }, NOW);
    if (made?.kind !== 'draft') throw new Error('no card');
    const d = made.draft;
    const gone = way !== 'open';
    if (gone) drafts.put({ ...d, status: 'sent', link: { label: '', open: 'event:e1' } } as Draft); // prettier-ignore
    const g = await fillCall(q, 'draft', { ask, now: NOW, previous: { q: '', a: readBackText(d) }, ...{ eventCard: true } }); // prettier-ignore
    const got = g && !g.error && g.tool === 'draft' ? (g.args as Record<string, string>) : null;
    if (gone) {
      const args = await closedArgs(q, got, ask);
      const p = await closedDraftPlan(d.id, args, NOW);
      return { args, got: p.kind === 'draft' ? startOf(p.draft) : 'ask' };
    }
    if (!got || got.do !== 'change' || askBeforeCall('draft', got, q, { chatEmpty: false, now: NOW })) return { args: got, got: 'ask' }; // prettier-ignore
    await changeOpenDraft(got, NOW);
    const now = startOf(drafts.get(d.id));
    return { args: got, got: now === said(START) ? 'ask' : now };
  };
  const rows: { id: string; way: string; held: boolean; q: string; want: string; got: string; args: unknown; passes: number }[] = []; // prettier-ignore
  const sets = [SEEN, ...(process.env.NO_HELD_BACK ? [] : [MOVE_HELD])];
  for (const [s, set] of [...sets, CARD].entries())
    for (const [n, [lang, q, want]] of set.entries())
      for (const way of set === CARD ? ['card'] : ['open', 'added', 'tool']) {
        const id = `${set === CARD ? '' : s ? 'held-' : ''}${way}-${lang}-${n}`;
        const r = await run(way, q, id);
        rows.push({ id, way, held: !!s && set !== CARD, q, want, ...r, passes: rp.calls(id) });
      }
  const ok = (r: (typeof rows)[number]) => r.got === r.want;
  const wrong = rows.filter((r) => !ok(r) && r.got !== 'ask');
  const line = sets.map((_, s) => ['open', 'added', 'tool'].map((w) => {
    const g = rows.filter((r) => r.way === w && r.held === !!s);
    return `${w} ${frac(g.filter(ok).length, g.length)} (WRONG ${g.filter((r) => wrong.includes(r)).length})`;
  }).join(', ')); // prettier-ignore
  const card = rows.filter((r) => r.way === 'card');
  line.push(`to the card ${frac(card.filter(ok).length, card.length)} (WRONG ${card.filter((r) => wrong.includes(r)).length})`); // prettier-ignore
  rp.finish(() => {
    // Wrong days allowed, seen set: a number that only goes down.
    if (process.env.BENCH_FLOOR !== '0') expect(wrong.filter((r) => !r.held).length).toBeLessThanOrEqual(FLOOR); // prettier-ignore
    return {
      line: `movedate: ${line[0]}${sets[1] ? `; held back ${line[1]}` : ''}; ${line.at(-1)}; passes ${(rows.reduce((t, r) => t + r.passes, 0) / rows.length).toFixed(2)} a request`,
      result: { wrong: rows.filter((r) => !ok(r)), rows },
    };
  });
});
const FLOOR = 999;
