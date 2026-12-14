/**
 * "Ask from the watch", the app's part (native: WearRelay.kt; docs/decisions/0012-wear-os.md).
 * A question from the watch goes into the one chat like a typed one, so the model decides what
 * to do with it through the same tools, and the words of its answer go back. Pure; tested in
 * __tests__/wear-relay-test.ts.
 */
import { t, tx } from '@/i18n';
import type { ChatTail } from './chat-bridge';

/** What goes back to the watch. */
export type WearReply = { status: 'answer' | 'failed'; text: string };

/** The longest the watch waits for an answer; after it the answer is only in the phone's chat. */
export const WEAR_ANSWER_MAX_MS = 3 * 60_000;

/** Said on the watch when no answer's words can be sent. */
export const WEAR_SEE_PHONE = tx('The answer is in Sidekick on your phone.');

/**
 * The reply for the watch's [question] from the end of the chat, or null while its answer is
 * still being written (or another message is in front of it). An answer with no words (a card,
 * a picture, one that was stopped) sends the watch to the phone.
 */
export function wearReplyFrom(tail: ChatTail, question: string): WearReply | null {
  if (tail.question?.text !== question) return null;
  const r = tail.reply;
  if (!r || r.pending) return null;
  const text = r.text.trim();
  if (r.failed || r.stopped || !text) return { status: 'failed', text: t(WEAR_SEE_PHONE) };
  return { status: 'answer', text };
}
