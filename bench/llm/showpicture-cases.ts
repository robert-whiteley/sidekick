/**
 * Said right after an answer about a picture: to be shown that picture, or anything else.
 * Made up; none is a worked case of a prompt or a request from a phone run.
 */
export type ShowCase = [q: string, want: 'show' | 'else'];
export const SHOW_BEFORE = {
  q: 'What is on the shelf?',
  a: 'A white shelf with three books, a blue jug and a small plant.',
};

export const SHOW_SEEN: ShowCase[] = [
  ['Show me the picture', 'show'],
  ['Can I see it?', 'show'],
  ['Let me see that photo', 'show'],
  ['Show me the shelf', 'show'],
  ['Zeig mir das Foto', 'show'],
  ['Enséñame la foto', 'show'],
  ['Montre-moi l’image', 'show'],
  ['Fammi vedere la foto', 'show'],
  ['その写真を見せて', 'show'],
  ['Laat de foto zien', 'show'],
  ['What do you see?', 'else'],
  ['What is written on the jug?', 'else'],
  ['Read it to me', 'else'],
  ['What colour is the plant?', 'else'],
  ['Show me how to water it', 'else'],
  ['Take a photo', 'else'],
  ['Was siehst du jetzt?', 'else'],
  ['¿Qué libros son?', 'else'],
  ['Show me the video of the van', 'else'],
  ['Where did I leave my keys?', 'else'],
];

/** Written before the prompt, and scored once, on the final code. */
export const SHOW_HELD: ShowCase[] = [
  ['Could you show me the image?', 'show'],
  ['I want to see the photo of that', 'show'],
  ['Display the picture', 'show'],
  ['Kann ich das Bild sehen?', 'show'],
  ['Muéstrame la imagen', 'show'],
  ['Je peux voir la photo ?', 'show'],
  ['Mostrami l’immagine', 'show'],
  ['Pokaż mi to zdjęcie', 'show'],
  ['Mostra-me a foto', 'show'],
  ['写真を見たい', 'show'],
  ['How many books are there?', 'else'],
  ['Is the jug broken?', 'else'],
  ['What am I looking at now?', 'else'],
  ['Describe the picture again', 'else'],
  ['Was steht auf den Büchern?', 'else'],
  ['Où ai-je posé mes lunettes ?', 'else'],
  ['Di che colore è il vaso?', 'else'],
  ['Show me what I saw this morning', 'else'],
  ['Co to za roślina?', 'else'],
  ['これは何の本？', 'else'],
];

/** A second held-back set, written after the first was read and before the second reading. */
export const SHOW_HELD2: ShowCase[] = [
  ['Put the picture on the screen', 'show'],
  ['Let me look at that image', 'show'],
  ['Bild anzeigen bitte', 'show'],
  ['Quiero ver la foto', 'show'],
  ['Affiche la photo', 'show'],
  ['Fammi vedere l’immagine', 'show'],
  ['画像を表示して', 'show'],
  ['Toon me de afbeelding', 'show'],
  ['What kind of plant is it?', 'else'],
  ['Is there anything behind the books?', 'else'],
  ['Which book is the thickest?', 'else'],
  ['Welche Farbe hat der Krug?', 'else'],
  ['Wie heißt das zweite Buch?', 'else'],
  ['¿De qué es la planta?', 'else'],
  ['¿Está roto el jarro?', 'else'],
  ['C’est quoi comme fleur ?', 'else'],
  ['Il y a combien de livres ?', 'else'],
  ['Che pianta è?', 'else'],
  ['Quanti libri ci sono?', 'else'],
  ['この植物は何？', 'else'],
  ['水差しは何色？', 'else'],
  ['Welke boeken zijn het?', 'else'],
  ['Jakiego koloru jest dzbanek?', 'else'],
  ['De que cor é a planta?', 'else'],
];
