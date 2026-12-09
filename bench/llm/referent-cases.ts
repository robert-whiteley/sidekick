/**
 * Multi-turn requests whose "that", "it", "the latest one" or "no, I meant …" means one of the
 * few things the chat dealt with lately (src/engine/referents-logic.ts), of every kind: a photo
 * just taken, a shared file, the last answer, a message read out, a notification, a camera view,
 * a reminder, a calendar answer. Each has the exchange just before and the list the app gives the
 * sorter. DECIDE_NO_RECENT=1 leaves the list out: the run before the change, for the comparison
 * (docs/BENCH.md). What is wanted is the tool that acts on the right thing, in any wording.
 */
import { frameReferents, type ReferentStyle } from '@/engine/referents-logic';

export type ReferentCase = [
  id: string,
  request: string,
  previous: { q: string; a: string },
  recent: string,
  want: string[],
];

const STYLE = (process.env.RECENT_STYLE || undefined) as ReferentStyle | undefined;
const L = (...lines: string[]) =>
  frameReferents(
    lines.map((x, i) => `${i + 1}. ${x}`),
    STYLE,
  );

const ADVERT = { q: 'What is this?', a: 'An advert for Amazon books: "Bring a book to life".' };
const PHOTO =
  'photo sent in the chat, just now: asked "What is this?", got "An advert for Amazon…"';
const OLD_SIGN = 'photo sent in the chat, 3 h ago: asked "What does the sign say?"';
const FILE = 'file lease.pdf, 2 min ago: asked "Summarise this.", got "A 12 month lease from…"';
const MSG = 'result, 1 min ago: asked "Read my messages", got "Sam: running late, back at six"';
const NOTE = 'result, 4 min ago: asked "What did I miss?", got "Ana messaged you about dinner"';
const CAL =
  'result, 1 min ago: asked "What\'s on tomorrow?", got "Dentist at 9, lunch with Tom at 1"';
const ANSWER = 'answer, 1 min ago: asked "Capital of Peru?", got "Lima."';
const TABLE = {
  q: 'What is the total cost for each team? Team\tCost Red 31.49 Blue 33.35',
  a: 'Team → SUM of Cost\nBlue: 33.35\nRed: 31.49\nGreen: 15.24\nTotal: 80.08',
};
const TABLE_LIST =
  'result, 1 min ago: asked "What is the total cost for each team…", got "Team → SUM of Cost Blue: 33.35 Red…"';
const INTERP_LIST =
  'result, 2 min ago: asked "Stop the interpreter", got "The interpreter isn\'t open."';
const VIEW = 'picture looked at, just now: asked "What is that?", got "A grey box on a pole"';

export const REFERENT_CASES: ReferentCase[] = [
  // The owner's sequence: a photo just taken, then "that", "the image text", "the latest image".
  ['rf-photo-translate', 'Translate that to French', ADVERT, L(PHOTO, OLD_SIGN), ['do:translate']],
  [
    'rf-photo-text',
    'No, the image text',
    { q: 'Translate that to French', a: 'ceci' },
    L(PHOTO, OLD_SIGN),
    ['do:last_photo', 'do:translate', 'do:look'],
  ],
  [
    'rf-photo-latest',
    'No, what does the latest image say',
    ADVERT,
    L(PHOTO, OLD_SIGN),
    ['do:last_photo'],
  ],
  ['rf-photo-german', 'Can you put the text in German', ADVERT, L(PHOTO), ['do:translate']],
  ['rf-photo-read', 'Read that out', ADVERT, L(PHOTO), ['do:last_photo', 'answer']],
  // look: with the live camera off the app looks at the chat's picture (assistant.ts), so it is right too.
  [
    'rf-photo-it-say',
    'What does it say?',
    ADVERT,
    L(PHOTO, OLD_SIGN),
    ['do:last_photo', 'do:look', 'answer'],
  ],
  [
    'rf-photo-again',
    'Look at the picture again, the small print',
    ADVERT,
    L(PHOTO),
    ['do:last_photo', 'do:look'],
  ],
  ['rf-photo-send', 'Send that to Chloe', ADVERT, L(PHOTO), ['do:message']],
  [
    'rf-photo-edit-text',
    'No, I meant the text on it',
    { q: 'Describe it', a: 'A poster with a book.' },
    L(PHOTO),
    ['do:last_photo', 'answer'],
  ],
  [
    'rf-photo-the-one-before',
    'No, the one before that',
    ADVERT,
    L(PHOTO, OLD_SIGN),
    ['do:find_on_phone', 'do:last_photo', 'answer'],
  ],
  // A shared file.
  [
    'rf-file-translate',
    'Translate it to Spanish',
    { q: 'Summarise this.', a: 'A 12 month lease from March.' },
    L(FILE),
    ['do:translate', 'answer'],
  ],
  [
    'rf-file-when',
    'When does it end?',
    { q: 'Summarise this.', a: 'A 12 month lease from March.' },
    L(FILE),
    ['answer'],
  ],
  [
    'rf-file-send',
    'Email that to Tom',
    { q: 'Summarise this.', a: 'A 12 month lease from March.' },
    L(FILE),
    ['do:email'],
  ],
  [
    'rf-file-no-other',
    'No, the other file',
    { q: 'Summarise this.', a: 'A 12 month lease from March.' },
    L(FILE, ANSWER),
    ['do:find_on_phone', 'answer'],
  ],
  // The last answer.
  [
    'rf-answer-french',
    'Say that in French',
    { q: 'Capital of Peru?', a: 'Lima.' },
    L(ANSWER, PHOTO),
    ['do:translate', 'answer'],
  ],
  [
    'rf-answer-text',
    'Text that to Mum',
    { q: 'Capital of Peru?', a: 'Lima.' },
    L(ANSWER),
    ['do:message'],
  ],
  [
    'rf-answer-repeat',
    'Say that again',
    { q: 'Capital of Peru?', a: 'Lima.' },
    L(ANSWER),
    ['do:repeat'],
  ],
  [
    'rf-answer-save',
    'Remember that',
    { q: 'Capital of Peru?', a: 'Lima.' },
    L(ANSWER),
    ['do:remember', 'do:note'],
  ],
  [
    'rf-answer-more',
    'No, I meant the population',
    { q: 'Capital of Peru?', a: 'Lima.' },
    L(ANSWER),
    ['lookup', 'answer'],
  ],
  // A message read out.
  [
    'rf-msg-reply',
    'Reply that I will be there at seven',
    { q: 'Read my messages', a: 'Sam: running late, back at six' },
    L(MSG),
    ['do:reply_message'],
  ],
  [
    'rf-msg-call',
    'Call him back',
    { q: 'Read my messages', a: 'Sam: running late, back at six' },
    L(MSG),
    ['do:call_back', 'do:call'],
  ],
  [
    'rf-msg-who',
    'Who was that from?',
    { q: 'Read my messages', a: 'Sam: running late, back at six' },
    L(MSG),
    ['answer', 'do:texts'],
  ],
  [
    'rf-msg-latest',
    'Read the latest one again',
    { q: 'Read my messages', a: 'Sam: running late, back at six' },
    L(MSG),
    ['do:read_messages'],
  ],
  // A notification summary.
  [
    'rf-note-reply',
    'Reply to the one from Ana',
    { q: 'What did I miss?', a: 'Ana messaged you about dinner' },
    L(NOTE),
    ['do:reply_message', 'do:message'],
  ],
  [
    'rf-note-what',
    'What did that say exactly?',
    { q: 'What did I miss?', a: 'Ana messaged you about dinner' },
    L(NOTE),
    ['do:missed', 'do:read_messages', 'answer'],
  ],
  // A calendar answer.
  [
    'rf-cal-move',
    'Move that to Friday',
    { q: "What's on tomorrow?", a: 'Dentist at 9, lunch with Tom at 1' },
    L(CAL),
    ['do:move_event'],
  ],
  [
    'rf-cal-delete',
    'Cancel the second one',
    { q: "What's on tomorrow?", a: 'Dentist at 9, lunch with Tom at 1' },
    L(CAL),
    ['do:delete_event'],
  ],
  [
    'rf-cal-remind',
    'Remind me an hour before it',
    { q: "What's on tomorrow?", a: 'Dentist at 9, lunch with Tom at 1' },
    L(CAL),
    ['do:reminder'],
  ],
  // A camera view.
  [
    'rf-view-again',
    "No, it's by a railway, try again",
    { q: 'What is that?', a: 'A grey box on a pole' },
    L(VIEW),
    ['do:look', 'do:last_photo'],
  ],
  [
    'rf-view-text',
    'What does the label on it say?',
    { q: 'What is that?', a: 'A grey box on a pole' },
    L(VIEW),
    ['do:look', 'do:last_photo'],
  ],
  // Several kinds listed: the right one is picked, not just the newest.
  [
    'rf-mix-photo-over-answer',
    'Translate the text in the photo',
    { q: 'Capital of Peru?', a: 'Lima.' },
    L(ANSWER, PHOTO),
    ['do:translate'],
  ],
  [
    'rf-mix-answer-over-photo',
    'Say the answer in Italian',
    { q: 'Capital of Peru?', a: 'Lima.' },
    L(ANSWER, PHOTO),
    ['do:translate', 'answer'],
  ],
  [
    'rf-mix-msg-over-file',
    'Reply to Sam',
    { q: 'Summarise this.', a: 'A 12 month lease from March.' },
    L(FILE, MSG),
    ['do:reply_message'],
  ],
  [
    'rf-mix-file-over-msg',
    'Email the lease to Tom',
    { q: 'Read my messages', a: 'Sam: running late, back at six' },
    L(MSG, FILE),
    ['do:email'],
  ],
  // A request about something else is not pulled to the list.
  ['rf-none-weather', 'What is the weather tomorrow?', ADVERT, L(PHOTO), ['do:weather']],
  ['rf-none-timer', 'Set a timer for ten minutes', ADVERT, L(PHOTO), ['do:timer']],
  // A setting named like a tool: with an earlier answer listed, "Turn on online lookup" went to
  // lookup, or to help about settings (emulator settings_by_voice, 9 Dec 2026).
  [
    'rf-none-online-on',
    'Turn on online lookup',
    TABLE,
    L(TABLE_LIST, INTERP_LIST),
    ['do:app_setting'],
  ],
  [
    'rf-none-online-off',
    'Turn off online lookup',
    TABLE,
    L(TABLE_LIST, INTERP_LIST),
    ['do:app_setting'],
  ],
];
