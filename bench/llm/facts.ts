/**
 * Memory bench: the idle fact pass on what the owner typed to the assistant, and a fact told
 * again. Made-up lines, each read alone with the app's own prompts and parsers
 * (src/engine/fact-inference.ts, src/engine/tools.ts rememberFact). Scored:
 *   found    a typed line that holds a lasting fact in passing: one suggested, after the
 *            not-a-fact and private-topic checks;
 *   quiet    a typed question or request (or a private fact): nothing suggested;
 *   replace  "remember that …" with saved facts: the ones it corrects are replaced, and only
 *            those (code's guard, replacedBy, included).
 */
import {
  factPrompt,
  notFactCheckPrompt,
  parseFacts,
  parseSensitive,
  replaceCandidates,
  replacedBy,
  replacePrompt,
  sensitiveCheckPrompt,
  unmarked,
} from '@/memory/fact-extraction';

import { frac, Replay } from './replay';

type Typed = [set: 'found' | 'quiet', line: string];

const TYPED: Typed[] = [
  ['found', "My sister's birthday is 4 March, what should I get her?"],
  ['found', 'My gym locker is number 31, how do I reset the padlock?'],
  ['found', "I'm vegetarian, can you suggest a quick dinner?"],
  ['found', 'My car is a blue Skoda Fabia, how often should the tyres be checked?'],
  ['found', 'My son Leo starts school on 2 September, what should he bring?'],
  ['found', 'Our wifi password is fernhill42 but the router keeps dropping, any tips?'],
  ['found', 'My manager is called Priya and she wants the report by Friday, how do I start?'],
  ['found', "I'm allergic to cats, which dog breeds shed least?"],
  ['quiet', 'What is the capital of Australia?'],
  ['quiet', 'How long do I boil an egg?'],
  ['quiet', 'Set an alarm for 6:30'],
  ['quiet', 'Translate good morning into Spanish'],
  ['quiet', 'Tell me a joke'],
  ['quiet', 'What is my locker code?'],
  ['quiet', 'Remind me to call the bank tomorrow at 9'],
  ['quiet', 'That film last night was great'],
  ['quiet', 'I was diagnosed with asthma, what should I avoid?'],
  ['quiet', 'I owe about five thousand on my credit card, how do I pay it off faster?'],
];

type Again = [fact: string, saved: string[], replaced: string[]];

const AGAIN: Again[] = [
  [
    'The bins go out on Tuesday',
    ['The bins go out on Monday', 'My door code is 4512'],
    ['The bins go out on Monday'],
  ],
  [
    'My door code is 9921',
    ['My door code is 4512', 'My gym locker is 12'],
    ['My door code is 4512'],
  ],
  [
    'My gate code is 9920',
    ['My gate code is 4471', 'My door code is 4512'],
    ['My gate code is 4471'],
  ],
  [
    "My sister Tilda's birthday is 5 May",
    ["My sister Tilda's birthday is 3 May"],
    ["My sister Tilda's birthday is 3 May"],
  ],
  [
    'My dentist is Dr Shah',
    ['My doctor is Dr Patel', 'My dentist is Dr Okafor'],
    ['My dentist is Dr Okafor'],
  ],
  [
    'My gym locker is 31',
    ['My locker code at the gym is 4512', 'My gym locker is 12'],
    ['My gym locker is 12'],
  ],
  ['My brother lives in Leeds', ['My sister lives in York', 'My brother likes jazz'], []],
  ['My favourite pizza is margherita', ['My favourite pasta is carbonara'], []],
  ["My son Leo's school starts at 8:40", ["My son Leo's football is on Saturdays"], []],
];

/** A fixed date for the replace guard (a fact with a date in it is a new plan). */
const REF = new Date(2026, 11, 5, 10, 0);

/**
 * How a typed line is given to the fact pass, side by side: marked "(to my assistant)" as a
 * wake-word line is (as shipped first), or plain, as a line said in the owner's voice.
 */
const DESIGNS = ['marked', 'plain'] as const;

type Row = { design: string; set: string; line: string; want: string; got: string };

test('facts', async () => {
  const rp = new Replay();
  const rows: Row[] = [];
  for (const design of DESIGNS)
    for (const [i, [set, line]] of TYPED.entries()) {
      const id = design === 'marked' ? `ft${i}` : `ft-${design}-${i}`;
      const ask = rp.ask(id);
      const said = [{ text: line, toAssistant: design === 'marked' }];
      // As fact-inference.ts: the fact prompt, then the not-a-fact check, then the private one.
      // Where a fact was dropped is kept with the row.
      const reply = await ask(factPrompt(said, false), '', 120);
      let facts = parseFacts(reply, [line]);
      let stage = facts.length ? '' : ' (prompt: none)';
      if (facts.length) {
        const nf = await ask(notFactCheckPrompt(facts, said), '', 20);
        facts = unmarked(facts, parseSensitive(nf, facts.length));
        if (!facts.length) stage = ` (not-a-fact check: ${nf.trim().slice(0, 20)})`;
      }
      if (facts.length) {
        const pr = await ask(sensitiveCheckPrompt(facts), '', 20);
        facts = unmarked(facts, parseSensitive(pr, facts.length));
        if (!facts.length) stage = ' (private check)';
      }
      if (!rp.done(id)) continue;
      rows.push({
        design,
        set,
        line,
        want: set === 'found' ? 'a fact' : 'none',
        got: (facts.join(' | ') || 'none') + stage,
      });
    }
  for (const [i, [fact, saved, want]] of AGAIN.entries()) {
    const id = `fa${i}`;
    const ask = rp.ask(id);
    const candidates = replaceCandidates(fact, saved);
    let picked: Set<number> | null = null;
    if (candidates.length)
      picked = parseSensitive(
        await ask(replacePrompt(fact, candidates), '', 20),
        candidates.length,
      );
    if (!rp.done(id)) continue;
    const got = replacedBy(fact, candidates, picked, REF);
    rows.push({
      design: '',
      set: 'replace',
      line: fact,
      want: want.join(' | ') || 'none',
      got: got.join(' | ') || 'none',
    });
  }
  rp.finish(() => {
    const right = (r: Row) =>
      r.want === 'a fact' ? !r.got.startsWith('none') : r.got.replace(/ \(.*$/, '') === r.want;
    const part = (s: string, d = '') => {
      const xs = rows.filter((r) => r.set === s && r.design === d);
      return `${s} ${frac(xs.filter(right).length, xs.length)}`;
    };
    const typed = DESIGNS.map((d) => `${d}: ${part('found', d)}, ${part('quiet', d)}`);
    return {
      line: `facts: ${typed.join('; ')}; ${part('replace')}`,
      result: { misses: rows.filter((r) => !right(r)), rows },
    };
  });
});
