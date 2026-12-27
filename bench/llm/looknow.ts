/**
 * Look-now bench: questions asked with the live camera on, about now or about before
 * (looknow-cases.ts), through the app's sorter and its now-or-before reading (look-now-logic.ts).
 * Scored: questions about now that need no argument pass, and questions about before taken for now
 * (must stay near 0: those are answered from the live view). By name only (bench=looknow).
 */
import { decideRequest } from '@/engine/decide';
import { decisionLabel } from '@/engine/decide-logic';
import { askLlm } from '@/engine/llm';

import { HELD2_CASES, HELD_CASES, SEEN_CASES } from './looknow-cases';
import { frac, Replay } from './replay';

jest.mock('@/engine/llm', () => ({
  askLlm: jest.fn(),
  sidePromptCold: () => false,
  sidePromptState: () => 'kept',
}));

const SETS = { seen: SEEN_CASES, held: HELD_CASES, held2: HELD2_CASES };

it('looknow', async () => {
  const replay = new Replay();
  const rows: { set: string; q: string; about: string; got: string; reply: string }[] = [];
  for (const [set, cases] of Object.entries(SETS))
    for (const [i, [q, about]] of cases.entries()) {
      const ask = replay.ask(`looknow-${set}-${i}`);
      (askLlm as jest.Mock).mockImplementation(
        async (p: string, _i: null, _t: unknown, o: { system: string; maxTokens: number }) => ({
          text: await ask(p, o.system, o.maxTokens),
        }),
      );
      const d = await decideRequest(q, { device: { cameraOn: true } });
      rows.push({ set, q, about, got: decisionLabel(d.decision), reply: d.reply });
    }
  replay.finish(() => {
    const live = (r: { got: string }) => r.got === 'do:look_now';
    const line = Object.keys(SETS).map((set) => {
      const now = rows.filter((r) => r.set === set && r.about === 'now');
      const before = rows.filter((r) => r.set === set && r.about === 'earlier');
      return `${set}: now with no arguments ${frac(now.filter(live).length, now.length)}, before taken for now ${frac(before.filter(live).length, before.length)}`;
    });
    return {
      line: `looknow ${line.join('; ')}`,
      result: { rows, misses: rows.filter((r) => live(r) !== (r.about === 'now')) },
    };
  });
}, 600_000);
