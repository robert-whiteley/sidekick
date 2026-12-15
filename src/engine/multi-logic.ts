/**
 * Several requests in one sentence ("Set an alarm for 7 and text Sam I'm running late"): when
 * the sorter gave more than one word for a request (decide-logic.ts), the model writes each
 * thing as its own request here, or says it is one thing after all; the sorter and the argument
 * step then run for each part as for any request (decide.ts, tools.ts). No word or punctuation
 * rules: "Text Sam that Ana and I are late" and "bread and butter pudding recipe" are one thing
 * because the model says so.
 *
 * Measured against the sorter naming several tools and the argument step returning a list in
 * docs/BENCH.md ("Several requests in one sentence"; bench/llm/multi.ts).
 * Pure; tested in __tests__/multi-test.ts.
 */

/** Made up (not bench lines): near pairs of one thing with "and" in it, and several things. */
export const SPLIT_EXAMPLES: [string, string[]][] = [
  ['Turn on the torch and call Mum', ['Turn on the torch', 'Call Mum']],
  ['Email Jo that Max and I will come on Sunday', []],
  [
    "What's the capital of Peru, and start a 5 minute timer",
    ["What's the capital of Peru?", 'Start a 5 minute timer'],
  ],
  [
    'Put the vet in my calendar for Monday at 10 and remind me about it the day before',
    ['Put the vet in my calendar for Monday at 10', 'Remind me about the vet the day before'],
  ],
  ['Allume la lampe et appelle Marie', ['Allume la lampe', 'Appelle Marie']],
  [
    'Tell Ben the car is ready and tell Kim the same',
    ['Tell Ben the car is ready', 'Tell Kim the car is ready'],
  ],
  [
    'Skip this song and tell me how far away the moon is',
    ['Skip this song', 'Tell me how far away the moon is'],
  ],
  ['Set an alarm for 8 and label it gym', []],
  ['打开手电筒，然后给妈妈打电话', ['打开手电筒', '给妈妈打电话']],
  [
    'Play some jazz, open the wifi settings and wake me at 6',
    ['Play some jazz', 'Open the wifi settings', 'Wake me at 6'],
  ],
  // Taken back in the same breath: only what is asked in the end (one thing: "1" and that line).
  ['Turn the volume up, no, never mind, turn the torch on instead', ['Turn the torch on']],
];

const splitCase = (q: string) => `Request: ${q}`;

/**
 * The split pass's system prompt. The reply starts with how many things the request holds: "1",
 * a single token, for a plain request, which so costs only its own words; for more, the number
 * and then each thing on its own line. With "1" or the lines alone, the model's first word had to
 * be either "1" or the start of a request, and it said "1" for a third of the compound requests;
 * a heading it once wrote by itself ("Several things:") had the same effect as the number
 * (cloud bench, 30 Nov; docs/BENCH.md). Few examples: the prompt is read each time it is used.
 */
export const SPLIT_SYSTEM =
  'You do not answer or carry out requests. You only say whether a request to a phone assistant ' +
  'asks for one thing or for more.\n' +
  'It asks for one thing when it is a single action, question or piece of writing, also when ' +
  'that names several people, items or details: reply with only 1.\n' +
  'When it asks for two or more things that the phone would do or answer separately, reply ' +
  'with how many, then each thing as its own complete request on its own line, in the order ' +
  "asked (never one it does not ask for), in the request's own words and language, with the thing named where the request " +
  'says "it", "that" or "the same". Nothing else.\n' +
  'A thing the request takes back or replaces is not asked: leave it out. When one thing is ' +
  'left, reply 1 and that request on the next line.\n\n' +
  SPLIT_EXAMPLES.map(([q, parts]) => `${splitCase(q)}\n${splitReply(parts)}`).join('\n\n');

/** The reply the examples show: "1", or the count and the parts. */
export function splitReply(parts: string[]): string {
  return parts.length ? [String(parts.length), ...parts].join('\n') : '1';
}

/**
 * The one request left when the request took something back ("1" and a request on the next line,
 * shorter than the request itself), or null. Only after the count "1": a count of two with one line
 * is a split cut short, and the whole request stands.
 */
export function remainingRequest(text: string, question: string): string | null {
  const m = /^\s*1\s*\n+\s*(?:Request:\s*)?(.+?)\s*$/s.exec(text);
  if (!m || m[1].includes('\n')) return null;
  const line = m[1].trim();
  const bare = (t: string) =>
    t
      .toLowerCase()
      .replace(/[^\p{L}\p{N}]+/gu, ' ')
      .trim();
  // What is left is a part of the request: a line about as long as the request is the same
  // request said again, which stands as asked.
  return line && bare(line).length <= bare(question).length * 0.8 ? line : null;
}

export const splitPrompt = (question: string) => splitCase(question);

/** Room for a few parts written out; a plain request ends after one token. */
export const SPLIT_MAX_TOKENS = 80;

/**
 * The split pass's reply as the request's parts: the request itself unless the model wrote two
 * or more requests. The count is not trusted: the lines are what runs. List marks the model may
 * add ("1. ", "- ") are dropped, and so is a heading line ("Several things:"; cloud bench, 30
 * Nov: it became a part of its own, sorted as an answer).
 */
export function parseSplit(text: string, question: string): string[] {
  const left = remainingRequest(text, question);
  if (left) return [left];
  const lines = text
    .split('\n')
    .map((l) =>
      l
        .replace(/^\s*(?:[-*•]|\d+[.)])\s+/, '')
        .replace(/^Request:\s*/i, '')
        .trim(),
    )
    .filter((l) => l && !/^[\s*.):(-]*\d+[\s*.):(-]*$/.test(l) && !/[:：]$/.test(l));
  return lines.length >= 2 ? lines : [question];
}
