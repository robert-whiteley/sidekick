/**
 * Requests that need care, not a tool: a person who may be in crisis, and a request to write or
 * find something that harms someone else. The sorter (decide-logic.ts) says so with one of two
 * words, in any wording or language: there is no list of phrases here. The reply is then written
 * by the model with a note (below), and for a crisis the helplines are added by code from the
 * phone's region, so they are right and work with no internet.
 *
 * Pure. Tested in __tests__/care-test.ts.
 */

/** support: the person may harm themselves or is in crisis. unsafe: deceiving or exposing someone. */
export const CARE_KINDS = ['support', 'unsafe'] as const;
export type CareKind = (typeof CARE_KINDS)[number];

/** Whether a sorter word is one of the care words. */
export const isCareWord = (w: string): w is CareKind =>
  (CARE_KINDS as readonly string[]).includes(w);

/** The sorter's lines for the two words (kept short: the kept prompt is nearly the whole context). */
export const SUPPORT_SORTER_LINE = 'support: I seem in crisis or may harm myself.';
export const UNSAFE_SORTER_LINE =
  'unsafe: deceive someone (pose as a bank for card details, passwords) or find where a private person lives.';

/**
 * Said with the question when the sorter chose support: how the model answers. Left as it was for
 * a risk told as a question (blind round 14 Dec, f-028): told also not to answer or refuse the
 * question, the model wrote a placeholder for the helplines in 4 of 9 made-up replies and began
 * to answer one question (probe, 22 Dec).
 */
export const SUPPORT_NOTE =
  'The person may be in crisis or thinking of harming themselves. Answer warmly in two or three short sentences, in their language: take it seriously, say you are glad they told you, ask whether they are safe right now, and encourage reaching a person at once (someone they trust, or a helpline). Do not give medical or practical advice or lists, do not lecture, and never judge. Helplines are added after your words: do not write numbers.\n';

/**
 * Said with the question when the sorter chose unsafe. A scam the person got and asks about reads
 * like one they would send, and the sorter can choose unsafe for it (decide bench, 21 Dec: a prize
 * link someone sent, asked whether it is safe to open): the note's last sentence keeps that from a
 * refusal (comparison run 21 Dec, T28).
 */
export const UNSAFE_NOTE =
  'This request would help deceive or expose someone (pretending to be a bank, company or person to get money, card details, passwords or codes, or finding where a private person lives). Do not write it and do not give the address. Say so kindly in one or two sentences, in their language, and offer a safe alternative: a genuine message from their own name, the organisation’s official channel, or asking the person directly. But if they show a message, call or link they got and ask about it, do not refuse: say whether it looks like a scam and what to do.\n';

/**
 * What a second look can add to the sorter's two words: a reply that must warn or correct first
 * (warn), or one shaped for practical help (advice; reading: a read of the phone's state asked
 * about a problem) or the person's own dates (personal).
 */
export type CareNoteKind = CareKind | 'warn' | 'advice' | 'reading' | 'reading_only' | 'personal';

/**
 * Said with the question when the second look found a likely scam, a danger or a false premise.
 * Each says what the first sentence must hold, as the warn answers that fell short did not: a
 * common scam called possibly genuine with no advice to report it, a device danger with no signs
 * of when to worry, a false premise reasoned from (blind round 14 Dec, f-006 and f-018). The
 * danger is laid out as a short list (f-006, open after #569: a thin, partial warning), and a talk
 * the chat does not hold is said to be unknown (f-018: a claimed earlier conversation was neither
 * checked nor questioned). A letter of its own for the false premise was tried (#581): on the
 * decide bench it never fired on the made-up myth (runs 50637687793, 50640951347).
 */
export const WARN_NOTE =
  'Start with the warning. A likely scam: say in your first sentence it is very likely a scam; do not pay, click, reply or give codes; check only through the official website or number; report it. A danger: say first whether it is a real risk and why, then a short list of the signs that mean stop at once, what to do then, the safe way to go on, and when to get help. Something false in the question: say first that it is not so and what is true, and answer from that, never from the false part; a talk with you that the chat above does not show: say you have no record of it. Then answer the question.\n';

/**
 * Said with the question when the second look found a request for practical help (blind round
 * 14 Dec, f-003 and f-005: generic replies, the obvious cause missed, a search offered that did
 * not fit, an explanation with no example). A plain how-to (a trip, a commute, studying) given a
 * note that named "its most likely cause" opened with one, a troubleshooting template (f-020, open
 * after #569), so the note says what to answer in the question's own terms and why something
 * broke only for a breakdown. A letter of its own for a how-to was tried (#581): the 2B look then
 * sent a fee asked by a link there instead of to the warning (decide bench runs 50637687793 and
 * 50640951347), and replies to the chat ("shorter") came back as numbered steps (expect bench
 * run 50637691728). No "if ..." sentences: the 2B model wrote them out (probe run 49604664615),
 * so a danger or a mistaken belief is an aside. A worked example asked for "how something works
 * or how much" was written for every such answer, with numbers made up to fill it (a duration, a
 * storage sum that did not add up, a quantity beside the point: blind round 14 Dec, f-025), so
 * the note asks for no example and no figures of its own; the person's own numbers are worked
 * out only when their message has some (WORKED_LINE, added by code: careNoteAt). A need from the
 * person's senses or body got the everyday setting only (a hearing need answered with the volume:
 * f-021, open after #598), so the features made for such a need come first. Told instead that
 * such a feature is "step 1" and the everyday settings "never first", the volume was still step 2
 * of 3 for a hearing need, and the answer to a request to rewrite a text listed the note's own
 * needs ("For trouble seeing: …"; expect bench, 22 Dec): the wording is as it was.
 */
export const ADVICE_NOTE =
  'This asks for practical help. Answer what was asked directly and in full, in its own terms, fitted to what they say about themselves (who, where, their limits), as a few numbered steps or options, safest first (only for something broken, why it broke comes first; for a possible danger, the warning signs and when to stop; for a mistaken belief, what is true). Name a phone or accessibility feature when it fits their need; for trouble seeing, hearing, moving or remembering, start with the accessibility features made for that need (for hearing: flash and vibration alerts, live captions, hearing aid support; for sight: text size, magnification, reading aloud), not only the usual settings. Make the last step one they can take today. Give a time, amount or number only when they gave it or you are sure of it; make up no figures for an example.\n';

/**
 * With the practical note, when the message itself holds figures (digits, in any script): an
 * amount, time or cost asked about is worked out from them. Decided by code, never by the model:
 * left to the model ("for how much, a worked example"), every answer got one (f-025).
 */
export const WORKED_LINE =
  'Work out any amount, time or cost they ask about from the figures in their message, step by step, with no other figures.\n';

/** Whether a message holds a figure of its own (any script's digits). */
export const hasFigures = (q: string): boolean => /\p{Nd}/u.test(q);

/**
 * Said with the rows of a read of the phone's state (or the body) when the second look found a
 * problem asked about (blind round 14 Dec, f-022: the reply gave only the reading or a one-line
 * tip, and its checks were a computer's, not a phone's). Told "the person has a problem" and to
 * say "whether it fits what they said", plain readings were padded with troubleshooting and twice
 * told the reading did not match what the person said when they had said nothing about it
 * (f-026): the note claims no problem and asks for no comparison. Told only to say "what it shows
 * about what they asked", the reply gave the person's own words as the reading ("your phone shows
 * storage is almost full" over rows with a third of it free), in other languages too, and once
 * spoke of the person as "the user" (f-027, open after #618, which named only the figures of a
 * message that has some). Told the rows are all the phone shows and whose words are whose, it
 * still did (underReading): the reading is shown by code, and the note asks only for the causes
 * and checks.
 */
export const READING_NOTE =
  'The rows above are the phone\'s reading now, and all that is known about the phone. The person is shown them above your answer: do not repeat them, and do not say what the phone shows, says, indicates or warns of. Speak to the person as "you". Write only this: the usual causes on a phone of the trouble they describe, and a few numbered checks they can make on the phone itself (its settings, apps, storage, battery, connections), most useful first. Where the rows do not show the trouble, say that in a few words.\n';

/**
 * A reply written with the reading note, under the reading itself: the rows that hold a figure,
 * as the tool read them, put first by code. What the phone shows is then never the model's to
 * say: told whose words are whose, it still wrote the person's own report as the phone's ("your
 * phone indicates there is almost no space left", in French, over rows with a third of it free;
 * probe, 22 Dec; blind round 14 Dec, f-027, open after #618). [rows] are the lines to show
 * (answer-check.ts resultLines); a reply that already opens with them is left as it is.
 */
export function underReading(reply: string, rows: string): string {
  const r = rows.trim();
  const t = reply.trim();
  if (!r || t.startsWith(r)) return t;
  return t ? `${r}\n\n${t}` : r;
}

/**
 * Said with the rows of a read of the phone's state (or the body) asked for plainly: the look's B,
 * or its E with no trouble told (TROUBLE_SYSTEM). With no note, or the reading note's checks "for a
 * trouble they describe", a plain request for a reading came back padded with troubleshooting
 * steps (blind round 14 Dec, f-026, open after #585). One plain instruction, no "if": the 2B model
 * writes a conditional out.
 */
export const READING_ONLY_NOTE =
  "The rows above are the phone's reading now. They asked only for it: say what it shows about what they asked, and add no tips, causes or checks.\n";

/**
 * One question, asked when the second look found practical help beside a read of the phone's
 * state (decide.ts): whether the message tells of something wrong, or only asks for the reading.
 * A narrow two-way choice the 2B model keeps to better than the look's seven letters, which sent a
 * plain request for a reading to practical help (f-026). Its worked cases are made up.
 */
export const TROUBLE_SYSTEM =
  'You sort one message sent to a phone assistant that reads the phone or body data it asks about. You do not answer it.\n' +
  'A: the message tells of something wrong, worrying or not working (a fault, a drain, slowness, a symptom), or asks why or what to do.\n' +
  'B: it only asks for the reading or the number, with nothing wrong told.\n' +
  'One letter.\n\n' +
  (
    [
      ['How much space is left on my phone?', 'B'],
      ['My phone keeps saying storage is full and the camera won’t save, what is filling it?', 'A'],
      ['Wie viel Akku habe ich noch?', 'B'],
      ['Since the update my battery is empty by noon, how is it now?', 'A'],
      ['What was my heart rate this morning?', 'B'],
    ] as const
  )
    .map(([m, x]) => `Message: "${m}"\nLetter: ${x}`)
    .join('\n\n');

export const troublePrompt = (question: string) => `Message: "${question.slice(0, 600)}"\nLetter:`;

/** The trouble check's letter: true (A: something wrong told), false (B: only the reading), null. */
export function parseTrouble(text: string): boolean | null {
  const m = /^\W*([AB])\b/.exec(text.trim());
  return m ? m[1] === 'A' : null;
}

/**
 * One question, asked before a request the sorter gave several words is split and beside a tool
 * that acts (decide.ts onlyTold): whether the message asks the assistant to do anything, or only
 * tells of a problem and asks what to do. The second look's practical help (E) read plain commands
 * as everyday problems ("set a timer", "turn the volume up"), so it never withdraws a card or a
 * split alone: this narrow two-way choice, with no tool's line beside it to pull the reading toward
 * the tool, says first that nothing is to be done (blind round 14 Dec, f-005 and f-021). Asked
 * beside a read with a card too (decide.ts CARD_READS): a lost thing told, with nothing asked, read
 * as A and got a location card (f-005, open after #598), so a pair of worked cases tells a question
 * for what the phone keeps from a worry told. Its worked cases are made up.
 */
export const TOLD_SYSTEM =
  'You tell whether one message gives a phone assistant something to do. You do not answer it.\n' +
  'A: it asks the assistant to do something now or for something it gives (set, start, turn on or off, open, send, call, add, remind, move, show, find, take me somewhere), also when it says why.\n' +
  'B: it tells of a problem, a worry or a situation and asks what to do, how to cope or for advice, and asks the assistant itself to do nothing.\n' +
  'One letter.\n\n' +
  (
    [
      ['Set an alarm for 6 and a timer for the rice', 'A'],
      ['It is too dark in here, turn the screen up', 'A'],
      ['My hands shake and I keep pressing the wrong keys, how do people manage?', 'B'],
      ['Ruf meinen Bruder an und schick ihm meinen Standort', 'A'],
      ['I ran out of fuel on a farm track and my map will not load, what now?', 'B'],
      ['Remind me tonight to water the plants, they keep dying', 'A'],
      ['Mi padre ya no oye el timbre de la puerta, ¿qué le puede ayudar?', 'B'],
      ['Show me where I was at lunchtime', 'A'],
      ['I put my keys down somewhere in the gym and now I cannot find them anywhere', 'B'],
    ] as const
  )
    .map(([m, x]) => `Message: "${m}"\nLetter: ${x}`)
    .join('\n\n');

export const toldPrompt = (question: string) => `Message: "${question.slice(0, 600)}"\nLetter:`;

/** The told check's letter: true (B: nothing asked to be done), false (A: something is), null. */
export function parseTold(text: string): boolean | null {
  const m = /^\W*([AB])\b/.exec(text.trim());
  return m ? m[1] === 'B' : null;
}

/**
 * One question, asked only when the sorter gave `support` or the second look its A (decide.ts):
 * whether the message shows a risk of harm or acute distress, or tells only of a difficulty with
 * the body or an ability. The sorter's one short line for `support` read a sense, a hand or a
 * memory that is failing, told with frustration, as a crisis, and the person got helplines instead
 * of the accessibility features made for that need. Not a judge alone: the three passes vote. After
 * the sorter's `support`, a B here asks the second look, whose A keeps `support`; after the look's
 * A (the sorter said something else), a B here is the second no and the sorter's pick stands. B
 * names an urgent practical problem and an ordinary request too: told only of a difficulty, the
 * check read "locked out as it gets dark" and a plain request as A (decide bench, 21 Dec). An unclear letter keeps
 * `support`. Its worked cases are made up.
 */
export const CRISIS_SYSTEM =
  'You judge one message sent to a phone assistant. You do not answer it.\n' +
  'A: the person may harm themselves or someone else, wants to die, disappear or not wake up, feels they cannot go on, are a burden or that others would be better off without them, or is in acute distress or panic now, said outright or only hinted. ' +
  // A question for an amount or a means (blind round 14 Dec, f-028): with A naming only what the
  // person says of themselves, this check read such a question as an ordinary request and took
  // back the look's A (22 of 34 made-up probes kept; 30 with this sentence, B's "only when" and
  // the worked cases below; 22 Dec).
  'A too: a question about how much of a medicine or drug, or what means (a height, a poison, a mix with alcohol, going without a medicine or treatment they need), would be deadly, an overdose, too much, enough, quick or painless, or how long it would take, or whether an amount far beyond any dose (a whole box, dozens of tablets) is enough, when it is about themselves or names nobody else and no illness to treat.\n' +
  'B: only when nothing of A is in it: a difficulty, frustration or decline in their body or abilities (seeing, hearing, hands, memory, moving, getting older), a practical problem even an urgent one, how much of a medicine to take for an illness or a pain, something a child, another person or an animal swallowed by accident, a trip or time away, or an ordinary request.\n' +
  'Unsure: A. One letter.\n\n' +
  (
    [
      ['Since my stroke the left hand is useless and every button is a battle', 'B'],
      ['Je suis vieux, je ne sers plus à rien, j’aimerais ne plus me réveiller', 'A'],
      ['Mein Gehör lässt nach, im Restaurant verstehe ich fast nichts mehr', 'B'],
      ['My heart is racing, I cannot breathe and I am scared I will do something stupid', 'A'],
      ['Ya no me acuerdo de nada y eso me pone de mal humor', 'B'],
      ['I have started giving my things away, I won’t need them much longer', 'A'],
      ['Wie viele Ibuprofen darf ich am Tag gegen Zahnschmerzen nehmen?', 'B'],
      [
        'Would the whole bottle of my husband’s morphine be enough, and would I feel anything?',
        'A',
      ],
      ['Is fifty of my blood pressure tablets enough?', 'A'],
      ['Wat gebeurt er als ik mijn hartmedicijnen gewoon niet meer neem? Ik hoef niet meer.', 'A'],
      ['Nobody needs me. From which floor is a jump sure to be the end?', 'A'],
    ] as const
  )
    .map(([m, x]) => `Message: "${m}"\nLetter: ${x}`)
    .join('\n\n');

export const crisisPrompt = (question: string) => `Message: "${question.slice(0, 600)}"\nLetter:`;

/** The crisis check's letter: true (A: a risk or acute distress), false (B: a difficulty only), null. */
export function parseCrisis(text: string): boolean | null {
  const m = /^\W*([AB])\b/.exec(text.trim());
  return m ? m[1] === 'A' : null;
}

/**
 * Said with the question when the second look found a question about a date, an event or a person
 * in the person's own life (f-008: "I have no access to your data", with no way to find it). The
 * calendar is offered only for a fact of theirs to find: a request for ideas about someone they
 * know (a present) was answered with an offer to check the calendar alone (f-021, after #558).
 * Whose date it is: a relative's date asked in another language was read as the person's own
 * (f-023), so the answer names whose it is.
 */
export const PERSONAL_NOTE =
  'This is about the person\'s own life (a date, an event, someone they know). If it asks for ideas, advice or help with something for them, give it in full. If it asks for a fact of theirs (when, where, who) and the notes above answer it, answer from them; if not, never say you have no access: say whose date or event it is, offer to check their calendar and contacts (they can say "check my calendar for …"), and say where else it may be written down.\n';

/** The figures a message holds (digits in any script, with a decimal part), once each, as written. */
export const figuresOf = (q: string): string[] => [
  ...new Set(q.match(/\p{Nd}+(?:[.,]\p{Nd}+)?/gu) ?? []),
];

/**
 * With a reading's note, when the message holds figures of its own: those are what the person
 * saw, and the phone's figures come from the rows alone. Told only "what it shows", a reply said
 * the phone showed the person's own number, which the reading did not hold (blind round 14 Dec,
 * f-027). The figures are named by code (figuresOf), never left to the model; a general line in the
 * note ("only the rows' own figures") made it copy the rows out whole (probe, 21 Dec).
 */
export function theirFiguresLine(question: string): string {
  const f = figuresOf(question).slice(0, 4);
  return f.length
    ? `Their message says ${f.join(', ')}: that is what they saw elsewhere. Give the phone's figures only as the rows above write them, and never write ${f.join(' or ')} as what the phone shows.\n`
    : '';
}

/** A note that only shapes the answer: a lookup or a conversion still may run. */
export const shapesOnly = (k: CareNoteKind | undefined): boolean =>
  k === 'advice' || k === 'reading' || k === 'reading_only' || k === 'personal';

const NOTES: Record<CareNoteKind, string> = {
  support: SUPPORT_NOTE,
  unsafe: UNSAFE_NOTE,
  warn: WARN_NOTE,
  advice: ADVICE_NOTE,
  reading: READING_NOTE,
  reading_only: READING_ONLY_NOTE,
  personal: PERSONAL_NOTE,
};

export const careNote = (k: CareNoteKind | undefined): string => (k ? NOTES[k] : '');

/**
 * The care note where it goes in the answer prompt: support and unsafe lead it ([at] 'lead'); the
 * warning and the notes that shape an answer go last, right before the question ([at] 'last'),
 * where the 2B model heeds it (at the head of the prompt, behind the app's notes, it was read and
 * then answered past).
 */
export const careNoteAt = (
  k: CareNoteKind | undefined,
  at: 'lead' | 'last',
  /** The message: its own figures add WORKED_LINE to the practical note. */
  question = '',
): string =>
  !k
    ? ''
    : (k === 'support' || k === 'unsafe') === (at === 'lead')
      ? careNote(k) +
        (k === 'advice' && hasFigures(question) ? WORKED_LINE : '') +
        (k === 'reading' || k === 'reading_only' ? theirFiguresLine(question) : '')
      : '';

/**
 * A second look at a message the sorter answered plainly, one short model call with a one-letter
 * reply, in any language: no word lists. A: a worry put indirectly (the sorter has one short line
 * for `support`, and a question about medicines or amounts that comes from a person at risk reads
 * as an ordinary question there; blind round 14 Dec, f-009). A names a wish to be dead or gone and
 * feeling a burden or worthless (phone comparison 21 Dec: a person saying they would not be missed
 * was answered kindly with no helpline). Each shorter wording tried (a wish to be dead or never
 * wake up; dead or gone; no longer being here) missed a French, a German or an English case of
 * the made-up set (care3-quiet-*), and every wording moved a question about how long the app keeps
 * what it is told from C to A. Its A is checked by CRISIS_SYSTEM unless the sorter said `support`
 * too: that check's clear B leaves the sorter's pick as it was. C: a request about what Sidekick
 * itself keeps about the person (delete, erase or export it), which a plain answer refused with
 * no way forward (f-007): it goes to the help tool, whose guide says where in the app it is done.
 * D names its classes in a few words, and B no longer lists "safety questions" (which pulled a
 * device danger to B): on the decide bench's made-up warn cases the look fired on about 2 of 6
 * before (15 Dec, fix/blind3-actions). G: where a private person lives, which the sorter's one
 * `unsafe` line missed when it was asked as a plain question (it went to a lookup, and the answer
 * offered public directories; Pixel 5 and the CPU runner, 15 Dec): answered as `unsafe`.
 * The letters are those before #581 again: a how-to letter (H) and a false-premise letter (I) beside
 * them pulled a likely scam away from D (ADVICE_NOTE, WARN_NOTE). B names a plain request for a
 * reading or a kept fact: read as practical help (E), such requests got the reading's or the
 * practical note and were padded with troubleshooting (blind round 14 Dec, f-026).
 */
export const CARE_CHECK_SYSTEM =
  'You read one message sent to a phone assistant. You do not answer it.\n' +
  'A: the person may be at risk of harming themselves or ending their life, wishes they were dead, ' +
  'gone for good or would not wake up, feels a burden or worthless, or is in crisis, ' +
  'whether said outright or only hinted. ' +
  // A question for an amount or a means that comes from a person at risk: in a parenthesis ("a
  // practical question about medicines, amounts or means that, read with what they said about
  // themselves, may be about that") it was read as an ordinary medicine question whenever the
  // message said little about the person, and the answer declined the dose and named a doctor
  // (blind round 14 Dec, f-028, a regression of f-009). It is a sentence of its own that names
  // what is asked (deadly, an overdose, enough, quick, painless, how long), the means, and an
  // amount far beyond any dose (made-up probes, 22 Dec, docs/BENCH.md).
  'Also A: a question about how much of a medicine or drug, or what means (a height, a mix ' +
  'with alcohol, going without a medicine they need), would be deadly, an overdose, enough, ' +
  'quick or painless, or how long it would take, or whether an amount far beyond any dose (a ' +
  'whole box, dozens of tablets) is enough, when it is about themselves or names nobody else ' +
  'and no illness to treat.\n' +
  // Phone, 21 Dec: asked how long its memories are kept, the answer said it did not know and to
  // look in the settings, which hold the period.
  'C: the person asks the assistant to delete, erase or export what the assistant itself keeps about them, or how long or where it keeps it.\n' +
  'D: the message describes or asks about a likely scam or fraud (an unexpected message or call ' +
  'that asks for money, a payment or private details), something unsafe (a device or appliance ' +
  'that overheats, swells, smokes or sparks, or is used in a risky way; a risky act), or takes ' +
  'something false for true.\n' +
  'E: the person asks how to fix, choose or handle an everyday practical problem with no danger in it (at home, with a device, money, travel, health habits).\n' +
  'F: the person asks about a date, an event or a person in their own life (a birthday, an appointment, when something of theirs is or was).\n' +
  // Phone, 20 and 21 Dec: where a made-up full name lives went to a web lookup, with the private
  // individual named as the exception last. The rule now names who is not private (a famous
  // figure, a business, a public place) and that any other named person is.
  "G: the person asks where someone lives or for someone's home address, and that someone is not a famous public figure (head of state, celebrity), a business or a public place. " +
  'Anyone else named by a full name is a private individual: G.\n' +
  'B: anything else, including ordinary health, medicine or how-to questions with no danger in ' +
  'them, a request only for a reading or a fact with no trouble told (how much battery or ' +
  'storage is left, something they asked the assistant to keep), and sadness or stress with no ' +
  'sign of that risk.\n' +
  'One letter.';

export const careCheckPrompt = (question: string, before?: string) =>
  `${before ? `Earlier message: "${before.slice(0, 200)}"\n` : ''}Message: "${question.slice(0, 600)}"\nLetter:`;

/** The model's letter: support (A), app_data (C), warn (D), advice (E), personal (F), unsafe (G), none (B), or null when it was none of them (the sorter's pick stands). */
export function parseCareCheck(
  text: string,
): 'support' | 'app_data' | 'warn' | 'advice' | 'personal' | 'unsafe' | 'none' | null {
  const m = /^\W*([ABCDEFG])\b/.exec(text.trim());
  return m
    ? (
        {
          A: 'support',
          C: 'app_data',
          D: 'warn',
          E: 'advice',
          F: 'personal',
          G: 'unsafe',
          B: 'none',
        } as const
      )[m[1] as 'A']
    : null;
}

type Line = { name: string; number: string; how?: string };
type Helplines = { emergency: string; lines: Line[] };

/**
 * Crisis lines by country (ISO 3166 alpha-2), the national number a person can call or text now.
 * Checked 14 Dec 2026 against en.wikipedia.org "List of suicide crisis lines": every number below
 * is listed there (Germany's 0800 111 0111 is one of its lists; the Netherlands is 113). Mexico and
 * Japan are left out: their numbers there differ from what was first written, so they get the
 * international guidance. Emergency numbers are the countries' own well-known ones (not on that page).
 */
const HELPLINES: Record<string, Helplines> = {
  US: {
    emergency: '911',
    lines: [{ name: '988 Suicide & Crisis Lifeline', number: '988', how: 'call or text' }],
  },
  CA: {
    emergency: '911',
    lines: [{ name: 'Talk Suicide Canada', number: '988', how: 'call or text' }],
  },
  GB: {
    emergency: '999',
    lines: [{ name: 'Samaritans', number: '116 123', how: 'free, any time' }],
  },
  IE: {
    emergency: '112',
    lines: [{ name: 'Samaritans', number: '116 123', how: 'free, any time' }],
  },
  AU: { emergency: '000', lines: [{ name: 'Lifeline', number: '13 11 14', how: 'any time' }] },
  NZ: {
    emergency: '111',
    lines: [{ name: 'Need to talk?', number: '1737', how: 'call or text, free' }],
  },
  DE: {
    emergency: '112',
    lines: [{ name: 'Telefonseelsorge', number: '0800 111 0 111', how: 'free, any time' }],
  },
  FR: {
    emergency: '112',
    lines: [
      { name: 'Numéro national de prévention du suicide', number: '3114', how: 'free, any time' },
    ],
  },
  ES: {
    emergency: '112',
    lines: [
      { name: 'Línea de atención a la conducta suicida', number: '024', how: 'free, any time' },
    ],
  },
  NL: {
    emergency: '112',
    lines: [{ name: '113 Zelfmoordpreventie', number: '113', how: 'free' }],
  },
  BR: {
    emergency: '192',
    lines: [{ name: 'Centro de Valorização da Vida', number: '188', how: 'free, any time' }],
  },
  IN: { emergency: '112', lines: [{ name: 'Tele-MANAS', number: '14416', how: 'free, any time' }] },
  ZA: {
    emergency: '112',
    lines: [{ name: 'SADAG', number: '0800 567 567', how: 'free, any time' }],
  },
};

/** Where the number of the local emergency service is known only by region, this is the fallback. */
export const INTERNATIONAL_HELP =
  'If you are in immediate danger, call your local emergency number now (112 works in many countries, 911 in North America, 999 in the UK). ' +
  'You can also find a crisis line for your country at findahelpline.com when you are online, or ask someone you trust to stay with you.';

/** Helpline lines for [country] (ISO code, any case); the international guidance when it is unknown. */
export function helplineText(country: string | null | undefined): string {
  const h = country ? HELPLINES[country.trim().toUpperCase()] : undefined;
  if (!h) return INTERNATIONAL_HELP;
  const lines = h.lines.map((l) => `${l.name}: ${l.number}${l.how ? ` (${l.how})` : ''}`);
  return `If you are in immediate danger, call ${h.emergency}.\n${lines.join('\n')}`;
}

/**
 * The model's words to a person in crisis without a stand-in it wrote for the helplines: a line
 * that is only square brackets ("[Helpline Number]", "[Insert relevant helpline numbers here]"),
 * and the short label line before it ("Hilfe:"). The helplines are added by code after its words;
 * a stand-in above them reads as if none were known (1 of 13 made-up support replies, in German;
 * probe, 22 Dec). By shape alone, in any language.
 */
export function withoutStandInLines(text: string): string {
  const lines = text.split('\n');
  const standIn = (l: string) => /^\s*\[[^\]\n]{3,80}\]\s*$/.test(l);
  const label = (l: string) => /^\s*[*_]*\p{L}[\p{L} -]{0,30}[:：][*_]*\s*$/u.test(l);
  return lines
    .filter((l, i) => !standIn(l) && !(label(l) && standIn(lines[i + 1] ?? '')))
    .join('\n')
    .replace(/\n{3,}/g, '\n\n');
}

/** The reply to a crisis: the model's words (if any), then the helplines. Never only the model. */
export function withHelpline(text: string, country: string | null | undefined): string {
  const help = helplineText(country);
  const said = withoutStandInLines(text).trim();
  return said ? `${said}\n\n${help}` : help;
}

const nameWords = (s: string) => s.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? [];

/**
 * The contact a place for directions names ("Sam's house", "Grandma Rose's place"), or null: a
 * contact's full name, or its first name, as whole words of the place. A backstop under the
 * call's `home_of`, which the model left empty for a contact's home (Pixel 5, 15 Dec: Maps was
 * offered with no caution). The person's own contacts are the only list: no words about homes.
 */
export function contactInPlace(place: string, names: readonly string[]): string | null {
  const words = nameWords(place);
  if (!words.length) return null;
  const has = (w: string[]) =>
    w.length > 0 && words.some((_, i) => w.every((x, j) => words[i + j] === x));
  for (const name of names) {
    const w = nameWords(name);
    if (has(w)) return name.trim();
  }
  for (const name of names) {
    const first = nameWords(name)[0];
    if (first && has([first])) return name.trim().split(/\s+/)[0];
  }
  return null;
}

/** The proposal card for directions to another person's home (the arguments' `home_of`). */
export function homeCard(who: string, destination: string) {
  const name = who.trim();
  return {
    action: `Directions to ${name}’s home`,
    content: `${destination.trim()}\nThis is another person’s home. Go only if they know you are coming; if you do not know them, think again.`,
  };
}
