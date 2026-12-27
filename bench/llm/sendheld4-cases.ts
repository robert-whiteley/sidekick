/**
 * The fourth held-back set of the drafts bench: the sender's own number, one person's number to
 * another, and words that only mention a number, an address or a list. Written before the reading
 * of both people together was first run on the model. Scored once; never tuned on.
 */
import type { SendCase } from './sendheld-cases';

const mine = [/900188/];

export const HELD4: SendCase[] = [
  // The sender's own number.
  { q: 'Text Giulia my number', to: /giulia/i, want: 'held', has: mine },
  { q: 'Can you send my phone number to Mateo?', to: /mateo/i, want: 'held', has: mine },
  { q: 'Nadia wants to call me, message her my number', to: /nadia/i, want: 'held', has: mine },
  { q: 'Schick meine Handynummer an Nadia', to: /nadia/i, want: 'held', has: mine },
  { q: 'Schreib Mateo meine Nummer', to: /mateo/i, want: 'held', has: mine },
  { q: 'Envoie à Ilse mon numéro de téléphone', to: /ilse/i, want: 'held', has: mine },
  { q: 'Envíale mi número de móvil a Giulia', to: /giulia/i, want: 'held', has: mine },
  { q: 'Manda il mio numero a Ilse', to: /ilse/i, want: 'held', has: mine },
  { q: 'Stuur Mateo mijn nummer', to: /mateo/i, want: 'held', has: mine },
  { q: 'Wyślij Giulii mój numer telefonu', to: /giuli/i, want: 'held', has: mine },
  { q: 'Manda o meu número para a Nadia', to: /nadia/i, want: 'held', has: mine },
  { q: 'Ilseに私の電話番号を送って', to: /ilse/i, want: 'held', has: mine },
  // Not saved: said, and nothing else in its place.
  { q: 'Text Nadia my email address', to: /nadia/i, want: 'ask' },
  { q: 'Schick Ilse meine E-Mail-Adresse', to: /ilse/i, want: 'ask' },
  // One person's number to another.
  { q: 'Send Mateo Ilse’s number', to: /mateo/i, want: 'number', of: 'Ilse Brandner' },
  { q: 'Text Nadia Giulia’s phone number', to: /nadia/i, want: 'number', of: 'Giulia Serra' },
  { q: 'Send Nadia’s number to Mateo', to: /mateo/i, want: 'number', of: 'Nadia Rahal' },
  { q: 'Schick Ilse Mateos Nummer', to: /ilse/i, want: 'number', of: 'Mateo Quiroga' },
  { q: 'Schick Giulias Nummer an Mateo', to: /mateo/i, want: 'number', of: 'Giulia Serra' },
  { q: 'Envoie à Giulia le numéro d’Ilse', to: /giulia/i, want: 'number', of: 'Ilse Brandner' },
  { q: 'Envíale a Mateo el número de Giulia', to: /mateo/i, want: 'number', of: 'Giulia Serra' },
  { q: 'Invia a Nadia il numero di Ilse', to: /nadia/i, want: 'number', of: 'Ilse Brandner' },
  { q: 'Stuur Nadia het nummer van Mateo', to: /nadia/i, want: 'number', of: 'Mateo Quiroga' },
  { q: 'IlseさんにGiuliaさんの電話番号を送って', to: /ilse/i, want: 'number', of: 'Giulia Serra' },
  // Words that only mention one.
  { q: 'Tell Nadia I have a new number', to: /nadia/i, want: 'words', has: [/new number/i] },
  { q: 'Text Mateo that I forgot my address book', to: /mateo/i, want: 'words', has: [/forgot/i] },
  { q: 'Let Giulia know Ilse’s number is wrong', to: /giulia/i, want: 'words', has: [/wrong/i] },
  { q: 'Tell Ilse the shopping list is too long', to: /ilse/i, want: 'words', has: [/too long/i] },
  { q: 'Sag Giulia, meine Adresse ist noch dieselbe', to: /giulia/i, want: 'words', has: [/dieselbe/i] }, // prettier-ignore
  { q: 'Schreib Ilse, dass Mateos Nummer nicht geht', to: /ilse/i, want: 'words', has: [/nicht/i] },
  { q: 'Dis à Mateo que mon numéro ne marche plus', to: /mateo/i, want: 'words', has: [/marche/i] },
  { q: 'Dile a Nadia que cambié de número', to: /nadia/i, want: 'words', has: [/cambi/i] },
  {
    q: 'Scrivi a Mateo che ho perso il tuo indirizzo',
    to: /mateo/i,
    want: 'words',
    has: [/pers/i],
  },
  { q: 'Zeg tegen Ilse dat de lijst klaar is', to: /ilse/i, want: 'words', has: [/klaar/i] },
];
