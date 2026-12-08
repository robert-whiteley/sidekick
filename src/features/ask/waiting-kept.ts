/**
 * Messages sent before Sidekick could start on them (the model still loading, or an answer
 * being written), and words typed and not sent, kept across a short absence: Back, or the phone
 * closing the app behind another one. The next open shows them again and asks the messages in
 * their order by itself. In the app's own settings store, where the chat's recent turns already
 * are (chat-state.ts); "Delete all my data" clears it with the rest. Logic: send-queue.ts.
 */
import SidekickNative from '../../../modules/sidekick-native';
import { errorLabel } from '@/engine/log';

import { draftFromKept, type QueuedMessage, waitingFromKept, waitingToKeep } from './send-queue';

export const WAITING_KEY = 'ask.waiting.v1';
export const DRAFT_KEY = 'ask.draft.v1';

/** The words in the box are written to the phone this long after the last key. */
export const DRAFT_KEEP_MS = 700;

let keptNow: string | null | undefined;

/** Keeps the waiting messages as they are now (written only when they changed). */
export function keepWaiting(queue: QueuedMessage[]) {
  const raw = waitingToKeep(queue);
  if (raw === keptNow) return;
  try {
    SidekickNative.kvSet(WAITING_KEY, raw);
    keptNow = raw;
  } catch (e) {
    console.log(`[ask] waiting messages not kept: ${errorLabel(e)}`);
  }
}

/** The messages kept by the last open that are still due an answer. */
export function keptWaiting(now = Date.now()): QueuedMessage[] {
  try {
    const raw = SidekickNative.kvGet(WAITING_KEY);
    if (!raw) return [];
    const kept = waitingFromKept(raw, now, (p) => {
      try {
        return SidekickNative.fileExists(p);
      } catch {
        return false;
      }
    });
    console.log(`[ask] ${kept.length} waiting messages from the last open`);
    return kept;
  } catch {
    return [];
  }
}

/** Keeps the words in the composer (the app is going behind another); empty clears them. */
export function keepDraft(text: string, now = Date.now()) {
  try {
    SidekickNative.kvSet(DRAFT_KEY, text.trim() ? JSON.stringify({ text, at: now }) : null);
  } catch {
    // Not kept: the words are still in the field while the app lives.
  }
}

/** The kept composer words, taken once. */
export function takeDraft(now = Date.now()): string {
  try {
    const raw = SidekickNative.kvGet(DRAFT_KEY);
    if (!raw) return '';
    SidekickNative.kvSet(DRAFT_KEY, null);
    return draftFromKept(raw, now);
  } catch {
    return '';
  }
}
