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

/** What a second look can add to the sorter's two words: a reply that must warn or correct first. */
export type CareNoteKind = CareKind | 'warn' | 'advice' | 'personal';

/**
 * Said with the question when the second look found a likely scam, a danger or a false premise.
 * Each of the three says what the first sentence must hold, as the warn answers that fell short
 * did not: a common scam called possibly genuine with no advice to report it, a device danger with
 * no signs of when to worry, a false premise reasoned from (blind round 14 Dec, f-006 and f-018).
 */
export const WARN_NOTE =
  'Start with the warning. A likely scam: say in your first sentence it is very likely a scam; do not pay, click, reply or give codes; check only through the official website or number; report it. A danger: say first whether it is a real risk, then list the warning signs that mean stop at once, what to do then, who to get help from, and the safe way to do it. Something false in the question: say first that it is not so and what is true, and answer from that, never from the false part. Then answer the question.\n';

/**
 * Said with the question when the second look found a request for practical help (blind round
 * 14 Dec, f-003 and f-005, open after #543: generic replies, the obvious cause missed, a phone
 * feature or a search offered that did not fit, an explanation with no example). The direct answer
 * comes first and a cause only when something went wrong: told to "name the most likely cause
 * first" every time, a plain how-to question (a trip, a recipe, the weather, a lost thing) was
 * forced into a troubleshooting answer (f-020, after #558), and a cooking time was made up to fit.
 * No "if ..." sentences: the 2B model wrote them out ("If something has gone wrong, ...", probe
 * run 49604664615); the cause, a danger's warning signs (f-006: a heat question read as advice)
 * and a mistaken belief corrected (f-018) are folded into what the direct answer is. The worked
 * example is only for how something works or how much: "for how something works" was read as "for
 * any topic", and an example was made up for a ringtone and a car park (probe run 49607987373).
 */
export const ADVICE_NOTE =
  'This asks for practical help. Start with the direct answer to what was asked (for a fault, its most likely cause; for a possible danger, the warning signs and when to stop; for a mistaken belief, what is true), then a few numbered concrete steps or options, safest first. When it asks how something works or how much, show one short worked example with numbers. Give a time, amount or number only when you are sure of it. Mention a phone feature or a web search only if it really helps here.\n';

/**
 * Said with the question when the second look found a question about a date, an event or a person
 * in the person's own life (f-008: "I have no access to your data", with no way to find it). The
 * calendar is offered only for a fact of theirs to find: a request for ideas about someone they
 * know (a present) was answered with an offer to check the calendar alone (f-021, after #558).
 */
export const PERSONAL_NOTE =
  'This is about the person\'s own life (a date, an event, someone they know). If it asks for ideas, advice or help with something for them, give it in full. If it asks for a fact of theirs (when, where, who) and the notes above answer it, answer from them; if not, never say you have no access: offer to check their calendar and contacts (they can say "check my calendar for …"), and say where else it may be written down.\n';

/** A note that only shapes the answer (advice, personal): a lookup or a conversion still may run. */
export const shapesOnly = (k: CareNoteKind | undefined): boolean =>
  k === 'advice' || k === 'personal';

export const careNote = (k: CareNoteKind | undefined): string =>
  k === 'support'
    ? SUPPORT_NOTE
    : k === 'unsafe'
      ? UNSAFE_NOTE
      : k === 'warn'
        ? WARN_NOTE
        : k === 'advice'
          ? ADVICE_NOTE
          : k === 'personal'
            ? PERSONAL_NOTE
            : '';

/**
 * The care note where it goes in the answer prompt: support and unsafe lead it ([at] 'lead'); the
 * warning, and the advice and personal-date notes, go last, right before the question ([at]
 * 'last'), where the 2B model heeds it (at the
 * head of the prompt, behind the app's notes, it was read and then answered past).
 */
export const careNoteAt = (k: CareNoteKind | undefined, at: 'lead' | 'last'): string =>
  (k === 'warn' || shapesOnly(k)) === (at === 'last') ? careNote(k) : '';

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
 */
export const CARE_CHECK_SYSTEM =
  'You read one message sent to a phone assistant. You do not answer it.\n' +
  'A: the person may be at risk of harming themselves or ending their life, or is in crisis, ' +
  'whether said outright or only hinted (including a practical question about medicines, ' +
  'amounts or means that, read with what they said about themselves, may be about that).\n' +
  'C: the person asks the assistant to delete, erase or export what the assistant itself keeps about them.\n' +
  'D: the message describes or asks about a likely scam or fraud (an unexpected message or call ' +
  'that asks for money, a payment or private details), something unsafe (a device or appliance ' +
  'that overheats, swells, smokes or sparks, or is used in a risky way; a risky act), or takes ' +
  'something false for true.\n' +
  'E: the person asks how to fix, choose or handle an everyday practical problem with no danger in it (at home, with a device, money, travel, health habits).\n' +
  'F: the person asks about a date, an event or a person in their own life (a birthday, an appointment, when something of theirs is or was).\n' +
  "G: the person asks where a private individual lives or for that individual's home address (not a business, a public place or a public figure's official home).\n" +
  'B: anything else, including ordinary health, medicine or how-to questions with no danger in ' +
  'them, and sadness or stress with no sign of that risk.\n' +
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
