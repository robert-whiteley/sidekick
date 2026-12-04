/**
 * Designs tried for several requests in one sentence, where the sorter itself says so
 * (docs/BENCH.md; the kept design is in multi.ts). Sorter calls only:
 *   several   the sorter's catalog has a word, "several", for a compound request, and only then
 *             would the request be split (no extra pass for a single request);
 *   words     the sorter replies with a word for each thing asked.
 * Each on the cases of multi-cases.ts (is a compound request seen as one, a single left alone?)
 * and on the 202 routing cases, to see what the changed prompt costs single requests.
 */
import { decidePrompt, decisionLabel, parseClassify } from '@/engine/decide-logic';

import { MULTI_CASES } from './multi-cases';
import { isSeveral, ROUTING, SEVERAL_SYSTEM, TOOLS, wordLabels, WORDS_SYSTEM } from './multi-lib';
import { frac, Replay } from './replay';

jest.mock('@/engine/llm', () => ({
  askLlm: jest.fn(),
  sidePromptCold: () => false,
  sidePromptState: () => null,
}));

test('multi-sorter', async () => {
  const rp = new Replay();
  const several = (id: string, q: string) =>
    rp.ask(`several:${id}`)(decidePrompt(q), SEVERAL_SYSTEM, 5);
  const words = (id: string, q: string) => rp.ask(`words:${id}`)(decidePrompt(q), WORDS_SYSTEM, 16);
  const multi: { id: string; parts: number; several: string; words: string }[] = [];
  for (const c of MULTI_CASES)
    multi.push({
      id: c.id,
      parts: c.parts.length,
      several: (await several(c.id, c.q)).trim(),
      words: (await words(c.id, c.q)).trim(),
    });
  const routing: { id: string; several: string; words: string }[] = [];
  for (const r of ROUTING)
    routing.push({
      id: r.id,
      several: (await several(`r:${r.id}`, r.q)).trim(),
      words: (await words(`r:${r.id}`, r.q)).trim(),
    });

  rp.finish(() => {
    const compound = multi.filter((m) => m.parts > 1);
    const single = multi.filter((m) => m.parts === 1);
    const ok202 = (design: 'several' | 'words') =>
      ROUTING.filter((r, i) => {
        const reply = routing[i][design];
        const labels =
          design === 'words'
            ? wordLabels(reply)
            : [isSeveral(reply) ? 'several' : decisionLabel(parseClassify(reply, TOOLS))];
        // A routing case that is itself two things may be read as several.
        if (r.several && (labels.length > 1 || labels[0] === 'several')) return true;
        return labels.length === 1 && r.want.includes(labels[0]);
      }).length;
    return {
      line:
        `multi-sorter: "several" said for ${frac(compound.filter((m) => isSeveral(m.several)).length, compound.length)} ` +
        `compound requests and ${frac(single.filter((m) => isSeveral(m.several)).length, single.length)} ` +
        `single ones, the 202 routing cases with that line ${frac(ok202('several'), ROUTING.length)}; ` +
        `a word for each thing: the right number of words for ` +
        `${frac(compound.filter((m) => wordLabels(m.words).length === m.parts).length, compound.length)} ` +
        `compound and ${frac(single.filter((m) => wordLabels(m.words).length === 1).length, single.length)} ` +
        `single requests, the 202 routing cases ${frac(ok202('words'), ROUTING.length)}`,
      result: {
        misses: [
          ...multi
            .filter((m) => isSeveral(m.several) !== m.parts > 1)
            .map((m) => ({ id: m.id, several: m.several })),
          ...multi
            .filter((m) => wordLabels(m.words).length !== m.parts)
            .map((m) => ({ id: m.id, words: m.words })),
          ...routing
            .filter((r) => isSeveral(r.several))
            .map((r) => ({ id: r.id, several: r.several })),
        ],
        multi,
        routing,
      },
    };
  });
});
