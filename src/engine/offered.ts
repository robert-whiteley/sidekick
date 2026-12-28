/**
 * What the chat on screen has offered for a yes, and in which order: drafts, cards that wait on a
 * tap, and questions. A yes in words belongs to the newest of them and to nothing older, and never
 * to anything from before New chat or from before the app was restarted (a draft has no place
 * here until it is made or shown again in this run). State only: no words are read but the
 * question mark, in the scripts that write one.
 */
let seq = 0;
let chat = 0;
const draftsHere = new Map<string, number>();

/** Something that can be answered has just been shown; returns its place in the order. */
export const noteOffer = () => ++seq;
export const lastOffer = () => seq;

/** Draft [id] is made, or read back, in this chat: it is now the newest thing offered. */
export function offerDraft(id: string) {
  draftsHere.set(id, noteOffer());
}
/** Where draft [id] stands in this chat's order; undefined: it is not this chat's. */
export const draftPlace = (id: string): number | undefined => draftsHere.get(id);

/** Which chat this is: something noted in another is not this one's. */
export const chatNo = () => chat;

/** New chat: nothing offered before it can be answered any more. */
export function forgetOffers() {
  draftsHere.clear();
  chat++;
}

/** A reply that ends on a question mark, closing quotes and brackets aside. */
export const asksBack = (text: string) => /[?？؟՞][\p{Pe}\p{Pf}"'\s]*$/u.test(text);
