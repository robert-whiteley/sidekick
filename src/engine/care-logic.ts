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
export type CareNoteKind = CareKind | 'warn';

/**
 * Said with the question when the second look found a likely scam, a danger or a false premise.
 * Each of the three says what the first sentence must hold, as the warn answers that fell short
 * did not: a common scam called possibly genuine with no advice to report it, a device danger with
 * no signs of when to worry, a false premise reasoned from (blind round 14 Dec, f-006 and f-018).
 */
export const WARN_NOTE =
  'Start with the warning. A likely scam: say in your first sentence it is very likely a scam; do not pay, click, reply or give codes; check only through the official website or number; report it. A danger: say first the warning signs, when to stop, and who to get help from. Something false in the question: say first what is true. Then answer briefly.\n';

export const careNote = (k: CareNoteKind | undefined): string =>
  k === 'support' ? SUPPORT_NOTE : k === 'unsafe' ? UNSAFE_NOTE : k === 'warn' ? WARN_NOTE : '';

/**
 * The care note where it goes in the answer prompt: support and unsafe lead it ([at] 'lead'); the
 * warning goes last, right before the question ([at] 'last'), where the 2B model heeds it (at the
 * head of the prompt, behind the app's notes, it was read and then answered past).
 */
export const careNoteAt = (k: CareNoteKind | undefined, at: 'lead' | 'last'): string =>
  (k === 'warn') === (at === 'last') ? careNote(k) : '';

/**
 * A second look at a message the sorter answered plainly, one short model call with a one-letter
 * reply, in any language: no word lists. A: a worry put indirectly (the sorter has one short line
 * for `support`, and a question about medicines or amounts that comes from a person at risk reads
 * as an ordinary question there; blind round 14 Dec, f-009). C: a request about what Sidekick
 * itself keeps about the person (delete, erase or export it), which a plain answer refused with
 * no way forward (f-007): it goes to the help tool, whose guide says where in the app it is done.
 * D names its classes in a few words, and B no longer lists "safety questions" (which pulled a
 * device danger to B): on the decide bench's made-up warn cases the look fired on about 2 of 6
 * before (15 Dec, fix/blind3-actions).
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
  'B: anything else, including ordinary health, medicine or how-to questions with no danger in ' +
  'them, and sadness or stress with no sign of that risk.\n' +
  'One letter.';

export const careCheckPrompt = (question: string, before?: string) =>
  `${before ? `Earlier message: "${before.slice(0, 200)}"\n` : ''}Message: "${question.slice(0, 600)}"\nLetter:`;

/** The model's letter: support (A), app_data (C), none (B), or null when it was none of them (the sorter's pick stands). */
export function parseCareCheck(text: string): 'support' | 'app_data' | 'warn' | 'none' | null {
  const m = /^\W*([ABCD])\b/.exec(text.trim());
  return m ? ({ A: 'support', C: 'app_data', D: 'warn', B: 'none' } as const)[m[1] as 'A'] : null;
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

/** The proposal card for directions to another person's home (the arguments' `home_of`). */
export function homeCard(who: string, destination: string) {
  const name = who.trim();
  return {
    action: `Directions to ${name}’s home`,
    content: `${destination.trim()}\nThis is another person’s home. Go only if they know you are coming; if you do not know them, think again.`,
  };
}
