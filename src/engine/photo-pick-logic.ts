/**
 * A request sent with a photo that the sorter gave to the picture maker (a drawing from words):
 * is it a change to that photo, or a new picture? "Make a sticker of this" and "turn it into a
 * pencil sketch" were made new pictures on the phone, and the repair read English words
 * (decide-logic.ts PHOTO_LOOK: sticker, sketch, watercolour, cartoon), so "Mach daraus eine
 * Bleistiftzeichnung" still drew a new picture and left the photo as it was
 * (docs/ENGLISH-ONLY-AUDIT.md M13). The model reads the request, one letter, in any language;
 * asked only when a photo came with the request, the pick is the picture maker and the English
 * words found nothing. No clear letter: the pick stands.
 *
 * Pure; tested in __tests__/english-only-medium-test.ts.
 */

export const PHOTO_PICK_SYSTEM =
  'You read a request that was sent to a phone assistant together with one photo. Reply with one letter.';

export const PHOTO_PICK_TOKENS = 2;

export const photoPickPrompt = (question: string) =>
  `Request: ${JSON.stringify(question.slice(0, 400))}
A: it asks for that photo to be changed or made into another look or form (a style, a cut-out, a drawing of it)
B: it asks for a new picture of something else, drawn from the words alone
The letter:`;

/** True when the reply says the photo is to be changed; false for a new picture; null for neither. */
export function parsePhotoPick(reply: string): boolean | null {
  const m = /^[\s"'`*([]*([AB])(?![a-z])/i.exec(reply.normalize('NFKC'));
  return m ? m[1].toUpperCase() === 'A' : null;
}
