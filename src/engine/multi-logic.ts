/**
 * Several requests in one sentence ("Set an alarm for 7 and text Sam I'm running late"): the
 * model says whether a request holds more than one thing to do and, if so, writes each as its own
 * request; the sorter and the argument step then run for each part as for any request
 * (decide.ts, tools.ts). No word or punctuation rules: "Text Sam that Ana and I are late" and
 * "bread and butter pudding recipe" are one thing because the model says so.
 *
 * Measured against the sorter naming several tools and the argument step returning a list in
 * docs/BENCH.md ("Several requests in one sentence"; bench/llm/multi.ts).
 * Pure; tested in __tests__/multi-test.ts.
 */

/** Made up (not bench lines): near pairs of one thing with "and" in it, and several things. */
export const SPLIT_EXAMPLES: [string, string[]][] = [
  ['Turn on the torch and call Mum', ['Turn on the torch', 'Call Mum']],
  ['Email Jo that Max and I will come on Sunday', []],
  ['Fish and chips near me', []],
  [
    "What's the capital of Peru, and start a 5 minute timer",
    ["What's the capital of Peru?", 'Start a 5 minute timer'],
  ],
  ['Write a poem about cats and dogs and give it a title', []],
  [
    'Put the vet in my calendar for Monday at 10 and remind me about it the day before',
    ['Put the vet in my calendar for Monday at 10', 'Remind me about the vet the day before'],
  ],
  ['Remind me to buy tea and sugar at 4', []],
  ['Allume la lampe et appelle Marie', ['Allume la lampe', 'Appelle Marie']],
  ['Why is the sky blue and the sunset red?', []],
  [
    'Tell Ben the car is ready and tell Kim the same',
    ['Tell Ben the car is ready', 'Tell Kim the car is ready'],
  ],
  ['Erinnere mich um 5 an Brot und Milch', []],
  [
    'Skip this song and tell me how far away the moon is',
    ['Skip this song', 'Tell me how far away the moon is'],
  ],
  ['Set an alarm for 8 and label it gym', []],
  [
    'Stell einen Wecker auf 6 und schreib Jonas, dass ich komme',
    ['Stell einen Wecker auf 6', 'Schreib Jonas, dass ich komme'],
  ],
  [
    'Play some jazz, open the wifi settings and wake me at 6',
    ['Play some jazz', 'Open the wifi settings', 'Wake me at 6'],
  ],
];

const splitCase = (q: string) => `Request: ${q}`;

/**
 * The split pass's system prompt. One thing is answered with "1", a single token, so a plain
 * request costs only its own words; several things are written out, one a line.
 */
export const SPLIT_SYSTEM =
  'You do not answer or carry out requests. You only say whether a request to a phone assistant ' +
  'asks for one thing or for more.\n' +
  'It asks for one thing when it is a single action, question or piece of writing, also when ' +
  'that names several people, items or details: reply with only 1.\n' +
  'When it asks for two or more things that the phone would do or answer separately, reply ' +
  'with those things and nothing else: each as its own complete request on its own line, in ' +
  "the order asked, in the request's own words and language, with the thing named where the " +
  'request says "it", "that" or "the same".\n\n' +
  SPLIT_EXAMPLES.map(([q, parts]) => `${splitCase(q)}\n${parts.join('\n') || '1'}`).join('\n\n');

export const splitPrompt = (question: string) => splitCase(question);

/** Room for a few parts written out; a plain request ends after one token. */
export const SPLIT_MAX_TOKENS = 80;

/**
 * The split pass's reply as the request's parts: the request itself unless the model wrote two
 * or more lines. List marks the model may add ("1. ", "- ") are dropped, and so is a heading
 * line ("Several things:"; cloud bench, 30 Nov: it became a part of its own, sorted as an answer).
 */
export function parseSplit(text: string, question: string): string[] {
  const lines = text
    .split('\n')
    .map((l) =>
      l
        .replace(/^\s*(?:[-*•]|\d+[.)])\s+/, '')
        .replace(/^Request:\s*/i, '')
        .trim(),
    )
    .filter((l) => l && !/^\W*1\W*$/.test(l) && !/[:：]$/.test(l));
  return lines.length >= 2 ? lines : [question];
}
