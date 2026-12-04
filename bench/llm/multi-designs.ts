/**
 * Designs tried for several requests in one sentence, end to end with the argument step
 * (docs/BENCH.md; the kept design is in multi.ts), scored like multi.ts:
 *   words    the sorter replies with a word for each thing; each tool's arguments are filled
 *            from the whole request;
 *   list     the sorter picks one tool as today and the argument step may return a list;
 *   reply    the split pass asked of every request (before the sorter, as its own kept prompt);
 *            a later part is read with the part before it when the reply pass says so;
 *   always   the same, but a later part always gets the part before it (sorter and
 *            arguments), with no reply pass;
 *   fill     the same, but only its arguments get the part before it.
 */
import { decideRequest } from '@/engine/decide';
import { decidePrompt, decisionLabel } from '@/engine/decide-logic';
import { askLlm } from '@/engine/llm';
import { splitRequest } from '@/engine/multi';

import { MULTI_CASES, type MultiCase } from './multi-cases';
import {
  counted,
  fill,
  fillList,
  type Got,
  part,
  right,
  shown,
  wordLabels,
  WORDS_SYSTEM,
} from './multi-lib';
import { frac, Replay } from './replay';

jest.mock('@/engine/llm', () => ({
  askLlm: jest.fn(),
  sidePromptCold: () => false,
  sidePromptState: () => null,
}));

test('multi-designs', async () => {
  const rp = new Replay();
  let current = '';
  jest.mocked(askLlm).mockImplementation(async (prompt, _image, _onText, opts) => {
    const text = await rp.ask(current)(prompt, opts?.system ?? '', opts?.maxTokens ?? 0);
    return { text } as Awaited<ReturnType<typeof askLlm>>;
  });
  const DESIGNS = ['words', 'list', 'reply', 'always', 'fill'] as const;
  const got: Record<string, Record<string, Got[]>> = {
    words: {},
    list: {},
    reply: {},
    always: {},
    fill: {},
  };
  for (const c of MULTI_CASES) {
    const words = rp.ask(`words:${c.id}`);
    got.words[c.id] = [];
    for (const label of wordLabels(await words(decidePrompt(c.q), WORDS_SYSTEM, 16)))
      got.words[c.id].push(
        label.startsWith('do:') ? await fill(words, c.q, label.slice(3)) : { label },
      );

    const listId = `list:${c.id}`;
    current = listId;
    const d = decisionLabel((await decideRequest(c.q)).decision);
    got.list[c.id] = d.startsWith('do:')
      ? await fillList(rp.ask(listId), c.q, d.slice(3))
      : [{ label: d }];

    const splitId = `split:${c.id}`;
    current = splitId;
    const { parts } = await splitRequest(c.q);
    if (!rp.done(splitId)) continue;
    const set = (id: string) => (current = id);
    const first = await part(rp, `part:${c.id}:0`, parts[0], undefined, 'reply', set);
    for (const how of ['reply', 'always', 'fill'] as const) {
      got[how][c.id] = [first];
      for (let i = 1; i < parts.length; i++) {
        const prev = { q: parts[i - 1], a: c.parts[i - 1]?.said ?? 'Done.' };
        got[how][c.id].push(await part(rp, `${how}:${c.id}:${i}`, parts[i], prev, how, set));
      }
    }
  }

  rp.finish(() => {
    const compound = MULTI_CASES.filter((c) => c.parts.length > 1);
    const single = MULTI_CASES.filter((c) => c.parts.length === 1);
    const score = (design: string) => {
      const n = (xs: MultiCase[], f: (c: MultiCase, x: Got[]) => boolean) =>
        xs.filter((c) => f(c, got[design][c.id] ?? [])).length;
      return (
        `${design} ${frac(n(MULTI_CASES, right), MULTI_CASES.length)} ` +
        `(compound ${frac(n(compound, right), compound.length)}, counted ` +
        `${frac(n(compound, counted), compound.length)}; single ${frac(n(single, right), single.length)}, ` +
        `left single ${frac(n(single, counted), single.length)})`
      );
    };
    return {
      line: `multi-designs: ${DESIGNS.map(score).join('; ')}`,
      result: {
        misses: DESIGNS.flatMap((design) =>
          MULTI_CASES.filter((c) => !right(c, got[design][c.id] ?? [])).map((c) => ({
            design,
            id: c.id,
            got: shown(got[design][c.id] ?? []),
          })),
        ),
        got,
      },
    };
  });
});
