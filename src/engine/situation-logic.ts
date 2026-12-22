/**
 * What a message is about while something of the app's own is going on: a text being read aloud, a
 * draft waiting, a voice without a name, captions just open, the person's mailbox
 * connected, things the chat dealt with a while ago.
 *
 * These used to be told to the sorter with every request ("while you read a text aloud to me …",
 * "Also for this request: mailbox: …"). Said so, they pulled ordinary requests off: of 32, a
 * reading moved 11, a mailbox 11, a waiting draft 14, an unnamed voice 8, captions 5 (local runs,
 * 22 Dec; docs/BENCH.md "State lines"). Now the bare request is sorted, and only then, while one of
 * these is there and the pick leaves room for it, the model reads the message once more against
 * just the things that are there: one letter. Its letter for one of them takes the request to that
 * thing's own tool; anything else leaves the sorter's pick as it stood.
 *
 * One fixed prompt for all of them, whatever number is there, kept on disk like the other checks
 * (decide.ts CHECK_PROMPTS). Pure; the pass is decide.ts's (situationOf). Tested in
 * __tests__/situation-test.ts; measured by the `lines` bench.
 */
import type { Decision } from './decide-logic';

export type Situation = 'mailbox' | 'reading' | 'name_voice' | 'draft' | 'captions' | 'recent';

export const SITUATION_TOKENS = 2;

const LETTER: Record<Situation, string> = {
  mailbox: 'M',
  reading: 'R',
  name_voice: 'V',
  draft: 'D',
  captions: 'H',
  recent: 'T',
};

const LINE: Record<Situation, string> = {
  mailbox:
    "M: the person's email inbox is connected. The message asks to check, find, read, answer or write email (not texts, not notifications)",
  reading:
    'R: a text is being read aloud to the person, paused for this message. The message tells the reader what to do with it: go on, stop, pause, skip, go back, once more',
  name_voice:
    'V: meeting notes were shown with an unnamed voice, like Person 2. The message says who a voice is',
  draft:
    'D: a message, email or event is written and waits to be sent or saved. The message is about it: send it, drop it, or change a part of it',
  captions:
    'H: captions of people talking were just open. The message asks what was just said or heard',
  recent:
    'T: a while ago the chat dealt with the things listed. The message points back to one of them without naming it, as "that" or "it" does',
};

const ORDER: Situation[] = ['draft', 'reading', 'name_voice', 'captions', 'recent', 'mailbox'];

const clip = (t: string, n: number) => (t.length > n ? `${t.slice(0, n)}…` : t);

/** The message with the lines of what is there now, as the check reads it. */
export function situationPrompt(
  question: string,
  there: readonly Situation[],
  /** The waiting draft as it was read back, and the exchange the message replies to, if any. */
  with_: { draft?: string; previous?: { q: string; a: string }; recent?: string } = {},
): string {
  return [
    ...(with_.previous
      ? [
          `Before it: "${clip(with_.previous.q, 120)}" was answered "${clip(with_.previous.a, 200)}"`,
        ]
      : []),
    ...(with_.draft && there.includes('draft') ? [`The draft: "${clip(with_.draft, 240)}"`] : []),
    ...(with_.recent && there.includes('recent') ? [with_.recent.trim()] : []),
    ...ORDER.filter((s) => there.includes(s)).map((s) => LINE[s]),
    'Z: anything else',
    `Message: "${clip(question, 300)}"`,
    'Letter:',
  ].join('\n');
}

// The worked cases are made up; none is a bench case or a request from a phone run.
const CASES: [Situation[], string, string, Parameters<typeof situationPrompt>[2]?][] = [
  [['reading'], 'Un peu plus loin', 'R'],
  [['reading'], 'Remember that my bike is by the station', 'Z'],
  [['mailbox', 'reading'], 'Did the bank send me an email today?', 'M'],
  [['mailbox'], 'Where is my umbrella?', 'Z'],
  [['draft'], 'Better on Tuesday', 'D', { draft: 'Text to Ines: See you on Monday. Send it?' }],
  [['mailbox', 'draft'], '¿Dónde queda la farmacia?', 'Z'],
  [['name_voice'], 'Person 4 heißt Olga', 'V'],
  [['mailbox', 'captions'], 'Wie spät ist es?', 'Z'],
  [
    ['recent'],
    'Schick das an Omar',
    'T',
    { recent: 'Recent in this chat, newest first:\n1. photo found, 25 min ago: "ferry timetable"' },
  ],
  [
    ['recent'],
    'Will I need an umbrella on Sunday?',
    'Z',
    {
      recent:
        'Recent in this chat, newest first:\n1. answer, 40 min ago: asked "Who was Ada Lovelace?"',
    },
  ],
];

export const SITUATION_SYSTEM =
  'You do not answer messages. You are told what is going on in a phone assistant, as lettered ' +
  'lines, and a message to it in any language. Say which line the message is about, with one ' +
  'letter. Most messages are about something else: a question, a task, a problem, or something ' +
  'told. Those are Z.\n\n' +
  CASES.map(([there, q, x, w]) => `${situationPrompt(q, there, w)} ${x}`).join('\n\n');

/** The thing the message is about; null for anything else, no clear letter, or one not offered. */
export function parseSituation(reply: string, there: readonly Situation[]): Situation | null {
  const m = /^\W*([A-Z])\b/.exec(reply.normalize('NFKC'));
  return there.find((s) => LETTER[s] === m?.[1]) ?? null;
}

/**
 * The picks a message about the mailbox comes back as when the sorter is not told of one: the
 * tools that read, search or write messages and notifications, a search, or words. A mailbox is
 * connected for good, so its check is asked only after these; the other things last minutes, and
 * are asked after any pick.
 */
const MAIL_PICKS: ReadonlySet<string> = new Set([
  'missed',
  'texts',
  'read_messages',
  'reply_message',
  'message',
  'email',
  'find_on_phone',
  'file_action',
  'screen_text',
  'translate',
  'new_chat',
]);

/**
 * The things there now that the sorter's pick [d] leaves room for: asked about only then. A reply
 * to the last exchange ("open the second one" after a list of mail) is asked after any pick.
 */
export function worthAsking(there: readonly Situation[], d: Decision, follow = false): Situation[] {
  if (d.kind === 'ignore' || (d.kind === 'answer' && d.care)) return [];
  return there.filter(
    (s) => s !== 'mailbox' || follow || d.kind !== 'do' || MAIL_PICKS.has(d.tool),
  );
}

/**
 * Where a message about [s] goes: its tool, or for captions the memory they are kept in. One that
 * points back to a recent thing can want anything done with it: it is sorted again with the list
 * (decide.ts).
 */
export const situationDecision = (s: Exclude<Situation, 'recent'>): Decision =>
  s === 'captions' ? { kind: 'answer', memory: true } : { kind: 'do', tool: s };
