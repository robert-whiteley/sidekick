/**
 * Whether a question asked while a file stays attached is about that file. Everything the sorter
 * left as an answer or a lookup was answered from the file, so sixteen general questions in a row
 * got the file's facts or "It does not say." (Pixel 5, 27 Dec, row N2). The sorter's word can't
 * settle it: a question about the file's text reads like a general one and was sent to the web
 * (emulator h2h F01, F02). What can is the file's own words, so the model reads the message beside
 * a little of the file: how it begins and the passages nearest the question.
 *
 * A short pass after the sort, like the check of a message against what is going on
 * (situation-logic.ts), with its prompt kept on disk: a few hundred tokens are read, never the
 * whole file, so a general question no longer waits for the file to be read either.
 * Pure; the pass is decide.ts's (aboutDocked). Tested in __tests__/docked-test.ts; measured by the
 * `docked` bench.
 */
import { lookupPassages, type Section } from './long-read-logic';

/** What the check reads of the file: its beginning, and the passages nearest the question. */
export type DockedGist = { name: string; begins: string; near: string };

/** A file up to this long is read whole; of a longer one, this much of its beginning. */
export const DOCKED_WHOLE_CHARS = 900;
const BEGINS_CHARS = 400;
const NEAR_CHARS = 700;
const PASSAGE_CHARS = 300;

const flat = (t: string) => t.replace(/\s+/g, ' ').replace(/"/g, "'").trim();

/** Null when there is no text to read it against (a recording still being read, a photo). */
export function dockedGist(name: string, text: string, question: string): DockedGist | null {
  const all = text.trim();
  if (!all) return null;
  if (all.length <= DOCKED_WHOLE_CHARS) return { name: flat(name), begins: flat(all), near: '' };
  const rest: Section[] = [{ label: '', text: all.slice(BEGINS_CHARS) }];
  const near = lookupPassages(rest, question, NEAR_CHARS, PASSAGE_CHARS);
  return {
    name: flat(name),
    begins: `${flat(all.slice(0, BEGINS_CHARS))}…`,
    near: near ? flat(near.text) : '',
  };
}

const clip = (t: string, n: number) => (t.length > n ? `${t.slice(0, n)}…` : t);

/** Said for the answer of the question before, when that one was answered from the file. */
export const FROM_FILE = '(from the document)';

/** The three things a message can ask for; the first two are about the file. */
const SAID = 'said';
const UNSAID = 'unsaid';
const WORLD = 'world';

/** The message beside the file's own words, as the check reads it. */
export function dockedPrompt(
  question: string,
  gist: DockedGist,
  previous?: { q: string; a: string },
): string {
  const says = `${gist.begins}${gist.near ? ` … ${gist.near}` : ''}`;
  return [
    `Document "${clip(gist.name, 80)}": "${says}"`,
    ...(previous
      ? [`Before it: "${clip(previous.q, 120)}" was answered "${clip(previous.a, 200)}"`]
      : []),
    `Message: "${clip(question, 300)}"`,
    'Word:',
  ].join('\n');
}

// The worked cases are made up; none is a bench case or a question from a phone run.
const LEASE: DockedGist = {
  name: 'lease.pdf',
  begins:
    'Lease. Landlord: Ann Moss. Flat 3, 9 Quay Street. Rent 800 a month, due on the 1st. No smoking.',
  near: '',
};
const RADIO: DockedGist = {
  name: 'radio.pdf',
  begins: 'Radio KR-2, instructions. Hold MENU to set a station. Runs on two AA batteries.',
  near: '',
};
const TRIP: DockedGist = {
  name: 'Brief.docx',
  begins:
    'Klassenfahrt nach Trier vom 4. bis 6. Mai. Kosten 95 Euro. Treffpunkt: Schulhof, 7:45 Uhr.',
  near: '',
};
const CASES: [DockedGist, string, string, { q: string; a: string }?][] = [
  [LEASE, 'When is the rent due?', SAID],
  [LEASE, 'How big is the kitchen?', UNSAID],
  [LEASE, 'How do I poach a pear?', WORLD, { q: 'Who is the landlord?', a: FROM_FILE }],
  [LEASE, 'Est-ce que le loyer va augmenter ?', UNSAID],
  [RADIO, 'Does it have Bluetooth?', UNSAID],
  [RADIO, 'Who invented the radio?', WORLD],
  [RADIO, '¿Qué pilas lleva?', SAID, { q: 'What is the capital of Peru?', a: 'Lima.' }],
  [RADIO, 'Write a poem about autumn', WORLD],
  [TRIP, 'Welche Lehrerin fährt mit?', UNSAID],
  [TRIP, 'Warum ist Schnee weiß?', WORLD, { q: 'Was kostet das?', a: FROM_FILE }],
  [TRIP, 'Quanto pesa un elefante?', WORLD],
  [
    TRIP,
    'And how many people live there?',
    WORLD,
    { q: 'What is the biggest city in Kenya?', a: 'Nairobi.' },
  ],
  [TRIP, 'What should be packed?', UNSAID],
  [LEASE, 'Was ist der Unterschied zwischen Miete und Pacht?', WORLD],
  [
    LEASE,
    'Which floor is it on?',
    UNSAID,
    { q: 'Why do onions make you cry?', a: 'They release a gas that stings.' },
  ],
  [
    RADIO,
    'Comment nettoyer un tapis ?',
    WORLD,
    { q: 'What batteries does it take?', a: FROM_FILE },
  ],
  [TRIP, 'Wo wird übernachtet?', UNSAID],
  [TRIP, 'How far is the moon?', WORLD, { q: 'Wann geht es los?', a: FROM_FILE }],
];

export const DOCKED_TOKENS = 3;

/**
 * Three words, not a yes or no: asked only whether the message is about the file, the model
 * answered whether the file says it, and "Is there a swimming pool?" about a gym's terms left the
 * file (3 of 18 such questions kept; 17 of 18 with these; docs/BENCH.md "A file that stays
 * attached").
 */
export const DOCKED_SYSTEM =
  'You do not answer messages. A person has a document open in a chat with a phone assistant ' +
  'and sends a message. Say what the message asks for, with one word.\n' +
  `${WORLD}: general knowledge, how something is done, advice or a task, whatever the document is.\n` +
  `${SAID}: something the document says.\n` +
  `${UNSAID}: a detail of this very thing, place, plan or company that the document leaves out.\n\n` +
  CASES.map(([d, q, x, b]) => `${dockedPrompt(q, d, b)}\n${x}`).join('\n\n');

/** True: about the file. False: the model's own word that it is not. Null: no clear word. */
export function parseDocked(reply: string): boolean | null {
  const said = /^\W*([a-z]+)\b/i.exec(reply)?.[1].toLowerCase();
  return said === WORLD ? false : said === SAID || said === UNSAID ? true : null;
}
