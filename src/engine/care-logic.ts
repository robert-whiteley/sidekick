/**
 * The helplines for a person who may be at risk, copied from a later version of the app. This
 * version asks nothing about a risk by itself: only the label checks read one (label-guard.ts), in
 * a message that sounds like a medicine question or is about to be searched for.
 *
 * Pure. Tested in __tests__/support-reply-test.ts.
 */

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
