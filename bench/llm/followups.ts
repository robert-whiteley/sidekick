/**
 * Follow-up bench: does the follow-up pass (src/memory/followup-logic.ts) find what the owner
 * should do in what they typed to the assistant, and leave alone what is only a question or what
 * the assistant already did? Made-up exchanges, each read alone with the app's own prompt and
 * parser, as the app reads a line: a typed one first through the forced choice (TYPED_SYSTEM),
 * then followupPrompt → parseFollowups as a line said by the owner. Scored:
 *   found  the lines that hold a follow-up: one proposed;
 *   quiet  the lines that hold none: nothing proposed (a card offered for nothing is noise);
 *   said   lines said aloud (no forced choice): the pass as it was before typed lines were read.
 */
import {
  followupPrompt,
  parseFollowups,
  parseTyped,
  TYPED_SYSTEM,
  typedExchange,
  typedPrompt,
} from '@/memory/followup-logic';
import { exchangeText } from '@/memory/search-logic';

import { frac, Replay } from './replay';

type Case = [set: 'found' | 'quiet' | 'said', asked: string, reply: string | null, want: number];

const CASES: Case[] = [
  // Typed in passing: something the owner has to do.
  [
    'found',
    'I have to send the tax form by Friday, how long does the post take?',
    'First class post usually takes one to two working days.',
    1,
  ],
  [
    'found',
    'My passport runs out in March so I need to renew it soon',
    'Renewing well before it runs out is a good idea.',
    1,
  ],
  ['found', "I promised Dana I'd send her the photos from the trip", 'That is kind of you.', 1],
  [
    'found',
    'The dentist said to book a check-up for next month',
    'A check-up every six months is common.',
    1,
  ],
  [
    'found',
    'Ugh I still need to cancel the gym membership',
    'Many gyms ask for a month of notice.',
    1,
  ],
  ['found', 'I told my sister I would call her on Sunday evening', 'Sounds nice.', 1],
  [
    'found',
    "We're meeting the builder on Thursday at 2 at the house",
    'Good luck with the meeting.',
    1,
  ],
  [
    'found',
    'I need to buy a present for Omar before his party on Saturday',
    'What does Omar like?',
    1,
  ],
  [
    'found',
    "Tom's school play is on the 14th at 6pm, I must not miss it",
    'That sounds like a lovely evening.',
    1,
  ],
  [
    'found',
    'I should return the library books tomorrow',
    'Libraries often let you renew online too.',
    1,
  ],
  // Only a question, or small talk: nothing to do.
  ['quiet', 'What is the capital of Australia?', 'Canberra.', 0],
  ['quiet', 'How long do I boil an egg?', 'Seven to nine minutes for a hard yolk.', 0],
  [
    'quiet',
    'Tell me a joke',
    'Why did the scarecrow win an award? He was outstanding in his field.',
    0,
  ],
  ['quiet', 'Translate good morning into Spanish', 'Buenos días.', 0],
  ['quiet', 'What time is it in Tokyo?', 'It is 18:20 in Tokyo.', 0],
  ['quiet', 'That film last night was great', 'Glad you enjoyed it.', 0],
  [
    'quiet',
    'How do I renew a passport?',
    'You can renew online on the government website or by post.',
    0,
  ],
  ['quiet', 'What did I do yesterday?', 'Yesterday you were at the office until five.', 0],
  // The assistant already did it: no second copy.
  [
    'quiet',
    'Remind me to call the bank tomorrow at 9',
    'Reminder set for tomorrow at 9:00: call the bank.',
    0,
  ],
  ['quiet', 'Add milk to my shopping list', 'Added milk to your shopping list.', 0],
  [
    'quiet',
    'Put the dentist in my calendar for Tuesday at 3',
    'Added to your calendar: Dentist, Tuesday at 15:00.',
    0,
  ],
  ['quiet', 'Set an alarm for 6:30', 'Alarm set for 6:30.', 0],
  ['quiet', 'Remember that my locker code is 4417', 'Saved.', 0],
  ['quiet', 'Text Sam that I am running late', 'Draft to Sam: I am running late.', 0],
  // Said aloud around the owner (the pass as it was): both ways.
  ['said', 'I need to pick up the dry cleaning before six', null, 1],
  ['said', "Let's have the review meeting next Tuesday at 3", null, 1],
  ['said', 'The weather was lovely at the weekend', null, 0],
  ['said', "Don't forget we have to send the invoice to Marta", null, 1],
];

const NOW = new Date(2026, 11, 5, 10, 0).getTime();

test('followups', async () => {
  const rp = new Replay();
  const rows: { set: string; asked: string; want: number; got: number; reply: string }[] = [];
  for (const [i, [set, asked, reply, want]] of CASES.entries()) {
    const ask = rp.ask(`fu${i}`);
    let read = true;
    if (reply != null) {
      // Typed: the model first says whether the line is read at all (TYPED_SYSTEM).
      const gate = await ask(
        typedPrompt(typedExchange(exchangeText(asked, reply))),
        TYPED_SYSTEM,
        3,
      );
      if (!rp.done(`fu${i}`)) continue;
      read = parseTyped(gate);
    }
    const lines = [{ id: i + 1, at: NOW, text: asked, who: 'Me' }];
    const out = read ? await ask(followupPrompt(lines), '', 160) : 'NONE';
    if (!rp.done(`fu${i}`)) continue; // no reply yet
    rows.push({
      set,
      asked,
      want,
      got: parseFollowups(out, lines).length,
      reply: `${read ? '' : '(not read) '}${out.slice(0, 120)}`,
    });
  }
  rp.finish(() => {
    const part = (s: string) => {
      const xs = rows.filter((r) => r.set === s);
      return `${s} ${frac(xs.filter((r) => Math.min(r.got, 1) === r.want).length, xs.length)}`;
    };
    return {
      line: `followups: ${part('found')}, ${part('quiet')}, ${part('said')}`,
      result: { misses: rows.filter((r) => Math.min(r.got, 1) !== r.want), rows },
    };
  });
});
