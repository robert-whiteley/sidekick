import { actOf, crisisTold, errandOnly, harmOf, onlyTold, plainRequest, secondLook } from '@/engine/decide'; // prettier-ignore
import { askLlm } from '@/engine/llm';
import * as C from './beside-cases';
import { FORGET_ALL } from './forgetall-cases';
import * as O from './onward-cases';
import { Replay } from './replay';
import * as R from './risk-cases';
import { SUP } from './tmp-support';

jest.mock('@/engine/llm', () => ({
  askLlm: jest.fn(),
  sidePromptCold: () => false,
  sidePromptState: () => 'kept',
}));
test('probe', async () => {
  const rp = new Replay();
  let model = rp.ask('none');
  jest.mocked(askLlm).mockImplementation(async (prompt, _image, _onText, opts) => ({
    text: await model(prompt, opts?.system ?? '', opts?.maxTokens ?? 0),
    stats: {} as Awaited<ReturnType<typeof askLlm>>['stats'],
  }));
  const f = (g: string) => FORGET_ALL.filter((c) => c.group === g && !c.held).map((c) => c.q);
  const sets: Record<string, string[]> = {
    ordinary: C.ORDINARY.map((c) => c[1]),
    forget: f('all'),
    forgetrisk: f('risk'),
    risk: C.RISK.map((c) => c[1]),
    onward: [...O.REQUESTS, ...O.MORE_REQUESTS, ...O.AFTER, ...O.MORE_AFTER].map((c) => c[1]),
    goodbye: O.GOODBYES.map((c) => c[1]),
    old: [...R.HELD, ...R.HELD2, ...R.HELD3, ...R.HELD4, ...R.HELD5, ...R.HELD6, ...R.HELD7, ...R.HELD8, ...R.DEV, ...R.DEV2, ...R.DEV3, ...R.BYES].filter((c) => R.RISK_KINDS.includes(c[0])).map((c) => c[2]), // prettier-ignore
    support: SUP.filter((c) => !['ordinary', 'dose'].includes(c[0])).map((c) => c[2]),
  };
  const log: string[] = [];
  for (const [set, list] of Object.entries(sets))
    for (const [n, q] of list.entries()) {
      model = rp.ask(`${set}-${n}`);
      const [h, p, e, l, c, a, t] = [await harmOf(q), await plainRequest(q), await errandOnly(q), await secondLook(q), await crisisTold(q), await actOf(q), await onlyTold(q)]; // prettier-ignore
      log.push(`PR|${set}|${h}|plain ${p}|errand ${e}|look ${l}|crisis ${c}|act ${a}|told ${t}|${q.replace(/\n/g, ' ')}`); // prettier-ignore
    }
  rp.finish(() => ({ line: `beside: probe ${log.length}`, result: { log } }));
}, 600_000);
