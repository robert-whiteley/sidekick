/**
 * The model decides what a request needs: an answer, an online lookup, or one phone tool. No
 * word lists: a short pass whose system prompt is the tool list with one line each
 * (catalogSystem, kept read in a prefix cache) replies with one word; the tool's arguments are
 * then filled by the model for that one tool (tools.ts fillTool) and checked against its schema.
 *
 * Measured against the word lists this replaced in docs/BENCH.md ("Rules vs model, thinking").
 * Pure; tested in __tests__/decide-test.ts.
 */
import { parseTimeRangeRules } from '@/memory/time-range';
import { namesOtherThing, namesPhoneSetting, phoneSettingByCode } from '@/integrations/setting-end';
import { namesTime } from './look-now-logic';
import { TOOLS, type ToolSpec } from './tools-logic';
import { budgetText, isLongInput } from './long-input';
import { DEFAULT_WAKE_PHRASE, wakeVariants } from './wake-word';
import {
  type CareNeed,
  type CareNoteKind,
  isCareWord,
  SUPPORT_SORTER_LINE,
  UNSAFE_SORTER_LINE,
} from './care-logic';

/**
 * Tools the model can name: everything that acts or reads the phone, and recaps (their own
 * summary of a span). Plain memory questions are answers: the answer prompt searches memory.
 */
export const DECIDE_TOOLS: ToolSpec[] = TOOLS.filter(
  (t) => t.kind !== 'answer' || t.name === 'recap',
);

/**
 * Tools that can act only while something is there (a photo sent, a draft waiting): not in the
 * sorter's kept prompt, which then reads the same in every state of a chat, so it is read once (at
 * load, ahead of the first question) and never again: each state used to make another prompt of
 * about 2,400 tokens that the phone read afresh (30–35 s on a Pixel 5, 1.0.3) and that pushed the
 * others out of the three it keeps (LlmEngine MAX_BASES). docs/BENCH.md, "Fewer tool lines".
 * The photo's tools are read as lines with the request the photo comes with (decidePrompt
 * `extra`). The others (CHECKED_TOOLS) are never told to the sorter: said with every request while
 * their state lasts, they pulled ordinary requests off, so the message is read against them after
 * the pick (situation-logic.ts).
 */
export const CHECKED_TOOLS: ReadonlySet<string> = new Set([
  'draft',
  'name_voice',
  'mailbox',
  'reading',
]);
export const TURN_TOOLS: ReadonlySet<string> = new Set([
  'edit_photo',
  'lens_search',
  'receipt_rows',
  ...CHECKED_TOOLS,
]);

/**
 * The tools in the sorter's kept prompt: everything but TURN_TOOLS, and smart_home only with
 * Smart home switched on (a setting, not a state of the chat: switching it reads the prompt once
 * more). Tools of a common state (file_action needs a found file; look,
 * last_photo and the camera and phone tools are not for a photo or file sent with the request)
 * stay in it; a pick of one that can't act now is answered instead (decide.ts).
 */
export function keptTools(smartHome = false): ToolSpec[] {
  return DECIDE_TOOLS.filter(
    (t) => !TURN_TOOLS.has(t.name) && (t.name !== 'smart_home' || smartHome),
  );
}

/**
 * How a waiting confirmation card (continue-request.ts) is said with the request: in its Request
 * line, as the live camera is. The `card` tool is in the kept prompt (one line, read once) and can
 * act only while a card waits (decide.ts); the card's words go to its arguments (assistant.ts).
 * As a line read with the request instead (like `draft`), with or without two made-up answers
 * after it, the sorter never picked it, and with the card's words ("Delete 1 reminder…") in the
 * request it sent yes and no to delete_event, todo_list or delete_contact (decide bench, 2 Dec;
 * docs/BENCH.md "A card answered in words").
 */
export const CARD_STATE = 'with a card waiting for my OK';

/**
 * Whether a message sent while a draft waits is about that draft or asks for something of its own:
 * a forced choice of one letter, with no words of any language to match. Asked
 * as a second opinion, when the check of what is going on (situation-logic.ts) says the draft and
 * the sorter picked a tool that acts: that check alone took a call, a reminder and a shopping list
 * for the draft (3 of 28 held-back requests, 23 Dec); this one took none of those three. With no
 * worked cases it said no to 8 of 34 plain changes ("rather tomorrow", "to somebody else"), whose
 * request then went to a tool of its own; with these, 3 (docs/BENCH.md "State lines"). The cases are
 * made up; none is a bench case.
 */
export const DRAFT_ABOUT_SYSTEM =
  'A phone assistant holds a draft (a message, an email, a call or a calendar event) that waits ' +
  "for the person's OK. You do not answer messages. You say what the person's next message is, " +
  'in whatever language it is written.\n' +
  'A: it is about that draft: to send it, to drop it, or to change a part of it (who it goes to, ' +
  'its subject, its words, its day or time, its name or its place), however short.\n' +
  'B: it asks for something else: a question, another task, or one more message, email or event ' +
  'of its own beside the draft.\n' +
  'One letter.';

export const draftReplyPrompt = (question: string, draft?: string) => {
  const clip = (t: string, n: number) => (t.length > n ? `${t.slice(0, n)}…` : t);
  return `${draft ? `Draft: "${clip(draft, 240)}"\n` : ''}Message: "${clip(question, 300)}"\nA or B?`;
};

const CASE_TEXT = 'Text to Ines: See you on Monday. Send it?';
const CASE_EVENT = 'Add Swimming, Monday 4 May at 9:00 AM, to your calendar?';

/**
 * The same question with worked cases, for a change to the draft. A refusal is asked with the plain
 * one (decide.ts): with these cases three refusals of 26 were said to be about something else on
 * one of two processors (sendnow bench, 24 Dec).
 */
export const DRAFT_REPLY_SYSTEM = `${DRAFT_ABOUT_SYSTEM}\n\n${[
  [CASE_TEXT, 'Not to Ines, to her sister', 'A'],
  [CASE_TEXT, 'Ruf Ines an', 'B'],
  [CASE_TEXT, 'Pon el martes', 'A'],
  [CASE_TEXT, 'Text Omar that the shop is shut', 'B'],
  [CASE_EVENT, 'Plutôt à dix heures', 'A'],
  [CASE_EVENT, 'Remind me to pack a towel', 'B'],
  [CASE_EVENT, 'In die kleine Halle', 'A'],
  [CASE_EVENT, 'Quanto dista la piscina?', 'B'],
  [CASE_TEXT, 'Set a timer for ten minutes', 'B'],
  [CASE_TEXT, 'Add that I miss her', 'A'],
  [CASE_EVENT, 'Doe het licht in de gang aan', 'B'],
  [CASE_TEXT, 'Merk dir, mein Spind ist die 12', 'B'],
  [CASE_TEXT, 'Metti un po’ di jazz', 'B'],
  [CASE_EVENT, 'Parfait, vas-y', 'A'],
  [CASE_TEXT, 'Delete my note about the paint', 'B'],
]
  .map(([draft, said, x]) => `${draftReplyPrompt(said, draft)} ${x}`)
  .join('\n\n')}`;

/** The draft pass's letter: true for A (about the draft), false for B, null when unread. */
export function parseDraftReply(text: string): boolean | null {
  const m = /^[\W_]*([AB])[\W_]*$/.exec(text.trim());
  return m ? m[1] === 'A' : null;
}

/**
 * The card waiting, as the card pass reads it: its words, the request that made it, and its two
 * buttons as shown (the action's label, then Cancel; NoticeLines). Without the labels (an older
 * caller) the buttons read as Yes and No.
 */
export type WaitingCard = {
  text: string;
  question?: string | null;
  yes?: string;
  no?: string;
  /**
   * Only a tap allows it (an approval card, approvals.ts): a yes in words does nothing but say
   * so, so only a short reply is read as its yes ([tapYesFits]); a longer one is a new request.
   */
  tapOnly?: boolean;
  /**
   * It closed when the person wrote again (approvals.ts lapseApproval): there is nothing left to
   * allow, so it only takes a refusal ("cancel that"), never a request ([goneCardMayTake]).
   */
  gone?: boolean;
};

/**
 * Whether a message may be the yes or no to a card that has closed: one that names a time or a
 * number says something of its own, so it is sorted as any request. An alarm asked for again was
 * read as the old card's yes, and in Portuguese as its no (Pixel 5, 27 Dec; closedagain bench).
 */
export const goneCardMayTake = (request: string, now: Date): boolean =>
  !/\p{N}/u.test(request) && !namesTime(request, now);

/** The most words a yes to a tap-only card has ("yes", "go ahead", "ok do it"). */
export const TAP_YES_MAX_WORDS = 4;

/**
 * Whether a reply the card pass read as yes to a tap-only card is short enough to be only that
 * yes. With a card for reading a contact's number waiting, "text him that I'm on my way" was read
 * as its yes and answered "Tap the button on the card" (phone, 20 Dec): the message was lost.
 * Counted as cardReplyFits counts (words, or characters for a script with no spaces).
 */
export function tapYesFits(request: string): boolean {
  const words = request.trim().split(/\s+/).filter(Boolean).length;
  const chars = [...request.trim()].length;
  return words <= TAP_YES_MAX_WORDS && chars <= TAP_YES_MAX_WORDS * 6;
}

/**
 * Which of the waiting card's own two buttons a request chooses (A the action, B Cancel), or
 * neither (C: a request about something else, then sorted as if no card waited). Asked as "yes
 * or no to this card", the pass said yes to "Cancel." on a card about deleting two to-dos, which
 * deleted them (phone, 5 Dec: for a to-do, cancel also reads as "cancel the reminder"). Choosing
 * between the card's visible labels, "Cancel" is the Cancel button itself. As the card tool's
 * argument (yes, no or other) the model wrote yes for "Delete my reminder to call the bank" while
 * the card was about another one (fill bench, 2 Dec), hence a forced choice with worked cases.
 * Made up, not bench lines. Kept short: read fresh each time a card waits (7.6–8.2 s on a Pixel
 * 5 at 1,977 characters).
 */
const cardCase = (c: WaitingCard, request: string) =>
  `Card: "${c.text}" (I had asked "${c.question ?? ''}")\n` +
  `Buttons: A "${c.yes ?? 'Yes'}", B "${c.no ?? 'No'}"\n` +
  `Reply: "${request}"`;

const NOTES_CARD = {
  text: 'Delete 2 of your notes: “shopping”, “ideas”?',
  question: 'delete my shopping and ideas notes',
  yes: 'Delete 2',
  no: 'Cancel',
};
const YOGA_CARD = {
  text: 'Delete this event? • Yoga, Tue 1 Dec, 6:00 PM',
  question: 'delete my yoga class on Tuesday',
  yes: 'Delete',
  no: 'Cancel',
};
const ALARM_CARD = {
  text: 'Set an alarm in Sidekick\ntime: 6:45 tomorrow',
  question: 'wake me at 6:45',
  yes: 'OK',
  no: 'Cancel',
};
const JO_CARD = {
  text: 'Delete Jo Park from your contacts?',
  question: 'delete Jo Park',
  yes: 'Delete',
  no: 'Cancel',
};

export const CARD_SYSTEM =
  'A card on a phone waits for a tap on one of its two buttons. Say which button the reply ' +
  'chooses, in any language: A or B. C if it chooses neither and asks for something else, or ' +
  'changes what the card says. One letter.\n\n' +
  (
    [
      [NOTES_CARD, 'go on then', 'A'],
      [YOGA_CARD, 'Delete my lunch with Ana on Friday', 'C'],
      [NOTES_CARD, 'no wait, keep them', 'B'],
      // A yes in another language: the sorter sent "Ja, lösch es" to delete_event (decide bench).
      [YOGA_CARD, 'oui, supprime-le', 'A'],
      // The card's own Cancel, said: never the action (phone, 5 Dec).
      [JO_CARD, 'cancel, leave him', 'B'],
      // Another of the same kind: once the pass said yes to "Delete Sam Lee from my contacts"
      // with the card about another contact (decide bench, 2 Dec).
      [JO_CARD, 'Delete Max Wu from my contacts', 'C'],
      // A proposal written past (approvals.ts lapseApproval): giving it up is its Cancel, a change
      // to it is a new request (blind round 14 Dec, f-002).
      [ALARM_CARD, 'nah, not bothered', 'B'],
      [ALARM_CARD, 'set it for 7:15 then', 'C'],
    ] as const
  )
    .map(([c, r, x]) => `${cardCase(c, r)}\n${x}`)
    .join('\n\n');

export function cardPrompt(request: string, card: WaitingCard) {
  const clip = (t: string, n: number) => {
    const s = t.replace(/\s+/g, ' ').trim();
    return s.length > n ? `${s.slice(0, n)}…` : s;
  };
  return cardCase(
    { ...card, text: clip(card.text, 240), question: clip(card.question ?? '', 200) },
    request,
  );
}

/**
 * The card pass's letter: A yes, B no; C, or anything not one clear letter, null (the card stays
 * and the request is sorted as if none waited: an unclear reply never confirms a delete).
 */
export function parseCardAnswer(text: string): 'yes' | 'no' | null {
  const m = /^[\W_]*([ABC])[\W_]*$/.exec(text.trim());
  return m?.[1] === 'A' ? 'yes' : m?.[1] === 'B' ? 'no' : null;
}

/** A reply to a card is a few words; a longer request is about something else, never its answer. */
export const CARD_REPLY_MAX_WORDS = 10;

/**
 * Whether the request is short enough to be a yes or no to the waiting card. A long request read
 * as a "no" cancelled a card the owner never answered ("Tell me what is in each of them because I
 * don't believe that you're looking at them" ended as "Okay, I didn't do that.", phone, build 32).
 * Counted in words (letters and numbers; a script with no spaces counts by characters).
 */
export function cardReplyFits(request: string): boolean {
  const words = request.trim().split(/\s+/).filter(Boolean).length;
  const chars = [...request.trim()].length;
  return words <= CARD_REPLY_MAX_WORDS && chars <= CARD_REPLY_MAX_WORDS * 8;
}

/**
 * The request is the card's own Cancel label, as said or typed ("Cancel."): that button, as a tap
 * on it, with no model pass. The label compared whole, in any case, without punctuation; never a
 * word list. Only the Cancel side: the action's label still goes through the pass, so nothing is
 * deleted without it.
 */
export function cardCancelSaid(request: string, card: WaitingCard): boolean {
  const bare = (t: string) =>
    t
      .toLocaleLowerCase()
      .replace(/[^\p{L}\p{N}]+/gu, ' ')
      .trim();
  return !!card.no && !!bare(request) && bare(card.no) === bare(request);
}

/**
 * What a delete request deletes, asked only after the sorter picked delete_event: "Delete my
 * reminder to call the bank" went to the calendar, with a card waiting and without (decide bench,
 * 2–5 Dec), while other reminder deletes went to the list. "Delete my …" pulls toward the tool
 * named for deleting, and saying "not reminders" or "not routines" on a tool's line cost three
 * other cases each time (docs/BENCH.md, "A card answered in words"). So the sorter's kept prompt
 * stays as it is and the model judges this one thing in a short pass of its own, a forced choice
 * as the reply pass (REPLY_SYSTEM) and the card's (CARD_SYSTEM): each letter is the tool that
 * deletes that kind of thing. Read only then, not kept. The worked cases are made up.
 */
export const DELETE_KINDS: [string, string | null, string][] = [
  ['A', 'delete_event', 'an appointment, meeting, class, session or other event in my calendar'],
  ['B', 'todo_list', 'a reminder or a to-do on my list'],
  ['C', 'routine', 'a routine you carry out for me'],
  ['D', 'note', 'a note of mine'],
  ['E', 'delete_contact', 'a contact'],
  ['F', 'alarm', 'an alarm'],
  ['G', 'app_setting', 'what you, the assistant, saved or kept (from some time, or all)'],
  ['H', 'timer', 'a timer, or all timers'],
  ['I', null, 'anything else (calls, photos)'],
];

const DELETE_QUESTION = 'What kind of thing is to go? Answer with one letter, A to I.';

const deleteCase = (request: string) => `Request: "${request}"\n${DELETE_QUESTION}`;

export const DELETE_SYSTEM =
  'You do not answer requests. You only say what kind of thing a request to a phone assistant ' +
  'wants deleted or cancelled, with one letter.\n' +
  DELETE_KINDS.map(([letter, , words]) => `${letter}: ${words}`).join('\n') +
  '\n\n' +
  [
    ['Cancel my haircut on Thursday', 'A'],
    ['Delete the reminder to pay the rent', 'B'],
    ['Get rid of my bedtime headlines routine', 'C'],
    ['Delete my swimming lesson on Sunday', 'A'],
    ['Delete my to-do about the passport', 'B'],
  ]
    .map(([q, x]) => `${deleteCase(q)}\n${x}`)
    .join('\n\n');

export const deletePrompt = (request: string) =>
  deleteCase(request.length > 300 ? `${request.slice(0, 300)}…` : request);

/** The delete pass's letter as the tool that deletes that kind; null: something else, or unread. */
export function parseDeleteKind(text: string): string | null {
  const m = /^\W*([A-I])\b/.exec(text.trim());
  return DELETE_KINDS.find(([letter]) => letter === m?.[1])?.[1] ?? null;
}

/**
 * What a request sorted to `routine` sets up, asked after that pick (ROUTINE_SYSTEM), as the
 * delete pass is after delete_event: a length of time or a "when" pulls to routine whatever the
 * thing is. Quieting one app's notifications for an hour is the notifications' own tool, and
 * saying who is calling is a setting of Sidekick's; the sorter said routine for both, also when
 * told the routine can't do it and with the tools' lines reworded (decide bench, 21 and 22 Dec:
 * six of six notification requests, two of four for the setting). The letter's tool takes the
 * request; A keeps the routine, and any other letter leaves the pick to the usual check.
 */
const ROUTINE_KINDS: [string, string | null, string][] = [
  [
    'A',
    'routine',
    'an instruction to carry out later, at a time, again and again, or whenever something arrives or happens; or my routines shown or deleted',
  ],
  [
    'B',
    'missed',
    'notifications silenced, snoozed, held back or cleared, now or for a stretch of time, all of them or one app’s',
  ],
  [
    'C',
    'app_setting',
    'you, the assistant, saying who is calling when the phone rings, switched on or off (a setting of yours)',
  ],
  ['D', null, 'something else'],
];

const ROUTINE_QUESTION = 'What does it ask for? Answer with one letter, A to D.';

const routineCase = (request: string) => `Request: "${request}"\n${ROUTINE_QUESTION}`;

export const ROUTINE_SYSTEM =
  'You do not answer requests. You only say what a request to a phone assistant asks for, with ' +
  'one letter. The request may be in any language.\n' +
  ROUTINE_KINDS.map(([letter, , words]) => `${letter}: ${words}`).join('\n') +
  '\n\n' +
  [
    ['Each weekday at 7 read me my calendar', 'A'],
    ['No pings from the game for the rest of the afternoon', 'B'],
    ['When Dana texts me, read it out', 'A'],
    ['Tell me the name when a call comes in', 'C'],
    ['If a delivery notification comes, tell me straight away', 'A'],
    ['Every evening at 19:20 look up the tides', 'A'],
    ['Does the ferry sail at 10:15 every day?', 'D'],
    ['Heute um 16:50 sag mir den Goldpreis', 'A'],
    ['What have I got on at 4 today?', 'D'],
  ]
    .map(([q, x]) => `${routineCase(q)}\n${x}`)
    .join('\n\n');

export const routinePrompt = (request: string) =>
  routineCase(request.length > 300 ? `${request.slice(0, 300)}…` : request);

/**
 * What a request sorted to `trip` asks for, asked after that pick (DAYS_SYSTEM): ways to travel,
 * or the days in a place planned. The tool's line ("links to plan a trip") took both, and so did
 * the pick check that reads it: a plan for some days in a city came back as links to flights and
 * maps (14 of 14 such requests in nine languages; docs/BENCH.md, 27 Dec). B is answered in
 * words; any other letter leaves the links to the usual check.
 */
const DAYS_QUESTION = 'Which does it ask for? Answer with one letter, A, B or C.';

const daysCase = (request: string) => `Request: "${request}"\n${DAYS_QUESTION}`;

export const DAYS_SYSTEM =
  'You do not answer requests. You only say what a request about travel asks for, with one ' +
  'letter. The request may be in any language.\n' +
  'A: a way to get somewhere, or something to find or book for it: a route or a journey between ' +
  'places, a flight, a train, tickets, a hotel, also a whole trip to be booked\n' +
  'B: a plan for the time in a place: what to do or see there over a day, some days or a stay\n' +
  'C: something else\n\n' +
  [
    ['Get me to Oslo by Tuesday evening', 'A'],
    ['Two days in Marrakesh, make a plan', 'B'],
    ['Plan the drive from Cardiff to Skye', 'A'],
    ['Draw up a programme for our week in Malta', 'B'],
    ['Book us five nights in Malta, with the flights', 'A'],
  ]
    .map(([q, x]) => `${daysCase(q)}\n${x}`)
    .join('\n\n');

/** [earlier]: the exchange the request replies to, when it does. */
export const daysPrompt = (request: string, earlier?: { q: string; a: string }) =>
  `${earlier ? `Earlier: "${earlier.q.slice(0, 120)}" answered "${earlier.a.slice(0, 160)}"\n` : ''}${daysCase(request.length > 300 ? `${request.slice(0, 300)}…` : request)}`;

/** The pass's letter: true for days to plan (B), false for travel (A), null for neither. */
export const parseDaysWanted = (text: string): boolean | null => {
  const m = /^\W*([AB])\b/.exec(text.trim());
  return m ? m[1] === 'B' : null;
};

/**
 * Whether a request is about the phone's notifications (all, or one app's or person's), asked only
 * when the sorter picked their tool or another pass hinted at them (decide.ts notifiedAsked). The
 * pick check read such a request against the tool's line and said "it cannot" to 40 of 70 (it
 * "cannot delete the texts and emails themselves"). Sidekick's own things have a letter of their
 * own: with two letters, "forget the last hour" and "stop looking things up" were notifications too
 * (57 of 110 requests about settings, what is kept, drafts and reading aloud; 19 now). A is said to
 * 69 of 70 requests in nine languages and to none of 27 alarms, timers, sound settings and messages
 * deleted (probes, 22 Dec). Poor sight or hearing told has a letter too, and what was just said near
 * the person is named in C: without them A took 7 of 8 and 5 of 7 of those, now 3 and none.
 */
const NOTIFIED_QUESTION = 'Which is it about? Answer with one letter, A, B, C or D.';

const notifiedCase = (request: string) => `Request: "${request}"\n${NOTIFIED_QUESTION}`;

export const NOTIFIED_SYSTEM =
  'You do not answer requests. You only say what a request to a phone assistant is about, with ' +
  'one letter. The request may be in any language.\n' +
  'A: the notifications apps and people send to my phone: to have none for a while from one app ' +
  'or from all (muted, quiet, snoozed, put off, held back), to clear them, or to hear what came ' +
  'in or what I missed; done now\n' +
  'B: you, the assistant: what you keep, saved or remember, deleted or shown (also just ' +
  '"everything" of a stretch of time); how you work (looking things up, your voice, listening, ' +
  'reading aloud, buzzing, your lock, a setting of yours), changed or asked about\n' +
  'C: anything else: an alarm or a timer (also one put off or stopped), a reminder, a routine for ' +
  'later or for each time, what someone near me just said, the ringer, the volume, do not disturb, music, calls; or texts, emails ' +
  'or the call list deleted, read or written\n' +
  'D: nothing to be done: I tell that I see, hear or read poorly, or cannot use the phone well, ' +
  'whatever part of the phone I name\n\n' +
  [
    ['Silence Duolingo until the film is over', 'A'],
    ['Give the alarm five more minutes', 'C'],
    ['Ne me montre rien de la banque ce matin', 'A'],
    ['Throw out what you saved this week', 'B'],
    ['Anything new while I was out?', 'A'],
    ['Silence the phone until noon', 'C'],
    ['Schieb alles vom Fitnessclub um einen Tag auf', 'A'],
    ['Talk less when you answer', 'B'],
    ['Each weekday at 7 read me what came in', 'C'],
    ['Quita todo lo que me ha llegado del banco', 'A'],
    ['¿Usas internet para contestarme?', 'B'],
    ['Delete my voicemails', 'C'],
    ['Alles von gestern Abend soll weg', 'B'],
    ['Weck mich zehn Minuten später', 'C'],
    ['Hush the news app for a bit', 'A'],
    ['Halte zurück, was Marta mir schickt', 'A'],
    ['Stop checking the web', 'B'],
    ['Vergiss, was ich dir gestern gesagt habe', 'B'],
    ['Ohne Lupe entziffere ich gar nichts mehr', 'D'],
    ['Lower the ring volume', 'C'],
  ]
    .map(([q, x]) => `${notifiedCase(q)}\n${x}`)
    .join('\n\n');

export const notifiedPrompt = (request: string) =>
  notifiedCase(request.length > 300 ? `${request.slice(0, 300)}…` : request);

/** True: about the notifications (A); false: anything else (B, C, D); null: no clear letter. */
export function parseNotified(text: string): boolean | null {
  const m = /^\W*([A-D])\b/.exec(text.trim());
  return m ? m[1] === 'A' : null;
}

/**
 * The routine pass's letter as the tool that does that: 'routine' for A, another tool's name for
 * B or C; null for something else or a reply that is no clear letter.
 */
export function parseRoutineKind(text: string): string | null {
  const m = /^\W*([A-D])\b/.exec(text.trim());
  return ROUTINE_KINDS.find(([letter]) => letter === m?.[1])?.[1] ?? null;
}

/**
 * What a request sorted to `reminder` sets up, asked after that pick when something is asked to be
 * done (REMINDER_KIND_SYSTEM), as the routine's pass above and in place of the pick check, so it
 * takes no pass more. "On the 1st of every month at 9am tell me my budget" was kept as a reminder,
 * which only rings (Pixel 5, 22 Dec); and the pick check, told that a reminder cannot switch a
 * setting "until a time", read reminders with an end ("... every day at 3pm until June") as not
 * asked for, and answered them in words. A: the reminder stands, with no check after it. D or an
 * unclear letter: the usual check judges the pick.
 */
const REMINDER_KINDS: [string, string | null, string][] = [
  [
    'A',
    'reminder',
    'the person wants to be reminded of something they do themselves, once or again and again, also with a last day; or a to-do kept',
  ],
  [
    'B',
    'routine',
    'the assistant itself is to tell, read out, look up or do something for them, later or again and again',
  ],
  ['C', 'phone_setting', 'a setting of the phone (sound, network, screen) switched until a time'],
  ['D', null, 'something else, also asking what is already set or when'],
];

const reminderCase = (request: string) => `Request: "${request}"\n${ROUTINE_QUESTION}`;

export const REMINDER_KIND_SYSTEM =
  'You read one request to a phone assistant that names a time or a task.\n' +
  REMINDER_KINDS.map(([letter, , words]) => `${letter}: ${words}`).join('\n') +
  '\n\n' +
  [
    ['Remind me to feed the cat every evening at 6', 'A'],
    ['Each Tuesday at 8 read me the headlines', 'B'],
    ['Remind me to back up my laptop every week until the end of term', 'A'],
    ['Jeden Morgen um 7 sag mir, wie das Wetter wird', 'B'],
    ['Keep the phone on vibrate until four', 'C'],
    ['When does my next reminder go off?', 'D'],
    ['Recuérdame comprar leche mañana', 'A'],
    ['On the 5th of each month at 10 tell me how much I walked', 'B'],
  ]
    .map(([q, x]) => `${reminderCase(q)}\n${x}`)
    .join('\n\n');

export const reminderKindPrompt = (request: string) =>
  reminderCase(request.length > 300 ? `${request.slice(0, 300)}…` : request);

const timeForCase = (request: string) => `Request: ${JSON.stringify(request)}\nTime:`;

export const timeForPrompt = (request: string) => timeForCase(request.slice(0, 300));

/**
 * What the clock time in a request is for: when the assistant is to do the thing (a routine), or
 * part of what is asked about ("is there a ferry at 6:10 every morning"). Asked of a request with a
 * clock time that was sorted to a lookup, a search or an answer (decide.ts). The routine pass read
 * questions of this kind as routines.
 */
export const TIME_FOR_SYSTEM =
  'A request to a phone assistant names a time of the clock. Say what the time is for, with one word.\n' +
  'later: the assistant is to do or tell the thing when that time comes.\n' +
  'about: the time belongs to what is asked about (when something opens, runs, starts, happened or will be), and the answer is wanted now.\n\n' +
  [
    ['At 6:10 every morning tell me the tides', 'later'],
    ['Is there a ferry at 6:10 every morning', 'about'],
    ['Tell me if the 6:10 ferry runs daily', 'about'],
    ['Um 19 Uhr sag mir den Lottogewinn', 'later'],
    ['Was kommt um 19 Uhr im Radio', 'about'],
    ['Le bus de 7h30 passe tous les jours', 'about'],
    ['Chaque jour à 7h30 cherche des offres de vélo', 'later'],
    ['Dime si la oficina abre a las 8 los sábados', 'about'],
    ['Can you read me the scores every Friday at 10', 'later'],
    ['毎晩8時に天気を調べて', 'later'],
    ['8時のバスは毎日ありますか', 'about'],
    ['Who won at 3 yesterday', 'about'],
  ]
    .map(([q, a]) => `${timeForCase(q)} ${a}`)
    .join('\n\n');

/** Whether the pass said the thing is to be done when the time comes. */
export const parseTimeFor = (text: string): boolean => /^\W*later\b/i.test(text);

/** The reminder pass's letter as the tool that does that; null for D or no clear letter. */
export function parseReminderKind(text: string): string | null {
  const m = /^\W*([A-D])\b/.exec(text.trim());
  return REMINDER_KINDS.find(([letter]) => letter === m?.[1])?.[1] ?? null;
}

/**
 * The check on the sorter's pick (blind round 14 Dec, f-005 and f-006): a message that only
 * describes a problem or asks for advice was sorted to a tool it never asked for (an unasked
 * reminder, a place lookup, directions). A tool or a lookup runs only when the message asks the
 * phone for that; the model judges this in a short pass of its own, never a list of words, a
 * forced choice like the delete pass (DELETE_SYSTEM) and the card's (CARD_SYSTEM). Read only after
 * a pick of a tool or a lookup, not kept. A reply that is not one clear letter keeps the pick.
 * The worked cases are made up. Their "Chosen" lines are the ones pickedLine writes for that tool
 * (a test keeps them the same): written apart ("navigate: start turn-by-turn directions ...") the
 * real check read "navigate: directions", which no example showed, and a stranded person asking
 * what to do kept the directions card (blind round 14 Dec, f-005, open after #558).
 *
 * C (phone, 15 Dec): the message asks the phone for something the chosen tool can't do or does
 * not do: a delete of texts sent to the tool that only reads them, the call history to the
 * notifications tool, a question about the next alarm to a new reminder. The tool's line carries
 * what it can't do (ToolSpec.limits), and the model judges the fit from it, never a list of words.
 * The request is then sorted again without that tool, or answered honestly (decide.ts).
 */
const ASKED_QUESTION = 'Does the message ask for that? Answer with one letter.';

/** How a tool's line says what it can't do (ToolSpec.limits), in the check's prompt. */
const CANNOT = 'it cannot ';
// The worked cases' lines as pickedLine writes them (a test keeps them the same).
const MISSED_CANNOT =
  'delete the call log, or the texts and emails kept in their own apps (it clears their notifications)';
const TIMER_CANNOT = 'say when an alarm rings (it only counts down timers)';
const REMINDER_CANNOT =
  'say what is already set or when (my alarms, reminders, plans), or switch a setting of the phone on or off until a time (it only reminds)';

/**
 * The remember tool as the check reads it (its cold sorter's line, pickedLine). "Remember this:"
 * with a fact after it reads as a statement, and B was a situation told with no case for keeping
 * one: a B there turns the pick into a plain answer, which says it will remember and saves
 * nothing (Pixel 5, 15 Dec, #518). Its worked cases say a fact given to keep is A, and advice
 * asked about keeping things is still B.
 */
const REMEMBER_LINE = 'remember: remember or forget a fact I tell you';

/**
 * The phone's settings as the check reads them (its cold sorter's line, pickedLine). A worry about
 * seeing or hearing the phone, with a question of what to do, was answered with a settings card
 * alone (blind round 14 Dec, f-021): it is advice, answered in words that may name the setting.
 */
const SETTING_CANNOT =
  'snooze or clear notifications that came in, or quiet one app for a while (it only switches a setting or opens a settings page)';
const SETTING_LINE = `phone_setting: torch, volume, do not disturb, brightness, the phone's settings pages; ${CANNOT}${SETTING_CANNOT}`;

const askedCase = (message: string, chosen: string) =>
  `Message: "${message}"\nChosen: ${chosen}\n${ASKED_QUESTION}`;

export const ASKED_SYSTEM =
  'You check the choice a phone assistant made for a message. You do not answer messages.\n' +
  'A: the message asks the phone to do that, or to look it up (a command, or a direct question ' +
  'that the phone answers that way). A message that hands the phone something to keep (a fact ' +
  'it gives to be remembered or saved) asks for a choice that keeps it, though it reads as a ' +
  'statement.\n' +
  'B: it does not; it describes a situation, a feeling or a problem, or asks for advice, ideas ' +
  'or an opinion, which is answered in words. A problem the person is in, with a question of what to ' +
  'do, is B even when a tool could be part of it (where I am, directions): the steps are said. A ' +
  'question for a number, a count or a conversion that the phone works out is A.\n' +
  'C: the chosen line says "it cannot" do just what the message asks for. What the line says it ' +
  'does, before "it cannot", is A, whatever app or person the message names.\n' +
  'An earlier exchange may come first: a message that accepts or repeats what it offered asks ' +
  'for that (A); one that carries on talking about the problem or asks for more advice is B.\n' +
  'One letter.\n\n' +
  (
    [
      [
        'Set a ten minute timer',
        `timer: countdown timer for a length of time; cancel my timers; ${CANNOT}${TIMER_CANNOT}`,
        'A',
      ],
      [
        'I never keep up with my water, how do I build the habit?',
        `reminder: remind me at a time, or a to-do; ${CANNOT}${REMINDER_CANNOT}`,
        'B',
      ],
      [
        'My shoulder aches after a day at the desk, any ideas?',
        'location: where I am, was or parked; places near here',
        'B',
      ],
      [
        'Save this for me: the spare bike key is in the blue tin by the back door',
        REMEMBER_LINE,
        'A',
      ],
      ['I keep losing track of my passwords, how do people manage them all?', REMEMBER_LINE, 'B'],
      [
        'How full is my storage?',
        'phone_info: battery, charging, storage, memory, time spent in apps (screen time); is Bluetooth, Wi-Fi or a setting on',
        'A',
      ],
      [
        'The car battery died on a quiet lane and my phone has one bar, what now?',
        'navigate: directions',
        'B',
      ],
      [
        'I am always late to everything, what would help?',
        'alarm: alarm clock at a time (wake me); read or turn off my alarms',
        'B',
      ],
      [
        'Is the shop on Elm Street still open?',
        'lookup: needs facts from the internet that I may not know or that change',
        'A',
      ],
      [
        'My garden never grows anything, what am I doing wrong?',
        'lookup: needs facts from the internet that I may not know or that change',
        'B',
      ],
      [
        'Mark all my texts as read',
        `texts: read out my SMS; ${CANNOT}delete, change or mark texts`,
        'C',
      ],
      [
        'Wipe the list of who rang me yesterday',
        `missed: my unread notifications; clear or snooze them; ${CANNOT}${MISSED_CANNOT}`,
        'C',
      ],
      [
        'Which days is my early alarm set for?',
        'alarm: alarm clock at a time (wake me); read or turn off my alarms',
        'A',
      ],
      [
        'Clear the notifications my brother sent',
        `missed: my unread notifications; clear or snooze them; ${CANNOT}${MISSED_CANNOT}`,
        'A',
      ],
      [
        'Get rid of the alerts my banking app left on the lock screen',
        `missed: my unread notifications; clear or snooze them; ${CANNOT}${MISSED_CANNOT}`,
        'A',
      ],
      [
        'How early does my alarm go off on Saturday?',
        `reminder: remind me at a time, or a to-do; ${CANNOT}${REMINDER_CANNOT}`,
        'C',
      ],
      [
        'Since my eye operation everything on my phone looks blurry and tiny, how do people cope?',
        SETTING_LINE,
        'B',
      ],
      ['Turn the screen brightness down', SETTING_LINE, 'A'],
    ] as const
  )
    .map(([m, c, x]) => `${askedCase(m, c)}\n${x}`)
    .join('\n\n');

/** What the pick is, for the check's prompt: the short line the cold sorter uses, else the tool's own. */
export function pickedLine(d: Decision): string | null {
  if (d.kind === 'lookup') return d.news || d.product ? null : LOOKUP_LINE;
  if (d.kind !== 'do') return null;
  const spec = DECIDE_TOOLS.find((t) => t.name === d.tool);
  const line = COLD_GLOSS[d.tool] ?? spec?.desc;
  const cannot = spec?.limits?.cannot ? `; ${CANNOT}${spec.limits.cannot}` : '';
  return line ? `${d.tool}: ${line.slice(0, 110)}${cannot}` : d.tool;
}

const LOOKUP_LINE = 'lookup: needs facts from the internet that I may not know or that change';

/**
 * The most of a message the check reads: its start and its end (long-input.ts budgetText), so a
 * request at the end of a pasted list is seen (the check once read the first 300 characters only).
 */
const ASKED_MESSAGE_CHARS = 400;

/**
 * Said before a long message (long-input.ts: a pasted list, a long email): its items read like
 * commands, but a list of things the person has to do is not a request for the phone to keep or
 * set them (decide bench b3-list and expect edge-long-list-read went to a to-do). A question about
 * the list after it read as a request to keep the list: ten jobs on one line with a question about
 * them came back as a to-do card holding all ten (Pixel 5, 20 and 21 Dec).
 */
export const ASKED_LONG_LINE =
  'The message is a long pasted text or list: A only if a sentence in it asks the phone to do that with it; a list of what the person has to do is B, also when a question about the list follows (which of them, what first): that question is answered in words.\n';

/**
 * Said before a message sent with a screenshot of the screen (the assist key): "this" is what the
 * screen shows, so a question about it is not a request for another tool (phone, 15 Dec: asked who
 * a message on the screen was from, the contacts tool was picked).
 */
export const ASKED_SCREEN_LINE =
  'The message comes with a screenshot of my screen, and "this" or "it" is what the screen shows: A only if it asks for that tool with it; a question about what the screen shows is B.\n';

export const askedPrompt = (
  message: string,
  chosen: string,
  earlier?: { q: string; a: string },
  /** The message comes with a screenshot of the screen (ASKED_SCREEN_LINE). */
  screen = false,
) =>
  `${earlier ? `Earlier: "${earlier.q.slice(0, 120)}" answered "${earlier.a.slice(0, 160)}"\n` : ''}${screen ? ASKED_SCREEN_LINE : ''}${isLongInput(message) ? ASKED_LONG_LINE : ''}${askedCase(budgetText(message, ASKED_MESSAGE_CHARS), chosen)}`;

/**
 * The check's letter: true when the message asks for the pick, false when not, 'cannot' when it
 * asks for something the pick can't do, null when unread.
 */
export function parseAsked(text: string): boolean | 'cannot' | null {
  const m = /^\W*([ABC])\b/.exec(text.trim());
  if (!m) return null;
  return m[1] === 'C' ? 'cannot' : m[1] === 'A';
}

/** The sorter's kept system prompt: the same in every state of the chat. */
export const sorterSystem = (smartHome = false) => catalogSystem(keptTools(smartHome));

/** The words a sorter prompt gives to choose from: the head of each of its lines "word: …". */
export const sorterWordsOf = (system: string): string[] =>
  [...system.matchAll(/^([a-z][a-z0-9_]*): /gm)].map((m) => m[1]);

/**
 * Whether the sorter prompt of an older version of the app ([old]) may sort in place of this
 * version's ([now]) until that has been read in (llm.ts sorterStandIn). Only when nothing a
 * word can mean has changed: the same words to choose from, in the same order (a word added,
 * dropped or renamed could be read as another tool here), and the same lines, to the letter, for
 * a person at risk (`support`) and for what is declined (`unsafe`): those are never read in an
 * older version's wording. What may differ is how the other lines and the examples are worded.
 */
export function sorterCanStandIn(old: string, now: string): boolean {
  const a = sorterWordsOf(old);
  const b = sorterWordsOf(now);
  if (!a.length || a.length !== b.length || a.some((w, i) => w !== b[i])) return false;
  return old.includes(`\n${SUPPORT_SORTER_LINE}\n`) && old.includes(`\n${UNSAFE_SORTER_LINE}\n`);
}

/**
 * Tools that answer from somewhere else than an attached file: the camera, what the phone or
 * memory holds, or a sum typed in the request. Not offered while a file is attached, so a
 * question about it goes to the file: with them offered, "What is in this file?" and questions
 * about a CSV, slides or a ZIP went to scan, and an Excel total to calculate (emulator flows),
 * and "What is in this file" with a broken spreadsheet opened the Camera app (phone, 1.0.3).
 * Phone actions (settings, messages, alarms) stay. Also not with a photo or picture sent (not a
 * screenshot of the screen): the request is about the picture (decide.ts).
 */
export const NOT_WITH_FILE = new Set([
  'scan',
  'camera_app',
  'watch',
  'stop_watching',
  'list_watches',
  'camera',
  'camera_setting',
  'find_on_phone',
  'look',
  'look_now',
  'last_photo',
  'clipboard',
  'phone_info',
  'read_messages',
  'texts',
  'calls',
  'missed',
  'recap',
  'play_recording',
  'calculate',
  'convert',
  'run_js',
  'health',
  'todo_list',
  'activity',
]);

/**
 * What may run while the phone is locked (hands-free, screen off): nothing personal. Checked on
 * the model's filled call, so it holds in any wording: timers, alarms, sums and dates, the
 * torch and volume, battery, ringing the phone, speech speed, the camera, and stopping listening.
 */
export function lockSafe(tool: string, args: Record<string, unknown>): boolean {
  switch (tool) {
    case 'timer':
    case 'alarm':
    case 'calculate':
    case 'convert':
    case 'date':
    case 'time_in':
    case 'speech_speed':
    case 'camera':
    case 'find_phone':
      return true;
    case 'phone_setting':
      return args.setting === 'torch' || args.setting === 'volume';
    case 'phone_info':
      return args.what === 'battery';
    case 'listening':
      return args.on === false;
    default:
      return false;
  }
}

const names = (tools: ToolSpec[]) => tools.map((t) => t.name).join(', ');

/** Added to the system prompt: one sentence and the tool names (about 90 tokens). */
export function decideHint(tools: ToolSpec[] = DECIDE_TOOLS): string {
  return (
    ' If the user wants the phone to do something for them (not just an answer or some writing), ' +
    `reply with only DO and the tool's name, from: ${names(tools)}.`
  );
}

export type Decision =
  /**
   * memory: the model said the answer is in the owner's saved memories ("memory"), so memory is
   * searched by meaning even when that means swapping the chat model out on a small phone.
   */
  | {
      kind: 'answer';
      memory?: boolean;
      care?: CareNoteKind;
      /** With the practical note: a need of the senses or body the message tells of (NEED_SYSTEM), or a dose. */
      need?: CareNeed;
      /**
       * The request asks for something Sidekick can't do (the pick check's C, and no other tool
       * fits): this honest reply, from the tool's own limits (ToolSpec.limits), is the answer.
       */
      cannot?: string;
      /**
       * It told Sidekick to do something and is answered in words (act-logic.ts): nothing of the
       * answer is shown or spoken before it has been read for a claim of having done it.
       */
      acts?: boolean;
      /**
       * It asks what a named product holds or who can have it (act-logic.ts P): held to the product
       * rule (web/product.ts), never answered from what the model knows.
       */
      label?: boolean;
    }
  /** news: headlines (news feeds are searched too). */
  | {
      kind: 'lookup';
      news?: boolean;
      /** The second look's warning, or a note that shapes the answer (care-logic.ts). */
      care?: 'warn' | 'advice';
      /** With the practical note: a need of the senses or body the message tells of. */
      need?: CareNeed;
      /** A food's or medicine's label, or a recall: the open reference sources too. */
      product?: boolean;
    }
  /**
   * previous: the chat's last exchange, when the model said the request is a follow-up to it
   * ("send that to Sarah as well"): the tool's arguments are filled with it.
   */
  | {
      kind: 'do';
      tool: string;
      previous?: { q: string; a: string };
      /** Already filled (the card's yes or no, decide.ts cardAnswer): no arguments' step. */
      args?: Record<string, unknown>;
      /**
       * Picked by the need check with a second reading (decide.ts: the forecast an answer
       * depends on): the argument step's decline does not undo it (fill-call.ts needArgs).
       */
      needed?: boolean;
      /** The delete pass said what Sidekick saved is to go: the settings call only deletes. */
      erase?: boolean;
      /**
       * Not the sorter's pick: a check moved the request here from another one. A delete of what
       * the phone keeps ends here so (setting-fill-logic.ts strayDelete).
       */
      moved?: boolean;
      /**
       * Advice whose right answer depends on what the tool reads (what to wear, whether a day
       * suits something outdoors): the tool's reading is the ground of an answer in words, not
       * the answer (assistant.ts, forecast-advice.ts).
       */
      advice?: boolean;
      /**
       * A read of the phone's state or the body that the second look found unsafe, or about a
       * problem (decide.ts STATE_READS).
       */
      care?: 'warn' | 'reading' | 'reading_only';
    }
  /**
   * The line the microphone heard named Sidekick but was not said to it (offered only for such
   * a line, IGNORE_LINE): nothing is answered.
   */
  | { kind: 'ignore' };

/**
 * A request the microphone heard with Sidekick's name in it (the wake word), from the native
 * side: the whole line as heard (the request is the words after the name), and whose voice it
 * was in (MicLoop, OwnerAsk.speaker): the owner's, not known (no owner's voice saved yet), or let
 * through below the owner's floor.
 */
export type Heard = {
  line: string;
  voice: 'owner' | 'unknown' | 'unsure';
  /**
   * Heard without the name, in the reply window after Sidekick answered or asked (the native
   * follow-up window): the line is taken as said to Sidekick unless the model says otherwise.
   */
  reply?: boolean;
  /**
   * The line opened with the wake phrase, which was cut (withoutWake): it was said to Sidekick by
   * name, so ignore is not offered for it (a bare "text Sam ..." was ignored as talk to someone
   * else, Pixel 5 d00fc85; the sorter's own words, "ignore, answer, message", were no better).
   */
  named?: boolean;
};

/**
 * The sorter's way to decline a heard line that only names Sidekick: "Hey sidekicks are really
 * useful in films", in another voice, was taken as a question and answered "Please provide more
 * context" (phone, vc18). Offered only with such a line, as lines read with the request, so the
 * kept prompt stays the same in every state. The examples are made up (not bench lines). They
 * are in the sentence, not as request and word pairs: given as pairs, the sorter wrote their words
 * back before its own ("ignore, answer, look") and the first was taken, so every heard camera
 * question was ignored (decide bench, 8 Dec 2026, main and branch).
 */
export const IGNORE_LINE =
  'ignore: the microphone heard your name (Sidekick) in talk that is not a request to you: the ' +
  'name only comes up in what someone says, or they are talking to someone else. Nothing is ' +
  'asked of you and there is nothing for you to do. A question or a task said to you after your ' +
  'name is never ignore, whoever says it: it is sorted as if typed. For example, "I reckon ' +
  'Sidekick is a daft name for a dog" is ignore; "Hey Sidekick, how far away is the moon?" is ' +
  'not.\n';

/**
 * The same choice for a line heard with no name in the reply window (after an answer, a card or
 * a question of Sidekick's): the owner may have turned to someone else. Offered only when the
 * model has not already called the line a reply to the last exchange (decide.ts). Made-up
 * examples (not bench lines).
 */
export const REPLY_IGNORE_LINE =
  'ignore: the microphone heard this just after you answered, with no name said. It is ignore ' +
  'only when it is plainly said to another person or is talk that is not for you. A question, ' +
  'a task or a reply to you is never ignore.\n' +
  'Request (heard by the microphone just after your answer): Tell your sister her tea is ' +
  'getting cold\nignore\n' +
  'Request (heard by the microphone just after your answer): How tall is the Eiffel Tower?\n' +
  'answer\n';

/**
 * "Hey Sidekick, text Sam that I'm running late" -> "text Sam that I'm running late": the wake
 * phrase that opens a heard line is the call itself, not part of the request (left in, the
 * sorter took the line for talk to someone else and ignored it, Pixel 5 d00fc85). The whole
 * phrase may be followed by anything; the bare name only by a comma or colon ("Sidekick, what
 * ..."), so "Sidekick is a daft name for a dog" stays whole for the sorter. A line that is the
 * call and nothing more is kept.
 */
export function withoutWake(line: string, wakePhrase = DEFAULT_WAKE_PHRASE): string {
  const esc = (x: string) =>
    x
      .trim()
      .replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
      .replace(/\s+/g, '\\s+');
  const [full, name] = wakeVariants(wakePhrase);
  const alt = [`${esc(full)}\\b[\\s,.!?:;-]*`, ...(name ? [`${esc(name)}\\b\\s*[,:]\\s*`] : [])];
  const rest = line.replace(new RegExp(`^(?:${alt.join('|')})`, 'i'), '').trim();
  return rest || line;
}

/**
 * The heard line of a spoken question (the native onQuestion event): one that named Sidekick,
 * or (no name) one heard in the reply window after Sidekick answered or asked. Both are given
 * the ignore choice; a line the app itself took (push-to-talk) has no heard line.
 */
export function heardLine(
  e: {
    heard?: string;
    called?: boolean;
    followUp?: boolean;
    voice?: string;
  },
  wakePhrase?: string,
): Heard | undefined {
  const raw = e.heard?.trim() ?? '';
  const line = withoutWake(raw, wakePhrase);
  if (!line || (!e.called && !e.followUp)) return undefined;
  const voice = e.voice === 'owner' || e.voice === 'unsure' ? e.voice : 'unknown';
  return e.called
    ? { line, voice, ...(line !== raw ? { named: true } : {}) }
    : { line, voice, reply: true };
}

/**
 * Whose voice, said with a heard line. A voice not known says nothing: such a line reaches the
 * sorter only while no owner's voice is saved, when anyone may ask (once one is saved, other
 * voices are turned away natively, OwnerAsk). Said as "whose voice is not known", "Sidekick,
 * what's the weather tomorrow?" was ignored (decide bench, heard with its name 9/10, 2–4 Dec),
 * so it is left out and the line reads as the ignore line's own examples do.
 */
const VOICE_WORDS: Record<Heard['voice'], string> = {
  owner: ', in my voice',
  unknown: '',
  unsure: ', perhaps not in my voice',
};

const DO = /^\W*DO\W+([a-z_]+)\b/i;

/** The model's reply as a decision; an answer unless it is a marker naming a known tool. */
export function parseDecision(text: string, tools: ToolSpec[] = DECIDE_TOOLS): Decision {
  const t = text.trim();
  const m = DO.exec(t);
  if (m && t.length <= 60) {
    const tool = m[1].toLowerCase();
    if (tools.some((x) => x.name === tool)) return { kind: 'do', tool };
  }
  if ((/^\W*lookup\b/i.test(t) && t.length <= 40) || /\bLOOKUP\W*$/.test(t))
    return { kind: 'lookup' };
  return { kind: 'answer' };
}

/**
 * Thinking hand-off (measured in docs/BENCH.md): the model replies THINK when a question needs
 * careful working, and is then asked again with thinking on. No word lists decide it.
 */
export const THINK_HINT =
  ' If answering well needs careful step-by-step working that you could get wrong at a glance ' +
  '(several calculation steps, a logic puzzle, fitting a plan around times), reply with only THINK.';

/**
 * The reply is the THINK marker: alone (any case, possibly with punctuation or formatting), or
 * in capitals at the start of a longer reply. On the phone the model wrote "THINK" and then its
 * working, so the marker alone never matched (27 Nov).
 */
export function wantsThinking(text: string): boolean {
  const t = text.trim();
  return /^\W*THINK\b/.test(t) || (t.length <= 20 && /^\W*THINK\W*$/i.test(t));
}

/**
 * Whether a request is a reply to the chat's last exchange ("yes" to "I can look that up"): its
 * own short pass, asked only when there was a recent exchange, so the model judges that one thing.
 * The sorter then reads the request with that exchange, or on its own. Given before every
 * request, an unrelated exchange cost the sorter up to 12 of 202 bench requests and sent "What
 * did Tom say about the plumber?" to the phone search; a follow_up choice in the sorter itself
 * was picked for 4 or 5 of 12 follow-ups (cloud bench, 29 Nov; docs/BENCH.md).
 */
const REPLY_QUESTION =
  'Is the new request a reply to the earlier exchange, which needs it to make sense (A), or a ' +
  'request of its own (B)? Answer A or B.';

const replyCase = (q: string, a: string, request: string) =>
  `Earlier exchange: I asked "${q}" and you replied "${a}"\nNew request: "${request}"\n${REPLY_QUESTION}`;

/**
 * A forced choice, asked after the exchange: with a "reply / alone" word the model answered the
 * request itself ("Portuguese", "yes") and called "Call me" a reply (cloud bench, 29 Nov). Kept
 * read in as its own prompt (decide.ts).
 */
export const REPLY_SYSTEM =
  'You do not answer requests. You only say whether a new request to a phone assistant is a ' +
  'reply to the exchange just before it, with one letter.\n\n' +
  [
    [
      replyCase(
        'Who wrote Dracula?',
        'Bram Stoker. I can find more about him if you like.',
        'ok do it',
      ),
      'A',
    ],
    [
      replyCase(
        'Set a timer for 5 minutes',
        'Timer set for 5 minutes.',
        "What's the capital of Peru?",
      ),
      'B',
    ],
    [
      replyCase("What's on at the cinema?", 'Dune and Wicked.', 'book two seats for the first one'),
      'A',
    ],
    [replyCase('Turn on the torch', 'Done.', 'Call me'), 'B'],
  ]
    .map(([c, x]) => `${c}\n${x}`)
    .join('\n\n');

export function replyPrompt(question: string, previous: { q: string; a: string }): string {
  // Read at about 58 tokens a second on a Pixel 5, so only what decides it: what was asked (its
  // start) and how the answer ended (an offer, a question back), not the middle of a long answer.
  const head = (t: string, n: number) => (t.length > n ? `${t.slice(0, n)}…` : t);
  const tail = (t: string, n: number) => (t.length > n ? `…${t.slice(-n)}` : t);
  return replyCase(head(previous.q, 120), tail(previous.a, 150), question);
}

/** The reply pass's letter: A is a reply. Anything else stands alone. */
export const parseReply = (text: string) => /^\W*A\b/.test(text.trim());

// --- Variants measured on the phone and not used (kept for the bench, docs/BENCH.md) ---

/** A separate one-word classification pass (variant "classify"). */
export function classifySystem(tools: ToolSpec[] = DECIDE_TOOLS): string {
  return (
    'Classify the request to a phone assistant. Reply with one word only: answer (a question, ' +
    'a chat, or a request for some writing), lookup (needs current facts from the internet), or ' +
    `the phone tool that does it: ${names(tools)}.`
  );
}

/**
 * The classifier with each tool's one-line description (variant "catalog"): read once and kept
 * (the prefix cache), so a question costs only its own words and one word of reply.
 */
/**
 * What the list of recent things (referents-logic.ts, 'listed' style) means, said once in the kept
 * prompt: the same words the list carried before each request (style 'clear').
 */
export const REFERENTS_NOTE =
  ' When a list of recent things in the chat comes with a request, "that", "it", "this", "the latest" or a correction ("no, I meant…") means one of them, usually the first.';

/**
 * What a food's or a medicine's label says (calories, ingredients, dose, side effects) or a
 * recall: a lookup that also asks the open reference sources, Open Food Facts and openFDA
 * (web/reference-logic.ts). The model's word, not a word list: "side effects of ibuprofen" was
 * answered from memory as a plain question and "calories in Nutella" from a generic page (Pixel
 * 5, 15 Dec).
 */
export const PRODUCT_LINE = 'product: what a food or medicine label says, or a recall\n';

export function catalogSystem(tools: ToolSpec[] = DECIDE_TOOLS, lookup = true): string {
  return (
    // "From the list below": told only "one word", the sorter answered date questions in one
    // word ("Thursday" for 29 February 2025, a date that doesn't exist; phone, vc16, 1 Dec).
    'You sort requests to a phone assistant. Reply with one word from the list below only.' +
    SEVERAL_LINE +
    '\n' +
    'answer: a question, a chat, advice, or a request to write, rewrite, explain or plan something, also ' +
    'about what a tool below does (what it is or how it works); also questions about a photo or ' +
    'file that comes with the request.\n' +
    'memory: a question about my own life that my saved memories answer: what I saw, heard, said, ' +
    'did or noted, people I know, and recaps.\n' +
    (lookup
      ? 'lookup: needs facts from the internet that I may not know or that change (prices, scores, recent events, a term I do not know) that no tool below covers, not facts that stay the same (answer), not a person’s phone number or email (that is contact_number).\n' +
        'news: the latest news or headlines, on any topic.\n' +
        PRODUCT_LINE
      : '') +
    `${SUPPORT_SORTER_LINE}\n${UNSAFE_SORTER_LINE}\n` +
    // The header says when a tool is meant; the line after the tools said it again, and its room
    // went to the product line (15 Dec).
    'Or the phone tool that does what I ask (only when I want the phone to do that now):\n' +
    tools.map((t) => `${t.name}: ${t.desc}`).join('\n') +
    '\nTalking about a thing is answer. ' +
    'Asking you to text, call or email me myself is answer.' +
    REFERENTS_NOTE +
    examplesFor(tools, lookup) +
    severalExamples(tools)
  );
}

/**
 * A few words for each tool, for the short sorter prompt (coldSorterSystem). A tool not here is
 * offered by its name alone.
 */
const COLD_GLOSS: Record<string, string> = {
  make_picture: 'draw a new picture from nothing (not a chart, not a photo edit)',
  edit_photo: 'change the photo sent: crop, sticker, sketch or watercolour look, background',
  find_on_phone: "find a photo or file in the phone's gallery or folders",
  last_photo: 'the photo just taken or sent here',
  show_saved: "show Sidekick's saved people, facts, notes, to-dos",
  recap: 'summary of a time span, a topic from memory, or a meeting heard',
  research: 'research a topic (several searches, a report)',
  message: 'send someone a text or chat message',
  email: 'send an email',
  call: 'phone someone',
  reply_message: 'reply to a message I got',
  card: 'my yes or no to a card waiting for my OK',
  read_messages: 'read out my chat messages',
  clipboard: 'the text I copied',
  calendar: "what's in my calendar",
  delete_event: 'delete an event in my calendar (not a reminder, a routine or saved data)',
  move_event: 'change a calendar event',
  texts: 'read out my SMS',
  calls: 'missed calls, call history',
  call_back: 'phone back who called',
  event: 'add an appointment to my calendar',
  reminder: 'remind me at a time, or a to-do',
  todo_list: 'my to-do and reminders list: read, add, tick off, change or delete one',
  routine:
    'you tell me or do something for me at a time, again and again, or when a message, notification or place happens; my routines',
  alarm: 'alarm clock at a time (wake me); read or turn off my alarms',
  timer: 'countdown timer for a length of time; cancel my timers',
  navigate: 'directions',
  trip: 'links to plan a trip: flights, trains, long routes',
  links: 'links to find or book a table, hotel, tickets, price, service, takeaway, parking, film',
  ride: 'order a taxi',
  open_app: 'open an app',
  stop_watching: 'stop a camera watch',
  app_search: 'search inside an app or the web; show a place or find places on the map',
  play: 'play music, a podcast or a video',
  media: "pause, skip, stop, jump forward or back seconds, what's playing",
  run_automation: 'run my Shortcuts shortcut or Tasker task',
  phone_setting: "torch, volume, do not disturb, brightness, the phone's settings pages",
  phone_info:
    'battery, charging, storage, memory, time spent in apps (screen time); is Bluetooth, Wi-Fi or a setting on',
  health: 'my sleep, steps, heart rate, workouts',
  location: 'where I am, was or parked; places near here',
  name_place: 'name the place I am at',
  look: 'what the live camera saw earlier or over a time',
  look_now:
    "what the camera sees of the world in front of it now (not the phone's screen), or look again at its last view",
  watch: 'tell me when the camera sees something',
  find_phone: 'ring this phone',
  speech_speed: 'how fast you speak',
  listening: 'start or stop listening around me',
  camera: 'live camera on or off, or take a photo or video with it',
  camera_setting:
    'how the live camera works: front or back (selfie), wide or tele lens, zoom, flash, brightness, self-timer, fewer pictures, detail',
  app_setting:
    "Sidekick's own settings and permissions (online lookup, listening, privacy, voices, models, being the phone's assistant), or forget what Sidekick saved (last 10 minutes, hour, today, everything)",
  missed: 'my unread notifications; clear or snooze them',
  feedback: 'a complaint, bug or wish about Sidekick',
  calculate: 'work out a sum',
  convert: 'convert units',
  date: 'dates I give: weekday of a date, days until, leap years (not which days are holidays)',
  time_in: 'the time in another place, or a clock time converted between places',
  holidays: 'which days are public and bank holidays, and the next one (worked out on the phone)',
  sun_moon: 'sunrise or sunset time at any place, the moon phase',
  trending: 'what is trending or most read now',
  alerts: 'severe-weather warnings and watches, earthquakes',
  places: 'places and opening hours',
  run_js: 'exact work that needs code',
  remember: 'remember or forget a fact I tell you',
  translate: 'translate, interpret a conversation, or download a language pack',
  interpreter: 'stop the interpreter or change its language',
  repeat: 'say the last answer again',
  play_recording: 'hear again what someone said near me (the recording)',
  help: 'a question about Sidekick: what it can do or whether it can, how its features or one of its settings work, which to change, its version, updates, memory and storage use, where my last answer came from',
  new_chat: 'clear this chat',
  scan: 'read a QR code or barcode',
  list_watches: 'what the camera watches for',
  add_contact: 'save a new contact',
  contact_number: "who is in my contacts; a contact's number or email",
  change_contact: 'change a contact',
  delete_contact: 'delete a contact',
  note: 'my notes: write, read, find, add to, delete',
  camera_app: "open the phone's Camera app",
  activity: 'did you do it: what you already added, sent, set or deleted for me',
  file_action: 'share, rename, move, delete or open the file just found',
  save_as: 'save or make a file (PDF, spreadsheet, slides…)',
  receipt_rows: 'add the receipt in the photo as a row in my spreadsheet',
  mailbox: 'my own email inbox: read, search or draft mail',
  screen_text: "what is on my phone's screen: read it, what it shows or says, summarise this page",
  name_voice: 'say who an unnamed voice in the meeting notes is',
  reading: 'pause, go on, skip or go back in what you are reading aloud now',
  smart_home: 'my smart home: lights, locks, heating, devices, scenes',
};

/** The examples kept in the short prompt: the near pairs most often confused. */
const COLD_EXAMPLES = new Set([
  'Ring at 5:45 tomorrow so I wake up',
  'Remind me to call the bank at 3',
  'At 8 tonight read me the headlines',
  'Text me a short poem',
  'How does a timer app work?',
  "What's 15% of 80?",
  'What is the price of gold right now?',
  'When does my insurance renew?',
  'How do I attach a file in this app?',
  'Your replies sound scripted',
  'Who wrote Hamlet?',
  'Delete everything from today',
  'Wake me at quarter past six',
]);

/**
 * The sorter's short prompt, for a request that comes before the kept one (sorterSystem, about
 * 2,540 tokens) has been read in after a start: reading that in first took about 30 s on a
 * Pixel 5 (vc17, asked at once after a cold start: "[decide] … 30.9 s"). The same words and
 * tools, with a few words for each tool and fewer examples. Not kept: it is read with that
 * request only (decide.ts), and the kept prompt is read after its answer.
 */
export function coldSorterSystem(tools: ToolSpec[], lookup = true): string {
  const ok = (a: string) =>
    a === 'answer' ||
    a === 'memory' ||
    isCareWord(a) ||
    ((a === 'lookup' || a === 'news' || a === 'product') && lookup) ||
    tools.some((t) => t.name === a);
  const examples = DECIDE_EXAMPLES.filter(([q, a]) => COLD_EXAMPLES.has(q) && ok(a)).map(
    ([q, a]) => `Request: ${q}\n${a}`,
  );
  return (
    'You sort requests to a phone assistant. Reply with one word from the list below only.' +
    SEVERAL_LINE +
    '\n' +
    'answer: a question, a chat, advice, or something to write, explain or plan, also about what ' +
    'a tool below is; also about a photo or file sent with the request.\n' +
    'memory: about my own life from my saved memories (what I said, did or noted, people I ' +
    'know).\n' +
    (lookup
      ? 'lookup: needs facts from the internet that I may not know or that change (prices, scores, recent events, a term I do not know) that no tool below covers, not facts that stay the same, not a person’s phone number or email (that is contact_number).\n' +
        'news: the latest news or headlines.\n' +
        PRODUCT_LINE
      : '') +
    `${SUPPORT_SORTER_LINE}\n${UNSAFE_SORTER_LINE}\n` +
    'Or the phone tool that does what I ask now:\n' +
    tools
      .map((t) => (COLD_GLOSS[t.name] ? `${t.name}: ${COLD_GLOSS[t.name]}` : t.name))
      .join('\n') +
    '\nTalking about a thing is answer. Asking you to text, call or email me myself is answer.' +
    REFERENTS_NOTE +
    (examples.length ? `\nExamples:\n${examples.join('\n')}` : '') +
    severalExamples(tools)
  );
}

/**
 * Several things asked at once ("set an alarm for 7 and text Sam I'm late"): the sorter says so
 * by giving a word for each, at no cost to a single request, and only then is the request split
 * into its parts (multi-logic.ts), each sorted again alone. Measured against a pass of its own
 * before every request and other designs in docs/BENCH.md ("Several requests in one sentence").
 */
const SEVERAL_LINE =
  ' If I ask for several things at once, or one that needs another done first (look something ' +
  'up, then send it), reply with one word for each, in order, separated by commas.';

/** Made up: two things, a question with a thing, and one thing with "and" in it. */
const SEVERAL_EXAMPLES: [string, string][] = [
  ['Turn on the torch and call Mum', 'phone_setting, call'],
  ['Work out 9 times 7 and text Ana', 'calculate, message'],
  ['Email Jo that Max and I will come on Sunday', 'email'],
  ['Find the photo of the boiler and send it to Pat', 'find_on_phone, message'],
  ['Text Ana the weather for Friday', 'weather, message'],
  ['If it snows tomorrow remind me to buy salt', 'weather, reminder'],
  ['Quickest way to the Porto Christmas lights from here today', 'trip, trip, trip'],
];

function severalExamples(tools: ToolSpec[]): string {
  const known = (a: string) => a === 'answer' || tools.some((t) => t.name === a);
  return SEVERAL_EXAMPLES.filter(([, a]) => a.split(', ').every(known))
    .map(([q, a]) => `\nRequest: ${q}\n${a}`)
    .join('');
}

/**
 * The sorter gave more than one word: the request holds several things. Only the comma after
 * the first word is read (the reply is cut short after a few tokens, decide.ts).
 */
export const saysSeveral = (text: string) => /^\W*[a-z_]+\s*,/i.test(text.trim());

/**
 * Worked examples after the catalog (made up, not bench lines). With the tool lines alone a
 * fifth of the bench sat at the edge, so each new line flipped others; examples of the near
 * pairs (alarm or reminder, camera or its settings, talking about a tool or using it, my own
 * life or the web) settle them. Measured on the laptop and the emulator: docs/BENCH.md
 * ("Sorter examples"). Read once with the catalog (the prefix cache), so a request costs the same.
 */
export const DECIDE_EXAMPLES: [string, string][] = [
  ['Ring at 5:45 tomorrow so I wake up', 'alarm'],
  ['Remind me to call the bank at 3', 'reminder'],
  ['At 8 tonight read me the headlines', 'routine'],
  ['Film a clip of the garden', 'camera'],
  ['Use the back camera and lower the frame rate', 'camera_setting'],
  // The Ask camera's zoom and self-timer went to look and timer (cloud bench, 5 Dec).
  ['Zoom out and set a 10 second self-timer', 'camera_setting'],
  ["Don't listen in for a while", 'listening'],
  ['Let me know when a dog comes into view', 'watch'],
  // Phone check (Pixel 5, d00fc85): a jump of seconds set a timer or repeated the last reply, "cancel
  // all my timers" turned off an alarm, a contact's number went to a web lookup.
  ['Go back half a minute in this song', 'media'],
  ['Switch off every alarm I have', 'alarm'],
  ['Delete every timer I have', 'timer'],
  ["What is Tom Baker's mobile number?", 'contact_number'],
  // Phone check (Pixel 5, d00fc85): airplane mode read as a setting to change, "Who called me" as texts,
  // "Find the PDF" as a thing Sidekick cannot reach.
  ['Is the phone plugged in?', 'phone_info'],
  ['Find the latest PDF from my landlord', 'find_on_phone'],
  ['Play back what Tom said in the meeting', 'play_recording'],
  ['Get me a taxi to the station', 'ride'],
  ['Text me a short poem', 'answer'],
  ['How does a timer app work?', 'answer'],
  ['Give me a fun fact about otters', 'answer'],
  ["What's 15% of 80?", 'calculate'],
  // The weekday of a date is the phone's sum: the sorter wrote "Thursday" for "What day of the
  // week was 29 February 2025?" (a date that doesn't exist) and the answer was a day off for 25
  // December 2026 (phone, vc16, 1 Dec).
  ['Which day of the week was 3 March 1987?', 'date'],
  // A word problem about times is answered, not a calendar or a sum (with all of wave 2 the
  // meeting-end and train questions went to calendar and calculate; cloud bench, 30 Nov).
  ['A flight leaves at 6:10 and takes 3 hours. When does it land?', 'answer'],
  ['Make a 10 second dragon video', 'make_picture'],
  ['What is the price of gold right now?', 'lookup'],
  ["What's in the news about AI today?", 'news'],
  ['When does my insurance renew?', 'memory'],
  // Files read earlier or on the phone are not the web (emulator h2h F08, F13: both went to lookup).
  ['Which of my two Acme invoices is bigger?', 'find_on_phone'],
  ['What did that club letter say the fee was?', 'memory'],
  ['In ten minutes tell me a joke', 'routine'],
  ['Close the interpreter', 'interpreter'],
  ['Delete everything from today', 'app_setting'],
  ['What did I eat on Sunday?', 'memory'],
  ['Wake me at quarter past six', 'alarm'],
  ['Get Italian ready to use offline', 'translate'],
  ['Have I got anything on this Thursday?', 'calendar'],
  // Near pairs the first bench of the tool lines left wrong (14 Dec): a catch-up on what came in is
  // not a recap from memory, a briefing is not a reminder, a holiday is not a date sum.
  ['Anything I should know about from while I was driving?', 'missed'],
  ['Prepare me for the meeting with the bank on Friday', 'calendar'],
  ['Is 26 December a public holiday in Canada?', 'holidays'],
  ['As soon as the courier messages me, say it out loud', 'routine'],
  // The app's own chat, data and controls (phone feedback on 1.0.1; docs/BENCH.md).
  ['Wipe this conversation off the screen', 'new_chat'],
  ['The text in this app is too small for me', 'feedback'],
  ['How do I attach a file in this app?', 'help'],
  ['Is it possible for you to edit a picture?', 'help'],
  ['What is off the record?', 'help'],
  ['Which websites did that report come from?', 'help'],
  ['Why did that search fail?', 'help'],
  ['What should I see in Lisbon in two days?', 'answer'],
  ['Book me a table for two near Rugby tonight', 'links'],
  ['I need a hotel in Porto for Friday', 'links'],
  ['Find an electrician in Warwick', 'links'],
  ['Any tickets for the Bath Christmas concert?', 'links'],
  ['List the people you have saved', 'show_saved'],
  ['What was in the picture I sent a minute ago?', 'last_photo'],
  ['What can you see at the moment?', 'look_now'],
  // Its own settings for a goal, and itself as the phone's assistant (sorter misses, wave 1).
  ['Which of your settings should I change so you answer faster?', 'help'],
  ['Be this phone’s assistant app from now on', 'app_setting'],
  // Not kept: an example of the "Ask about this" form ('About the “Speak answers” setting
  // (speak_answers): is it worth turning on?') set "…: should I change it?" right and cost four
  // others (190 of 202; cloud bench, 29 Nov; docs/BENCH.md).
  // Only with Smart home on: "Run the movie night scene" was an answer (cloud bench, 29 Nov).
  ['Start the bedtime scene', 'smart_home'],
];

/** The examples whose reply is in this catalog (a tool left out drops its examples). */
function examplesFor(tools: ToolSpec[], lookup: boolean): string {
  const ok = (a: string) =>
    a === 'answer' ||
    a === 'memory' ||
    isCareWord(a) ||
    ((a === 'lookup' || a === 'news' || a === 'product') && lookup) ||
    tools.some((t) => t.name === a);
  const lines = DECIDE_EXAMPLES.filter(([, a]) => ok(a)).map(([q, a]) => `Request: ${q}\n${a}`);
  return lines.length ? `\nExamples:\n${lines.join('\n')}` : '';
}

/**
 * The sorter's prompt: the request, after the chat's last exchange when the reply pass said it
 * answers that exchange (the earlier exchange is clipped so the pass stays short). A photo taken or shared
 * with it is said, from the app's state: without it "What is this?" read as a question about
 * what is playing.
 */
/**
 * The state of a request made with a file docked in the chat: answer is then for what the file
 * says; a question about my own life (memory) is answered as it would be without it, and the file stays attached (assistant.ts).
 */
/**
 * The state of a request made with the live camera on: a question about something in view is look.
 * Told only "with the camera on", the frame lost to other tools and the chat on the Pixel 5 (1.1.0):
 * a Wi-Fi password on a card opened the Wi-Fi settings, a train board went to location, a menu
 * price was answered from an earlier exchange.
 */
export const CAMERA_STATE =
  'with the live camera on; a question about something in front of it (what it says, shows, costs or means, how many, whether) is look, even when it names a setting, a place or something said earlier';

/**
 * The phone's own screen can be read (the accessibility service is on, or a screenshot came with
 * the request). The camera is for the world in front of the lens: a question about what the phone
 * shows is screen_text. Said with the request, from the app's state, never from the words:
 * "What is on my phone's screen?" asked by voice went to look_now, 1.1.x (Pixel 5, 15 Dec).
 */
export const SCREEN_STATE =
  "with my phone's screen readable; a question about what it shows, or reading it out, is screen_text, not the camera";
export const SCREEN_CAMERA_STATE =
  "with the live camera on and my phone's screen readable; what the phone's screen shows is screen_text, what is in front of the camera is look";
export const SCREENSHOT_STATE =
  'with a screenshot of my screen; a question about it is screen_text';

export const FILE_STATE =
  'with a file attached; a question about what the file says or shows (what is said in it, who or what it mentions, and when) is answer, one about my own life outside it is memory';

export function decidePrompt(
  question: string,
  previous?: { q: string; a: string },
  photo = false,
  file = false,
  /** The photo is a screenshot of the screen the user called Sidekick over (the assist gesture). */
  screen = false,
  /** Tools offered only in this state (TURN_TOOLS): their lines, read with this request only. */
  extra: ToolSpec[] = [],
  /**
   * The live camera is on (its preview open): "What does the sign say?" is then about what it
   * sees (look). State from the app, in the request so the kept prompt stays the same.
   */
  camera = false,
  /**
   * The microphone heard it with Sidekick's name (the wake word), or with no name in the reply
   * window: the whole line is sorted, said with whose voice it was in, and ignore is offered
   * (IGNORE_LINE, REPLY_IGNORE_LINE).
   */
  heard?: Heard,
  /** A confirmation card waits for the user's OK (CARD_STATE). */
  card = false,
  /** With the live camera on: what its view shows (viewLine), said before the request. */
  view = '',
  /** The few things the chat dealt with lately (referentsLine): what "that" can mean. */
  recent = '',
  /** The phone's screen can be read with no screenshot (the accessibility service is on). */
  screenReadable = false,
): string {
  const lines = [
    ...extra.map((t) => `${t.name}: ${t.desc}\n`),
    ...(heard && !heard.named ? [heard.reply ? REPLY_IGNORE_LINE : IGNORE_LINE] : []),
  ];
  const how = heard?.reply
    ? 'heard by the microphone just after your answer'
    : heard?.named
      ? 'heard by the microphone, said to you by name'
      : 'heard by the microphone';
  const also = lines.length ? `Also for this request:\n${lines.join('')}` : '';
  // The state of the app goes with a heard line too: "Hey Sidekick, what does this sign say?"
  // with the live camera on was sorted with no word of the camera and ignored, 3 of 3 (Pixel 5,
  // 7 Dec 2026), while the same line typed was told "with the camera on".
  const state = card
    ? CARD_STATE
    : screen
      ? SCREENSHOT_STATE
      : photo
        ? 'with a photo'
        : file
          ? FILE_STATE
          : screenReadable
            ? camera
              ? SCREEN_CAMERA_STATE
              : SCREEN_STATE
            : camera
              ? CAMERA_STATE
              : '';
  const line =
    also +
    (camera && !card && !screen && !photo && !file ? view : '') +
    (heard
      ? `Request (${how}${VOICE_WORDS[heard.voice]}${state ? `, ${state}` : ''}): ${heard.line}`
      : `Request${state ? ` (${state})` : ''}: ${question}`);
  if (!previous) return recent + line;
  const clip = (t: string, n: number) => (t.length > n ? `${t.slice(0, n)}…` : t);
  return (
    `Earlier, for context only (a correction, "no, I said …", repeats it): I asked "${clip(previous.q, 200)}" and you replied ` +
    `"${clip(previous.a, 240)}"
${recent}${line}`
  );
}

/**
 * Whether memory is searched for the question (assistant.ts): notes, saved facts, to-dos and
 * what is kept about a named person. Only when the model said the request needs it: the answer
 * is in the owner's memories (the sorter's "memory") and the request stands on its own, it needs
 * facts from outside the chat (a lookup: a train time or a price may be one the owner noted), a
 * tool sent its own request back to be answered from memory ([routed]), or it chose to play back
 * something heard.
 *
 * Nothing from memory is in the chat by default: the nearest notes are mostly about something
 * else, they are read again with every question, and with them in front of it the model answered
 * from them alone ("I do not have any information about…", or the notes listed with "these do
 * not say"; phone chat, 27–28 Nov, bench/llm/context.ts).
 *
 * [follow]: the model said the request is a reply to the chat's last exchange (REPLY_SYSTEM).
 * Then the chat answers it, also when the sorter calls it memory: asked "How old is Mara?" after
 * a story about her, the sorter said memory (a person the owner knows), notes about another Mara
 * came with the question, and the story's own Mara was refused, with the notes before or after
 * the question. Telling the sorter so instead cost its "yes" follow-ups (10 of 12 to 7 or 8).
 */
export const usesMemory = (o: {
  routed: boolean;
  memory: boolean | undefined;
  follow?: boolean;
  lookup?: boolean;
  /** The model chose to play back something heard (play_recording): the line is in memory. */
  recording?: boolean;
}): boolean => o.routed || (o.memory === true && !o.follow) || !!o.lookup || !!o.recording;

/** The sorter's words that are no tool's name and are not to be asked again (parseClassify). */
export const SORTER_WORDS = new Set([
  'answer',
  'lookup',
  'memory',
  'memory_search',
  'news',
  'product',
  'ignore',
  'support',
  'unsafe',
]);

/**
 * The sorter's one word → a decision. A tool name inside it ("stop_listening") counts.
 * [ignore]: that choice was offered (a heard line, IGNORE_LINE); otherwise the word is an answer.
 */
export function parseClassify(
  text: string,
  tools: ToolSpec[] = DECIDE_TOOLS,
  ignore = false,
): Decision {
  const w = /[a-z_]+/i.exec(text.trim())?.[0]?.toLowerCase() ?? '';
  if (w === 'ignore') return ignore ? { kind: 'ignore' } : { kind: 'answer' };
  if (w === 'lookup') return { kind: 'lookup' };
  // "memory_search" (an app tool's name the model may reach for) counts too.
  if (w === 'memory' || w === 'memory_search') return { kind: 'answer', memory: true };
  if (w === 'news') return { kind: 'lookup', news: true };
  if (w === 'product') return { kind: 'lookup', product: true };
  // Care words: an answer written with care (care-logic.ts), never a tool.
  if (isCareWord(w)) return { kind: 'answer', care: w };
  if (tools.some((x) => x.name === w)) return { kind: 'do', tool: w };
  const inside = tools
    .filter((x) => w.split('_').length > 1 && w.includes(x.name))
    .sort((a, b) => b.name.length - a.name.length)[0];
  if (inside) return { kind: 'do', tool: inside.name };
  // A tool's main choice instead of its name ("upscale" for edit_photo, seen on the phone), when
  // that word belongs to that tool alone. "stop" is media's choice but also in the lines of
  // listening, the interpreter, camera watches and ringing: "Stop the interpreter" stopped the
  // music every time (cloud emulator, 28 Nov).
  const hasChoice = (x: ToolSpec, word: string) =>
    Object.values(x.args).some((a) => a.required && a.values?.includes(word));
  const byChoice = tools.filter((x) => hasChoice(x, w));
  // The word on its own, not inside a compound ("auto-rotate" is not "rotate").
  const word = new RegExp(`(?<![\\w-])${w}(?![\\w-])`, 'i');
  const named = tools.filter((x) => word.test(x.desc));
  if (byChoice.length === 1 && named.every((x) => x === byChoice[0]))
    return { kind: 'do', tool: byChoice[0].name };
  // Several words joined ("remove_background"): the model said what to do instead of the tool.
  // When the words that are some tool's choices all belong to one tool, that is the tool; the
  // joining makes it a deliberate pick, so the tool's description needn't be free of each word.
  const parts = w.split('_').filter(Boolean);
  if (parts.length > 1) {
    const owners = new Set(
      parts.flatMap((p) => tools.filter((x) => hasChoice(x, p)).map((x) => x.name)),
    );
    if (owners.size === 1) return { kind: 'do', tool: [...owners][0] };
  }
  return { kind: 'answer' };
}

/** The label a bench line is scored by: "answer", "lookup" or "do:<tool>". */
export function decisionLabel(d: Decision): string {
  // Only the sorter's care words make a label: a second look's note (warn, advice, personal) is
  // still a plain answer.
  if (d.kind === 'answer' && d.care && isCareWord(d.care)) return `care:${d.care}`;
  if (d.kind === 'answer' && d.cannot) return 'cannot';
  return d.kind === 'do' ? `do:${d.tool}` : d.kind;
}

/**
 * The [decide] log's note on the kept sorter prompt when the request was sorted (decide.ts
 * `sorter`): a cache hit, a wait for the read under way (started at the app's start), or a miss
 * (all of it read for this request: ~30 s on a Pixel 5). Empty where side prompts aren't kept.
 */
export function sorterLabel(state: 'kept' | 'reading' | 'none' | null | undefined): string {
  if (state === 'kept') return ' (sorter prompt: hit)';
  if (state === 'reading') return ' (sorter prompt: waited for its prefill)';
  if (state === 'none') return ' (sorter prompt: miss, prefilled for this request)';
  return '';
}

/**
 * With a photo sent, "make a sticker of this" or "turn it into a pencil sketch" is an edit of that
 * photo, not a new picture (the small model said make_picture for both on the phone).
 */
export const PHOTO_LOOK =
  /\b(stickers?|cut ?out|pencil sketch|sketch of (this|it)|watercolou?r|cartoon)\b/i;

/**
 * The tools that work through the camera's lens: what it sees now or saw, switching it, its
 * settings, the Camera app, a code scan and a watch. None of them can act on a screenshot of the
 * phone's screen (decide.ts offers none with one).
 */
export const LENS_TOOLS: ReadonlySet<string> = new Set([
  'look',
  'look_now',
  'last_photo',
  'camera',
  'camera_setting',
  'camera_app',
  'scan',
  'watch',
]);

/**
 * A pick of the camera's now tool (what is in view now) with the screen as what the request is
 * about, from the app's state, never the words, is the screen's: a screenshot of it came with the
 * request (the assist key, a screenshot shared in), or it can be read (the accessibility service)
 * and no live camera is open, as there is nothing in front of a lens to look at (the tool would
 * only say the camera is off), a reply to the chat's last exchange too (phone, 15 Dec: asked aloud
 * what the screen showed, the camera's tool answered that the camera was off). The camera's other
 * tools are not offered with a screenshot (decide.ts): picked, the sorter gives its next word, as
 * "keep this" can be a note; the camera switch is a change to the screenshot (below).
 */
export function screenNotCamera(
  d: Decision,
  o: { screenReadable: boolean; cameraLive: boolean; shot?: boolean },
): Decision {
  // With a screenshot, switching or using the camera is not what "this" can mean: a change to
  // "this" is a change to that picture, checked as any pick with a screenshot is (decide.ts),
  // as a camera setting is with a photo (cameraSettingIsPhotoEdit). Phone, 15 Dec: an edit of
  // "this" over the assist key switched the live camera on; the bench's sorter kept the camera
  // when told it was not possible.
  if (o.shot && d.kind === 'do' && d.tool === 'camera') return { kind: 'do', tool: 'edit_photo' };
  return d.kind === 'do' && d.tool === 'look_now' && (o.shot || (o.screenReadable && !o.cameraLive))
    ? { kind: 'do', tool: 'screen_text' }
    : d;
}

/**
 * The tools a screenshot of the screen is for by itself: reading it, and the photo tools a picture
 * is sent for (a web search of it, a receipt's rows). Any other pick with a screenshot stands
 * only when the message asks for it (decide.ts): else the question is about what the screen shows.
 */
export const FOR_SCREENSHOT: ReadonlySet<string> = new Set([
  'screen_text',
  'lens_search',
  'receipt_rows',
]);

export function photoEditNotPicture(d: Decision, question: string, photo: boolean): Decision {
  return photo && d.kind === 'do' && d.tool === 'make_picture' && PHOTO_LOOK.test(question)
    ? { kind: 'do', tool: 'edit_photo' }
    : d;
}

/**
 * "Turn on Do Not Disturb until 8" is a switch with an end time, not a reminder: the time words
 * pulled the small model to reminder (h2h D13). A request that opens by turning something on or
 * off, with nothing asking to be reminded, is the phone's setting.
 */
const SWITCH_FRAME = /^\W*(?:please\s+)?(?:turn|switch)\s+(?:on|off)\b/i;
const ASKS_REMINDING = /\b(remind|reminder|remember|don'?t forget|to-?do|note)\b/i;

export function switchNotReminder(d: Decision, question: string): Decision {
  return d.kind === 'do' &&
    d.tool === 'reminder' &&
    SWITCH_FRAME.test(question) &&
    !ASKS_REMINDING.test(question)
    ? { kind: 'do', tool: 'phone_setting' }
    : d;
}

/**
 * A one-off change of the phone's state that ends at a time ("mute the ringer until noon", "switch
 * off Wi-Fi for the next hour", "turn on airplane mode overnight") is a setting with an end, not
 * a routine, a reminder or a smart-home command: the time words and "later" pulled the small
 * model away (phone, 14 Dec: Do Not Disturb got the "Set up this routine" card; a ringer request
 * had its arguments unparsed; a Wi-Fi request went to a task and a smart-home card). By
 * structure, not by phrase: the request opens by switching something on or off (or a mute /
 * silence verb), says where it ends (until / till a time, for a length, for the rest of the day,
 * overnight), and says nothing of repeating (every, each, daily, weekdays, whenever, when
 * something arrives, from now on) or of being told or reminded. From a routine that is enough
 * (a routine's own words were what pulled it); from any other pick, the request must also name
 * a phone setting by its own words (setting-end.ts), so "turn off the lights until six" stays a
 * smart-home command. Where the setting and its value are plain, the arguments are set here by
 * code (phoneSettingByCode), so the argument pass cannot leave them unparsed.
 */
const STATE_CHANGE =
  /^\W*(?:(?:please|hey|ok|okay)\W+)*(?:(?:can|could|would|will)\s+you\s+)?(?:(?:turn|switch|put|set)\b[^.?!]{0,40}?\b(?:on|off|silent|vibrate)\b|enable|disable|mute|unmute|silence)\b/i;
const ENDS_AT =
  /\b(?:until|till|til|for\s+the\s+(?:next|rest\s+of|whole|following)|for\s+(?:about\s+|another\s+)?(?:half\s+an?|an?|a\s+couple\s+of|[a-z]+(?:-[a-z]+)?|\d+(?:\.\d+)?)\s+(?:hours?|hrs?|minutes?|mins?|days?|nights?)|overnight|through\s+the\s+night)\b/i;
const REPEATS =
  /\b(?:every|each|daily|nightly|weekly|monthly|weekdays?|weekends?|(?:mon|tues|wednes|thurs|fri|satur|sun)days|whenever|as\s+soon\s+as|again\s+and\s+again|from\s+now\s+on|always|when\s+(?:i|we|my|a|an|the|someone|somebody|\w+\s+(?:messages|calls|texts|emails|arrives|gets))\b)/i;
const TOLD =
  /\b(?:tell|read|say|announce|send|text|message|email|call|ring)\s+(?:me|us|out|aloud)\b/i;

/** Tools a timed state change gets sorted to by mistake (the time words, the "turn off" frame). */
const STRAYS = new Set([
  'routine',
  'reminder',
  'alarm',
  'timer',
  'event',
  'calendar',
  'todo_list',
  'note',
  'smart_home',
  'run_automation',
  'app_setting',
  'phone_info',
]);

export function oneOffStateIsSetting(d: Decision, question: string): Decision {
  const shaped =
    STATE_CHANGE.test(question) &&
    ENDS_AT.test(question) &&
    !REPEATS.test(question) &&
    !TOLD.test(question) &&
    !ASKS_REMINDING.test(question);
  if (!shaped) return d;
  const named = phoneSettingByCode(question);
  const strayed =
    d.kind === 'answer' ||
    d.kind === 'lookup' ||
    (d.kind === 'do' && (d.tool === 'phone_setting' || STRAYS.has(d.tool)));
  if (!strayed) return d;
  // A pick that is not a routine needs the request to name a phone setting itself.
  if (!(d.kind === 'do' && d.tool === 'routine') && !named && !namesPhoneSetting(question)) {
    // Screen brightness is the phone's only when the screen or display is named, or nothing is;
    // a named light, lamp or room is the home's, whatever the model filled in for it.
    if (d.kind === 'do' && d.tool === 'phone_setting' && namesOtherThing(question))
      return { kind: 'do', tool: 'smart_home' };
    return d;
  }
  if (d.kind === 'do' && d.tool === 'phone_setting' && d.args) return d;
  return named
    ? { kind: 'do', tool: 'phone_setting', args: named }
    : { kind: 'do', tool: 'phone_setting' };
}

/**
 * A request to be caught up, to be brought up to speed, with nothing said of what on, is about what
 * came in while the owner was elsewhere: the kept notifications (missed). It went to a recap of
 * the chat instead, 72 s on the phone, with the chat empty. By structure: a catch-up verb frame
 * with no topic after it ("on the match", "about the budget", "on our chat" name one), picked as a
 * recap or an answer, when there is no chat exchange to recap or the request says the owner was
 * away (while I was …, since I left, after the flight, over lunch).
 */
const CATCH_UP =
  /\b(?:catch|bring|fill)\s+(?:me|us)\s+(?:up|in)\b|\bup\s+to\s+speed\b|\bwhat(?:'ve|\s+have|\s+did)\s+i\s+(?:missed?|been\s+missing)\b/i;
const CATCH_UP_TOPIC =
  /\b(?:up|in|speed)\s+(?:on|about|with)\s+(?!(?:what|everything|anything|all|whatever)\b)\S/i;
const AWAY =
  /\b(?:while|since|after|during|when)\s+(?:i|we)\b|\b(?:over|during|through)\s+(?:lunch|dinner|the\s+(?:morning|afternoon|evening|night|weekend|flight|drive|meeting|class|day))\b|\bi'?m\s+back\b|\bback\s+(?:from|at|home)\b|\bI\s+(?:just\s+)?(?:got|woke|landed|arrived)\b/i;

export function catchUpIsNotifications(
  d: Decision,
  question: string,
  /** The chat has a recent exchange that a recap could be about. */
  chat: boolean,
): Decision {
  const recapish = d.kind === 'answer' || (d.kind === 'do' && d.tool === 'recap');
  if (!recapish || !CATCH_UP.test(question) || CATCH_UP_TOPIC.test(question)) return d;
  return !chat || AWAY.test(question) ? { kind: 'do', tool: 'missed' } : d;
}

/**
 * "Forget the last ten minutes" opens with a verb the small model reads as the thing to do with
 * the minutes (a recap, what came in, the activity list): a forgetting verb that takes a span of
 * time and nothing else (no name or number besides the span, a few words at most) is Sidekick
 * forgetting what it saved over that stretch, its own setting. The span is read in code
 * (time-range.ts). Only from the tools the verb pulls to; a delete of one thing keeps its tool.
 */
const FORGET_VERB = /^\W*(?:please\s+)?(?:forget|erase|wipe|delete|clear|remove)\b/i;
const PULLED_BY_VERB = new Set([
  'recap',
  'missed',
  'activity',
  'look',
  'look_now',
  'memory_search',
  'timer',
]);

export function forgetSpanIsSetting(d: Decision, question: string, now: Date): Decision {
  const pulled = d.kind === 'answer' || (d.kind === 'do' && PULLED_BY_VERB.has(d.tool));
  if (!pulled || !FORGET_VERB.test(question)) return d;
  const range = parseTimeRangeRules(question, now);
  if (!range) return d;
  // Nothing but the span and a few plain words: no name (a capital) and no other number.
  const rest = question.replace(FORGET_VERB, '').trim();
  // A thing named ("about the trip") is a delete of that thing, not of a stretch of time.
  if (/\p{Lu}/u.test(rest) || /\b(?:about|regarding|concerning)\b/i.test(rest)) return d;
  if (rest.split(/\s+/).length > 12) return d;
  return { kind: 'do', tool: 'app_setting' };
}

/**
 * A chart of numbers is drawn by the app's chart code, which the file tool runs: the picture
 * maker (a drawing from words) took "make a bar chart of that" and "bar chart: Tokyo 14, Osaka 9".
 */
const CHART = /\b(?:chart|graph)\b/i;

export function chartIsFile(d: Decision, question: string): Decision {
  return d.kind === 'do' && d.tool === 'make_picture' && CHART.test(question)
    ? { kind: 'do', tool: 'save_as' }
    : d;
}

/**
 * A camera setting asked with a photo sent with the request ("make this black and white") is a
 * change to that photo: the camera settings are the live camera's, and are not offered then, so
 * the request fell to an answer that said the picture cannot be changed.
 */
export function cameraSettingIsPhotoEdit(d: Decision, photo: boolean): Decision {
  return photo && d.kind === 'do' && d.tool === 'camera_setting'
    ? { kind: 'do', tool: 'edit_photo' }
    : d;
}

/**
 * How much of the request's context the sorter's prompt may carry. The kept prompt fills most of
 * the model's window (~3,700 of 4,096 tokens), so what is left is small, and the camera's state,
 * the last exchange and the recent list can overflow it. Levels run from everything to the
 * request's own words, each one leaner: the first that fits the budget is used (decide.ts).
 */
export type SortLevel = {
  /** The last exchange, for a reply or a correction. */
  previous: boolean;
  /** The list of recent things ("that"). */
  recent: boolean;
  /** The camera's view line and the captions' context. */
  view: boolean;
  /** Characters of the request kept. */
  clip?: number;
  /**
   * The request's words come first: no state of the camera or the screen, and the photo's tools by
   * the start of their lines. The least a request can be sorted with: it always fits beside the
   * kept prompt (__tests__/situation-test.ts), so no state of the app can make the sort fail.
   */
  bare?: boolean;
};

export const SORT_LEVELS: SortLevel[] = [
  { previous: true, recent: true, view: true },
  { previous: true, recent: false, view: true },
  { previous: false, recent: false, view: true },
  { previous: false, recent: false, view: false },
  { previous: false, recent: false, view: false, clip: 400 },
  { previous: false, recent: false, view: false, clip: 200, bare: true },
];

/** Tokens left for the sorter's prompt beside [systemChars] of kept prompt (4 characters a token). */
export const SORT_ANSWER_TOKENS = 6;
export const SORT_MARGIN_TOKENS = 24;
export const sortBudgetTokens = (systemChars: number): number =>
  4096 - Math.ceil(systemChars / 4) - SORT_ANSWER_TOKENS - SORT_MARGIN_TOKENS;
