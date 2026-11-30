/**
 * The sorter bench's follow-ups (bench/llm/decide.ts FOLLOW; every one is a reply to the exchange
 * before it) and its unrelated exchange, for the reply-pass designs in gate.ts and multi-shared.ts.
 */
type Prev = { q: string; a: string };

const LOOK = {
  q: 'Who won the 1998 World Cup?',
  a: "I'm not sure. I can look that up online if you like.",
};
const TR = { q: 'Translate good morning to Spanish', a: 'Buenos días' };

export const FOLLOW: [string, string, Prev][] = [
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

export const UNRELATED = { q: 'Turn on online lookup', a: 'Done: turn on online lookup.' };
