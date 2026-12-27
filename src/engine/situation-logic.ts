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
 * just the things that are there: one word. Its word for one of them takes the request to that
 * thing's own tool; anything else leaves the sorter's pick as it stood.
 *
 * One fixed prompt for all of them, whatever number is there, kept on disk like the other checks
 * (decide.ts CHECK_PROMPTS). Pure; the pass is decide.ts's (situationOf). Tested in
 * __tests__/situation-test.ts; measured by the `lines` bench.
 */
import type { Decision } from './decide-logic';

export type Situation = 'mailbox' | 'reading' | 'name_voice' | 'draft' | 'captions' | 'recent';

export const SITUATION_TOKENS = 3;

const LINE: Record<Situation, string> = {
  mailbox:
    "the person's email inbox is connected. The message asks to check, find, read, answer or write email (not texts, not notifications)",
  reading:
    'a text is being read aloud to the person, paused for this message. The message tells the reader what to do with it: go on, stop, pause, skip, go back, once more',
  name_voice:
    'meeting notes were shown with an unnamed voice, like Person 2. The message says who a voice is',
  draft:
    'a message, email or event is written and waits to be sent or saved. The message is about it: send it, drop it, or change a part of it',
  captions:
    'captions of what people nearby say were just open. The message asks what was said or heard just now, or what somebody meant',
  recent:
    'a while ago the chat dealt with the things listed. The message says "it" or "that", or nothing at all, for one of them: send it, delete it, change it, more about it',
};

const ORDER: Situation[] = ['draft', 'reading', 'name_voice', 'captions', 'recent', 'mailbox'];

/**
 * The word the model gives for each. Words, not letters: a letter of its own (M for mail, D for
 * draft) was read as a hint at the message ("Delete …" gave D with no draft), and letters by place
 * (A, B) missed every request about captions (local runs, 22 Dec; docs/BENCH.md "State lines").
 */
const WORD: Record<Situation, string> = {
  mailbox: 'email',
  reading: 'reading',
  name_voice: 'voice',
  draft: 'draft',
  captions: 'captions',
  recent: 'earlier',
};
const NONE = 'other';
const ordered = (there: readonly Situation[]) => ORDER.filter((s) => there.includes(s));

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
    ...ordered(there).map((s) => `${WORD[s]}: ${LINE[s]}`),
    `${NONE}: anything else`,
    `Message: "${clip(question, 300)}"`,
    'Word:',
  ].join('\n');
}

// The worked cases are made up; none is a bench case or a request from a phone run. Each thing is
// there alone once with a yes and once without.
const CASES: [Situation[], string, Situation | null, Parameters<typeof situationPrompt>[2]?][] = [
  [['reading'], 'Un peu plus loin', 'reading'],
  [['reading'], 'Remember that my bike is by the station', null],
  [['mailbox'], 'Did the bank send me an email today?', 'mailbox'],
  [['mailbox'], 'Where is my umbrella?', null],
  [
    ['draft'],
    'Lieber am Dienstag',
    'draft',
    { draft: 'Text to Ines: See you on Monday. Send it?' },
  ],
  [
    ['draft', 'mailbox'],
    '¿Dónde queda la farmacia?',
    null,
    { draft: 'Text to Ines: See you on Monday. Send it?' },
  ],
  [['captions'], 'Was hat er zum Preis gemeint?', 'captions'],
  [['captions'], 'I missed that, what did they announce?', 'captions'],
  [['captions'], 'My ears hurt when I fly', null],
  [['name_voice'], 'Person 4 heißt Olga', 'name_voice'],
  [['name_voice'], 'Oublie le nom de mon ancien voisin', null],
  [['reading', 'mailbox'], 'Zoek de mail van de garage', 'mailbox'],
  [['reading', 'name_voice'], 'Salta al prossimo paragrafo', 'reading'],
  [
    ['draft'],
    'Never mind, leave it',
    'draft',
    { draft: 'Email to Ruth, subject Keys: They are here. Send it?' },
  ],
  [['captions', 'mailbox'], 'Wie spät ist es?', null],
  [
    ['recent'],
    'Schick das an Omar',
    'recent',
    { recent: 'Recent in this chat, newest first:\n1. photo found, 25 min ago: "ferry timetable"' },
  ],
  [
    ['recent'],
    'Rename that',
    'recent',
    { recent: 'Recent in this chat, newest first:\n1. file found, 12 min ago: "lease.pdf"' },
  ],
  [
    ['recent'],
    'Will I need an umbrella on Sunday?',
    null,
    {
      recent:
        'Recent in this chat, newest first:\n1. answer, 40 min ago: asked "Who was Ada Lovelace?"',
    },
  ],
];

export const SITUATION_SYSTEM =
  'You do not answer messages. You are told what is going on in a phone assistant, as labelled ' +
  'lines, and a message to it in any language. Say which line the message is about, with one ' +
  'word. Most messages are about something else: a question, a task, a problem, or something ' +
  'told. Those are other.\n\n' +
  CASES.map(([there, q, x, w]) => `${situationPrompt(q, there, w)} ${x ? WORD[x] : NONE}`).join(
    '\n\n',
  );

/** The thing the message is about; null for anything else, no clear word, or one not there. */
export function parseSituation(reply: string, there: readonly Situation[]): Situation | null {
  const said = /^\W*([a-z]+)\b/i.exec(reply)?.[1].toLowerCase();
  if (!said || said === NONE) return null;
  const word = there.find((s) => WORD[s] === said);
  // The word of something not there says it is about none of these.
  if (word || said.length < 4 || Object.values(WORD).includes(said)) return word ?? null;
  // Another word of one line ("inbox" for the email line) names it as well.
  const lines = there.filter((s) => new RegExp(`\\b${said}\\b`, 'i').test(LINE[s]));
  return lines.length === 1 ? lines[0] : null;
}

/**
 * The picks a message about each comes back as when the sorter is not told of it, or words. Its
 * check is asked only after these. A mailbox is connected for good, so its check must cost nothing
 * for a timer or the weather; captions give nothing but an answer, and a voice nothing but a name,
 * so a tool that acts keeps its pick. The others are asked after any pick.
 */
const CAPTION_PICKS: ReadonlySet<string> = new Set([
  'repeat',
  'recap',
  'translate',
  'listening',
  'play_recording',
  'read_messages',
  'missed',
]);
/** What a voice's name comes back as: something told, to keep or to name. */
const VOICE_PICKS: ReadonlySet<string> = new Set([
  'remember',
  'note',
  'name_place',
  'contact_number',
  'show_saved',
  'recap',
]);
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
  // Memory is the sorter's word for the person's own life, a lookup for the world outside: of these,
  // only a voice's name came back as the first, and only a mail to find as the second.
  if (d.kind === 'answer' && d.memory) return there.filter((s) => s === 'name_voice');
  if (d.kind === 'lookup' && !follow)
    there = there.filter((s) => s !== 'captions' && s !== 'name_voice');
  // The day's news is outside the phone: never the mailbox.
  if (d.kind === 'lookup' && d.news) there = there.filter((s) => s !== 'mailbox');
  const only: Partial<Record<Situation, ReadonlySet<string>>> = {
    mailbox: MAIL_PICKS,
    captions: CAPTION_PICKS,
    name_voice: VOICE_PICKS,
  };
  // A voice's name is told, so a reply that asks for something to be done ("remind me to …" after the
  // notes) is never one.
  return there.filter(
    (s) => d.kind !== 'do' || (follow && s !== 'name_voice') || (only[s]?.has(d.tool) ?? true),
  );
}

/**
 * Where a message about [s] goes: its tool, or for captions the memory they are kept in. One that
 * points back to a recent thing can want anything done with it: it is sorted again with the list
 * (decide.ts).
 */
export const situationDecision = (s: Exclude<Situation, 'recent'>): Decision =>
  s === 'captions' ? { kind: 'answer', memory: true } : { kind: 'do', tool: s };
