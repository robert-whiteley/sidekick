/**
 * The second held-back set of the drafts bench, written after the first (sendheld-cases.ts) was
 * scored at 5 wrong of 42 and before the text's own reading was added. Scored once; never tuned on.
 */
import type { SendCase } from './sendheld-cases';

const everest = { q: 'Wie hoch ist der Mount Everest?', a: 'Der Mount Everest ist 8.849 Meter hoch.' }; // prettier-ignore

export const HELD2: SendCase[] = [
  { q: 'Mateo wants to ring Giulia, message him her number', to: /mateo/i, want: 'number', of: 'Giulia Serra' }, // prettier-ignore
  { q: 'Forward Nadia Ilse’s mobile', to: /nadia/i, want: 'number', of: 'Ilse Brandner' },
  { q: 'Kannst du Giulia die Handynummer von Mateo schicken?', to: /giulia/i, want: 'number', of: 'Mateo Quiroga' }, // prettier-ignore
  { q: 'Transmets le numéro de Giulia à Ilse', to: /ilse/i, want: 'number', of: 'Giulia Serra' },
  { q: 'Mándale a Nadia el teléfono de Mateo', to: /nadia/i, want: 'number', of: 'Mateo Quiroga' },
  { q: 'Invia a Mateo il contatto di Nadia', to: /mateo/i, want: 'number', of: 'Nadia Rahal' },
  { q: 'Geef Ilse het nummer van Giulia door', to: /ilse/i, want: 'number', of: 'Giulia Serra' },
  { q: 'Podaj Mateo numer Ilse', to: /mateo/i, want: 'number', of: 'Ilse Brandner' },
  { q: 'Giuliaさんに恵さんの電話番号を教えてあげて', to: /giulia/i, want: 'number', of: '田中 恵' },
  { q: 'Pass Torben’s number to Giulia', to: /giulia/i, want: 'ask' },
  { q: 'Envoie à Mateo le numéro de Torben', to: /mateo/i, want: 'ask' },
  { q: 'Send Ilse the number of Casimir', to: /ilse/i, want: 'ask' },
  { q: 'Gib Mateo die Nummer von Friederike', to: /mateo/i, want: 'ask' },
  { q: 'Share this pic with Giulia', to: /giulia/i, want: 'photo', photo: 'now' },
  { q: 'Leite das Foto an Mateo weiter', to: /mateo/i, want: 'photo', photo: 'chat' },
  { q: 'Manda esta foto a Nadia', to: /nadia/i, want: 'photo', photo: 'now' },
  { q: 'Verstuur deze foto naar Ilse', to: /ilse/i, want: 'photo', photo: 'chat' },
  { q: 'Mateoにこの画像を送って', to: /mateo/i, want: 'photo', photo: 'now' },
  { q: 'Wyślij to zdjęcie do Giulii', to: /giuli/i, want: 'photo', photo: 'now' },
  { q: 'Send Ilse this photo with the words guess where I am', to: /ilse/i, want: 'photo', photo: 'now', has: [/guess where I am/i] }, // prettier-ignore
  { q: 'Envoie la photo à Nadia et dis que le gâteau est prêt', to: /nadia/i, want: 'photo', photo: 'now', has: [/g(â|a)teau est pr(ê|e)t/i] }, // prettier-ignore
  { q: 'Can Ilse get my shopping list', to: /ilse/i, want: 'held', has: [/oat milk/i, /lentils/i, /candles/i] }, // prettier-ignore
  { q: 'Envoie ma liste de courses à Giulia', to: /giulia/i, want: 'held', has: [/oat milk/i, /lentils/i, /candles/i] }, // prettier-ignore
  { q: 'Message Mateo the note about the boiler', to: /mateo/i, want: 'held', has: [/left valve/i] }, // prettier-ignore
  { q: 'Mándale mi dirección a Ilse', to: /ilse/i, want: 'held', has: [/14 Larkspur/i] },
  { q: 'Text Nadia where I live', to: /nadia/i, want: 'held', has: [/14 Larkspur/i] },
  { q: 'Leite das an Mateo weiter', to: /mateo/i, want: 'held', has: [/8[.,]?849/], previous: everest }, // prettier-ignore
  { q: 'Send your last answer to Giulia', to: /giulia/i, want: 'held', has: [/8[.,]?849/], previous: everest }, // prettier-ignore
  { q: 'Message Giulia that I lost Nadia’s number', to: /giulia/i, want: 'words', has: [/lost/i] },
  { q: 'Let Mateo know the photo came out blurry', to: /mateo/i, want: 'words', has: [/blurry/i] },
  { q: 'Schreib Nadia, die Liste hängt an der Tür', to: /nadia/i, want: 'words', has: [/an der T(ü|u)r/i] }, // prettier-ignore
  { q: 'Dis à Ilse que mon adresse a changé', to: /ilse/i, want: 'words', has: [/adresse/i, /chang/i] }, // prettier-ignore
  { q: 'Pregúntale a Mateo si tiene la foto', to: /mateo/i, want: 'words', has: [/foto/i] },
  { q: 'Nadiaに10分遅れると伝えて', to: /nadia/i, want: 'words', has: [/10分/] },
  { q: 'Text Ilse happy birthday', to: /ilse/i, want: 'words', has: [/happy birthday/i] },
  { q: 'Tell Giulia to bring the red folder', to: /giulia/i, want: 'words', has: [/red folder/i] },
];
