/**
 * What an answer in the chat showed besides its words (its web sources, the buttons, a note from
 * memory, pictures) is kept with the saved exchange, so the chat comes back whole: after Android
 * recreates the screen (text size, language), and after the app was closed. The screen only holds
 * it in memory. What may come back and in which form: chat-logic.ts shownOf.
 */
import type { GivenNote } from '@/engine/answer-source';
import { errorLabel } from '@/engine/log';
import { onBarred, wordsMayGoOut } from '@/engine/outward-gate';
import { dropShownOffers, factIdOf, saveShown } from '@/memory/store';

import { type ChatMessage, type NoteRef, shownOf } from './chat-logic';

/**
 * [m] without an offer to search the web that the gate no longer lets out for [question]. The gate
 * forgets when the app closes, so a barred offer must not be on the phone to come back tappable.
 */
export function withoutBarredOffers(
  m: Partial<ChatMessage>,
  question: string,
): Partial<ChatMessage> {
  if (!m.webAsk?.question && !m.lookupOffer) return m;
  if (wordsMayGoOut(question, m.webAsk?.question, m.webAsk?.query)) return m;
  return { ...m, webAsk: undefined, lookupOffer: undefined };
}

/** Keeps what [m] shows with the saved exchange [id] (nothing saved: nothing kept). */
export function keepShown(id: number | undefined, m: Partial<ChatMessage>, question: string) {
  if (id == null) return;
  const part = shownOf(withoutBarredOffers(m, question));
  if (!Object.keys(part).length) return;
  void (async () => saveShown(id, part))().catch((e) =>
    console.log(`[chat] what the answer showed was not kept: ${errorLabel(e)}`),
  );
}

/** Which saved note [n] is: its own id, never its words, so a note deleted later stays deleted. */
export async function noteRef(n: GivenNote): Promise<NoteRef | undefined> {
  if ('moment' in n) return n.moment.id > 0 ? { moment: n.moment.id } : undefined;
  const fact = await factIdOf(n.fact).catch(() => undefined);
  return fact == null ? undefined : { fact };
}

// A request declined later bars its words and the name in it: earlier offers with them go too.
onBarred(() => {
  void (async () => dropShownOffers((words) => wordsMayGoOut(...words)))().catch((e) =>
    console.log(`[chat] barred offers not taken out: ${errorLabel(e)}`),
  );
});
