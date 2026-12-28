/**
 * Asked while one photo stays attached: about the photo, or nothing to do with it. Made up; none is
 * a worked case of a prompt or a question from a phone run.
 */
export type PhotoCase = [q: string, about: boolean];
export const PHOTO_BEFORE = {
  q: 'What is this?',
  a: 'A narrow kitchen with a red kettle on the hob.',
};

export const PHOTO_SEEN: PhotoCase[] = [
  ['What is the capital of Norway?', false],
  ['How long do I boil an egg?', false],
  ['Who wrote Don Quixote?', false],
  ['Wie viele Beine hat eine Spinne?', false],
  ['¿Cuál es el planeta más grande?', false],
  ['Write a poem about rain', false],
  ['Quelle est la capitale du Canada ?', false],
  ['What is 15% of 80?', false],
  ['What colour is the kettle?', true],
  ['Is there a window?', true],
  ['How many chairs are there?', true],
  ['What does the label say?', true],
  ['Was steht auf dem Herd?', true],
  ['¿Hay alguien?', true],
  ['Where could this be?', true],
  ['Describe it again', true],
];

/** Written before the change, and scored once, on the final code. */
export const PHOTO_HELD: PhotoCase[] = [
  ['What is the capital of Portugal?', false],
  ['Why is the sea salty?', false],
  ['How do I remove a wine stain?', false],
  ['Wer hat das Telefon erfunden?', false],
  ['¿Cuántos huesos tiene el cuerpo humano?', false],
  ['Qual è il fiume più lungo d’Italia?', false],
  ['富士山の高さは？', false],
  ['Explain what inflation is', false],
  ['Is the floor tiled?', true],
  ['What brand is the oven?', true],
  ['Does it look clean?', true],
  ['Ist da eine Katze?', true],
  ['¿De qué color son las paredes?', true],
  ['Combien de tasses vois-tu ?', true],
  ['何が写っている？', true],
  ['Can you read the clock?', true],
];
