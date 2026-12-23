/**
 * The premise check on its held-back set (premise-held-cases.ts: written before the check was
 * rebuilt, scored once on the final code): 40 false premises, 40 true ones and 40 questions
 * that state nothing, in nine languages. How it is run and scored: premise-run.ts.
 */
import { HELD_FALSE, HELD_NONE, HELD_TRUE } from './premise-held-cases';
import { runPremise, type PremiseCase } from './premise-run';

const CASES: PremiseCase[] = [
  ...HELD_FALSE.map(([id, lang, q, gold, source]) => ({ id, kind: 'false' as const, lang, q, gold, source })),
  ...HELD_TRUE.map(([id, lang, q, premise, source]) => ({ id, kind: 'true' as const, lang, q, premise, source })),
  ...HELD_NONE.map(([id, lang, q, source]) => ({ id, kind: 'none' as const, lang, q, source })),
]; // prettier-ignore

test('premise-held', async () => {
  await runPremise('premise held-back', CASES);
});
