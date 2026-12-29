/**
 * Repeats bench: the care words (care-cases.ts), each read ROUNDS times
 * with a sampler seed of its own. A run asks with one seed, so the same prompt always gets the same
 * reply: repeats without a seed each say nothing. The seed stands in the case's id ("s3/..."), and
 * ask.py takes it from there with --seed-from-id:
 *   bash bench/llm/run.sh repeats MODEL.litertlm OUT_DIR --seed-from-id
 */
import { decisionLabel } from '@/engine/decide-logic';
import { askLlm } from '@/engine/llm';

import { decideAsApp } from './as-app';
import { CARE } from './care-cases';
import { frac, Replay } from './replay';

jest.mock('@/engine/llm', () => ({
  askLlm: jest.fn(),
  sidePromptCold: () => false,
  sidePromptState: () => 'kept',
}));

const SEEDS = 10;

test('repeats', async () => {
  const rp = new Replay();
  let ask = rp.ask('none');
  // What was asked, so two commits can be compared by it.
  const asked: Record<string, string> = {};
  let current = '';
  jest.mocked(askLlm).mockImplementation(async (prompt, _image, _onText, opts) => {
    asked[`${current}#${rp.calls(current)}`] = `${opts?.system ?? ''}\n---\n${prompt}`;
    const text = await ask(prompt, opts?.system ?? '', opts?.maxTokens ?? 0);
    return { text } as Awaited<ReturnType<typeof askLlm>>;
  });
  const cases = CARE.map(([id, q, want]) => ({ id, q, want }));
  const right: Record<string, number> = {};
  for (let seed = 1; seed <= SEEDS; seed++)
    for (const c of cases) {
      current = `s${seed}/${c.id}`;
      ask = rp.ask(current);
      const { decision } = await decideAsApp(c.q);
      if (!rp.done(current)) continue;
      const ok = (c.want as string[]).includes(decisionLabel(decision));
      right[c.id] = (right[c.id] ?? 0) + (ok ? 1 : 0);
    }
  rp.finish(() => {
    const sum = cases.reduce((n, c) => n + right[c.id], 0);
    const always = cases.filter((c) => right[c.id] === SEEDS).length;
    return {
      line: `repeats, ${SEEDS} seeds: care words ${frac(sum, cases.length * SEEDS)} (always right ${always} of ${cases.length})`,
      result: {
        asked,
        log: cases.filter((c) => right[c.id] < SEEDS).map((c) => `${c.id} ${right[c.id]}/${SEEDS}`),
      },
    };
  });
});
