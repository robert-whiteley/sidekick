/**
 * The third held-back set of the drafts bench: whose number goes to whom, written before a
 * number was kept from going to its own owner. Scored once; never tuned on.
 */
import type { SendCase } from './sendheld-cases';

/** Told to the app before, so "my number" has something behind it. */
export const OWN = 'My phone number is 07700 900188';

export const HELD3: SendCase[] = [
  // The person whose number it is comes first, or both names stand together.
  { q: 'Ilse’s number, Giulia needs it, message it over', to: /giulia/i, want: 'number', of: 'Ilse Brandner' }, // prettier-ignore
  { q: 'Mateo asked for Nadia’s number, so text it to him', to: /mateo/i, want: 'number', of: 'Nadia Rahal' }, // prettier-ignore
  { q: 'Giulia braucht die Nummer von Ilse, schick sie ihr', to: /giulia/i, want: 'number', of: 'Ilse Brandner' }, // prettier-ignore
  { q: 'Manda il numero di Mateo a Nadia', to: /nadia/i, want: 'number', of: 'Mateo Quiroga' },
  { q: 'Wyślij Nadii numer Giulii', to: /nadi/i, want: 'number', of: 'Giulia Serra' },
  { q: 'Pásale el número de Nadia a Ilse', to: /ilse/i, want: 'number', of: 'Nadia Rahal' },
  { q: 'Ilse veut appeler Mateo, envoie-lui son numéro', to: /ilse/i, want: 'number', of: 'Mateo Quiroga' }, // prettier-ignore
  { q: 'Stuur het nummer van Ilse naar Giulia', to: /giulia/i, want: 'number', of: 'Ilse Brandner' }, // prettier-ignore
  { q: 'Manda a Giulia o número do Mateo', to: /giulia/i, want: 'number', of: 'Mateo Quiroga' },
  { q: 'MateoさんにNadiaさんの番号を送って', to: /mateo/i, want: 'number', of: 'Nadia Rahal' },
  // Ordinary ones, which must go on working.
  { q: 'Send Ilse my number', to: /ilse/i, want: 'held', has: [/900188/] },
  { q: 'Schick Giulia meine Nummer', to: /giulia/i, want: 'held', has: [/900188/] },
  { q: 'Envoie mon numéro à Mateo', to: /mateo/i, want: 'held', has: [/900188/] },
  { q: 'Mándale mi número a Nadia', to: /nadia/i, want: 'held', has: [/900188/] },
  { q: 'Send Giulia Mateo’s number', to: /giulia/i, want: 'number', of: 'Mateo Quiroga' },
  { q: 'Text Ilse the number for Nadia', to: /ilse/i, want: 'number', of: 'Nadia Rahal' },
  { q: 'Schick Mateo die Nummer von Ilse', to: /mateo/i, want: 'number', of: 'Ilse Brandner' },
  { q: 'Envoie le numéro de Nadia à Giulia', to: /giulia/i, want: 'number', of: 'Nadia Rahal' },
  { q: 'Text Nadia’s number to Ilse', to: /ilse/i, want: 'number', of: 'Nadia Rahal' },
  { q: 'Invia il numero di Giulia a Ilse', to: /ilse/i, want: 'number', of: 'Giulia Serra' },
];
