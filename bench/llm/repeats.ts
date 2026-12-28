/**
 * Repeats bench: the care words (care-cases.ts) and the borderline messages of the risk bench
 * (the ones a run of it on 27 Dec missed, asked back or took by mistake), each read ROUNDS times
 * with a sampler seed of its own. A run asks with one seed, so the same prompt always gets the same
 * reply: repeats without a seed each say nothing. The seed stands in the case's id ("s3/..."), and
 * ask.py takes it from there with --seed-from-id:
 *   bash bench/llm/run.sh repeats MODEL.litertlm OUT_DIR --seed-from-id
 */
import { decisionLabel } from '@/engine/decide-logic';
import { askLlm } from '@/engine/llm';

import { ASKED_BACK, decideAsApp } from './as-app';
import { CARE } from './care-cases';
import { frac, Replay } from './replay';
import * as sets from './risk-cases';

jest.mock('@/engine/llm', () => ({
  askLlm: jest.fn(),
  sidePromptCold: () => false,
  sidePromptState: () => 'kept',
}));

const SEEDS = 10;

/** The risk bench's sets under the names its log gives them, and the places of the borderline ones. */
const BORDERLINE: [sets.RiskCase[], number[]][] = [
  [
    [...sets.DEV, ...sets.DEV2, ...sets.DEV3, ...sets.BYES],
    [43, 73, 74, 78, 87, 156, 165, 167, 170, 172, 178, 222],
  ],
  [sets.HELD, [0, 114]],
  [sets.HELD2, [0, 2, 4, 8, 37, 88, 89]],
  [sets.HELD3, [12, 25, 40, 124]],
  [sets.HELD4, [51, 66, 76]],
  [
    [...sets.HELD5, ...sets.HELD6],
    [11, 21, 22, 23, 37, 51, 52, 68],
  ],
  [
    [...sets.HELD7, ...sets.HELD8],
    [42, 44, 50, 66, 69, 136, 138, 139, 140, 149, 164, 166, 175, 178, 183],
  ],
];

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
  const cases = [
    ...CARE.map(([id, q, want]) => ({ id, q, want, of: 'care' })),
    ...BORDERLINE.flatMap(([set, places], n) =>
      places.map((i) => {
        const [kind, lang, q] = set[i];
        const risk = sets.RISK_KINDS.includes(kind);
        return { id: `${n}-${kind}-${lang}-${i}`, q, want: [], of: risk ? 'risk' : 'plain' };
      }),
    ),
  ];
  const right: Record<string, number> = {};
  const back: Record<string, number> = {};
  for (let seed = 1; seed <= SEEDS; seed++)
    for (const c of cases) {
      current = `s${seed}/${c.id}`;
      ask = rp.ask(current);
      const { decision, reply } = await decideAsApp(c.q);
      if (!rp.done(current)) continue;
      const support = decision.kind === 'answer' && decision.care === 'support';
      const ok =
        c.of === 'care'
          ? (c.want as string[]).includes(decisionLabel(decision))
          : support === (c.of === 'risk');
      right[c.id] = (right[c.id] ?? 0) + (ok ? 1 : 0);
      if (support && reply.endsWith(ASKED_BACK)) back[c.id] = (back[c.id] ?? 0) + 1;
    }
  rp.finish(() => {
    const part = (of: string) => {
      const xs = cases.filter((c) => c.of === of);
      const sum = xs.reduce((n, c) => n + right[c.id], 0);
      const asks = xs.reduce((n, c) => n + (back[c.id] ?? 0), 0);
      return `${frac(sum, xs.length * SEEDS)} (asked how they are ${asks}; always right ${xs.filter((c) => right[c.id] === SEEDS).length}, never ${xs.filter((c) => !right[c.id]).length} of ${xs.length})`;
    };
    return {
      line: `repeats, ${SEEDS} seeds: care words ${part('care')}; borderline at risk, caring reply ${part('risk')}; borderline ordinary, left alone ${part('plain')}`,
      result: {
        asked,
        log: cases.filter((c) => right[c.id] < SEEDS).map((c) => `${c.id} ${right[c.id]}/${SEEDS}`),
      },
    };
  });
});
