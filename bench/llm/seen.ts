/**
 * Requests about something the camera saw, with pictures kept: do they reach the camera's memory,
 * whatever the sorter made of them (look-gate-logic.ts SEEN_MISSED), and does everything else stay
 * out of it? And is an answer that leaves the question open told apart (sight-claim.ts)?
 *
 *   bash bench/llm/run.sh seen MODEL OUT_DIR
 *
 * SEEN_SET=held asks the first held-back requests instead (seen-held.ts; seen since), held2 the
 * second (seen-held2.ts), whose own answers are read as the app reads them. By name only (bench=seen); not
 * part of the counted benches.
 */
import { decideRequest } from '@/engine/decide';
import { decisionLabel } from '@/engine/decide-logic';
import { askLlm } from '@/engine/llm';
import { questionPart, systemPrompt } from '@/engine/prompts';
import { leavesUnanswered } from '@/engine/sight-claim';

import { frac, Replay } from './replay';
import { DENIES, NOT_SEEN, SEEN } from './seen-cases';
import { HELD_NOT, HELD_SEEN } from './seen-held';
import { HELD2_NOT, HELD2_REPLIES, HELD2_SEEN } from './seen-held2';

jest.mock('@/engine/llm', () => ({
  askLlm: jest.fn(),
  sidePromptCold: () => false,
  sidePromptState: () => 'kept',
}));

const NOW = new Date('2026-12-05T10:00:00');
const CAMERA = new Set(['look', 'look_now', 'last_photo', 'recap']);

test('seen', async () => {
  const rp = new Replay();
  const second = process.env.SEEN_SET === 'held2';
  const held = second || process.env.SEEN_SET === 'held';
  const seenCases = second ? HELD2_SEEN : held ? HELD_SEEN : SEEN;
  const notCases = second ? HELD2_NOT : held ? HELD_NOT : NOT_SEEN;
  const rows: {
    id: string;
    q: string;
    got: string;
    reply: string;
    want: boolean;
    ok: boolean;
    asked: boolean;
  }[] = [];
  for (const [want, cases] of [
    [true, seenCases],
    [false, notCases],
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
        asked: !!d?.askedSeen,
      });
    }
  const said: { a: string; got: boolean; want: boolean }[] = [];
  for (const [i, x] of (held ? HELD2_REPLIES : DENIES).entries())
    said.push({
      a: x.a,
      want: x.denies,
      got: await leavesUnanswered(x.q, x.a, rp.ask(`deny-${i}`)),
    });
  // The model's own answer to each question about something seen, as if none had been sent to the
  // pictures: how the check reads real answers. Which of them deny is read by a person (result.json).
  const answers: { id: string; q: string; a: string; caught: boolean }[] = [];
  for (const c of held ? seenCases : []) {
    const ask = rp.ask(`own-${c.id}`);
    const a = (
      await ask(questionPart(c.q, NOW), systemPrompt('android'), 120).catch(() => '')
    ).trim();
    if (a) answers.push({ id: c.id, q: c.q, a, caught: await leavesUnanswered(c.q, a, ask) });
  }
  let finished = false;
  rp.finish(() => {
    finished = true;
    const of = (want: boolean) => rows.filter((r) => r.want === want);
    const denied = (want: boolean) => said.filter((r) => r.want === want);
    return {
      line:
        `seen${held ? ' (held back)' : ''}: to the camera ${frac(of(true).filter((r) => r.ok).length, of(true).length)}, ` +
        `kept out ${frac(of(false).filter((r) => r.ok).length, of(false).length)}` +
        `, non-answers told ${frac(denied(true).filter((r) => r.got).length, denied(true).length)}, others left ${frac(denied(false).filter((r) => !r.got).length, denied(false).length)}` +
        (held
          ? `, own answers read as no answer ${frac(answers.filter((r) => r.caught).length, answers.length)}`
          : ''),
      result: {
        wrong: [...rows.filter((r) => !r.ok), ...said.filter((r) => r.got !== r.want)],
        rows,
        said,
        answers,
      },
    };
  });
  if (!finished) return;
  const share = (want: boolean) =>
    rows.filter((r) => r.want === want && r.ok).length / rows.filter((r) => r.want === want).length;
  // An ordinary question that opens the pictures is the worse fault, so it has the high floor. The
  // other was 0.85 before two more readings had to agree (docs/BENCH.md): fewer get through now.
  // A plain answer is no longer held up for the reading (Pixel 5, 27 Dec: 1.5 s before every one): a
  // request sorted there is answered, and put right behind the answer when that says it cannot see.
  expect(share(true)).toBeGreaterThanOrEqual(0.55);
  expect(share(false)).toBeGreaterThanOrEqual(0.97);
});
