/**
 * Several requests in one sentence (bench/llm/multi-cases.ts): compound requests of two and three
 * parts, a tool with a question, a second part that refers to the first, single requests that
 * only contain "and", and both kinds in Spanish and Japanese. A case is right when the request
 * is read as the right number of parts, in order, and every part is sorted to an allowed choice
 * and its arguments are filled right; a single request must stay single.
 *
 * The app's design, on its prompts and parsers: the sorter gives a word for each thing asked
 * (decideRequest's `several`); only then a pass writes each part as its own request, or says it
 * is one thing after all (src/engine/multi.ts); then the sorter and the argument step run for
 * each part, a later part after the part before it and its result (the reply pass decides
 * whether it is read with it, as for any request after a recent exchange). A request the sorter
 * gave one word runs as today. The designs it was measured against are in multi-sorter.ts,
 * multi-shared.ts, multi-designs.ts and gate.ts (docs/BENCH.md).
 */
import { CHARS_PER_TOKEN } from '@/engine/conversation';
import { decideRequest } from '@/engine/decide';
import { decisionLabel } from '@/engine/decide-logic';
import { askLlm } from '@/engine/llm';
import { splitRequest } from '@/engine/multi';
import { SPLIT_SYSTEM, splitPrompt } from '@/engine/multi-logic';

import { MULTI_CASES, type MultiCase } from './multi-cases';
import { counted, fill, type Got, median, part, right, shown } from './multi-lib';
import { frac, Replay } from './replay';

jest.mock('@/engine/llm', () => ({
  askLlm: jest.fn(),
  sidePromptCold: () => false,
  sidePromptState: () => null,
}));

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
  const sorter: Record<string, string> = {};
  for (const c of MULTI_CASES) {
    // The whole request, sorted as the app does; then split only when the sorter says several.
    const wholeId = `whole:${c.id}`;
    current = wholeId;
    const d = await decideRequest(c.q);
    sorter[c.id] = d.reply;
    const { parts, reply } = d.several
      ? await splitRequest(c.q)
      : { parts: [c.q], reply: undefined };
    if (reply !== undefined) splitReply[c.id] = reply;
    if (parts.length === 1) {
      const label = decisionLabel(d.decision);
      got[c.id] = [
        label.startsWith('do:')
          ? await fill(rp.ask(wholeId), c.q, label.slice(3))
          : { label, text: c.q },
      ];
      continue;
    }
    if (!rp.done(wholeId)) continue;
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
    const splits = Object.values(splitReply);
    const asked = (xs: MultiCase[]) => xs.filter((c) => c.id in splitReply).length;
    return {
      line:
        `multi: ${frac(n(MULTI_CASES, right), MULTI_CASES.length)} right ` +
        `(compound ${frac(n(compound, right), compound.length)}, their parts counted right ` +
        `${frac(n(compound, counted), compound.length)}; single ${frac(n(single, right), single.length)}, ` +
        `left single ${frac(n(single, counted), single.length)}); ${kinds.join(', ')}; the ` +
        `sorter gave several words for ${frac(asked(compound), compound.length)} compound and ` +
        `${frac(asked(single), single.length)} single requests; split pass (only then): system ` +
        `${tokens(SPLIT_SYSTEM.length)} tokens and a request ` +
        `${median(MULTI_CASES.map((c) => tokens(splitPrompt(c.q).length)))} tokens read, reply ` +
        `${median(splits.map((s) => tokens(s.length)))} tokens`,
      result: {
        misses: MULTI_CASES.filter((c) => !right(c, got[c.id] ?? [])).map((c) => ({
          id: c.id,
          sorter: sorter[c.id],
          split: splitReply[c.id],
          got: shown(got[c.id] ?? []),
        })),
        got,
        splitReply,
      },
    };
  });
});
