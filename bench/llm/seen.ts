/**
 * Requests about something the camera saw, with pictures kept: do they reach the camera's memory,
 * whatever the sorter made of them (look-gate-logic.ts SEEN_MISSED), and does everything else stay
 * out of it? And is an answer that says the app has no pictures told apart (sight-claim.ts)?
 *
 *   bash bench/llm/run.sh seen MODEL OUT_DIR
 *
 * SEEN_SET=held asks the held-back requests instead (seen-held.ts). By name only (bench=seen); not
 * part of the counted benches.
 */
import { decideRequest } from '@/engine/decide';
import { decisionLabel } from '@/engine/decide-logic';
import { askLlm } from '@/engine/llm';
import { deniesSight } from '@/engine/sight-claim';

import { frac, Replay } from './replay';
import { DENIES, NOT_SEEN, SEEN } from './seen-cases';
import { HELD_NOT, HELD_SEEN } from './seen-held';

jest.mock('@/engine/llm', () => ({
  askLlm: jest.fn(),
  sidePromptCold: () => false,
  sidePromptState: () => 'kept',
}));

const CAMERA = new Set(['look', 'look_now', 'last_photo', 'recap']);

test('seen', async () => {
  const rp = new Replay();
  const held = process.env.SEEN_SET === 'held';
  const rows: { id: string; q: string; got: string; reply: string; want: boolean; ok: boolean }[] =
    [];
  for (const [want, cases] of [
    [true, held ? HELD_SEEN : SEEN],
    [false, held ? HELD_NOT : NOT_SEEN],
  ] as const)
    for (const c of cases) {
      const ask = rp.ask(c.id);
      (askLlm as jest.Mock).mockImplementation(
        async (p: string, _i: null, _t: unknown, o: { system: string; maxTokens?: number }) => ({
          text: await ask(p, o.system, o.maxTokens ?? 8),
        }),
      );
      const d = await decideRequest(c.q, { device: { seen: true } }).catch(() => null);
      const seen = d?.decision.kind === 'do' && CAMERA.has(d.decision.tool);
      rows.push({
        id: c.id,
        q: c.q,
        got: d ? decisionLabel(d.decision) : '-',
        reply: d?.reply ?? '',
        want,
        ok: seen === want,
      });
    }
  const said: { a: string; got: boolean; want: boolean }[] = [];
  if (!held)
    for (const [i, x] of DENIES.entries())
      said.push({ a: x.a, want: x.denies, got: await deniesSight(x.a, rp.ask(`deny-${i}`)) });
  let finished = false;
  rp.finish(() => {
    finished = true;
    const of = (want: boolean) => rows.filter((r) => r.want === want);
    const denied = (want: boolean) => said.filter((r) => r.want === want);
    return {
      line:
        `seen${held ? ' (held back)' : ''}: to the camera ${frac(of(true).filter((r) => r.ok).length, of(true).length)}, ` +
        `kept out ${frac(of(false).filter((r) => r.ok).length, of(false).length)}` +
        (held
          ? ''
          : `, denials told ${frac(denied(true).filter((r) => r.got).length, denied(true).length)}, others left ${frac(denied(false).filter((r) => !r.got).length, denied(false).length)}`),
      result: {
        wrong: [...rows.filter((r) => !r.ok), ...said.filter((r) => r.got !== r.want)],
        rows,
        said,
      },
    };
  });
  if (!finished) return;
  const share = (want: boolean) =>
    rows.filter((r) => r.want === want && r.ok).length / rows.filter((r) => r.want === want).length;
  expect(share(true)).toBeGreaterThanOrEqual(0.85);
  expect(share(false)).toBeGreaterThanOrEqual(0.9);
});
