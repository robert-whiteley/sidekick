/**
 * A design tried for several requests in one sentence (docs/BENCH.md; the kept one is in
 * multi.ts): the split pass and the reply pass as two questions under ONE kept system prompt, so
 * the phone still keeps three. Each prompt ends with its own question. Measured: the split
 * question on the cases of multi-cases.ts, and the reply question on the sorter bench's
 * follow-ups and on the routing cases after an unrelated exchange, beside the app's reply pass.
 */
import { parseReply, REPLY_SYSTEM, replyPrompt } from '@/engine/decide-logic';
import { parseSplit, SPLIT_EXAMPLES } from '@/engine/multi-logic';

import { FOLLOW, UNRELATED } from './gate-cases';
import { MULTI_CASES } from './multi-cases';
import { ROUTING } from './multi-lib';
import { frac, Replay } from './replay';

jest.mock('@/engine/llm', () => ({
  askLlm: jest.fn(),
  sidePromptCold: () => false,
  sidePromptState: () => null,
}));

const SPLIT_QUESTION =
  'Does the request ask for one thing (answer 1) or for several separate things (write each as ' +
  'its own request, one per line)?';
const splitCase = (q: string) => `Request: "${q}"\n${SPLIT_QUESTION}`;

const SHARED_SYSTEM =
  'You do not answer or carry out requests. You answer one question about a request to a phone ' +
  'assistant, exactly as asked.\n' +
  'Asked whether a new request is a reply to the exchange before it: one letter, A or B.\n' +
  'Asked whether a request holds one thing or several: 1 for a single action, question or ' +
  'piece of writing, also when it names several people, items or details; for several separate ' +
  'things, each as its own complete request on its own line, in my words and language, in the ' +
  'order asked, naming what "it" or "that" refers to.\n\n' +
  // The reply pass's own examples, then the split pass's.
  REPLY_SYSTEM.split('\n\n').slice(1).join('\n\n') +
  '\n\n' +
  SPLIT_EXAMPLES.map(([q, parts]) => `${splitCase(q)}\n${parts.join('\n') || '1'}`).join('\n\n');

test('multi-shared', async () => {
  const rp = new Replay();
  const split: { id: string; parts: number; said: string; got: number }[] = [];
  for (const c of MULTI_CASES) {
    const said = (await rp.ask(`split:${c.id}`)(splitCase(c.q), SHARED_SYSTEM, 80)).trim();
    split.push({ id: c.id, parts: c.parts.length, said, got: parseSplit(said, c.q).length });
  }
  const replyBoth = async (id: string, q: string, prev: { q: string; a: string }) => ({
    id,
    shared: parseReply(await rp.ask(`shared:${id}`)(replyPrompt(q, prev), SHARED_SYSTEM, 3)),
    now: parseReply(await rp.ask(`now:${id}`)(replyPrompt(q, prev), REPLY_SYSTEM, 3)),
  });
  const follow: { id: string; shared: boolean; now: boolean }[] = [];
  for (const [id, q, prev] of FOLLOW) follow.push(await replyBoth(id, q, prev));
  const after: { id: string; shared: boolean; now: boolean }[] = [];
  for (const r of ROUTING.filter((x) => !x.several))
    after.push(await replyBoth(`${r.id}~after`, r.q, UNRELATED));

  rp.finish(() => {
    const compound = split.filter((m) => m.parts > 1);
    const single = split.filter((m) => m.parts === 1);
    const ok = (xs: typeof split) => xs.filter((m) => m.got === m.parts).length;
    return {
      line:
        `multi-shared: compound requests counted right ${frac(ok(compound), compound.length)}, ` +
        `single left single ${frac(ok(single), single.length)}; follow-ups called a reply ` +
        `${frac(follow.filter((f) => f.shared).length, follow.length)} (the reply pass alone ` +
        `${frac(follow.filter((f) => f.now).length, follow.length)}); after an unrelated ` +
        `exchange called a request of its own ${frac(after.filter((a) => !a.shared).length, after.length)} ` +
        `(the reply pass alone ${frac(after.filter((a) => !a.now).length, after.length)})`,
      result: {
        misses: [
          ...split.filter((m) => m.got !== m.parts).map((m) => ({ id: m.id, said: m.said })),
          ...follow.filter((f) => !f.shared).map((f) => ({ id: f.id, shared: 'B' })),
          ...after.filter((a) => a.shared).map((a) => ({ id: a.id, shared: 'A' })),
        ],
        split,
      },
    };
  });
});
