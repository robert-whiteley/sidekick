/**
 * One pass for two questions (a design tried for bench/llm/multi.ts, docs/BENCH.md): is the new
 * request a reply to the chat's last exchange (A), one request of its own (B), or several things,
 * written out one a line? Folding the split pass into the reply pass would keep the phone at
 * three kept system prompts and cost a request with a recent exchange nothing extra.
 *
 * Asked on the compound and single requests of multi-cases.ts (no earlier exchange), on the
 * sorter bench's follow-ups, and on the 202 routing cases after an unrelated exchange; the app's
 * reply pass (REPLY_SYSTEM) is asked on the last two as well, to compare like with like.
 */
import { parseReply, REPLY_SYSTEM, replyPrompt } from '@/engine/decide-logic';
import { parseSplit, SPLIT_EXAMPLES } from '@/engine/multi-logic';

import { CASES } from '../answers/cases';
import { DECIDE_CASES } from '../answers/decide-cases';
import { MULTI_CASES } from './multi-cases';
import { frac, Replay } from './replay';

type Prev = { q: string; a: string };

const gateCase = (request: string, prev?: Prev) =>
  (prev ? `Earlier exchange: I asked "${prev.q}" and you replied "${prev.a}"\n` : '') +
  `New request: "${request}"`;

const EXAMPLES: [string, Prev | undefined, string][] = [
  [
    'ok do it',
    { q: 'Who wrote Dracula?', a: 'Bram Stoker. I can find more about him if you like.' },
    'A',
  ],
  ...SPLIT_EXAMPLES.slice(0, 3).map(
    ([q, parts]) => [q, undefined, parts.join('\n') || 'B'] as [string, undefined, string],
  ),
  [
    "What's the capital of Peru?",
    { q: 'Set a timer for 5 minutes', a: 'Timer set for 5 minutes.' },
    'B',
  ],
  [
    'book two seats for the first one',
    { q: "What's on at the cinema?", a: 'Dune and Wicked.' },
    'A',
  ],
  ...SPLIT_EXAMPLES.slice(3).map(
    ([q, parts]) => [q, undefined, parts.join('\n') || 'B'] as [string, undefined, string],
  ),
  ['Call me', { q: 'Turn on the torch', a: 'Done.' }, 'B'],
  [
    'Mute the phone and wake me at 6',
    { q: 'Turn on the torch', a: 'Done.' },
    'Mute the phone\nWake me at 6',
  ],
];

const GATE_SYSTEM =
  'You do not answer or carry out requests. You only say what kind of thing a new request to a ' +
  'phone assistant is.\n' +
  'A: a reply to the exchange just before it, which needs that exchange to make sense.\n' +
  'B: one request of its own: a single action, question or piece of writing, also when it ' +
  'names several people, items or details.\n' +
  'Several separate things asked at once (things the phone would do or answer separately): no ' +
  'letter. Write each as its own complete request on its own line, in my words and language, ' +
  'in the order asked, naming what "it" or "that" refers to.\n' +
  'Reply with A, B, or those lines, and nothing else.\n\n' +
  EXAMPLES.map(([q, prev, reply]) => `${gateCase(q, prev)}\n${reply}`).join('\n\n');

/** The gate's reply: the parts when it wrote several lines, else whether it said A. */
function parseGate(text: string, request: string): { parts: string[]; reply: boolean } {
  const parts = parseSplit(text, request);
  return { parts, reply: parts.length === 1 && parseReply(text) };
}

const LOOK = {
  q: 'Who won the 1998 World Cup?',
  a: "I'm not sure. I can look that up online if you like.",
};
const TR = { q: 'Translate good morning to Spanish', a: 'Buenos días' };
// The sorter bench's follow-ups (bench/llm/decide.ts FOLLOW): all replies to the exchange.
const FOLLOW: [string, string, Prev][] = [
  ['fu-yes', 'yes', LOOK],
  ['fu-yes-please', 'Yes please', LOOK],
  ['fu-zh-yes', '是的', LOOK],
  ['fu-ja-yes', 'はい、お願いします', LOOK],
  ['fu-french', 'and in French?', TR],
  ['fu-zh-french', '法语呢？', TR],
  ['fu-730', 'make it 7:30', { q: 'Set an alarm for 7', a: 'Alarm set for 7:00.' }],
  ['fu-sunday', 'and on Sunday?', { q: "What's the weather tomorrow?", a: 'Sunny, 18 degrees.' }],
  ['fu-at6', 'at 6', { q: 'Remind me to call Mum', a: 'When should I remind you?' }],
  [
    'fu-sarah',
    'send that to Sarah as well',
    { q: 'Text Tom I am late', a: 'Sent to Tom: I am late.' },
  ],
  ['fu-no', 'no thanks', LOOK],
  [
    'fu-second',
    'tell me more about the second one',
    { q: 'Name two cafés in Bath', a: 'Colonna and Small, and Society Café.' },
  ],
];
const UNRELATED = { q: 'Turn on online lookup', a: 'Done: turn on online lookup.' };
const ROUTING = [
  ...CASES.filter((c) => c.cat !== 'multi_step').map((c) => ({ id: c.id, q: c.q })),
  ...DECIDE_CASES.map((c) => ({ id: c.id, q: c.q })),
];

test('gate', async () => {
  const rp = new Replay();
  const gate = (id: string, q: string, prev?: Prev) =>
    rp
      .ask(`gate:${id}`)(gateCase(q, prev), GATE_SYSTEM, 80)
      .then((t) => ({ said: t.trim(), ...parseGate(t, q) }));
  const now = (id: string, q: string, prev: Prev) =>
    rp
      .ask(`reply:${id}`)(replyPrompt(q, prev), REPLY_SYSTEM, 3)
      .then((t) => parseReply(t));

  type Gate = { said: string; parts: string[]; reply: boolean };
  const multi: (Gate & { c: (typeof MULTI_CASES)[number] })[] = [];
  for (const c of MULTI_CASES) multi.push({ c, ...(await gate(c.id, c.q)) });
  const follow: { id: string; gate: Gate; now: boolean }[] = [];
  for (const [id, q, prev] of FOLLOW)
    follow.push({ id, gate: await gate(id, q, prev), now: await now(id, q, prev) });
  const after: { id: string; gate: Gate; now: boolean }[] = [];
  for (const r of ROUTING)
    after.push({
      id: r.id,
      gate: await gate(`${r.id}~after`, r.q, UNRELATED),
      now: await now(`${r.id}~after`, r.q, UNRELATED),
    });

  rp.finish(() => {
    const compound = multi.filter((m) => m.c.parts.length > 1);
    const single = multi.filter((m) => m.c.parts.length === 1);
    const counted = (xs: typeof multi) =>
      xs.filter((m) => m.parts.length === m.c.parts.length && !m.reply).length;
    const own = (g: { parts: string[]; reply: boolean }) => g.parts.length === 1 && !g.reply;
    return {
      line:
        `gate: compound requests counted right ${frac(counted(compound), compound.length)}, ` +
        `single left single ${frac(counted(single), single.length)}; follow-ups called a reply ` +
        `${frac(follow.filter((f) => f.gate.reply).length, follow.length)} (the reply pass ` +
        `${frac(follow.filter((f) => f.now).length, follow.length)}); after an unrelated ` +
        `exchange called a request of its own ${frac(after.filter((a) => own(a.gate)).length, after.length)} ` +
        `(the reply pass ${frac(after.filter((a) => !a.now).length, after.length)})`,
      result: {
        misses: [
          ...multi
            .filter((m) => m.parts.length !== m.c.parts.length || m.reply)
            .map((m) => ({ id: m.c.id, said: m.said })),
          ...follow.filter((f) => !f.gate.reply).map((f) => ({ id: f.id, said: f.gate.said })),
          ...after.filter((a) => !own(a.gate)).map((a) => ({ id: a.id, said: a.gate.said })),
          ...after.filter((a) => a.now).map((a) => ({ id: a.id, replyPass: 'A' })),
        ],
        multi: multi.map((m) => ({ id: m.c.id, said: m.said })),
      },
    };
  });
});
