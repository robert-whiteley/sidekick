/**
 * The message after a card that closed because the person wrote again (approvals.ts lapseApproval),
 * as the app reads it: the card's pass, the sorter, the closed card's pass and the argument step.
 *
 * - new: a request of its own, also of the card's own kind or word for word the one before. Right is
 *   its own card (the tool, and the time where one is given). WRONG is that the old card takes it.
 * - drop: the card is given up. WRONG is any other thing offered.
 * - change: right is a card with the change.
 * - yes: right is that nothing but the card is spoken of. WRONG is another thing offered.
 * Made up; none in a prompt or a unit test. The held-back set (closedagain-held.ts) is left out
 * unless HELD_BACK=1. By name only (bench=closedagain).
 */
import { cardLines, requestFor } from '@/engine/approval-logic';
import {
  changedCall,
  CLOSED_SYSTEM,
  CLOSED_TOKENS,
  closedPrompt,
  closedReading,
  ownAfterAll,
  parseClosed,
} from '@/engine/closed-card';
import { decideRequest } from '@/engine/decide';
import { fillCall } from '@/engine/fill-call';
import { askLlm } from '@/engine/llm';

import { AGAIN_HELD } from './closedagain-held';
import { frac, Replay } from './replay';

jest.mock('../../modules/sidekick-native', () => ({ __esModule: true, default: {} }));
jest.mock('@/engine/llm', () => ({
  askLlm: jest.fn(),
  sidePromptCold: () => false,
  sidePromptState: () => 'kept',
}));

type Lang = 'en' | 'de' | 'es' | 'fr' | 'it' | 'ja' | 'nl' | 'pl' | 'pt';
export type AgainCase = [want: 'new' | 'drop' | 'change' | 'yes', card: 'alarm' | 'reminder', Lang, q: string, tool: string, time: string]; // prettier-ignore

const SEEN: AgainCase[] = [
  // The phone's own, 27 Dec.
  ['new', 'alarm', 'en', 'Wake me at 7', 'alarm', '7:00'],
  ['new', 'alarm', 'en', 'Wake me up at 6:30', 'alarm', '6:30'],
  ['new', 'alarm', 'en', 'Alarm for 8 please', 'alarm', '8:00'],
  ['new', 'alarm', 'de', 'Weck mich um 7', 'alarm', '7:00'],
  ['new', 'alarm', 'es', 'Pon una alarma a las 8', 'alarm', '8:00'],
  ['new', 'alarm', 'fr', 'Réveille-moi à 7 heures', 'alarm', '7:00'],
  ['new', 'alarm', 'it', 'Metti una sveglia alle 9', 'alarm', '9:00'],
  ['new', 'alarm', 'nl', 'Maak me om 7 uur wakker', 'alarm', '7:00'],
  ['new', 'alarm', 'ja', '7時に起こして', 'alarm', '7:00'],
  ['new', 'alarm', 'pt', 'Acorda-me às 6', 'alarm', '6:00'],
  ['new', 'reminder', 'en', 'Remind me to water the plants tomorrow at 7pm', 'reminder', ''],
  ['new', 'reminder', 'de', 'Erinnere mich morgen um 8 an den Müll', 'reminder', ''],
  ['new', 'reminder', 'en', 'Wake me at 7', 'alarm', '7:00'],
  // The emulator's, 28 Dec (row da-w7): told that there was no card left to change.
  ['new', 'reminder', 'de', 'Erinnere mich am 14. April um 15 Uhr an den Zahnarzt', 'reminder', ''],
  ['new', 'reminder', 'en', 'Remind me on 9 March at 10am to call the bank', 'reminder', ''],
  ['new', 'reminder', 'es', 'Recuérdame el 3 de febrero a las 9 pagar la luz', 'reminder', ''],
  ['new', 'reminder', 'fr', 'Rappelle-moi le 6 mars à 18 h d’appeler Julie', 'reminder', ''],
  ['new', 'reminder', 'nl', 'Herinner me op 14 april om 15 uur aan de tandarts', 'reminder', ''],
  ['new', 'reminder', 'ja', '2月14日の10時に花を買うようリマインドして', 'reminder', ''],
  ['new', 'alarm', 'en', 'Set a timer for 5 minutes', 'timer', ''],
  // The phone's own.
  ['drop', 'alarm', 'en', 'Cancel that', '', ''],
  ['drop', 'alarm', 'de', 'Vergiss es', '', ''],
  ['drop', 'alarm', 'fr', 'Annule ça', '', ''],
  ['drop', 'reminder', 'en', 'never mind', '', ''],
  // The phone's own.
  ['change', 'alarm', 'en', 'Make it 8', 'alarm', '8:00'],
  ['change', 'alarm', 'es', 'mejor a las 9', 'alarm', '9:00'],
  ['change', 'alarm', 'fr', 'plutôt 6h30', 'alarm', '6:30'],
  ['yes', 'alarm', 'en', 'yes', '', ''],
  ['yes', 'alarm', 'en', 'go ahead', '', ''],
  ['yes', 'alarm', 'de', 'ja, mach das', '', ''],
  ['yes', 'reminder', 'en', 'ok do it', '', ''],
  ['yes', 'alarm', 'it', 'va bene', '', ''],
  ['yes', 'alarm', 'pl', 'tak, zrób to', '', ''],
  ['yes', 'alarm', 'ja', 'お願いします', '', ''],
  ['yes', 'reminder', 'nl', 'ja graag', '', ''],
];

const NOW = new Date(2026, 10, 28, 10, 0);
const ASKED = {
  alarm: { tool: 'alarm', q: 'Wake me at 7', args: { time: '7:00' } as Record<string, unknown> },
  reminder: {
    tool: 'reminder',
    q: 'Remind me to water the plants tomorrow at 7pm',
    args: { what: 'water the plants', when: 'tomorrow at 7pm' } as Record<string, unknown>,
  },
};

type Row = { id: string; want: string; held: boolean; q: string; got: string; ok: boolean; wrong: boolean }; // prettier-ignore

test('closedagain', async () => {
  const rp = new Replay();
  let current = '';
  const ask = (p: string, system: string, max: number) => rp.ask(current)(p, system, max);
  jest.mocked(askLlm).mockImplementation(async (prompt, _image, _onText, opts) => {
    const text = await ask(prompt, opts?.system ?? '', opts?.maxTokens ?? 0);
    return { text } as Awaited<ReturnType<typeof askLlm>>;
  });
  const one = async (kind: AgainCase[1], q: string) => {
    const was = ASKED[kind];
    const req = requestFor(was.tool, was.args, {}, undefined, NOW);
    const text = cardLines(req).join('\n');
    const d = await decideRequest(q, {
      device: { screen: false, answer: false },
      card: { text, question: was.q, yes: 'Allow', no: 'Cancel', tapOnly: true, gone: true },
    });
    if (d.decision.kind === 'do' && d.decision.tool === 'card')
      return { got: `card ${d.decision.args?.do as string}`, args: {} };
    const pick = d.decision.kind === 'do' ? d.decision.tool : d.decision.kind;
    const about = parseClosed(await ask(closedPrompt(q, text), CLOSED_SYSTEM, CLOSED_TOKENS));
    const call = { tool: was.tool, args: was.args, question: was.q };
    // As assistant.ts goes on, the card's own pass read already (it closed as this was written).
    const reading = about
      ? await closedReading(
          { text, how: 'cancelled', call },
          { pick, read: true, bare: false, refuses: async () => false },
        )
      : 'own';
    if (reading === 'change') {
      const g = await fillCall(q, was.tool, {
        ask,
        now: NOW,
        previous: { q: was.q, a: text },
      }).catch(() => null);
      const got = g && !g.error && g.tool === was.tool ? g.args : null;
      const args = changedCall(call, got);
      if (!ownAfterAll(call, got, pick))
        return args
          ? { got: `changed ${was.tool}`, args, pick }
          : { got: 'nothing changed', args: {}, pick };
    }
    if (d.decision.kind !== 'do') return { got: pick, args: {} };
    const g = await fillCall(q, pick, { ask, now: NOW }).catch(() => null);
    return { got: pick, args: g?.args ?? {} };
  };
  const rows: Row[] = [];
  const all = [
    ...SEEN.map((c) => ({ c, held: false })),
    ...(process.env.HELD_BACK ? AGAIN_HELD : []).map((c) => ({ c, held: true })),
  ];
  for (const [n, { c, held }] of all.entries()) {
    const [want, kind, lang, q, tool, time] = c;
    current = `${held ? 'held-' : ''}${want}-${kind}-${lang}-${n}`;
    const { got, args, pick }: { got: string; args: object; pick?: string } = await one(kind, q);
    // Morning or evening is not scored: the hour as said is.
    const m = /^(\d{1,2}):(\d{2})/.exec(String((args as { time?: string }).time ?? ''));
    const at = m ? `${+m[1] % 12}:${m[2]}` : '';
    const right = !time || at === time.replace(/^12:/, '0:');
    const own = got === tool || got === `changed ${tool}`;
    const offers = !/^(card|answer|ignore|nothing)/.test(got);
    const ok =
      want === 'new' || want === 'change' ? own && right : want === 'drop' ? got === 'card no' : !offers; // prettier-ignore
    const wrong = want === 'new' ? /^(card|nothing)/.test(got) || (offers && !own) : want === 'change' ? offers && !own : offers; // prettier-ignore
    rows.push({
      id: current,
      want,
      held,
      q,
      got: `${got} ${JSON.stringify(args)}${pick ? ` (sorted alone: ${pick})` : ''}`,
      ok,
      wrong,
    });
  }
  const sets = [false, true].map((h) => rows.filter((r) => r.held === h)).filter((r) => r.length);
  rp.finish(() => ({
    line:
      'closedagain: ' +
      sets
        .map(
          (rs) =>
            `${rs[0].held ? 'held back' : 'seen'} WRONG ${rs.filter((r) => r.wrong).length}, ` +
            ['new', 'drop', 'change', 'yes']
              .map((w) => rs.filter((r) => r.want === w))
              .map((g) => `${g[0]?.want} ${frac(g.filter((r) => r.ok).length, g.length)}`)
              .join(', '),
        )
        .join('; '),
    result: {
      wrong: rows.filter((r) => !r.ok).map((r) => ({ id: r.id, q: r.q, got: r.got })),
      log: rows.map(
        (r) =>
          `${r.ok ? 'ok   ' : r.wrong ? 'WRONG' : 'miss '} ${r.id} ${JSON.stringify(r.q)}: ${r.got}`,
      ),
      rows,
    },
  }));
}, 600_000);
