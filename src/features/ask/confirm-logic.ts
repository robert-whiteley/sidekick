/**
 * When something would be lost, ask first; for a harmless tap, never. Each of these says whether
 * the action needs a "are you sure" from what is running (pure; tested in
 * __tests__/chat-fixes-1210-test.tsx).
 */
import type { QueuedMessage } from './send-queue';

/**
 * Leaving Off the record drops what was said in it. Worth asking about only when work is still
 * going in it: an answer being written, a message waiting, or a task started in it (its result
 * is never kept, so leaving would lose it).
 */
export function leavingOffRecordLoses(o: {
  answering: boolean;
  queue: Pick<QueuedMessage, 'offRecord'>[];
  tasks: { offRecord: boolean; active: boolean }[];
}): boolean {
  return (
    o.answering || o.queue.some((m) => m.offRecord) || o.tasks.some((x) => x.active && x.offRecord)
  );
}

/**
 * Turning Context (Hearing or Seeing) off while a recording is still being read and saved
 * would cut it short.
 */
export const contextOffLoses = (o: { recordingSaving: boolean }): boolean => o.recordingSaving;

/** Leaving voice chat while an answer is being written or spoken stops that answer. */
export const leavingVoiceChatLoses = (o: {
  phase: 'idle' | 'thinking' | 'answering';
  speaking: boolean;
}): boolean => o.phase !== 'idle' || o.speaking;
