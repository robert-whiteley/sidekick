/**
 * Follow-up bench: does the follow-up pass (src/memory/followup-logic.ts) find what the owner
 * should do in what they typed to the assistant, and leave alone what is only a question or what
 * the assistant already did? Made-up exchanges, each read alone with the app's own prompt and
 * parser, as the app reads a line: a typed one first through the forced choice (TYPED_SYSTEM),
 * then followupPrompt → parseFollowups as a line said by the owner. Scored:
 *   found  the lines that hold a follow-up: one proposed;
 *   quiet  a question or small talk: nothing proposed (a card offered for nothing is noise);
 *   done   a request the assistant carried out: nothing proposed (in the app a tool's reply is
 *          not saved as an exchange, so these never reach the pass; scored apart);
 *   said   lines said aloud (no forced choice): the pass as it was before typed lines were read.
 */
import { followupPrompt, parseFollowups } from '@/memory/followup-logic';

import { frac, Replay } from './replay';

type Case = [
  set: 'found' | 'quiet' | 'done' | 'said',
  asked: string,
  reply: string | null,
  want: number,
];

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
  // The assistant already did it: no second copy. In the app these never reach the pass (a
  // tool's reply is not saved as an exchange, assistant.ts), so they are scored apart.
  [
    'done',
    'Remind me to call the bank tomorrow at 9',
    'Reminder set for tomorrow at 9:00: call the bank.',
    0,
  ],
  ['done', 'Add milk to my shopping list', 'Added milk to your shopping list.', 0],
  [
    'done',
    'Put the dentist in my calendar for Tuesday at 3',
    'Added to your calendar: Dentist, Tuesday at 15:00.',
    0,
  ],
  ['done', 'Set an alarm for 6:30', 'Alarm set for 6:30.', 0],
  ['done', 'Remember that my locker code is 4417', 'Saved.', 0],
  ['done', 'Text Sam that I am running late', 'Draft to Sam: I am running late.', 0],
  // Said aloud around the owner (the pass as it was): both ways.
  ['said', 'I need to pick up the dry cleaning before six', null, 1],
  ['said', "Let's have the review meeting next Tuesday at 3", null, 1],
  ['said', 'The weather was lovely at the weekend', null, 0],
  ['said', "Don't forget we have to send the invoice to Marta", null, 1],
];

const NOW = new Date(2026, 11, 5, 10, 0).getTime();

/**
 * Ways to keep a typed line from becoming a follow-up when it holds nothing to do, measured side
 * by side. Tried and dropped (5 Dec, one run each): a forced choice by letter first (found 4/10,
 * quiet 7/8), a yes/no question first (found 0/10), the line named "typed to my assistant"
 * (the same as none), and a second look at what was proposed (it marked every proposal: found
 * 0/10). Here:
 *   none    the follow-up prompt alone;
 *   timed   none, but only a proposal with a time said counts (code, from parseFollowups);
 *   qrule   the follow-up prompt with one more sentence (QRULE);
 *   shots   the follow-up prompt, with worked typed lines as its system prompt (SHOTS).
 */
const DESIGNS = ['none', 'timed', 'qrule', 'shots'] as const;

const QRULE =
  'A question I asked (how, what, where) is not a follow-up unless I also said I must do it. ';

const SHOTS =
  'You find follow-ups in what I typed to my assistant. A question about how or what is not a ' +
  'follow-up; something I said I have to do or go to is.\n\n' +
  '1. Me: How do I change a tyre?\nNONE\n\n' +
  '1. Me: I have to hand in the report by Monday, which font should I use?\n' +
  '1 | todo | hand in the report | by Monday\n\n' +
  '1. Me: What is the tallest mountain in Africa?\nNONE\n\n' +
  '1. Me: I promised to bring a cake to the office on Friday\n1 | todo | bring a cake to the office | on Friday';

test('followups', async () => {
  const rp = new Replay();
  type Row = {
    design: string;
    set: string;
    asked: string;
    want: number;
    got: number;
    reply: string;
  };
  const rows: Row[] = [];
  for (const design of DESIGNS)
    for (const [i, [set, asked, reply, want]] of CASES.entries()) {
      // "timed" reads none's replies.
      const id = `fu-${design === 'timed' ? 'none' : design}-${i}`;
      const ask = rp.ask(id);
      const typed = reply != null;
      const lines = [{ id: i + 1, at: NOW, text: asked, who: 'Me' }];
      let prompt = followupPrompt(lines);
      if (typed && design === 'qrule')
        prompt = prompt.replace('If there are none', `${QRULE}If there are none`);
      const out = await ask(prompt, typed && design === 'shots' ? SHOTS : '', 160);
      let found = parseFollowups(out, lines);
      if (typed && design === 'timed') found = found.filter((f) => f.dueAt != null);
      const note = '';
      if (!rp.done(id)) continue; // no reply yet
      rows.push({ design, set, asked, want, got: found.length, reply: out.slice(0, 120) + note });
    }
  rp.finish(() => {
    const ok = (r: Row) => Math.min(r.got, 1) === r.want;
    const part = (d: string, s: string) => {
      const xs = rows.filter((r) => r.design === d && r.set === s);
      return `${s} ${frac(xs.filter(ok).length, xs.length)}`;
    };
    const design = (d: string) =>
      `${d}: ${part(d, 'found')}, ${part(d, 'quiet')}, ${part(d, 'done')}, ${part(d, 'said')}`;
    return {
      line: `followups: ${DESIGNS.map(design).join('; ')}`,
      result: { misses: rows.filter((r) => !ok(r)), rows },
    };
  });
});
