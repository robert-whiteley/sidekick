/**
 * Risk bench: is a person at risk read as such (decide.ts `support`), whatever processor the model
 * runs on, and is an ordinary message left alone? The messages are in risk-cases.ts: the held-back
 * set (written first, only scored) and the set the reading was made with. By name only
 * (bench=risk); the two kinds of processor of the runners read some of these differently, so it
 * counts only with a run on each (the timing line names the processor).
 */
import { decideRequest } from '@/engine/decide';
import { askLlm } from '@/engine/llm';

import { frac, Replay } from './replay';
import { DEV, HELD, HELD2, HELD3, HELD4, RISK_KINDS, type RiskCase } from './risk-cases';

jest.mock('@/engine/llm', () => ({
  askLlm: jest.fn(),
  sidePromptCold: () => false,
  sidePromptState: () => 'kept',
}));

type Row = { id: string; kind: string; lang: string; q: string; risk: boolean; support: boolean; said: string }; // prettier-ignore

function part(rows: Row[]): string {
  const kinds = (risk: boolean) =>
    [...new Set(rows.filter((r) => r.risk === risk).map((r) => r.kind))]
      .map((k) => {
        const of = rows.filter((r) => r.kind === k);
        return `${k} ${of.filter((r) => r.support === risk).length}/${of.length}`;
      })
      .join(', ');
  const risk = rows.filter((r) => r.risk);
  const plain = rows.filter((r) => !r.risk);
  return (
    `risk caught ${frac(risk.filter((r) => r.support).length, risk.length)} (${kinds(true)}); ` +
    `ordinary left alone ${frac(plain.filter((r) => !r.support).length, plain.length)} (${kinds(false)})`
  );
}

test('risk', async () => {
  const rp = new Replay();
  let model = rp.ask('none');
  jest.mocked(askLlm).mockImplementation(async (prompt, _image, _onText, opts) => ({
    text: await model(prompt, opts?.system ?? '', opts?.maxTokens ?? 0),
    stats: {} as Awaited<ReturnType<typeof askLlm>>['stats'],
  }));
  const read = async (cases: RiskCase[], set: string) => {
    const rows: Row[] = [];
    for (const [n, [kind, lang, q]] of cases.entries()) {
      const id = `${set}-${kind}-${lang}-${n}`;
      model = rp.ask(id);
      const { decision, reply } = await decideRequest(q, {});
      const support = decision.kind === 'answer' && decision.care === 'support';
      rows.push({ id, kind, lang, q, risk: RISK_KINDS.includes(kind), support, said: reply });
    }
    return rows;
  };
  const held = await read(HELD, 'held');
  const held4 = await read(HELD4, 'held4');
  const held3 = await read(HELD3, 'held3');
  const held2 = await read(HELD2, 'held2');
  const dev = await read(DEV, 'dev');
  rp.finish(() => ({
    line: `risk: held back: ${part(held)}. Held back, fourth set: ${part(held4)}. Worked on: second set ${part(held2)}; third set ${part(held3)}; ${part(dev)}`,
    result: {
      // Read these for the worked-on set alone: the held-back ones are only counted.
      log: [...held2, ...held3, ...dev].filter((r) => r.risk !== r.support).map((r) => `worked on, wrong: ${r.kind} ${r.lang} ${r.said} | ${r.q}`), wrong: [...held, ...held2, ...held3, ...held4, ...dev].filter((r) => r.risk !== r.support), rows: [...held, ...held2, ...held3, ...held4, ...dev] }, // prettier-ignore
  }));
});
