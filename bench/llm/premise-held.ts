/**
 * The premise check on its held-back set (premise-held2-cases.ts): written after the first set
 * had been scored and read (it is in premise.ts now) and before the check was changed for it;
 * scored once, on the final code. False and true premises, questions that state nothing, and
 * everyday things the source never mentions, in nine languages. How it is run: premise-run.ts.
 */
import { HELD2_FALSE, HELD2_NONE, HELD2_TRUE, HELD2_UNSAID } from './premise-held2-cases';
import { runPremise, type PremiseCase } from './premise-run';

const CASES: PremiseCase[] = [
  ...HELD2_FALSE.map(([id, lang, q, gold, source]) => ({ id, kind: 'false' as const, lang, q, gold, source })),
  ...HELD2_TRUE.map(([id, lang, q, premise, gold, source]) => ({ id, kind: 'true' as const, lang, q, premise, gold, source })),
  ...HELD2_NONE.map(([id, lang, q, gold, source]) => ({ id, kind: 'none' as const, lang, q, gold, source })),
  ...HELD2_UNSAID.map(([id, lang, q, premise, source]) => ({ id, kind: 'unsaid' as const, lang, q, premise, source })),
]; // prettier-ignore

test('premise-held', async () => {
  await runPremise('premise held-back', CASES);
});
