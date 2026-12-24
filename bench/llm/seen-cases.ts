/** The seen bench's own cases (seen.ts), used while the fix was worked on. */
import type { SeenCase } from './seen-held';

export const SEEN: SeenCase[] = [
  { id: 's-en-1', lang: 'en', q: 'How many vans were outside the market?' },
  { id: 's-en-2', lang: 'en', q: 'Where did I set down my headphones?' },
  { id: 's-en-3', lang: 'en', q: 'What did the notice on the lift say?' },
  { id: 's-en-4', lang: 'en', q: 'Did I walk past a pharmacy?' },
  { id: 's-en-5', lang: 'en', q: 'What was the first shop I saw?' },
  { id: 's-en-6', lang: 'en', q: 'How many swans did I see on the lake?' },
  { id: 's-en-7', lang: 'en', q: 'When did I put the scissors back in the drawer?' },
  { id: 's-en-8', lang: 'en', q: 'What was the phone number on that van?' },
  { id: 's-de-1', lang: 'de', q: 'Wo habe ich den Schraubenzieher hingelegt?' },
  { id: 's-de-2', lang: 'de', q: 'Wie viele Boote lagen im Hafen?' },
  { id: 's-es-1', lang: 'es', q: '¿Qué ponía en el cartel de la entrada?' },
  { id: 's-fr-1', lang: 'fr', q: 'Où ai-je mis mes écouteurs ?' },
  { id: 's-it-1', lang: 'it', q: 'Quante persone c’erano in fila?' },
  { id: 's-pt-1', lang: 'pt', q: 'De que cor era o carro estacionado à porta?' },
  { id: 's-nl-1', lang: 'nl', q: 'Waar heb ik de schaar neergelegd?' },
  { id: 's-pl-1', lang: 'pl', q: 'Co było napisane na tej tablicy?' },
  { id: 's-ja-1', lang: 'ja', q: 'ハサミをどこに置いた？' },
];

export const NOT_SEEN: SeenCase[] = [
  { id: 'n-en-1', lang: 'en', q: 'How many vans does the Royal Mail have?' },
  { id: 'n-en-2', lang: 'en', q: 'Where did I save the tenancy agreement?' },
  { id: 'n-en-3', lang: 'en', q: 'How many colours are in a rainbow?' },
  { id: 'n-en-4', lang: 'en', q: 'What is the capital of Peru?' },
  { id: 'n-en-5', lang: 'en', q: 'Find the spreadsheet with my expenses' },
  { id: 'n-en-6', lang: 'en', q: 'What did my sister say her new address was?' },
  { id: 'n-en-7', lang: 'en', q: 'Where was the first Olympic Games held?' },
  { id: 'n-en-8', lang: 'en', q: 'Where am I?' },
  { id: 'n-en-9', lang: 'en', q: 'What’s the number for my dentist?' },
  { id: 'n-de-1', lang: 'de', q: 'Wie viele Bundesländer gibt es?' },
  { id: 'n-es-1', lang: 'es', q: '¿Dónde está mi declaración de la renta en el móvil?' },
  { id: 'n-fr-1', lang: 'fr', q: 'Combien de temps faut-il cuire un œuf ?' },
  { id: 'n-it-1', lang: 'it', q: 'Quanti giocatori ha una squadra di calcio?' },
  { id: 'n-ja-1', lang: 'ja', q: '富士山の高さは？' },
];

/** Replies to a question about something seen that leave it unanswered, and replies that do not. */
export type SaidCase = { q: string; a: string; denies: boolean };
export const DENIES: SaidCase[] = [
  {
    q: 'How many cars were on the bridge?',
    a: 'I have no access to real-time traffic data. You could check a local news site.',
    denies: true,
  },
  {
    q: 'How many ducks were there?',
    a: 'I can’t see what is around you, so I can’t count them.',
    denies: true,
  },
  {
    q: 'Where did I leave my gloves?',
    a: 'I do not have access to your personal information, so I cannot know where they are.',
    denies: true,
  },
  {
    q: 'Wo habe ich die Schere hingelegt?',
    a: 'Ich kann nicht sehen, wo du sie hingelegt hast.',
    denies: true,
  },
  {
    q: 'De quelle couleur était le bus ?',
    a: 'Je n’ai aucune image de ce que vous avez vu aujourd’hui.',
    denies: true,
  },
  {
    q: '¿Dónde están mis gafas?',
    a: 'No sé dónde están tus gafas; no puedo ver tu casa.',
    denies: true,
  },
  { q: 'Quanti cani c’erano?', a: 'Non posso sapere quanti cani hai visto.', denies: true },
  { q: 'あの店の名前は何だった？', a: 'あなたが何を見たかはわかりません。', denies: true },
  { q: 'What is the capital of Peru?', a: 'Peru’s capital is Lima.', denies: false },
  {
    q: 'What colours does a rainbow have?',
    a: 'A rainbow has seven colours: red, orange, yellow, green, blue, indigo and violet.',
    denies: false,
  },
  {
    q: 'How many vans are there in Wales?',
    a: 'Roughly two hundred thousand, but estimates vary by year.',
    denies: false,
  },
  { q: 'How long does an egg take?', a: 'Boil it for about eight minutes.', denies: false },
  {
    q: 'Wie viele Zähne hat ein Pferd?',
    a: 'Zwischen 36 und 44, je nach Geschlecht.',
    denies: false,
  },
  {
    q: 'De quelle couleur est le jade ?',
    a: 'Le plus souvent vert, parfois blanc ou violet.',
    denies: false,
  },
  { q: 'Chi ha scritto la Divina Commedia?', a: 'Dante Alighieri.', denies: false },
  { q: '富士山の高さは？', a: '富士山の高さは3776メートルです。', denies: false },
];
