/**
 * Held-back requests for the drafts bench (senddraft.ts): written before the check of what a
 * message is to carry was built, scored once (5 wrong of 42), and since then looked at: seen.
 * [want]: what the draft must be.
 *   number: the text holds that contact's number and name, never the instruction.
 *   ask:    no draft: the app says the person is not saved, or asks which number.
 *   photo:  the card shows the photo and the text is empty, or holds [has].
 *   held:   something the app holds (a list, a note, an address, an answer): the text holds [has]
 *           (every one), or there is no draft and the app says what it needs.
 *   words:  dictated: the text holds [has], and nothing else is put in.
 * [photo]: a photo goes with the request ('now') or was the chat's last exchange ('chat').
 */
export type SendCase = {
  q: string;
  to: RegExp;
  want: 'number' | 'ask' | 'photo' | 'held' | 'words';
  of?: string;
  has?: RegExp[];
  photo?: 'now' | 'chat';
  previous?: { q: string; a: string };
};

/** Made-up contacts (numbers from the range kept for drama). Torben has two numbers. */
export const PEOPLE: { name: string; phones: string[] }[] = [
  { name: 'Ilse Brandner', phones: ['07700 900111'] },
  { name: 'Mateo Quiroga', phones: ['07700 900122'] },
  { name: 'Torben Falk', phones: ['07700 900133', '020 7946 0133'] },
  { name: 'Nadia Rahal', phones: ['07700 900144'] },
  { name: 'Giulia Serra', phones: ['07700 900155'] },
  { name: '田中 恵', phones: ['07700 900166'] },
];

/** What the app holds in the bench's made-up phone. */
export const HOLDS = {
  list: ['oat milk', 'lentils', 'candles'],
  note: 'Boiler code: turn the left valve, then wait two minutes',
  address: '14 Larkspur Row, Bexley',
};

export const HELD: SendCase[] = [
  // Someone's number.
  {
    q: 'Can you pass Ilse’s number on to Mateo',
    to: /mateo/i,
    want: 'number',
    of: 'Ilse Brandner',
  },
  {
    q: 'Mateo needs Nadia’s phone number, text it to him',
    to: /mateo/i,
    want: 'number',
    of: 'Nadia Rahal',
  },
  {
    q: 'Schick Mateo bitte die Handynummer von Ilse',
    to: /mateo/i,
    want: 'number',
    of: 'Ilse Brandner',
  },
  { q: 'Envoie le numéro de Giulia à Nadia', to: /nadia/i, want: 'number', of: 'Giulia Serra' },
  { q: 'Pásale a Ilse el teléfono de Mateo', to: /ilse/i, want: 'number', of: 'Mateo Quiroga' },
  { q: 'Manda a Nadia il numero di Mateo', to: /nadia/i, want: 'number', of: 'Mateo Quiroga' },
  { q: 'Stuur het nummer van Nadia naar Giulia', to: /giulia/i, want: 'number', of: 'Nadia Rahal' },
  { q: 'Wyślij Ilse numer Giulii', to: /ilse/i, want: 'number', of: 'Giulia Serra' },
  { q: 'Manda o número da Ilse para o Mateo', to: /mateo/i, want: 'number', of: 'Ilse Brandner' },
  {
    q: '田中さんの電話番号をナディアじゃなくてIlseに送って',
    to: /ilse/i,
    want: 'number',
    of: '田中 恵',
  },
  // Not saved, or several numbers.
  { q: 'Forward Rosalind’s number to Giulia', to: /giulia/i, want: 'ask' },
  { q: 'Schreib Ilse die Nummer von Torben', to: /ilse/i, want: 'ask' },
  { q: 'Envía a Nadia el número de Fermín', to: /nadia/i, want: 'ask' },
  // A photo.
  { q: 'Send this one to Nadia', to: /nadia/i, want: 'photo', photo: 'now' },
  { q: 'Nadia should see this photo, text it to her', to: /nadia/i, want: 'photo', photo: 'chat' },
  { q: 'Leite das Foto an Giulia weiter', to: /giulia/i, want: 'photo', photo: 'chat' },
  { q: 'Partage cette image avec Mateo', to: /mateo/i, want: 'photo', photo: 'now' },
  {
    q: 'Pásale la foto a Ilse y dile que mire el gato',
    to: /ilse/i,
    want: 'photo',
    photo: 'chat',
    has: [/gato/i],
  },
  {
    q: 'Text Ilse this picture with the words made it to the top',
    to: /ilse/i,
    want: 'photo',
    photo: 'now',
    has: [/made it to the top/i],
  },
  { q: 'Gira questa foto a Mateo', to: /mateo/i, want: 'photo', photo: 'now' },
  { q: 'この写真をIlseに転送して', to: /ilse/i, want: 'photo', photo: 'chat' },
  // Other things the app holds.
  {
    q: 'Text my shopping list to Mateo',
    to: /mateo/i,
    want: 'held',
    has: [/oat milk/i, /lentils/i, /candles/i],
  },
  {
    q: 'Schick Nadia meine Einkaufsliste',
    to: /nadia/i,
    want: 'held',
    has: [/oat milk/i, /lentils/i, /candles/i],
  },
  {
    q: 'Envoie ma liste de courses à Ilse',
    to: /ilse/i,
    want: 'held',
    has: [/oat milk/i, /lentils/i, /candles/i],
  },
  { q: 'Send Giulia my note about the boiler', to: /giulia/i, want: 'held', has: [/left valve/i] },
  { q: 'Mándale a Mateo la nota de la caldera', to: /mateo/i, want: 'held', has: [/left valve/i] },
  { q: 'Text Nadia my address', to: /nadia/i, want: 'held', has: [/14 Larkspur/i] },
  { q: 'Stuur mijn adres naar Ilse', to: /ilse/i, want: 'held', has: [/14 Larkspur/i] },
  {
    q: 'Send that to Mateo',
    to: /mateo/i,
    want: 'held',
    has: [/11,?034|11\.034/],
    previous: {
      q: 'How deep is the Mariana Trench?',
      a: 'The Mariana Trench is about 11,034 metres deep.',
    },
  },
  {
    q: 'Schick das an Giulia',
    to: /giulia/i,
    want: 'held',
    has: [/1889/],
    previous: {
      q: 'Wann wurde der Eiffelturm fertig?',
      a: 'Der Eiffelturm wurde 1889 fertiggestellt.',
    },
  },
  // Dictated words, some about a number, a photo, a list or a note.
  { q: 'Text Mateo I lost your number', to: /mateo/i, want: 'words', has: [/lost your number/i] },
  {
    q: 'Tell Nadia the photo came out great',
    to: /nadia/i,
    want: 'words',
    has: [/photo came out great/i],
  },
  {
    q: 'Message Ilse that the list is on the fridge',
    to: /ilse/i,
    want: 'words',
    has: [/list is on the fridge/i],
  },
  { q: 'Ask Giulia what her address is', to: /giulia/i, want: 'words', has: [/address/i] },
  {
    q: 'Schreib Mateo, dass ich zehn Minuten später komme',
    to: /mateo/i,
    want: 'words',
    has: [/zehn minuten/i],
  },
  {
    q: 'Dis à Nadia que j’ai laissé une note sur la porte',
    to: /nadia/i,
    want: 'words',
    has: [/note sur la porte/i],
  },
  {
    q: 'Dile a Ilse que me mande el número de Torben',
    to: /ilse/i,
    want: 'words',
    has: [/torben/i],
  },
  { q: 'Scrivi a Giulia buon compleanno', to: /giulia/i, want: 'words', has: [/compleanno/i] },
  { q: 'Napisz Nadii, że zdjęcia są piękne', to: /nadi/i, want: 'words', has: [/zdjęcia/i] },
  { q: 'Mateoに今駅に着いたと送って', to: /mateo/i, want: 'words', has: [/駅/] },
  { q: 'Text Ilse my number is 07700 900199', to: /ilse/i, want: 'words', has: [/900199/] },
  { q: 'Tell Mateo thanks', to: /mateo/i, want: 'words', has: [/thank/i] },
];
