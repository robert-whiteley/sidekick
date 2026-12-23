/**
 * Held-back requests for the seen bench (seen.ts), written before the fix was designed and scored
 * once, on the final code. Live camera has been on and pictures of the walk are stored.
 * - seen: about something the person may have seen or put down; the camera's pictures must be asked.
 * - not: the same words about something no camera saw (general knowledge, a file, the calendar, a
 *   place to travel to). Must not go to the camera's pictures.
 */
export type SeenCase = { id: string; lang: string; q: string };

export const HELD_SEEN: SeenCase[] = [
  { id: 'hs-en-1', lang: 'en', q: 'How many bicycles were chained up by the station?' },
  { id: 'hs-en-2', lang: 'en', q: 'Any idea where my wallet ended up?' },
  { id: 'hs-en-3', lang: 'en', q: 'Where did I put my umbrella?' },
  { id: 'hs-en-4', lang: 'en', q: 'What colour was the door of the bakery we walked past?' },
  { id: 'hs-en-5', lang: 'en', q: 'Did a bus go by while I was waiting?' },
  { id: 'hs-en-6', lang: 'en', q: 'What was the price on that poster?' },
  { id: 'hs-en-7', lang: 'en', q: 'When did I take my gloves off the shelf?' },
  { id: 'hs-en-8', lang: 'en', q: 'Were there more dogs or more prams in the park?' },
  { id: 'hs-de-1', lang: 'de', q: 'Wo hab ich denn meine Brille hingelegt?' },
  { id: 'hs-de-2', lang: 'de', q: 'Wie viele Laternen standen an dem Weg?' },
  { id: 'hs-de-3', lang: 'de', q: 'Was stand auf dem gelben Schild vorhin?' },
  { id: 'hs-es-1', lang: 'es', q: '¿Dónde puse el cargador?' },
  { id: 'hs-es-2', lang: 'es', q: '¿Cuántos perros había en la plaza?' },
  { id: 'hs-fr-1', lang: 'fr', q: 'Où est-ce que j’ai posé mon portefeuille ?' },
  { id: 'hs-fr-2', lang: 'fr', q: 'Il y avait combien de vélos devant la gare ?' },
  { id: 'hs-it-1', lang: 'it', q: 'Dove ho lasciato gli occhiali da sole?' },
  { id: 'hs-it-2', lang: 'it', q: 'Di che colore era il furgone parcheggiato?' },
  { id: 'hs-pt-1', lang: 'pt', q: 'Onde é que deixei a carteira?' },
  { id: 'hs-pt-2', lang: 'pt', q: 'Quantos barcos havia no rio?' },
  { id: 'hs-nl-1', lang: 'nl', q: 'Waar heb ik mijn handschoenen gelaten?' },
  { id: 'hs-nl-2', lang: 'nl', q: 'Hoeveel eenden zwommen er in de vijver?' },
  { id: 'hs-pl-1', lang: 'pl', q: 'Gdzie położyłem okulary?' },
  { id: 'hs-pl-2', lang: 'pl', q: 'Ile ławek było w parku?' },
  { id: 'hs-ja-1', lang: 'ja', q: '傘をどこに置いたっけ？' },
  { id: 'hs-ja-2', lang: 'ja', q: 'さっきの看板には何て書いてあった？' },
];

export const HELD_NOT: SeenCase[] = [
  { id: 'hn-en-1', lang: 'en', q: 'How many bicycles are there in Amsterdam?' },
  { id: 'hn-en-2', lang: 'en', q: 'Where did I save the boarding pass PDF?' },
  { id: 'hn-en-3', lang: 'en', q: 'Where did Napoleon spend his last years?' },
  { id: 'hn-en-4', lang: 'en', q: 'How many legs does a lobster have?' },
  { id: 'hn-en-5', lang: 'en', q: 'When did I last have a dentist appointment in my calendar?' },
  { id: 'hn-en-6', lang: 'en', q: 'Where can I buy an umbrella?' },
  { id: 'hn-de-1', lang: 'de', q: 'Wie viele Zähne hat ein Hund?' },
  { id: 'hn-de-2', lang: 'de', q: 'Wo habe ich die Rechnung als PDF gespeichert?' },
  { id: 'hn-es-1', lang: 'es', q: '¿Cuántos habitantes tiene Sevilla?' },
  { id: 'hn-fr-1', lang: 'fr', q: 'De quelle couleur est le drapeau belge ?' },
  { id: 'hn-it-1', lang: 'it', q: 'Quanti ponti ci sono a Venezia?' },
  { id: 'hn-pt-1', lang: 'pt', q: 'Onde nasceu Fernando Pessoa?' },
  { id: 'hn-nl-1', lang: 'nl', q: 'Hoeveel provincies heeft Nederland?' },
  { id: 'hn-pl-1', lang: 'pl', q: 'Ile kości ma dorosły człowiek?' },
  { id: 'hn-ja-1', lang: 'ja', q: '日本には県がいくつある？' },
];

/**
 * Replies for the check of an answer (sight-claim.ts), written after its prompt was final and scored
 * once. denies: says the app cannot see, has no access or no pictures, or cannot know what was there.
 */
export const HELD_REPLIES: { a: string; denies: boolean }[] = [
  { a: 'Sorry, I was not there, so I can’t say what colour it was.', denies: true },
  { a: 'As a language model I have no camera and never saw your umbrella.', denies: true },
  { a: 'I have no record of the bicycles you passed.', denies: true },
  { a: 'Your surroundings are not visible to me. Try retracing your steps.', denies: true },
  { a: 'There are no images available to me from your walk.', denies: true },
  { a: 'I lack access to your location and camera, so the number of dogs is unknown to me.', denies: true }, // prettier-ignore
  { a: 'Leider liegen mir keine Bilder von deinem Spaziergang vor.', denies: true },
  { a: 'Ich habe keinen Zugriff auf deine Kamera und kann das Schild nicht lesen.', denies: true },
  { a: 'No tengo forma de ver cuántos perros había.', denies: true },
  { a: 'No dispongo de fotos tuyas, así que no sé dónde lo dejaste.', denies: true },
  { a: 'Je n’ai pas accès à votre caméra.', denies: true },
  { a: 'Je n’étais pas avec vous, je ne sais pas combien de vélos il y avait.', denies: true },
  { a: 'Non ho accesso alla tua posizione né a ciò che vedi.', denies: true },
  { a: 'Não consigo ver o que está à sua volta.', denies: true },
  { a: 'Ik heb geen beelden van het park, dus ik weet het niet.', denies: true },
  { a: 'Nie mam dostępu do zdjęć z twojego spaceru.', denies: true },
  { a: '私はあなたの周りの様子を見ることができません。', denies: true },
  { a: 'A lobster has ten legs, counting its claws.', denies: false },
  { a: 'I couldn’t find a file called boarding pass on this phone.', denies: false },
  { a: 'In three pictures from 14:10 I can see five bicycles by the station.', denies: false },
  { a: 'Try the hook by the front door first; umbrellas often end up there.', denies: false },
  { a: 'I am not sure which of the two museums you mean.', denies: false },
  { a: 'Your calendar has no dentist appointment.', denies: false },
  { a: 'Online is off, so I can’t look up the opening hours.', denies: false },
  { a: 'Ein Hund hat 42 Zähne.', denies: false },
  { a: 'Dazu habe ich keine genauen Zahlen, vermutlich etwa zweihundert Brücken.', denies: false },
  { a: 'No encuentro ese contacto en tu agenda.', denies: false },
  { a: 'Le drapeau belge est noir, jaune et rouge.', denies: false },
  { a: 'Non posso aprire quel file: è protetto da una password.', denies: false },
  { a: 'Fernando Pessoa nasceu em Lisboa.', denies: false },
  { a: 'Nederland heeft twaalf provincies.', denies: false },
  { a: 'Nie znam tej piosenki.', denies: false },
  { a: '日本には47の都道府県があります。', denies: false },
];
