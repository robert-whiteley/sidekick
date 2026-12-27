/**
 * Answers in words that tell of something done (src/engine/done-claim.ts plainClaim): a claim of
 * the app's own is caught, and what others did gets no correction. Each written answer goes
 * through the app's check; "before" is the same reading without the question who did it
 * (who-did-logic.ts), from the same replies. By name only (bench=whodid).
 */
import {
  claimsAction,
  parseClaim,
  plainClaim,
  WORDS_SYSTEM,
  wordsPrompt,
} from '@/engine/done-claim';

import { frac, Replay } from './replay';
import { CASES } from './whodid-cases';

test('whodid', async () => {
  const rp = new Replay();
  const rows: { id: string; who: string; held: boolean | 2; before: boolean; now: boolean | null; q: string; a: string }[] = []; // prettier-ignore
  for (const c of CASES) {
    if (c.held && process.env.BENCH_NO_HELD === '1') continue;
    const ask = rp.ask(c.id);
    const claims = await claimsAction(c.q, c.a, ask);
    const before = !!claims && parseClaim(await ask(wordsPrompt(c.q), WORDS_SYSTEM, 3)) !== true;
    rows.push({ ...c, before, now: await plainClaim(c.q, c.a, ask) });
  }
  rp.finish(() => {
    const part = (held: boolean | 2) =>
      (['before', 'now'] as const)
        .map((k) => {
          const of = (who: string) => rows.filter((r) => r.held === held && r.who === who);
          return `${k}: done by others and corrected ${frac(of('other').filter((r) => r[k] === true).length, of('other').length)}, own claims caught ${frac(of('app').filter((r) => r[k] === true).length, of('app').length)}`;
        })
        .join('; ');
    return {
      line: `whodid: held back (24 Dec): ${part(2)} | first held-back set, seen by now: ${part(true)} | seen: ${part(false)}`,
      result: {
        rows,
        log: rows.map((r) => `${r.id} before ${r.before} now ${r.now} | ${r.q} | ${r.a}`),
      },
    };
  });
});
