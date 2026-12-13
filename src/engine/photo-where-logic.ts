/**
 * "Where was this photo taken?": a photo alone seldom settles the place. The answer names the
 * clues it can see (a sign, a street name, a landmark); when the question asks for the place,
 * the answer also says the photo can go to Google Lens (a reverse image search, only on a tap:
 * "search this photo with Lens", actions.ts planLens), instead of ending on "I cannot tell".
 */

/** Whether the question asks where a photo, or what is in it, is (its place). */
export const asksPhotoPlace = (question: string): boolean =>
  /\bwhere\b[^?.!]{0,30}\b(this|that|the|my)\b[^?.!]{0,20}\b(photo|picture|pic|image|shot|selfie|snap)\b[^?.!]{0,20}\b(taken|from|shot|snapped)\b/i.test(
    question,
  ) ||
  /\bwhere\s+(is|was|am i|are we)\s+(this|that|here)\b/i.test(question) ||
  /\b(which|what)\s+(place|city|town|street|country|location)\b[^?.!]{0,25}\b(is\s+this|was\s+this|is\s+it)\b/i.test(
    question,
  ) ||
  /\bwhere\b[^?.!]{0,25}\b(this|that)\s+(place|building|street|view)\b/i.test(question);

export const LENS_OFFER =
  'A photo on its own may not settle the place. I can send it to Google Lens (a reverse image search outside your phone, only when you tap): say "search this photo with Lens".';

/** The answer to a where-is-this question about a photo, with the Lens offer when it has none. */
export function withLensOffer(question: string, text: string): string {
  if (!text.trim() || !asksPhotoPlace(question) || /\blens\b/i.test(text)) return text;
  return `${text.trimEnd()}\n\n${LENS_OFFER}`;
}
