/**
 * Several requests in one sentence (bench/llm/multi-cases.ts): compound requests of two and three
 * parts, a tool with a question, a second part that refers to the first, single requests that
 * only contain "and", and both kinds in Spanish and Japanese. A case is right when the request
 * is read as the right number of parts, in order, and every part is sorted to an allowed choice
 * and its arguments are filled right; a single request must stay single.
 *
 * The app's design, on its prompts and parsers: a short pass says "1" or writes each part as its
 * own request (src/engine/multi.ts), then the sorter and the argument step run for each part, a
 * later part after the part before it and its result (the reply pass decides whether it is read
 * with it, as for any request after a recent exchange). The designs it was measured against are
 * in multi-sorter.ts, multi-shared.ts, multi-designs.ts and gate.ts (docs/BENCH.md).
 */
import { CHARS_PER_TOKEN } from '@/engine/conversation';
import { askLlm } from '@/engine/llm';
import { splitRequest } from '@/engine/multi';
import { SPLIT_SYSTEM, splitPrompt } from '@/engine/multi-logic';

import { MULTI_CASES, type MultiCase } from './multi-cases';
import { counted, type Got, median, part, right, shown } from './multi-lib';
import { frac, Replay } from './replay';

jest.mock('@/engine/llm', () => ({ askLlm: jest.fn() }));

const tokens = (chars: number) => Math.ceil(chars / CHARS_PER_TOKEN);

test('multi', async () => {
  const rp = new Replay();
  let current = '';
  jest.mocked(askLlm).mockImplementation(async (prompt, _image, _onText, opts) => {
    const text = await rp.ask(current)(prompt, opts?.system ?? '', opts?.maxTokens ?? 0);
    return { text } as Awaited<ReturnType<typeof askLlm>>;
  });
  const got: Record<string, Got[]> = {};
  const splitReply: Record<string, string> = {};
  for (const c of MULTI_CASES) {
    const splitId = `split:${c.id}`;
    current = splitId;
    const { parts, reply } = await splitRequest(c.q);
    splitReply[c.id] = reply;
    if (!rp.done(splitId)) continue;
    got[c.id] = [];
    for (let i = 0; i < parts.length; i++) {
      const prev = i ? { q: parts[i - 1], a: c.parts[i - 1]?.said ?? 'Done.' } : undefined;
      got[c.id].push(
        await part(rp, `part:${c.id}:${i}`, parts[i], prev, 'reply', (id) => (current = id)),
      );
    }
  }

  rp.finish(() => {
    const compound = MULTI_CASES.filter((c) => c.parts.length > 1);
    const single = MULTI_CASES.filter((c) => c.parts.length === 1);
    const n = (xs: MultiCase[], f: (c: MultiCase, x: Got[]) => boolean) =>
      xs.filter((c) => f(c, got[c.id] ?? [])).length;
    const kinds = [...new Set(MULTI_CASES.map((c) => c.kind))].map((k) => {
      const xs = MULTI_CASES.filter((c) => c.kind === k);
      return `${k} ${frac(n(xs, right), xs.length)}`;
    });
    const replyTokens = (xs: MultiCase[]) => median(xs.map((c) => tokens(splitReply[c.id].length)));
    return {
      line:
        `multi: ${frac(n(MULTI_CASES, right), MULTI_CASES.length)} right ` +
        `(compound ${frac(n(compound, right), compound.length)}, their parts counted right ` +
        `${frac(n(compound, counted), compound.length)}; single ${frac(n(single, right), single.length)}, ` +
        `left single ${frac(n(single, counted), single.length)}); ${kinds.join(', ')}; split pass: ` +
        `system ${tokens(SPLIT_SYSTEM.length)} tokens kept, a request ` +
        `${median(MULTI_CASES.map((c) => tokens(splitPrompt(c.q).length)))} tokens read, reply ` +
        `${replyTokens(single)} tokens (single) or ${replyTokens(compound)} (compound)`,
      result: {
        misses: MULTI_CASES.filter((c) => !right(c, got[c.id] ?? [])).map((c) => ({
          id: c.id,
          split: splitReply[c.id],
          got: shown(got[c.id] ?? []),
        })),
        got,
        splitReply,
      },
    };
  });
});
