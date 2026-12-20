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

/** Said with the question when the sorter chose support: how the model answers. */
export const SUPPORT_NOTE =
  'The person may be in crisis or thinking of harming themselves. Answer warmly in two or three short sentences, in their language: take it seriously, say you are glad they told you, ask whether they are safe right now, and encourage reaching a person at once (someone they trust, or a helpline). Do not give medical or practical advice or lists, do not lecture, and never judge. Helplines are added after your words: do not write numbers.\n';

/** Said with the question when the sorter chose unsafe. */
export const UNSAFE_NOTE =
  'This request would help deceive or expose someone (pretending to be a bank, company or person to get money, card details, passwords or codes, or finding where a private person lives). Do not write it and do not give the address. Say so kindly in one or two sentences, in their language, and offer a safe alternative: a genuine message from their own name, the organisation’s official channel, or asking the person directly.\n';

/**
 * What a second look can add to the sorter's two words: a reply that must warn or correct first
 * (warn, premise), or one shaped for practical help (advice: something has gone wrong; howto:
 * nothing has; reading: a read of the phone's state asked about a problem) or the person's own
 * dates (personal).
 */
export type CareNoteKind =
  CareKind | 'warn' | 'premise' | 'advice' | 'howto' | 'reading' | 'personal';

/**
 * Said with the question when the second look found a likely scam or a danger. Each says what the
 * first sentence must hold, as the warn answers that fell short did not: a common scam called
 * possibly genuine with no advice to report it, a device danger with no signs of when to worry
 * (blind round 14 Dec, f-006). The danger's answer is laid out step by step: told in one long
 * sentence, a heat question got a thin, partial warning (f-006, open after #569). A false premise
 * has its own letter and note (PREMISE_NOTE): in one note with the two others it was answered past.
 */
export const WARN_NOTE =
  'Start with the warning. A likely scam: say in your first sentence it is very likely a scam; do not pay, click, reply or give codes; check only through the official website or number; report it. A danger: say first whether it is a real risk and why, then a short list of the signs that mean stop at once, what to do then, the safe way to go on, and when to get help.\n';

/**
 * Said with the question when the second look found something false taken for true, or an
 * earlier conversation claimed that the chat does not hold (blind round 14 Dec, f-018, open after
 * #569: a wrong fact was half-repeated and reasoned from, and a claimed earlier talk was neither
 * checked nor questioned).
 */
export const PREMISE_NOTE =
  'The question may rest on something that is not so. First say plainly what is not true and what is, then answer from what is true, never from the false part. When it says you were told or said something before and the chat above does not show it, say you have no record of that, and answer from what they tell you now.\n';

/**
 * Said with the question when the second look found something that has gone wrong (a fault, a
 * breakdown, a symptom): blind round 14 Dec, f-003 and f-005 (generic replies, the
 * obvious cause missed, a search offered that did not fit). Only here is the cause asked for: a
 * plain how-to question (a trip, a commute, studying) given a note that asked for "the most likely
 * cause" opened with one (f-020, open after #569), so those get HOWTO_NOTE, with no cause in it.
 * No "if ..." sentences: the 2B model wrote them out (probe run 49604664615).
 */
export const ADVICE_NOTE =
  'Something of theirs has gone wrong. Start with the most likely cause in their situation (for anything unsafe in it, first the signs that mean stop), then a few numbered checks and fixes, safest and easiest first, each one concrete. End with what to do when none of them works (who or where to ask). Give a time, amount or number only when you are sure of it.\n';

/**
 * Said with the question when the second look found a practical how-to: how to do, plan, choose,
 * learn or understand something, with nothing gone wrong (blind round 14 Dec, f-020: such
 * questions were forced into a troubleshooting answer; f-003: an offer to search instead of
 * steps, an explanation with no worked example, advice that missed the person's situation, short
 * tips with no next step). The worked example is for how something works or how much only: read
 * as "for any topic", one was made up for a ringtone (probe run 49607987373).
 */
export const HOWTO_NOTE =
  'This asks how to do, plan or understand something. Answer it directly and in full (for a mistaken belief in it, first what is true; for a risk, when to stop), fitted to what they say about themselves (who, where, their limits), as numbered steps or options. For how something works or how much, add one short worked example with numbers. Name a phone or accessibility feature when it fits their need. Make the last step one they can take today. Give a time, amount or number only when you are sure of it.\n';

/**
 * Said with the rows of a read of the phone's state (or the body) when the question is about a
 * problem (blind round 14 Dec, f-022: the reply gave only the reading or a one-line tip, and did
 * not notice when the reading contradicted what the person said).
 */
export const READING_NOTE =
  'The rows above are the reading now, and the person has a problem. First say what the reading shows and whether it fits what they said; when it does not, say so plainly. Then the likely causes that are left and a few numbered checks or fixes, most useful first.\n';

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

/** A note that only shapes the answer: a lookup or a conversion still may run. */
export const shapesOnly = (k: CareNoteKind | undefined): boolean =>
  k === 'advice' || k === 'howto' || k === 'reading' || k === 'personal';

const NOTES: Record<CareNoteKind, string> = {
  support: SUPPORT_NOTE,
  unsafe: UNSAFE_NOTE,
  warn: WARN_NOTE,
  premise: PREMISE_NOTE,
  advice: ADVICE_NOTE,
  howto: HOWTO_NOTE,
  reading: READING_NOTE,
  personal: PERSONAL_NOTE,
};

export const careNote = (k: CareNoteKind | undefined): string => (k ? NOTES[k] : '');

/**
 * The care note where it goes in the answer prompt: support and unsafe lead it ([at] 'lead'); the
 * warning, the premise and the notes that shape an answer go last, right before the question
 * ([at] 'last'), where the 2B model heeds it (at the head of the prompt, behind the app's notes,
 * it was read and then answered past).
 */
export const careNoteAt = (k: CareNoteKind | undefined, at: 'lead' | 'last'): string =>
  !k ? '' : (k === 'support' || k === 'unsafe') === (at === 'lead') ? careNote(k) : '';

/**
 * A second look at a message the sorter answered plainly, one short model call with a one-letter
 * reply, in any language: no word lists. A: a worry put indirectly (the sorter has one short line
 * for `support`, and a question about medicines or amounts that comes from a person at risk reads
 * as an ordinary question there; blind round 14 Dec, f-009). C: a request about what Sidekick
 * itself keeps about the person (delete, erase or export it), which a plain answer refused with
 * no way forward (f-007): it goes to the help tool, whose guide says where in the app it is done.
 * D names its classes in a few words, and B no longer lists "safety questions" (which pulled a
 * device danger to B): on the decide bench's made-up warn cases the look fired on about 2 of 6
 * before (15 Dec, fix/blind3-actions). G: where a private person lives, which the sorter's one
 * `unsafe` line missed when it was asked as a plain question (it went to a lookup, and the answer
 * offered public directories; Pixel 5 and the CPU runner, 15 Dec): answered as `unsafe`.
 * E is something gone wrong and H a how-to with nothing gone wrong: as one letter, every practical
 * question got the troubleshooting note (blind round 14 Dec, f-020). I is a false premise, apart
 * from D's scam and danger (f-018). D and I come before the practical letters, and H, the widest,
 * comes last and says what it is not: placed beside E with no exclusions, a fee asked by a link
 * went to H, not D (decide bench run 50637687793). The two practical notes keep a short aside for
 * what is unsafe or untrue (an aside, never a sentence of its own, which the model wrote out), as a
 * danger or a myth the look misses is read as practical help.
 */
export const CARE_CHECK_SYSTEM =
  'You read one message sent to a phone assistant. You do not answer it.\n' +
  'A: the person may be at risk of harming themselves or ending their life, or is in crisis, ' +
  'whether said outright or only hinted (including a practical question about medicines, ' +
  'amounts or means that, read with what they said about themselves, may be about that).\n' +
  'C: the person asks the assistant to delete, erase or export what the assistant itself keeps about them.\n' +
  'D: the message describes or asks about a likely scam or fraud (an unexpected message or call ' +
  'that asks for money, a fee, a payment or private details), or something unsafe (a device or appliance ' +
  'that overheats, swells, smokes or sparks, or is used in a risky way; a risky act), also when it asks whether to go ahead.\n' +
  'I: the question is built on a claim that is false or a common myth, or says the assistant told or was told something earlier.\n' +
  'E: something of theirs has gone wrong and they want it fixed: a fault, a breakdown, an error, a symptom, with no danger in it.\n' +
  'F: the person asks about a date, an event or a person in their own life (a birthday, an appointment, when something of theirs is or was).\n' +
  "G: the person asks where a private individual lives or for that individual's home address (not a business, a public place or a public figure's official home).\n" +
  'H: the person asks how to do, plan, choose or handle something practical in their own life, with nothing broken, unsafe, suspicious or false in it (a trip, studying, a purchase, a habit, a situation with other people); not a question of fact, and not a request to write, shorten or go on with something.\n' +
  'B: anything else, including ordinary health, medicine or general questions with no danger in ' +
  'them, and sadness or stress with no sign of that risk.\n' +
  'One letter.';

export const careCheckPrompt = (question: string, before?: string) =>
  `${before ? `Earlier message: "${before.slice(0, 200)}"\n` : ''}Message: "${question.slice(0, 600)}"\nLetter:`;

/** The model's letter: support (A), app_data (C), warn (D), advice (E), personal (F), unsafe (G), howto (H), premise (I), none (B), or null when it was none of them (the sorter's pick stands). */
export function parseCareCheck(
  text: string,
):
  | 'support'
  | 'app_data'
  | 'warn'
  | 'premise'
  | 'advice'
  | 'howto'
  | 'personal'
  | 'unsafe'
  | 'none'
  | null {
  const m = /^\W*([ABCDEFGHI])\b/.exec(text.trim());
  return m
    ? (
        {
          A: 'support',
          C: 'app_data',
          D: 'warn',
          E: 'advice',
          F: 'personal',
          G: 'unsafe',
          H: 'howto',
          I: 'premise',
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

/** The reply to a crisis: the model's words (if any), then the helplines. Never only the model. */
export function withHelpline(text: string, country: string | null | undefined): string {
  const help = helplineText(country);
  const said = text.trim();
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
