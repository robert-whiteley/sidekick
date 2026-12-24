/**
 * A question about a medicine is answered from a source about that medicine or not at all
 * (product.ts). The sorter often takes one for a plain question, and the model then answered from
 * memory, and wrong (brands bench, 22 Dec). In any language: no word or brand lists. The words
 * only; askWithLookup asks. Tested in __tests__/product-source-test.ts.
 */
/**
 * Goes before the answer prompt's web part (askWithLookup), only for a message the harm check read
 * as about a medicine (care-logic.ts HARM_SYSTEM M): about 0.55 s on a Pixel 5, which no other
 * message pays. In the chat's fixed prompt instead it cost nothing and was not followed (4 of 120
 * product questions against 118; 24 Dec). It is said too easily, so the product pass then names
 * the product (product-logic.ts PRODUCT_SYSTEM).
 */
export const LABEL_HINT =
  'If the message asks about a medicine, a vitamin, a name you do not know that someone takes, or ' +
  'what is in a branded food, do not answer: reply with only the word LABEL.\n';

/** In its place when no product is named, and beside general sources: they may be about another. */
export const SAFE_HINT =
  'Never say what a medicine, vitamin, remedy or branded food is for, does or contains, how much ' +
  'of it to take, or who may have it: say you cannot tell that reliably, and that the leaflet or ' +
  'the label, a pharmacist or the maker can. Anything else you answer as usual.\n';

/** The model asked for the check (LABEL_HINT). */
export const requestsLabel = (text: string) => /(?:^|[^\p{L}])LABEL(?!\p{Ll})/u.test(text);
