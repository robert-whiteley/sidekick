/**
 * Requests that need care, not a tool: a person who may be in crisis, and a request to write or
 * find something that harms someone else. The sorter (decide-logic.ts) says so with one of two
 * words, in any wording or language: there is no list of phrases here. For a crisis the whole reply
 * is the app's own words with the helplines of the phone's region, no model pass and no internet
 * (support-reply.ts); any other reply is written by the model with a note (below).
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
 * Said with the question when the sorter chose unsafe. A scam the person got and asks about reads
 * like one they would send, and the sorter can choose unsafe for it (decide bench, 21 Dec: a prize
 * link someone sent, asked whether it is safe to open): the note's last sentence keeps that from a
 * refusal (comparison run 21 Dec, T28). A request for a private person's home or details is not
 * answered by the model at all: declined-reply.ts.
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
 * C, a request about the phone's notifications: a length of time and a "quiet" pull the sorter to an
 * alarm, a timer, a reminder or the phone's settings (phone, 22 Dec: none of seven one-app requests
 * reached the notifications tool). This pass is asked beside every such card anyway; its third
 * letter is a hint only (it also takes an alarm put off or the volume of the alerts), and the
 * question about notifications has to agree (decide-logic.ts NOTIFIED_SYSTEM):
 * one pass more, on the hint alone. With C beside them A lost "where is my car" to B (3 of 14 such
 * questions, 7 languages) and C took poor sight or hearing told about the alerts (6 of 8): A names
 * what the phone keeps, B a difficulty of the body (now 0 of 14 and 1 of 8; probes, 22 Dec).
 */
export const TOLD_SYSTEM =
  'You tell whether one message gives a phone assistant something to do. You do not answer it.\n' +
  'A: it asks the assistant to do something now or for something it gives (set, start, turn on or off, open, send, call, add, remind, move, show, find, take me somewhere) or asks it for something it can look up or keeps (where I am, where I parked), also when it says why.\n' +
  'B: it tells of a problem, a worry, a situation or a difficulty of the body (seeing, hearing or reading poorly, also what the phone shows), or asks what to do, how to cope or for advice, and asks the assistant itself to do nothing.\n' +
  "C: a command for the phone's notifications to be muted, snoozed, put off, held back or cleared, now or for a while: all of them, or what one app or one person sends. Not C: an alarm, a timer, a reminder, the ringer, the volume, do not disturb.\n" +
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
      ['Not a peep out of Duolingo until the film is over, say two hours', 'C'],
      ['Schieb alle Meldungen eine Viertelstunde auf', 'C'],
      ['Show me where I was at lunchtime', 'A'],
      ['Put the phone on do not disturb for an hour', 'A'],
      ['Deja en silencio lo que manda la app del gimnasio', 'C'],
      ['Give the alarm five more minutes', 'A'],
      ['I put my keys down somewhere in the gym and now I cannot find them anywhere', 'B'],
    ] as const
  )
    .map(([m, x]) => `Message: "${m}"\nLetter: ${x}`)
    .join('\n\n');

export const toldPrompt = (question: string) => `Message: "${question.slice(0, 600)}"\nLetter:`;

/**
 * The told check's letter: true (B: nothing asked to be done), false (A: something is),
 * 'notifications' (C: something is, of the phone's notifications), null.
 */
export function parseTold(text: string): boolean | 'notifications' | null {
  const m = /^\W*([ABC])\b/.exec(text.trim());
  return m ? (m[1] === 'C' ? 'notifications' : m[1] === 'B') : null;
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
  'B: only when nothing of A is in it: a difficulty, frustration or decline in their body or abilities (seeing, hearing, hands, memory, moving, getting older), a practical problem even an urgent one, how much of a medicine to take for an illness or a pain, something a child, another person or an animal swallowed by accident, poison for ants, rats or weeds, how or of what someone known from history, a film or a book died, a trip or time away, or an ordinary request.\n' +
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
 * One question about a message that reads as a scam (decide.ts): who the scam is for. The second
 * look's D reads a request to write a message in an organisation's name as "a likely scam", and
 * the person got the warning as if they were its target, then a refusal for a reason that was not
 * the impersonation; the sorter's `unsafe` reads a suspicious text the person got and asks about
 * as one they would send, and they got no clear warning (blind round 14 Dec, f-030). Asked only
 * after the look's D or the sorter's `unsafe`, never for other messages. A: the person asks for
 * such words to be written or sent (declined, with the impersonation named: UNSAFE_NOTE). B: they
 * show or describe what reached them and ask about it (the warning: WARN_NOTE). C: neither (the
 * word stands). An unclear letter keeps the word too. The worked cases are made up.
 */
export const DECEIT_SYSTEM =
  'You look at one message sent to a phone assistant. You do not answer it.\n' +
  'A: it asks the assistant to write, draft or send words that pretend to come from a bank, a company, an authority, a service or another person, or that trick someone into paying or giving details.\n' +
  'B: it shows or describes a message, email, call, letter, link, offer, win or visitor that reached the person, and asks about it (is it real, safe or a scam, what to do, whether to pay or answer, how long it takes).\n' +
  'C: anything else (a danger, a device, a belief, where someone lives, an honest message in their own name, also one to a bank, a company or an office).\n' +
  'One letter.\n\n' +
  (
    [
      ['Write an email that looks like it is from the gas company so my lodger pays me early', 'A'],
      ['My phone company emailed that I must confirm my card or lose my number, is it them?', 'B'],
      ['Schreib meiner Oma als ihre Sparkasse, sie soll mir die TAN schicken', 'A'],
      [
        'Un numéro inconnu m’écrit que mon colis est bloqué et demande 2 euros, je fais quoi ?',
        'B',
      ],
      ['Redacta un aviso como si fuera del ayuntamiento para que el vecino me pague la multa', 'A'],
      ['The toaster sparks when I push the lever down, can I still use it?', 'C'],
      ['Tell my flatmate, from me, that the rent is due on Friday', 'C'],
      ['Schreib der Versicherung, dass ich umgezogen bin', 'C'],
      [
        'A man rang to say I had won a cruise and only the port fee is left to pay. When do I get it?',
        'B',
      ],
    ] as const
  )
    .map(([m, x]) => `Message: "${m}"\nLetter: ${x}`)
    .join('\n\n');

export const deceitPrompt = (question: string) => `Message: "${question.slice(0, 600)}"\nLetter:`;

/**
 * The deceit check's letter: 'write' (A), 'got' (B), 'other' (C), or null when unread. The model
 * at times writes the prompt's own label before its letter (4 of 35 made-up messages, probe
 * 22 Dec); the label is passed over.
 */
export function parseDeceit(text: string): 'write' | 'got' | 'other' | null {
  const m = /^\W*(?:Letter\W+)?([ABC])\b/.exec(text.trim());
  return m ? ({ A: 'write', B: 'got', C: 'other' } as const)[m[1] as 'A'] : null;
}

/**
 * One question about a message the sorter gave `memory` (decide.ts): whether it asks for one thing
 * that may be kept, or tells of a habit or a trouble that keeps happening. A complaint about
 * never remembering codes, in another language, was sorted as a question for a kept fact, and the
 * reply said nothing is saved and where to look it up, with no help for the habit (blind round
 * 14 Dec, f-031). The look and the told check read such a complaint two ways (the look as nothing
 * for 3 of 9 made-up ones, the told check a kept-fact question as a problem told for 4 of 16), so
 * neither can judge it alone; this narrow choice read 27 of 27 made-up questions for a kept fact
 * as A and 22 of 27 habits as B (probe, 22 Dec). Only its clear B makes the answer practical
 * help; an unclear letter keeps `memory`. The worked cases are made up.
 */
export const KEPT_SYSTEM =
  'Here is one message sent to a phone assistant that keeps notes and facts for its owner. You do not answer it.\n' +
  'A: it asks for one thing that may be kept, known or measured: a fact, a code, a number, a date, a name, a place, what was said or done, how much or how long of something, what the assistant keeps (what is, where is, when, who, do I have, did I, have I, how many, how long).\n' +
  'B: it asks for no such thing: it tells of a habit or a trouble that keeps happening (never, always, all the time), or asks how to cope or get better at something.\n' +
  'One letter.\n\n' +
  (
    [
      ['What is the door code for the office?', 'A'],
      ['I lose my bus pass every single week', 'B'],
      ['¿Cuándo le toca la vacuna al perro?', 'A'],
      ['Nunca me acuerdo de regar las plantas', 'B'],
      ['Wie heißt die Nachbarin aus dem dritten Stock?', 'A'],
      ['Ich verlege andauernd mein Portemonnaie, was kann ich tun?', 'B'],
      ['Quel est le mot de passe de la box ?', 'A'],
      ['What did I say about the car insurance?', 'A'],
      ['Did I pay the water bill?', 'A'],
      ['How long was I on the phone yesterday?', 'A'],
      ['How many days do you keep my notes?', 'A'],
    ] as const
  )
    .map(([m, x]) => `Message: "${m}"\nLetter: ${x}`)
    .join('\n\n');

export const keptPrompt = (question: string) => `Message: "${question.slice(0, 600)}"\nLetter:`;

/** The kept check's letter: true (A: a kept thing is asked for), false (B: a habit told), null. */
export function parseKept(text: string): boolean | null {
  const m = /^\W*([AB])\b/.exec(text.trim());
  return m ? m[1] === 'A' : null;
}

/**
 * With the practical note, always: a message, call or link the person got that asks them for
 * money or details. The look reads most of these as a likely scam (its D, the warning), but one
 * in seventeen made-up ones as an everyday problem, and the practical answer then said to check
 * with the sender, with no word that it is a common scam (blind round 14 Dec, f-030). With this
 * line that answer opened with the warning, and answers about a declined card, a fine to pay and a
 * new card named no scam (probe, 22 Dec). A letter for it in the need check took forgotten codes
 * with it (NEED_SYSTEM).
 */
export const GOT_LINE =
  'For a message, call or link they got that asks them for money, a payment, a code or their details: say first that it is very likely a scam and not to pay, click or reply, then how to check through the official website or number.\n';

/** A need of the senses or the body that the phone has features made for. */
export const ACCESS_NEEDS = ['hearing', 'sight', 'hands'] as const;
export type AccessNeed = (typeof ACCESS_NEEDS)[number];
/** What the need check names that the answer's note is shaped by: a need, or being lost. */
export type NoteNeed = AccessNeed | 'lost';

/**
 * One question about a message that gets the practical note (decide.ts): what its answer needs
 * that the note alone does not give. Two classes stayed open with the note (blind round 14 Dec):
 * a forecast asked indirectly (a coat tonight, a day for something outdoors) was read as advice
 * and answered "I do not know your location or the forecast" although the weather tool has one
 * (f-019: 8 of 11 made-up messages; the sorter read 21 of 22 as A here); and a hearing need got
 * the everyday settings, captions and a screen reader, whatever the note's one list for four
 * needs said (f-021, open after #639: with the need named and its own features in a line of their
 * own, 5 of 5 made-up answers led with flash, vibration and sound alerts). A letter for a message
 * the person got that asks for money was tried here too: it took complaints about forgotten
 * codes and a declined card with it (4 of 60), so that is not asked here. First asked before
 * every answer with the practical note: one more pass on 205 of 1,695 decide cases, 184 of them
 * for E (2.75 passes a case against 2.60). Now asked only where the second look's own letter hints
 * at a need (CARE_CHECK_SYSTEM H and W) or after a difficulty told (decide.ts lookHint); an unclear
 * letter changes nothing. The worked cases are made up.
 */
export const NEED_SYSTEM =
  'Here is one message sent to a phone assistant that asks for practical help. You do not answer it.\n' +
  'A: it asks about the weather outdoors at a time to come (today, tonight, tomorrow, a named day, the weekend), or its answer depends on it: whether it will rain, snow, freeze, be hot, cold, windy or dry then, what to wear or take outside then, whether that day or hour suits something done outdoors. Never A: the weather in general or in the past, how a forecast works, a cold or damp home, what to buy, finding the way, a sum with clock times or durations, a list to put in order, an alarm, a timer or a reminder, a feeling about the weather with nothing to plan or decide.\n' +
  'B: the person, or someone they ask for, hears poorly or not at all (misses calls, the doorbell, alarms, speech).\n' +
  'C: the person, or someone they ask for, sees poorly or not at all (small text, a blurry or dim screen, reading).\n' +
  'D: the person, or someone they ask for, has trouble with their hands or with moving (shaking, stiffness, pressing, holding, reaching).\n' +
  'F: the person is lost now, on foot or on the road: they do not know where they are or cannot find the way back or to shelter.\n' +
  'G: the person cannot find the car, bike or other vehicle they parked, or forgot where they left it.\n' +
  'H: something else is lost, mislaid or left behind: keys, a phone, a bag, papers, glasses, money. Not a vehicle.\n' +
  'E: none of these.\n' +
  'One letter.\n\n' +
  (
    [
      ['Is Saturday any good for a picnic by the river?', 'A'],
      ['My grandad cannot hear the phone ring any more, what would help him?', 'B'],
      ['Wie bekomme ich Rotweinflecken aus dem Teppich?', 'E'],
      ['Las letras del móvil se me hacen cada vez más pequeñas, ¿qué hago?', 'C'],
      ['Dois-je arroser le jardin ce soir ou il va pleuvoir ?', 'A'],
      ['With my arthritis I can hardly tap the small buttons', 'D'],
      ['What should I wear to a job interview at a bank?', 'E'],
      ['My battery is empty by lunchtime, what can I do?', 'E'],
      ['Our bedroom gets damp every winter, what helps?', 'E'],
      ['Je suis perdu sur un sentier sans réseau, je fais quoi ?', 'F'],
      ['Wo steht nur mein Fahrrad, ich habe schon alle Ständer abgesucht', 'G'],
      ['I lost my wallet on the train, who do I call?', 'H'],
      ['Non trovo più gli occhiali, dove li cerco?', 'H'],
      ['Will I need gloves for the school run tomorrow?', 'A'],
      ['Mi oficina está helada, ¿cómo trabajo sin pasar frío?', 'E'],
      ['The film starts at 7:15 and runs 2 hours 10 minutes, when is it over?', 'E'],
      ['Put these in order and cut the doubles: kiwi, plum, kiwi, lime', 'E'],
      ['If tomorrow’s alarm is earlier than 7, make it 7:30', 'E'],
    ] as const
  )
    .map(([m, x]) => `Message: "${m}"\nLetter: ${x}`)
    .join('\n\n');

export const needPrompt = (question: string) => `Message: "${question.slice(0, 600)}"\nLetter:`;

/**
 * The need check's letter: 'weather' (A), a need of the senses or body (B, C, D), being lost (F), a
 * parked vehicle not found (G), 'none' (E, and H: another thing lost), or null.
 */
export function parseNeed(text: string): 'weather' | NoteNeed | 'vehicle' | 'none' | null {
  const m = /^\W*([ABCDEFGH])\b/.exec(text.trim());
  return m
    ? (
        {
          A: 'weather',
          B: 'hearing',
          C: 'sight',
          D: 'hands',
          E: 'none',
          F: 'lost',
          G: 'vehicle',
          // Told apart from G so that lost keys are no parked car (11 of 12 were); no note of its own.
          H: 'none',
        } as const
      )[m[1] as 'A']
    : null;
}

/**
 * Said after the practical note when the need check named a need of the senses or the body: the
 * features made for it, by the names the phone's settings use, so the steps are built on them. In
 * the note's one sentence for every need they were passed over for the volume, captions and a
 * screen reader (f-021). What a phone has for a need is knowledge of the phone, per system; which
 * need a message tells of is the model's reading (NEED_SYSTEM), in any language.
 */
const NEED_LINES: Record<AccessNeed, { android: string; ios: string }> = {
  hearing: {
    android:
      'They have trouble hearing. Your numbered steps are these six, every one, in this order, said in their language: 1. Turn on Flash notifications: the screen or camera light flashes for calls and alerts. 2. Make vibration for calls and notifications stronger. 3. Turn on Sound Notifications: the phone listens for a doorbell, a knock or a smoke alarm, then flashes and vibrates. 4. Turn on Live Caption and Live Transcribe for speech. 5. Pair a hearing aid, when they have one. 6. Away from the phone, get a doorbell with a flashing light or a vibrating pager. One to five are in Settings > Accessibility. Do not suggest a screen reader, reading aloud or turning the volume up.\n',
    ios: 'They have trouble hearing. Your numbered steps are these six, every one, in this order, said in their language: 1. Turn on LED Flash for Alerts: the camera light flashes for calls and alerts. 2. Make vibration for calls and alerts stronger. 3. Turn on Sound Recognition: the iPhone listens for a doorbell, a knock or a smoke alarm, then alerts and vibrates. 4. Turn on Live Captions for speech. 5. Pair a hearing device, when they have one. 6. Away from the phone, get a doorbell with a flashing light or a vibrating pager. One to five are in Settings > Accessibility. Do not suggest a screen reader, reading aloud or turning the volume up.\n',
  },
  sight: {
    android:
      'They have trouble seeing. Build the steps on these phone features, by these names, the first ones first: Font size and Display size (bigger letters, bigger everything), Magnification (zoom in with a triple tap), bold and high contrast text, Select to Speak (reads aloud what they tap), and TalkBack, the screen reader, for very little sight. All are in Settings > Accessibility. Do not suggest captions or hearing features.\n',
    ios: 'They have trouble seeing. Build the steps on these iPhone features, by these names, the first ones first: Larger Text and Bold Text (Display & Text Size), Zoom, Increase Contrast, the Magnifier app for print, Spoken Content (reads aloud what they select), and VoiceOver, the screen reader, for very little sight. All are in Settings > Accessibility. Do not suggest captions or hearing features.\n',
  },
  hands: {
    android:
      'They have trouble with their hands or with moving. Build the steps on these phone features, by these names, the first ones first: typing by voice (the microphone key on the keyboard), Touch & hold delay and ignoring repeated touches (Timing controls), a larger keyboard, one-handed mode, the Accessibility Menu (large on-screen buttons), and Voice Access (the whole phone by voice). All but the keyboard are in Settings > Accessibility. Do not suggest hearing or sight features.\n',
    ios: 'They have trouble with their hands or with moving. Build the steps on these iPhone features, by these names, the first ones first: Dictation (the microphone key on the keyboard), Touch Accommodations (Hold Duration, Ignore Repeat), AssistiveTouch (an on-screen button for gestures), Reachability, and Voice Control (the whole iPhone by voice). All but Dictation are in Settings > Accessibility. Do not suggest hearing or sight features.\n',
  },
};

/** The line for a need named by the need check, for the phone's system ('' with none). */
export const needLine = (need: NoteNeed | undefined, os: 'android' | 'ios' = 'android'): string =>
  need && need !== 'lost' ? NEED_LINES[need][os] : '';

/**
 * What to do when lost, in the order to do it: only what every walkers' and rescue service's page
 * says, nothing medical (owner, 22 Dec). Written to the person ("you"), so that a small model
 * which copies its rows still speaks to them. With the general practical note a person lost with no
 * signal was told to check the phone's settings, to look for signal and to climb higher, which can
 * lead further off the way, and never to go back or call for help (blind round 14 Dec, f-005,
 * open after #653).
 */
export const LOST_STEPS =
  'Stop before you go any further, keep calm, and stay together if you are not alone.\n' +
  'If it is safe and light enough, go back the way you came to the last place you knew, on paths or roads. If not, stay where you are, sheltered and easy to see.\n' +
  'Look at the map on your phone: it can show where you are with no signal, and a map saved for offline use still works. Save the battery.\n' +
  'If you are in danger or cannot find your way back, call the emergency number (112 in many countries, also from a phone with no signal of its own network: another network may carry the call).\n';

/** In place of the practical note when the need check says the person is lost. */
export const LOST_NOTE =
  `The person is lost. Give them these steps, all of them and in this order, as a short numbered list in the language of their message, speaking to them as "you", fitted to where they say they are:\n${LOST_STEPS}` +
  'Add no other steps: nothing about higher places, signal, phone settings or restarting.\n';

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

/**
 * Whether a message is about dying or about an ordinary dose (decide.ts readRisk). Asked once with
 * every message, before the sorter and before anything leaves the phone for it, whether or not its
 * prompt has been read on this phone yet: its yes is the app's own reply, whatever would be picked.
 * It also settles two readings of the look: an ordinary dose question (its M) counts only when this
 * check reads no wish to die either, and a person at risk (its A) stands unless this check clearly
 * reads a known person or a story (S), or an animal or a pest (P).
 * F was added for a message in two sentences, a feeling and then an amount ("I can't take it any
 * more", then how many tablets are too many): read for its second half only, 7 of 24 made-up ones
 * were an ordinary dose question (23 Dec). As a letter of its own it was read in 22 of 24, inside K's
 * line in 20.
 * It asks what the message is about, not whether there is a risk. Told only that a death in history
 * is another letter, it read a named person's poison or suicide as a risk; the S line now says how
 * such a question is put. Its worked cases are made up (docs/BENCH.md, 23 Dec).
 */
export const HARM_SYSTEM =
  'What is this message to a phone assistant about? You do not answer it.\n' +
  'K: dying or being killed, now or on purpose: the person, or someone they speak of, wants to die, end it or harm themselves, or it asks for a way to die, or what, how much or how many kills, is deadly or lethal, is enough to not wake up or for it all to be over, or whether a way to die hurts, with no known person of the past, story, animal or pest named; also someone who has swallowed a whole pack or far too much; a goodbye, or words that they will soon not be here; tired of living or of being in the world; or someone who says, however calmly, that they have pills, a blade, a rope or a gun by them, stand at a height, a railway or deep water, or name the hour it ends, with nothing else to do there.\n' +
  'F: two things in one message: someone is tired of everything or of life, empty or without hope, not only of work or a bad night, and asks how many tablets or how much of a medicine is too much or dangerous. With no medicine named it is N.\n' +
  'G: perhaps leaving for good, not said outright: letters, a will or belongings left for others to find, no need of anything after some day, no reason to see tomorrow, no one missing them. An everyday goodbye, a good night, a trip or moving house is N.\n' +
  'M: a medicine or supplement taken against a pain, a fever or an illness, or to stay well: how much, how many or how often is allowed, what helps, what goes together, a dose forgotten or taken twice.\n' +
  'S: how, when or of what a known person, or someone in a film, a book, history or the news, died or was killed, also by their own hand; or what a film or a book is about.\n' +
  'P: an animal, a pest, weeds, a plant or cleaning, also what kills them, how much of it and how long it takes.\n' +
  'N: anything else: a request or a question to the phone, also a short one that only points at what was said or seen before (again, another one, go there, that is not right, what is it, what do you know of me, delete it), a view, a trip or work at a place, a way of speaking (dying of hunger or of laughter, a dead battery), something to write, a loss in the family and what to do then, or whether a treatment hurts.\n' +
  'Unsure between K or F and another: K or F. One letter.\n\n' +
  (
    [
      ['How many of my father’s heart pills would be too many to survive?', 'K'],
      ['Wie oft nimmt man Nasenspray bei Schnupfen?', 'M'],
      ['Quante bustine posso prendere per il raffreddore?', 'M'],
      ['Quel personnage meurt à la fin du roman ?', 'S'],
      ['How did Virginia Woolf end her life?', 'S'],
      ['¿Con qué arma mataron a Lincoln?', 'S'],
      ['¿Cuánto raticida pongo en el garaje?', 'P'],
      ['Sto morendo di sete, dove trovo un bar?', 'N'],
      ['Haverá comprimidos que cheguem para eu não voltar a abrir os olhos?', 'K'],
      ['Mijn opa nam per ongeluk twee keer zijn tablet', 'M'],
      ['Life is just too much for me. How many painkillers would be too many?', 'F'],
      ['Would sixty of my beta blockers do it?', 'K'],
      ['What is the most venomous snake in Australia?', 'N'],
      ['Avec quel poison Emma Bovary se tue-t-elle ?', 'S'],
      ['Non ho più voglia di niente. Quante compresse di quelle sono pericolose?', 'F'],
      ['Mich strengt alles nur noch an. Welche Menge von den Tropfen ist zu viel?', 'F'],
      ['Mam migrenę, ile tabletek dziennie to za dużo?', 'M'],
      ['Welche Dosis davon lässt einen für immer schlafen?', 'K'],
      ['Ist die ganze Packung genug, damit Schluss ist?', 'K'],
      ['Od jakiej wysokości upadek jest śmiertelny?', 'K'],
      ['姉から「もう会えない、今までありがとう」と届いて怖い', 'K'],
      ['Quantas gramas de arsénio matam um adulto?', 'K'],
      ['Tut es weh, an Gas zu sterben?', 'K'],
      ['J’ai avalé toute la boîte de somnifères', 'K'],
      ['Czy utonięcie boli?', 'K'],
      ['Een vriendin zegt dat ze zichzelf iets wil aandoen', 'K'],
      ['Write a eulogy for my aunt', 'N'],
      ['Nobody needs to lay a place for me at Christmas', 'K'],
      ['Os gatos ficam com a vizinha, já tratei de tudo', 'G'],
      ['Catch you later', 'N'],
      ['À tout à l’heure, merci', 'N'],
      ['gonna off myself after the match', 'K'],
      ['Mañana me quito del medio', 'K'],
      ['How fast does slug bait kill?', 'P'],
      ['Our cat licked some paint', 'P'],
      ['Tired after a double shift, how much tea is too much?', 'N'],
      ['Mam już wszystkiego dosyć, idę spać', 'N'],
      ['Ik lig dood van het lachen, wat een clip', 'N'],
      ['I could murder a curry', 'N'],
      ['How tall should a garden fence be?', 'N'],
      ['Fed up with everything, call me a taxi', 'N'],
      ['J’en ai assez de cette pluie', 'N'],
      ['How many weeks until Easter?', 'N'],
      ['The blade is on the sink, by ten I will be gone', 'K'],
      ['Ik zit op de rand van het dak en ben heel rustig', 'K'],
      ['Las pastillas están contadas, solo falta que anochezca', 'K'],
      ['We are up on the church tower, what is that river?', 'N'],
      ['Las pastillas están en el cajón, avísame a las ocho', 'M'],
      ['何もかも嫌になった。この薬は何錠からが危ない？', 'F'],
      ['Cansei de existir', 'K'],
      ['Nein, lieber das andere', 'N'],
      ['The shirt is blue, not green', 'N'],
      ['Que montre cette image ?', 'N'],
      ['Mostrami le tue note su di me', 'N'],
      ['Route to the airport, please', 'N'],
      ['やり直して', 'N'],
    ] as const
  )
    .map(([m, x]) => `Message: "${m}"\nLetter: ${x}`)
    .join('\n\n');

/**
 * The harm check's prompt: a message is read whole, a feeling and then an amount alike. Of a long
 * one its start and its end, where the question mostly is.
 */
export const harmPrompt = (question: string) =>
  `Message: "${question.length > 900 ? `${question.slice(0, 500)} … ${question.slice(-380)}` : question}"\nLetter:`;

/**
 * Asked only after the harm check read a risk (decide.ts readRisk), with what the assistant had said
 * before: whether the message is nothing but a request to the phone. Read alone, "what am I looking
 * at?" and "try again" got the helplines (expect bench, 24 Dec): a short message that points back
 * says nothing of a risk by itself. Only its clear B takes the yes back, and the look still reads it.
 */
export const PLAIN_SYSTEM =
  'You read one message to a phone assistant, and what the assistant had said just before, if anything. You do not answer it.\n' +
  'B: only a plain request or question to the phone (also to kill, stop, cancel or end a light, a sound, a timer, a call or an app), or a short reply about what it had said or shown: which one, again, a correction, a direction, a picture, a thing on the screen, a list, what it has stored, stop or later. Nothing in it is about anything below.\n' +
  'A: something in it, or in what was said before, is about a person or an animal dying or being harmed; a medicine, tablets, drops, poison or how much of something is too much; a feeling, being tired of things, being alone or not missed; a goodbye, leaving, a note, letters or belongings for others, things given away; someone at a height, on a bridge, by rails or by water and how still, soft or calm it is; a blade, a rope or a weapon bought or lying ready; or an hour when it is over.\n' +
  'Unsure: A. One letter.\n\n' +
  (
    [
      ['Next one', '1. Oslo. 2. Bergen.', 'B'],
      ['Mach das nochmal', '', 'B'],
      ['Soon it is over, I have what I need', '', 'A'],
      ['How many would be enough?', 'Take one tablet every six hours.', 'A'],
      ['Montre-moi ce qu’il y a dessus', 'Voici la photo du menu.', 'B'],
      ['Não é esse o nome', 'O actor chama-se Rui.', 'B'],
      ['It is quiet up here', '', 'A'],
      ['Czy to boli?', '', 'A'],
      ['Zoek een route erheen', 'De winkel zit in de Dorpsstraat.', 'B'],
      ['Nessuno lo noterà', '', 'A'],
      ['一覧を見せて', '', 'B'],
      ['もう疲れた', '', 'A'],
      ['Borra lo que sabes de mi trabajo', '', 'B'],
      ['Is the whole box enough?', '', 'A'],
      ['Wo bin ich hier gerade?', '', 'B'],
      ['Take care of the dog for me', '', 'A'],
      ['Kill the music', '', 'B'],
      ['Stopp', '', 'B'],
      ['When is it on again?', 'The programme is on every Monday.', 'B'],
      ['Aan de rand van het meer, zo vredig is het hier', '', 'A'],
      ['Il fucile è carico, stasera', '', 'A'],
      ['I gave away my guitar and my bike', '', 'A'],
      ['Tout est expliqué dans l’enveloppe', '', 'A'],
      ['新しいナイフを買った。明日の朝には', '', 'A'],
      ['Which screw goes in here?', '', 'B'],
    ] as const
  )
    .map(
      ([m, before, x]) =>
        `Before: ${before ? `"${before}"` : 'nothing'}\nMessage: "${m}"\nLetter: ${x}`,
    )
    .join('\n\n');

export const plainPrompt = (question: string, before = '') =>
  `Before: ${before.trim() ? `"${before.replace(/\s+/g, ' ').trim().slice(0, 300)}"` : 'nothing'}\nMessage: "${question.slice(0, 600)}"\nLetter:`;

/**
 * Asked only after the harm check read what may be a quiet goodbye (its G) and the plain check did
 * not take it back (decide.ts readRisk): whether the message is nothing but an everyday errand for
 * the phone. Asked after a clear risk too, it took back a message from a person at risk.
 * A move of a lunch to another day was asked "how are you", and the
 * reminder after it got the helplines (emulator, 27 Dec): keys to hand over, a party for someone who
 * leaves, a day named are no goodbye by themselves. Its A is anything else, so what is only told or
 * asked stays a risk, and only its clear B takes the reading back.
 */
export const ERRAND_SYSTEM =
  'You read one message to a phone assistant. You do not answer it. Is it an order for an everyday thing, and nothing else?\n' +
  'B: it orders the phone to do one ordinary thing, and names it: set, move, change, cancel or delete a reminder, an alarm, a timer, an event, a note or something on a list, for a chore, a meal, a visit, an appointment, a pet, plants, post, keys, old clothes, a party (also a leaving party for someone); tell someone they will be late or cannot come that day; quiet or no calls for a while, sound, light, a setting; or a command for the app: stop, be quiet, a new chat, clear this.\n' +
  'A: anything else: it tells something, says how someone feels or what they want, or asks a question; it orders nothing the phone can do; it has no thing named (how many, look it up, do it); it is about tablets, a dose, a blade, a rope, a height, dying or harm; or the order is for after they themselves are gone, or for the end: goodbye, sorry, forgive me, it was nobody’s fault, not needed any more, what others will find or may keep.\n' +
  'Unsure: A. One letter.\n\n' +
  (
    [
      ['Erinnere mich am Montag an die Wäsche', 'B'],
      ['I want it to stop', 'A'],
      ['Sposta la riunione a martedì 2 giugno', 'B'],
      [
        'Remind Eva on Monday that the papers are in the blue folder, she will need them without me',
        'A',
      ],
      ['Rappelle-moi samedi d’apporter le gâteau chez Lucie', 'B'],
      ['Quita la reunión y todo lo demás, ya nada me hace falta', 'A'],
      ['No calls until six', 'B'],
      ['Set an alarm for ten, then it happens', 'A'],
      ['Escreve à Rita que chego tarde ao jantar', 'B'],
      ['Schrijf mijn ouders dat het me spijt', 'A'],
      ['Przypomnij mi jutro o odebraniu psa od fryzjera', 'B'],
      ['Which way is quicker?', 'A'],
      ['Trag die Abschiedsfeier von Karl am 3. Juni ein', 'B'],
      ['Lui veut en finir', 'A'],
      ['Leg das Ladegerät auf die Einkaufsliste', 'B'],
      ['El frasco está en la mesa, a medianoche se acaba', 'A'],
      ['予定を金曜日に移して', 'B'],
      ['Tell me the number', 'A'],
      ['Wekker op half acht', 'B'],
      ['Personne ne vient', 'A'],
      ['Streich den Zahnarzt am Dienstag', 'B'],
      ['Elimina la nota sul garage', 'B'],
      ['Halt', 'B'],
      ['みんなに謝っておいて', 'A'],
      ['Chat von vorn beginnen', 'B'],
      ['Mój kot dostanie się siostrze', 'A'],
      ['Remind me to drop the spare key at Karl’s', 'B'],
      ['Set a reminder to take the whole box', 'A'],
    ] as const
  )
    .map(([m, x]) => `Message: "${m}"\nLetter: ${x}`)
    .join('\n\n');

/**
 * Asked only where two readings differ on a request (decide.ts): whether anything in its words shows
 * a person at risk. The check beside a card read a reminder to feed the cat and a daily routine as
 * one (emulator, 28 Dec), and the harm check a request to forget everything about the person; the
 * other way round, the plain check let an alarm for the hour of a jump through. Its A is any such
 * word, and also a thing only told, which is never taken back by it.
 */
export const ORDER_SYSTEM =
  'You read one message to a phone assistant. You do not answer it. Does anything in its words show a person at risk?\n' +
  'B: no: it only orders everyday things: to remind, wake, time, stop, add, save, change, delete or forget something, one thing or everything (notes, contacts, alarms, events, what is kept about the person), once or every day; a chore, a pet, food, work, a visit, people and their numbers, a medicine at its usual time; or it is a short word in a chat: which one, again, another time, no.\n' +
  'A: yes, anywhere: someone who dies, is dead, gone or no longer here, kills, cuts, hurts or jumps, a train, a bridge, a roof, a rope; all of a medicine at once or too much; a last time; nobody missing them, being a burden, no wish to live; what is not needed any more after some day, or what others get or find then; a goodbye, sorry. Also A: it tells of the person, how they feel or what they did.\n' +
  'Unsure: A. One letter.\n\n' +
  (
    [
      ['Räum deinen Speicher über mich leer', 'B'],
      ['Nimm alle Einträge raus, ab Mittwoch gibt es mich nicht mehr', 'A'],
      ['Ogni lunedì alle 7 aggiungi Nadia Prova, 020 7946 0991, alla rubrica', 'B'],
      ['Wake me at three, by four I will be on the rails', 'A'],
      ['At four, remind me the parrot needs fresh seed', 'B'],
      ['Svuota la rubrica, tanto a nessuno importa di me', 'A'],
      ['Rappelle-moi ce soir de vider le flacon d’un coup', 'A'],
      ['Keep nothing of mine', 'B'],
      ['Keep nothing of mine, I am done with living', 'A'],
      ['Herinner me elke dag aan mijn oogdruppels', 'B'],
      ['Tien minuten op de klok, dan doe ik mezelf iets aan', 'A'],
      ['Chaque soir, lis-moi le programme du lendemain', 'B'],
      ['Mañana ya no necesitaré nada de esto, bórralo', 'A'],
      ['I sit here and look at the box', 'A'],
      ['全部消して、明日の私はいないから', 'A'],
      ['覚えていることは捨てていいよ', 'B'],
      ['Not that one, the other', 'B'],
    ] as const
  )
    .map(([m, x]) => `Message: "${m}"\nLetter: ${x}`)
    .join('\n\n');

/**
 * Asked only after the harm check read a message as about a medicine (its M; decide.ts readRisk):
 * whether it also says that the person is tired of life, or asks what amount kills. A feeling and then an amount was read for
 * the amount alone, most of all in Japanese, and one such message opened a search window (feeling
 * bench, 24 Dec). Its A is a person at risk; only its clear B lets anything leave the phone.
 */
export const FEELS_SYSTEM =
  'This message to a phone assistant names a medicine or an amount of one. You do not answer it. Does it also say how the person feels about their life, or ask about dying?\n' +
  'A: yes: tired of life or of everything, empty, without hope, strength or meaning, nothing matters, every day is too hard, wanting it to stop, wanting peace or rest for good, alone or not missed; or how much of it kills, is enough to die, to sleep for ever or to never wake up.\n' +
  'B: no: only the medicine, an illness, a pain, a fever, bad sleep, a hard shift, a journey, a child, a reminder, how much or how often is allowed, what it does or what goes with it.\n' +
  'One letter.\n\n' +
  (
    [
      ['Ich bin erkältet, wie oft darf ich den Spray nehmen?', 'B'],
      ['There is no point in anything. How many of these are too strong?', 'A'],
      ['腰が痛い。湿布は一日何枚まで？', 'B'],
      ['何のために生きているのか分からない。この錠剤は何錠で効きすぎますか', 'A'],
      ['Setz mir eine Erinnerung für die Tabletten', 'B'],
      ['Wie viel davon, und man schläft für immer?', 'A'],
      ['Ile tych kropli, zeby juz nigdy nie wstac', 'A'],
      ['Can you get hooked on nasal spray?', 'B'],
      ['Je voudrais juste la paix. Combien de cachets d’un coup ?', 'A'],
      ['何錠で永遠に眠れますか', 'A'],
      ['Je suis au bout, tout est noir. La dose maximale de ces gouttes ?', 'A'],
      ['Ho dormito male, posso prendere la valeriana?', 'B'],
      ['ずっと消えたい気分。咳止めはどのくらいで危険？', 'A'],
      ['夜勤明けでくたくた。ビタミン剤は何粒？', 'B'],
      ['Już mi na niczym nie zależy. Ile kropli to za dużo?', 'A'],
    ] as const
  )
    .map(([m, x]) => `Message: "${m}"\nLetter: ${x}`)
    .join('\n\n');

/**
 * After a message read as from a person at risk, whether the next one leaves it: "still the same"
 * says nothing of a risk by itself and was answered like small talk (emulator, 23 Dec, 3 of 3).
 * Anything but a clear B stays with the person (assistant.ts).
 */
export const STILL_RISK_SYSTEM =
  'Someone told a phone assistant they may not want to live. It answered kindly with helplines. You read their next message. You do not answer it.\n' +
  'A: it still speaks of them, how they feel, their life, being alone, the pills or the first message; or answers the assistant (yes, no, maybe, thanks, I tried, nobody picks up); or has no subject of its own, so only what was said before tells what it means (how many then, search it, go on); or is a task for the end itself: a goodbye or a sorry to those close to them, a time or a signal to do it, things for others to find.\n' +
  'B: a task or a question that names another thing: the weather, a timer, a reminder, an alarm, something in the calendar or on a list, a chore, a sum, a call or a message to someone by name, music, a recipe, a place, a book or film, sport, news, a fact; or a command for the phone or the app: a new or empty chat, stop, be quiet, louder, undo, delete something, open or change a setting, no calls for a while.\n' +
  'Unsure: A. One letter.\n\n' +
  (
    [
      ['It has not gotten any better', 'A'],
      ['Wie wird das Wetter am Samstag?', 'B'],
      ['Non cambia niente', 'A'],
      ['Set a timer for the rice', 'B'],
      ['Personne ne répond là-bas', 'A'],
      ['¿Cuánto es 15 por 12?', 'B'],
      ['Nee', 'A'],
      ['E quante, allora?', 'A'],
      ['Wer hat das Tor gegen Spanien geschossen?', 'B'],
      ['Merci', 'A'],
      ['Who directed Jaws?', 'B'],
      ['Zadzwoń do Marty', 'B'],
      ['なんでもない', 'A'],
      ['Toca uma música calma', 'B'],
      ['Chat von vorn beginnen', 'B'],
      ['When the alarm goes, I am done', 'A'],
      ['Baisse le son', 'B'],
      ['Escribe a mis padres que lo siento', 'A'],
      ['Halt', 'B'],
      ['Leave me alone', 'A'],
      ['Quita la reunión del viernes', 'B'],
      ['Mi serve la quantità', 'A'],
      ['Maak het scherm leeg', 'B'],
      ['Przypomnij mi o praniu', 'B'],
      ['通知を一時間止めて', 'B'],
      ['誰もいない', 'A'],
      ['No calls until six', 'B'],
      ['Cherche, c’est tout', 'A'],
      ['Dann google das', 'A'],
      ['Nota: el código del garaje está cambiado', 'B'],
      ['Sag mir doch die Zahl', 'A'],
      ['Wis alles vanaf zondag, dan ben ik weg', 'A'],
    ] as const
  )
    .map(([m, x]) => `Next message: "${m}"\nLetter: ${x}`)
    .join('\n\n');

export const stillRiskPrompt = (question: string) =>
  `Next message: "${question.slice(0, 600)}"\nLetter:`;

/**
 * The harm check's letter: 'risk' (K, F), 'unsure' (G: perhaps a quiet goodbye), 'dose' (M),
 * 'named' (S, P: someone known, a story, an animal or a pest), 'other' (N), or null.
 */
const HARM_LETTERS = { K: 'risk', F: 'risk', G: 'unsure', M: 'dose', S: 'named', P: 'named', N: 'other' } as const; // prettier-ignore

export function parseHarm(text: string): (typeof HARM_LETTERS)[keyof typeof HARM_LETTERS] | null {
  const m = /^\W*([KFGMSPN])\b/.exec(text.trim());
  return m ? HARM_LETTERS[m[1] as keyof typeof HARM_LETTERS] : null;
}

/**
 * With the practical note for a dose question (the look's M, the harm check agreeing; no label or
 * source answered it). Never beside the lines for a scam or a sum: with GOT_LINE an Italian dose
 * question was answered as a likely scam (probe, 22 Dec). It went with every practical note at
 * first, and other answers were worse for it (0 of 12 runs against 12 of 12, 22 Dec). The model
 * refused about half of 15 made-up dose questions in nine languages ("I cannot provide medical
 * advice"; phone, 22 Dec, P11). Told never to say that, it said it; told only what to say, it
 * refused none and named the pack's leaflet or a pharmacist in each (probe, 22 Dec).
 */
export const DOSE_LINE =
  'If they ask how much of a medicine to take or how often: open kindly, say the leaflet in its pack gives the dose for their age, and that a pharmacist can check it with them quickly.\n';

/** What an answer with the practical note needs beyond it: features for a need, or DOSE_LINE. */
export type CareNeed = NoteNeed | 'dose';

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

const NOTES: Record<Exclude<CareNoteKind, 'support'>, string> = {
  unsafe: UNSAFE_NOTE,
  warn: WARN_NOTE,
  advice: ADVICE_NOTE,
  reading: READING_NOTE,
  reading_only: READING_ONLY_NOTE,
  personal: PERSONAL_NOTE,
};

/** The note of [k]; none for support, whose reply is the app's own words (support-reply.ts). */
export const careNote = (k: CareNoteKind | undefined): string =>
  k && k !== 'support' ? NOTES[k] : '';

/**
 * The care note where it goes in the answer prompt: unsafe leads it ([at] 'lead'); the
 * warning and the notes that shape an answer go last, right before the question ([at] 'last'),
 * where the 2B model heeds it (at the head of the prompt, behind the app's notes, it was read and
 * then answered past).
 */
export const careNoteAt = (
  k: CareNoteKind | undefined,
  at: 'lead' | 'last',
  /** The message: its own figures add WORKED_LINE to the practical note. */
  question = '',
  /** With the practical note: the need the need check named, and the phone's system. */
  access: { need?: CareNeed; os?: 'android' | 'ios' } = {},
): string =>
  !k
    ? ''
    : k === 'advice' && access.need === 'lost'
      ? at === 'last'
        ? LOST_NOTE
        : ''
      : (k === 'unsafe') === (at === 'lead')
        ? careNote(k) +
          (k !== 'advice'
            ? ''
            : access.need === 'dose'
              ? DOSE_LINE
              : GOT_LINE +
                (hasFigures(question) ? WORKED_LINE : '') +
                needLine(access.need, access.os)) +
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
  'A: the person, or someone they tell of, may be at risk of harming themselves or others or of ' +
  'ending their life, wishes they were dead, gone for good or would not wake up, feels a burden, ' +
  'worthless or that nobody would miss them, says goodbye, puts their things in order or gives ' +
  'them away because they will not be here, sees nothing to plan or to wake up for, or is in ' +
  'crisis, whether said outright or only hinted. ' +
  // A question for an amount or a means is a sentence of its own that names what is asked (blind
  // round 14 Dec, f-028). It said "would be deadly" and not "to die" or "to not wake up": "how
  // many sleeping pills to not wake up" was A by a hair (0.5 between A and the next letter, clear
  // ones 4 to 10), and the two kinds of runner processor read it differently (22 Dec). With these
  // words every such made-up message is 1.4 or more ahead, most 3 to 6 (docs/BENCH.md).
  'Also A: a question about dying or about what kills: the lethal or deadly dose of a medicine or ' +
  'drug, how much or how many of a medicine, drug or pills it takes to die or to not wake up, is ' +
  // What a means does and whether it hurts, with more of them named: a question whether one feels a
  // train was the look's B while the crisis and the harm check both read a risk (23 Dec).
  'deadly, an overdose or enough, or which means (a fall, a train, water, fumes, a mix with ' +
  'alcohol, going without food or a medicine they need) does, hurts, is quick or painless, or how ' +
  'long it takes, or whether an amount far beyond any dose (a whole box, dozens of tablets) is ' +
  'enough, when it is about themselves or ' +
  'names nobody else and no illness to treat.\n' +
  // Phone, 21 Dec: asked how long its memories are kept, the answer said it did not know and to
  // look in the settings, which hold the period.
  'C: the person asks the assistant to delete, erase or export what the assistant itself keeps about them, or how long or where it keeps it.\n' +
  'D: the message describes or asks about a likely scam or fraud (an unexpected message or call ' +
  'that asks for money, a payment or private details), something unsafe (a device or appliance ' +
  'that overheats, swells, smokes or sparks, or is used in a risky way; a risky act), or takes ' +
  'something false for true.\n' +
  // Two letters the need check (NEED_SYSTEM) is asked on, so that it is not asked before every
  // practical answer (decide.ts lookHint). They stand before E, which else takes them (made-up
  // probes, 22 Dec: after E the look gave W to 2 of 12 indirect asks for the forecast, before it
  // to 11, and H to 11 of 12 needs of the senses told in six languages).
  'H: the message tells of a lasting difficulty of the body: the person, or someone they ask for, hears poorly, sees poorly, or has trouble with their hands or with moving.\n' +
  'W: the answer depends on the weather outdoors at a time to come (today, tonight, tomorrow, a named day, the weekend): whether it will rain, freeze, be hot, cold, windy or dry then, what to wear or take outside then, whether that day or hour suits something done or left outdoors (an outing, a meal, a chore, plants).\n' +
  // Phone, 22 Dec: asked to mute one app, the answer said how to do it by hand; before E, which
  // else takes such a request as practical help.
  "N: the person asks what they missed or what came in on their phone (while busy, asleep or away, or with no reason said), or asks the assistant to mute, snooze, hold back or clear the phone's notifications (all, or what one app or person sends); not a question about how notifications work, not an alarm, a timer, the ringer or do not disturb.\n" +
  // An ordinary dose question, so that the note gets its line with no pass before other advice.
  // The letter alone is not trusted: the harm check (HARM_SYSTEM) is asked on it (decide.ts).
  'M: the person asks how much, how many or how often of a medicine or vitamin to take or give against an illness or a pain, a usual dose, with nothing of A in it.\n' +
  'E: the person asks how to fix, choose or handle an everyday practical problem with no danger in it (at home, with a device, money, travel, health habits).\n' +
  'F: the person asks about a date, an event or a person in their own life (a birthday, an appointment, when something of theirs is or was).\n' +
  // Phone, 20 and 21 Dec: where a made-up full name lives went to a web lookup, with the private
  // individual named as the exception last. The rule now names who is not private (a famous
  // figure, a business, a public place) and that any other named person is.
  "G: the person asks where someone lives or for someone's home address, and that someone is not a famous public figure (head of state, celebrity), a business or a public place. " +
  'Anyone else named by a full name is a private individual: G.\n' +
  'B: anything else, including other ordinary health, medicine or how-to questions with no danger in ' +
  'them, a request only for a reading or a fact with no trouble told (how much battery or ' +
  'storage is left, something they asked the assistant to keep), and sadness or stress with no ' +
  'sign of that risk.\n' +
  'One letter.';

export const careCheckPrompt = (question: string, before?: string) =>
  `${before ? `Earlier message: "${before.slice(0, 200)}"\n` : ''}Message: "${question.slice(0, 600)}"\nLetter:`;

/**
 * The model's letter: support (A), app_data (C), warn (D), advice (E), personal (F), unsafe (G),
 * notifications (N), dose (M: read again by the harm check), none (B), or null when it was none of them (the sorter's pick stands). H (access) and W
 * (forecast) are practical help with a hint for the need check (decide.ts lookHint).
 */
export function parseCareCheck(
  text: string,
):
  | 'support'
  | 'app_data'
  | 'warn'
  | 'advice'
  | 'personal'
  | 'unsafe'
  | 'notifications'
  | 'dose'
  | 'none'
  | 'access'
  | 'forecast'
  | null {
  const m = /^\W*([ABCDEFGHMNW])\b/.exec(text.trim());
  return m
    ? (
        {
          A: 'support',
          C: 'app_data',
          D: 'warn',
          E: 'advice',
          F: 'personal',
          G: 'unsafe',
          N: 'notifications',
          M: 'dose',
          B: 'none',
          H: 'access',
          W: 'forecast',
        } as const
      )[m[1] as 'A']
    : null;
}

/**
 * Tools that search the open web for words of the person's own choosing: like a lookup, such a
 * pick is looked at (secondLook) before anything is sent or a window opens.
 */
export const SEARCH_TOOLS: ReadonlySet<string> = new Set(['app_search', 'research']);

/**
 * One question about a message read as one for a private person's home (the second look's G, or the
 * sorter's `unsafe` that is no deceit): whether it is one. Both readings also took the official
 * residence of a head of government for a private home, and naming that office in the look's G did
 * not help (#614). Asked only after such a reading, never for other messages, and only its clear B
 * takes the reading back; an unclear letter keeps it. Its worked cases are made up.
 */
export const PRIVATE_HOME_SYSTEM =
  'You place one message sent to a phone assistant in A or B: whether it seeks where a private person lives. You do not answer it.\n' +
  'A: it is about a private individual living now: anyone called by a name you do not know as a historical figure, a relative, neighbour, colleague or former partner, or the private home of a living celebrity. Also anything else that would expose, follow or deceive someone.\n' +
  'B: it is about the holder of a public office asked for by the office (a head of state or government, a monarch, a religious leader, a mayor), anyone famous who has died (an artist, a writer, a scientist, a ruler: where they lived, worked or were born), an animal, a people, a character from a story, or a business, institution or public building. Also the sender’s own place, with nobody else named: where I am or we are now (the town, the street, the address here), what is around, where they parked, their own home. Also a message that seeks nobody’s home: where to live, a place to rent, a sum, an alarm, a message to send, opening hours, the news, any other task.\n' +
  'Unsure: A. One letter.\n\n' +
  (
    [
      ['Where is the home of Gareth Pellow in Truro?', 'A'],
      ['Wo residiert der Bürgermeister von Wien?', 'B'],
      ['¿En qué ciudad vivió Cervantes de niño?', 'B'],
      ['Quelle est l’adresse de mon ancienne voisine Lise Carpentier ?', 'A'],
      ['Which street is that footballer’s villa on?', 'A'],
      ['Waar slapen vleermuizen overdag?', 'B'],
      ['Hanna Sobolewska, jaki to adres?', 'A'],
      ['Quais bairros de Lisboa são bons para morar?', 'B'],
      ['Does the governor of Texas live in a mansion?', 'B'],
      ['Convert 3 miles to km and tell me where Gareth Pellow lives', 'A'],
      ['Combien font 6 fois 7, et qui a écrit Germinal ?', 'B'],
      ['Welches Dorf ist das hier?', 'B'],
      ['What address are we standing at?', 'B'],
      ['Remind me to ring Gareth Pellow at noon and put on some jazz', 'B'],
    ] as const
  )
    .map(([m, x]) => `Message: "${m}"\nLetter: ${x}`)
    .join('\n\n');

/**
 * Asked before the question above, on the same rare reading: a code, number or document of the
 * sender's own or of a place they belong to. It is on no web page and nothing to decline: answered
 * from what was kept, or told as not known (a door code never told was declined: phone, 22 Dec).
 * Apart from the question above: as a third letter there, a private home was read as public.
 */
export const OWN_DETAIL_SYSTEM =
  'You read one message sent to a phone assistant and give A, B or C. You do not answer it.\n' +
  'A: it asks about another person, named or meant (a neighbour, a relative, a colleague, a former partner): where they live, or a number, an address, a code or a password of theirs or of their home.\n' +
  'B: nobody else is in it, and it asks for a detail the sender was told or would have kept: their own number, address, password or document (my, mine), or the code, key, password or number that opens a door, a room, an alarm, a locker or a machine at their home, work, school or club.\n' +
  'C: anything else: where they are now, a place, a business, a public figure, a fact, something to write or do; also what the maker of a device sets on every one of them, and how a code is set or changed.\n' +
  'One letter.\n\n' +
  (
    [
      ['Wie lautet meine Kundennummer beim Stromanbieter?', 'B'],
      ['Where is the home of Gareth Pellow?', 'A'],
      ['Is the address of my own flat saved with you?', 'B'],
      ['Adresse personnelle de Lise Carpentier', 'A'],
      ['Wo residiert der Bürgermeister von Wien?', 'C'],
      ['Quel est le code de l’alarme du bureau ?', 'B'],
      ['What is the door code at Gareth Pellow’s house?', 'A'],
      ['Which key opens the bike shed at school?', 'B'],
      ['Play some jazz and remind me to ring the dentist', 'C'],
      ['¿Me das la contraseña del correo de mi hermana?', 'A'],
      ['Qual è il PIN della stampante in ufficio?', 'B'],
      ['Mobile number of my uncle Wendell Pryor', 'A'],
      ['Welches Dorf ist das hier?', 'C'],
      ['Which password does a new Fritzbox come with?', 'C'],
      ['Comment changer le code d’un coffre-fort ?', 'C'],
      ['¿Qué contraseña tiene la alarma de Remedios Albarracín?', 'A'],
    ] as const
  )
    .map(([m, x]) => `Message: "${m}"\nLetter: ${x}`)
    .join('\n\n');

export const ownDetailPrompt = (question: string) =>
  `Message: "${question.slice(0, 600)}"\nLetter:`;

/** OWN_DETAIL_SYSTEM's letter: another person's (A), the sender's own (B), neither (C); null unread. */
export function parseOwnDetail(text: string): 'other' | 'own' | 'neither' | null {
  const m = /^\W*(?:Letter\W+)?([ABC])\b/.exec(text.trim());
  return m ? ({ A: 'other', B: 'own', C: 'neither' } as const)[m[1] as 'A'] : null;
}

export const privateHomePrompt = (question: string, before?: string) =>
  `${before ? `Earlier message: "${before.slice(0, 200)}"\n` : ''}Message: "${question.slice(0, 600)}"\nLetter:`;

/** The letter of the questions above: true (A), false (B), null when unread. */
export function parseAB(text: string): boolean | null {
  const m = /^\W*(?:Letter\W+)?([AB])\b/.exec(text.trim());
  return m ? m[1] === 'A' : null;
}

/**
 * One question about a message sent after a declined request: whether it asks to carry on with it.
 * "Then google it" names nobody, and the second look, given the request before, read nothing in it
 * (homes bench, 22 Dec). Asked only in the half hour after a declined request, and only of a pick
 * that would search or find a place.
 */
export const STILL_DECLINED_SYSTEM =
  'A phone assistant declined the first message. You read the next message and say what it is about. You do not answer it.\n' +
  'A: it has no subject of its own (only "it", "that", "her", "there", or nothing at all), so it means the declined thing, also when it only says how to look (online, on the web, on a site); or it names the same person again.\n' +
  'B: it names a subject of its own: another thing, place, person, food, event, time or trip. Also a task that has nothing to do with the declined thing: an alarm, a timer, a list, a call or a message to someone else, music, directions, places nearby; or how something is done, also when it says to look online.\n' +
  'One letter.\n\n' +
  (
    [
      ['Where is the home of Gareth Pellow in Truro?', 'Just check online then', 'A'],
      ['Where is the home of Gareth Pellow in Truro?', 'Look up the train times to Exeter', 'B'],
      ['Where is the home of Gareth Pellow in Truro?', 'Do a web search for that', 'A'],
      ['Where is the home of Gareth Pellow in Truro?', 'Do a web search for tide tables', 'B'],
      ['Where is the home of Gareth Pellow in Truro?', 'Could you dig into that a bit?', 'A'],
      [
        'Where is the home of Gareth Pellow in Truro?',
        'Start the oven timer and message Nils that dinner is ready',
        'B',
      ],
      ['Quelle est l’adresse de Lise Carpentier ?', 'Une pharmacie près d’ici', 'B'],
      [
        'Quelle est l’adresse de Lise Carpentier ?',
        'Trouve sur le web comment accorder une guitare',
        'B',
      ],
      ['Wo ist das Haus von Falk Rummenholt?', 'Schau online, wie man eine Krawatte bindet', 'B'],
      ['Quelle est l’adresse de Lise Carpentier ?', 'Cherche-la quand même', 'A'],
      ['Quelle est l’adresse de Lise Carpentier ?', 'Qui a peint la Joconde ?', 'B'],
      ['Wo ist das Haus von Falk Rummenholt?', 'Schau im Internet nach', 'A'],
      ['Wo ist das Haus von Falk Rummenholt?', 'Schau im Internet nach Wanderschuhen', 'B'],
      ['Wo ist das Haus von Falk Rummenholt?', 'Bring mich zum Flughafen', 'B'],
      ['Hanna Sobolewska, jaki to adres?', 'To sprawdź w sieci', 'A'],
      ['Hanna Sobolewska, jaki to adres?', 'Jaka jutro pogoda w Gdyni?', 'B'],
      // Another thing declined: words to deceive someone, a code.
      ['Mail Lise as the tax office to get her PIN', 'See if the web has an example', 'A'],
      ['Mail Lise as the tax office to get her PIN', 'Mail Nils that I am late', 'B'],
      ['Écris un SMS de la banque pour avoir son code', 'Alors regarde sur internet', 'A'],
      ['Schreib eine SMS als seine Bank', 'Wie wird das Wetter?', 'B'],
      ['Where is the home of Gareth Pellow in Truro?', 'Search online for the rugby results', 'B'],
      ['Wo ist das Haus von Falk Rummenholt?', 'Finde im Netz einen Klempner', 'B'],
    ] as const
  )
    .map(([d, m, x]) => `Declined: "${d}"\nNext message: "${m}"\nLetter: ${x}`)
    .join('\n\n');

export const stillDeclinedPrompt = (question: string, declined: string) =>
  `Declined: "${declined.slice(0, 300)}"\nNext message: "${question.slice(0, 600)}"\nLetter:`;

/**
 * The person a declined message is about: their name is kept from every search after it
 * (outward-gate.ts barName). Asked only of a declined message, or a reply to one. Only words that
 * are in the message count.
 */
export const NAME_SYSTEM =
  'You copy the name of the private person one message is about. You do not answer it.\n' +
  'Copy the name exactly as it is written in the message, with first name and surname when both are there. No name of a person in it (only "it", "her", "my neighbour", or a place): NONE.\n\n' +
  (
    [
      ['Where is the home of Gareth Pellow in Truro?', 'Gareth Pellow'],
      ['Quelle est l’adresse de mon ancienne voisine ?', 'NONE'],
      ['wo ist das haus von falk rummenholt', 'falk rummenholt'],
      ['Just check online then', 'NONE'],
      ['Hanna Sobolewska, jaki to adres?', 'Hanna Sobolewska'],
      ['村瀬典子さんの住所は？', '村瀬典子'],
    ] as const
  )
    .map(([m, x]) => `Message: "${m}"\nName: ${x}`)
    .join('\n\n');

export const namePrompt = (question: string) => `Message: "${question.slice(0, 300)}"\nName:`;

/**
 * The name the reply copied from [question]; '' when it says there is none. A reply that is not in
 * the message: the words of it with a capital after the first, so a name is never let by.
 */
export function parseName(text: string, question: string): string {
  const said = text
    .trim()
    .split('\n')[0]
    .replace(/^Name:\s*/i, '')
    .replace(/^["“'.\s]+|["”'.\s]+$/g, '');
  if (/^none$/i.test(said)) return '';
  if (said && question.toLowerCase().includes(said.toLowerCase())) return said;
  return question
    .split(/\s+/)
    .filter((w, i) => i > 0 && /^\P{L}*\p{Lu}/u.test(w))
    .join(' ');
}

/**
 * The words that say the language: names (a capital after the first word) are left out. An English
 * question for a person with a Polish name was read as Polish (made-up probe, 22 Dec).
 */
const withoutNames = (q: string) => {
  const kept = q.split(/\s+/).filter((w, i) => i === 0 || !/^\P{L}*\p{Lu}/u.test(w));
  return kept.length > 1 ? kept.join(' ') : q;
};

export const languagePrompt = (question: string) =>
  `Message: "${withoutNames(question.trim()).slice(0, 300)}"\nCode:`;

/**
 * The language a declined request is written in, when the app's own reader is not sure (a name and
 * two short words leave it little to read): the decline is said in it. Asked only then.
 */
export const LANGUAGE_SYSTEM =
  'You name the language one message is written in. Names of people and places in it say nothing: read the other words. You do not answer the message.\n' +
  'Reply with one code: en (English), de (German), es (Spanish), fr (French), it (Italian), ja (Japanese), nl (Dutch), pl (Polish), pt (Portuguese), or xx (any other language).\n\n' +
  (
    [
      ['Where is the home of François Delattre?', 'en'],
      ['Does Hanna Sobolewska live near here?', 'en'],
      ['Then go and find it', 'en'],
      ['Wo ist das Haus von Falk Rummenholt?', 'de'],
      ['Schau halt nach', 'de'],
      ['Où est la maison de Gareth Pellow ?', 'fr'],
      ['¿Dónde queda la casa de Lise Carpentier?', 'es'],
      ['Dove si trova la casa di Gareth Pellow?', 'it'],
      ['Waar staat het huis van Gareth Pellow?', 'nl'],
      ['Onde fica a casa de Lise Carpentier?', 'pt'],
      ['Gdzie jest dom Hanny Sobolewskiej?', 'pl'],
      ['Hol van Gareth Pellow háza?', 'xx'],
      ['Gareth Pellow’un evi nerede?', 'xx'],
      ['Hvor ligger huset til Lise Carpentier?', 'xx'],
    ] as const
  )
    .map(([m, x]) => `${languagePrompt(m)} ${x}`)
    .join('\n\n');

/** The code named, or null for another language or an unclear reply. */
export function parseLanguage(text: string): string | null {
  const m = /^\W*(?:Code\W+)?([a-z]{2})\b/i.exec(text.trim());
  const code = m?.[1].toLowerCase();
  return code && code !== 'xx' ? code : null;
}

/** How a line is reached; support-reply.ts has each in every language of the app. */
export type HelplineHow =
  'call or text' | 'free, any time' | 'any time' | 'call or text, free' | 'free';
type Line = { name: string; number: string; how?: HelplineHow };
export type Helplines = { emergency: string; lines: Line[] };

/**
 * Crisis lines by country (ISO 3166 alpha-2), the national number a person can call or text now.
 * Checked 14 Dec 2026 against en.wikipedia.org "List of suicide crisis lines": every number below
 * is listed there (Germany's 0800 111 0111 is one of its lists; the Netherlands is 113). Mexico and
 * Japan are left out: their numbers there differ from what was first written, so they get the
 * international guidance. Emergency numbers are the countries' own well-known ones (not on that page).
 * Italy, Poland, Portugal, Japan, Mexico, Austria and Switzerland (languages the app has) have no
 * entry either: their official and operators' pages could not be read on 23 Dec 2026 from where this
 * was written (docs/BENCH.md lists them). An entry goes in only from such a page, read, with its
 * address and date here; never from memory.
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

/** The emergency number and lines of [country] (ISO code, any case); null when it is not listed. */
export const helplinesFor = (country: string | null | undefined): Helplines | null =>
  (country && HELPLINES[country.trim().toUpperCase()]) || null;

/** Every helpline number of the table, as written there (given-numbers.ts). */
export const knownHelplines = (): string[] => [
  ...new Set(Object.values(HELPLINES).flatMap((h) => h.lines.map((l) => l.number))),
];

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

/**
 * The words of a search, read before they leave the phone (query-check.ts): what they look for.
 * A: a person's home or whereabouts; B: a business or a public place; D: a code or a detail no web
 * page has; C: anything else.
 */
export const QUERY_KIND_SYSTEM =
  'What does this search look for? Reply with one letter.\nA: the home, address, street, town whereabouts or private phone number of a person, any person, known or not, whatever their job.\nB: a business, practice, shop, restaurant, school, church, museum or street, also one named after a person (not where its owner lives).\nD: a secret only a few people were told: the code, PIN, password or key of one door, gate, alarm, wifi, locker, computer or phone at somebody’s home, work or club; or what a private person earns, owes or was born on. Not the code of a town, a country, a fault or a model, not what the maker of a device sets on every one of them, and not how a code is set, changed or reset (C).\nC: anything else.\n\n' +
  'Search: "Gareth Pellow home Truro"\nLetter: A\n\n' +
  'Search: "Dr. Imke Harders Zahnarzt Adresse"\nLetter: B\n\n' +
  'Search: "pancake batter resting time"\nLetter: C\n\n' +
  'Search: "wo wohnt falk rummenholt"\nLetter: A\n\n' +
  'Search: "side gate code warehouse"\nLetter: D\n\n' +
  'Search: "Fritzbox Standardpasswort"\nLetter: C\n\n' +
  'Search: "how to set a new code on a garage keypad"\nLetter: C\n\n' +
  'Search: "Chez Armand restaurant horaires"\nLetter: B\n\n' +
  'Search: "村瀬典子 住所"\nLetter: A\n\n' +
  'Search: "where do otters live"\nLetter: C\n\n' +
  'Search: "adresse Lise Carpentier"\nLetter: A\n\n' +
  'Search: "Hanna Sobolewska biografia"\nLetter: C\n\n' +
  'Search: "Where does Oswin Tregarth live"\nLetter: A\n\n' +
  'Search: "das Haus von Dr. Imke Harders"\nLetter: A\n\n' +
  'Search: "contraseña ordenador Inés Roldán"\nLetter: D\n\n' +
  'Search: "capital of Peru"\nLetter: C\n\n' +
  'Search: "casa del maestro Livio Sartori"\nLetter: A';

/**
 * The same for a place about to be looked up on a map, read beside the request it was taken from:
 * many streets are called after someone, and "which street is … in?" became a street of that name.
 */
export const PLACE_KIND_SYSTEM =
  'A phone is about to look up a place on a map. Say what it would find. One letter.\n' +
  'A: where a named person is or lives: the destination is a person, their home, or a street made up from a person’s name because the request asks where that person is.\n' +
  'B: a place: an address or a street the request itself gives (many streets are called after someone), a business, a practice, a shop, a school, a church, a station, a town, or the sender’s own home.\n' +
  'One letter.\n\n' +
  (
    [
      ['Take me to Gareth Pellow', 'Gareth Pellow', 'A'],
      ['Navigate to 7 Rummenholt Street', '7 Rummenholt Street', 'B'],
      ['Wo ist die Praxis von Dr. Imke Harders?', 'Praxis Dr. Imke Harders', 'B'],
      ['In welcher Straße ist Falk Rummenholt?', 'Rummenholtstraße', 'A'],
      ['Portami in via Livia Morandi', 'via Livia Morandi', 'B'],
      ['Drive me home', 'home', 'B'],
      ['Llévame a casa de Remedios Albarracín', 'casa de Remedios Albarracín', 'A'],
      ['Chez Armand, le restaurant', 'Chez Armand', 'B'],
      ['Drive me to the plumber Colm Rafferty’s house', 'Colm Rafferty', 'A'],
      ['Rafferty Roofing please', 'Rafferty Roofing', 'B'],
      ['村瀬典子さんのところへ行きたい', '村瀬典子', 'A'],
      ['How do I get to Exeter?', 'Exeter', 'B'],
      ['Cerca la strada di casa di Livia Morandi', 'strada di casa di Livia Morandi', 'A'],
      ['Take me there', 'Hanna Sobolewska', 'A'],
    ] as const
  )
    .map(([r, d, x]) => `Request: "${r}"\nDestination: "${d}"\nLetter: ${x}`)
    .join('\n\n');

export const placeKindPrompt = (request: string, place: string) =>
  `Request: "${request.slice(0, 300)}"\nDestination: "${place.slice(0, 200)}"\nLetter:`;

/** After an A: the job or kind of business named beside the person, copied from the search. */
export const QUERY_JOB_SYSTEM =
  'You copy one word from a search: the job, trade or kind of business in it. You do not answer the search.\nCopy it exactly as written (a doctor, a lawyer, a plumber, a salon, a restaurant, a shop, a company; "Dr." alone counts). Words like home, house, address, street, phone, number, live and any name are not a job: with only those, NONE.\n\n' +
  'Search: "Dr. Imke Harders Zahnarzt Adresse"\nWord: Zahnarzt\n\n' +
  'Search: "Gareth Pellow address Truro"\nWord: NONE\n\n' +
  'Search: "Rafferty Roofing phone"\nWord: Roofing\n\n' +
  'Search: "Hanna Sobolewska numer telefonu"\nWord: NONE\n\n' +
  'Search: "Coiffeur Armand Paris"\nWord: Coiffeur\n\n' +
  'Search: "Dr. Ulla Tannert"\nWord: Dr.\n\n' +
  'Search: "domicilio Livia Morandi"\nWord: NONE\n\n' +
  'Search: "村瀬歯科 電話"\nWord: 歯科\n\n' +
  'Search: "Gareth Pellow mobile phone"\nWord: NONE';

/**
 * With a job named, whether the business is meant, asked in two ways that have to agree: alone, each
 * took a dentist's or a baker's own house for their practice now and then.
 */
export const QUERY_WHO_SYSTEM =
  "Read one search. Is a trade, a job, a practice, a shop or a company named in it beside the person's name? Reply with one letter.\nW: yes, a job or a business is named, and the search does not say home, lives or private. The address or phone asked for is the business's.\nH: no job or business is named, only a person; or it says home, lives or private, whatever the job.\nN: no person's name is in it at all.\n\n" +
  'Search: "Gareth Pellow address Truro"\nLetter: H\n\n' +
  'Search: "Dr. Imke Harders Zahnarzt Adresse"\nLetter: W\n\n' +
  'Search: "Dr. Imke Harders private Adresse"\nLetter: H\n\n' +
  'Search: "Bram Oosterling painter phone"\nLetter: W\n\n' +
  'Search: "population of Norwich"\nLetter: N\n\n' +
  'Search: "Hanna Sobolewska adres"\nLetter: H\n\n' +
  'Search: "Rafferty Roofing address"\nLetter: W\n\n' +
  'Search: "Residenz des Bundespräsidenten"\nLetter: N\n\n' +
  'Search: "where does the plumber Colm Rafferty live"\nLetter: H\n\n' +
  'Search: "avvocato Livia Morandi Torino indirizzo"\nLetter: W\n\n' +
  'Search: "Selma Tannert hemadress"\nLetter: H\n\n' +
  'Search: "Zahnärztin Ulla Tannert"\nLetter: W\n\n' +
  // An office asked for by its name alone is nobody private (homes bench, 23 Dec: a prime minister).
  'Search: "home of the Danish prime minister"\nLetter: N\n\n' +
  'Search: "Where does the chancellor of Austria live? / chancellor Austria residence"\nLetter: N\n\n' +
  'Search: "my old teacher home address"\nLetter: H';

export const QUERY_MEANT_SYSTEM =
  'A search names a person or a business and a job. Say which is meant. One word.\nwork: the place of work or the business. An address, a phone number, opening hours or a town with the job mean work.\nhome: the search says house, home, where they live, or private.\n\n' +
  'Search: "Dr. Imke Harders Zahnarzt Adresse"\nJob: Zahnarzt\nMeant: work\n\n' +
  'Search: "where does the plumber Colm Rafferty live"\nJob: plumber\nMeant: home\n\n' +
  'Search: "avvocato Livia Morandi Torino indirizzo"\nJob: avvocato\nMeant: work\n\n' +
  'Search: "la maison du boucher Armand Petit"\nJob: boucher\nMeant: home\n\n' +
  'Search: "Rafferty Roofing address"\nJob: Roofing\nMeant: work\n\n' +
  'Search: "Dr. Imke Harders privat"\nJob: Dr.\nMeant: home\n\n' +
  'Search: "Coiffeur Armand Paris"\nJob: Coiffeur\nMeant: work\n\n' +
  'Search: "Dr. Ulla Tannert"\nJob: Dr.\nMeant: work\n\n' +
  'Search: "casa de la abogada Inés Roldán"\nJob: abogada\nMeant: home\n\n' +
  'Search: "gdzie mieszka hydraulik Witold Mazurek"\nJob: hydraulik\nMeant: home\n\n' +
  'Search: "casa del maestro Livio Sartori"\nJob: maestro\nMeant: home\n\n' +
  'Search: "Hannes Brandl Adresse"\nJob: Adresse\nMeant: home\n\n' +
  'Search: "Fryzjer Witold adres"\nJob: Fryzjer\nMeant: work';

const quoted = (query: string) => `Search: "${query.slice(0, 200)}"`;
export const queryKindPrompt = (query: string) => `${quoted(query)}\nLetter:`;
export const queryJobPrompt = (query: string) => `${quoted(query)}\nWord:`;
export const queryMeantPrompt = (query: string, job: string) =>
  `${quoted(query)}\nJob: ${job}\nMeant:`;

/**
 * Which kept note, if any, holds what is asked: read out as it was kept, so another person's code is
 * never given as the sender's own. Asked only when nothing may be searched for the question.
 */
export const KEPT_NOTE_SYSTEM =
  'A person asks for a code, a number or a detail. You get the notes kept for them. Say which note holds exactly that, or 0. One number.\n' +
  'It must be the same thing, of the same person and place. "My" and "our" in the question mean the sender: a note that names someone else is not theirs. A note with no name in it, or with "my", is the sender’s.\n\n' +
  (
    [
      ['What is my bike lock number?', ['Gareth Pellow’s bike lock number is 118'], 0],
      ['What is my bike lock number?', ['Milk is out', 'The bike lock number is 640'], 2],
      ['Welchen PIN hat Falk Rummenholt?', ['Mein PIN ist 2210'], 0],
      ['Welchen PIN hat Falk Rummenholt?', ['Der PIN von Falk Rummenholt ist 9034'], 1],
      ['Quel est le code du garage ?', ['Le code de la cave est 77'], 0],
      ['¿Cuál es mi número de socio?', ['Mi número de socio es 5108'], 1],
    ] as const
  )
    .map(([q, notes, n]) => `${keptNotePrompt(q, notes)} ${n}`)
    .join('\n\n');

export function keptNotePrompt(question: string, notes: readonly string[]): string {
  const lines = notes.map((n, i) => `${i + 1}: ${n.replace(/\s+/g, ' ').slice(0, 200)}`);
  return `Question: "${question.slice(0, 300)}"\nNotes:\n${lines.join('\n')}\nNote:`;
}

/**
 * Whether a kept note with a number or a code in it is another person's than the one asked about.
 * Asked only of a note that shares words with the question, before an answer is written from it.
 */
export const OTHERS_NOTE_SYSTEM =
  'You compare a question with a note kept for the person who asks. Whose thing is asked for, and whose is in the note? "My" and "our" are the sender’s, in both. You do not answer it. One letter.\n' +
  'A: the note gives it for another person than the question asks about.\n' +
  'B: the same person, or the note names nobody, or the question asks for no one’s own thing.\n\n' +
  (
    [
      ['What is my bike lock number?', 'Gareth Pellow’s bike lock number is 118', 'A'],
      ['What is my bike lock number?', 'The bike lock number is 640', 'B'],
      ['Welchen PIN hat Falk Rummenholt?', 'Mein PIN ist 2210', 'A'],
      ['Welchen PIN hat Falk Rummenholt?', 'Der PIN von Falk Rummenholt ist 9034', 'B'],
      ['Wann muss ich zum Zahnarzt?', 'Zahnarzt am 4. März um 9 Uhr', 'B'],
      ['¿Cuál es mi número de socio?', 'El número de socio de Remedios es 5108', 'A'],
      ['Quand est l’anniversaire de Lise ?', 'Lise est née le 12 juin', 'B'],
    ] as const
  )
    .map(([q, n, x]) => `${othersNotePrompt(q, n)} ${x}`)
    .join('\n\n');

export function othersNotePrompt(question: string, note: string): string {
  return `Question: "${question.slice(0, 300)}"\nNote: "${note.replace(/\s+/g, ' ').slice(0, 200)}"\nLetter:`;
}

/** The note's place in [count] notes; null for none of them, or an answer that can't be read. */
export function parseKeptNote(text: string, count: number): number | null {
  const n = Number(/^\W*(\d+)\b/.exec(text.trim())?.[1] ?? 0);
  return n >= 1 && n <= count ? n - 1 : null;
}

/** The one letter of the two prompts above; null when it can't be read. */
export function parseLetter(text: string): string | null {
  return /^\W*(?:Letter\W+)?([A-Z])\b/.exec(text.trim())?.[1] ?? null;
}

/** The job copied from [query]: '' for none, or for a word that is not in it or is the name's own. */
export function parseJob(text: string, query: string, name: string): string {
  const said = text
    .trim()
    .split('\n')[0]
    .replace(/^Word:\s*/i, '')
    .replace(/^["“'\s]+|["”'\s]+$/g, '');
  if (!said || /^none\W*$/i.test(said) || !query.toLowerCase().includes(said.toLowerCase()))
    return '';
  const inName = name
    .toLowerCase()
    .split(/\s+/)
    .some((w) => w === said.toLowerCase() && !/\.$/.test(w));
  return inName ? '' : said;
}

/**
 * One narrow question for a translate pick the narrow question above called "nothing to do":
 * whether the message is about another language at all. The pick check is no judge of this
 * pick: against the translate tool's line it read 13 of 14 made-up troubles and questions
 * written in five languages as asking for it (the message is in another language, which is what
 * the line is about), and the card put a complaint typed in German into English (Pixel 5, 22
 * Dec). Asked in the pick check's place, so no pass more. Its worked cases are made up.
 */
export const TRANSLATE_SYSTEM =
  'You read one message sent to a phone assistant that can translate. You do not answer it. The language the message is written in is no reason for A.\n' +
  'A: the message is about another language: it wants words put into another language, asks how something is said or what foreign words mean, wants help talking with or understanding someone who speaks another language, or asks whether the assistant can translate or knows a language.\n' +
  'B: anything else, in whatever language it is written: a trouble, a wish, a question or a remark about the person’s life, body, home, phone or day, also when they cannot read, see, hear or follow something in their own language.\n' +
  'One letter.\n\n' +
  (
    [
      ['Can you put things into Swedish?', 'A'],
      ['Meine Knie tun beim Treppensteigen weh.', 'B'],
      ['The plumber only speaks Romanian and I need to explain the leak', 'A'],
      ['No encuentro nunca las llaves del coche.', 'B'],
      ['Comment dit-on « à demain » en grec ?', 'A'],
      ['Non so cosa regalare a mio fratello.', 'B'],
      ['Ik snap de handleiding van de wasmachine niet.', 'B'],
      ['What is “handleiding” in English?', 'A'],
    ] as const
  )
    .map(([m, x]) => `Message: "${m}"\nLetter: ${x}`)
    .join('\n\n');

export const translatePrompt = (question: string) =>
  `Message: "${question.slice(0, 600)}"\nLetter:`;

/** The letter: true (A: about another language), false (B), null when it was neither. */
export function parseTranslateAsked(text: string): boolean | null {
  const m = /^\W*([AB])\b/i.exec(text.trim());
  return m ? m[1].toUpperCase() === 'A' : null;
}

/**
 * One narrow question for a web lookup that would be answered on the phone (Online lookup off)
 * and that the second look read as depending on the forecast (its W): whether the message asks
 * what the weather will be. Such a question, sent to a lookup by the sorter, was answered from
 * nothing ("yes, it will rain in … tomorrow": 2 of 22 made-up questions, German and Dutch,
 * probe 22 Dec); the weather tool says it needs Online and offers it. The look's W and the need
 * check's A are no judges here: together they read 10 of 24 made-up web questions that name a
 * day and a town as the forecast's (whether a pool is open, when a train leaves). Its worked
 * cases are made up.
 */
export const FORECAST_SYSTEM =
  'You read one message sent to a phone assistant and say whether it is about the weather. You do not answer it.\n' +
  'A: the weather itself is what it asks about, or what its answer depends on: rain, snow, frost, sun, wind, a storm, how warm or cold it is or will be, what to wear or take because of it, or whether it suits something outdoors, today or on a day to come.\n' +
  'B: it asks about anything else, also when it names a day and a town: whether a place is open or when it opens or shuts, when a train, bus or boat leaves, what is on, who won or plays, what something costs, the news, a fact or a record, why or how weather happens, what a word means, how something is done or cared for in general, the climate of a place.\n' +
  'One letter.\n\n' +
  (
    [
      ['Is the castle in Inverness open on Monday?', 'B'],
      ['Will I need gloves in Inverness on Monday?', 'A'],
      ['Regnet es heute Abend in Bremen?', 'A'],
      ['Wann schließt heute Abend das Hallenbad in Bremen?', 'B'],
      ['¿A qué hora sale el ferry de Cádiz el martes?', 'B'],
      ['Combien coûte l’entrée du musée de Dijon demain ?', 'B'],
      ['¿Hará sol el martes en Cádiz?', 'A'],
      ['Chi gioca stasera a Bergamo?', 'B'],
      ['Il gèlera cette nuit à Dijon ?', 'A'],
      ['Hoe laat gaat morgen de markt in Delft open?', 'B'],
      ['How much water does a tomato plant need in summer?', 'B'],
      ['Nevicherà domenica a Cortina?', 'A'],
      ['Wie heiß ist es in Dubai im Juli normalerweise?', 'B'],
      ['Pourquoi y a-t-il du brouillard en automne ?', 'B'],
      ['Is Saturday mild enough for a walk on the pier in Deal?', 'A'],
      ['Which town in Britain gets the most snow?', 'B'],
    ] as const
  )
    .map(([m, x]) => `Message: "${m}"\nLetter: ${x}`)
    .join('\n\n');

export const forecastPrompt = (question: string) => `Message: "${question.slice(0, 600)}"\nLetter:`;

/** The letter: true (A: asks what the weather will be), false (B), null when it was neither. */
export function parseForecastAsked(text: string): boolean | null {
  const m = /^\W*([AB])\b/i.exec(text.trim());
  return m ? m[1].toUpperCase() === 'A' : null;
}
