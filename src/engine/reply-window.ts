/**
 * The reply window: after anything Sidekick says or shows in the chat (an answer, a card, a
 * draft, a question of its own), the owner's next line is heard as said to it, with no wake
 * word. Natively it is the follow-up window (Turns.kt): the end of Sidekick's voice opens it,
 * and `listenForReply` opens it when nothing is said aloud. Whether the line really was for
 * Sidekick is the model's call (decide-logic.ts REPLY_IGNORE_LINE), never a word rule.
 *
 * This is the one rule for when the app opens it itself. Pure; tested.
 */
export type ReplyWindowState = {
  /** Android only: the iPhone has no microphone loop to hear a reply with. */
  android: boolean;
  /** Sidekick is saying it aloud: the end of its voice opens the window by itself. */
  spoken: boolean;
  /** The request was said (wake word, a reply, the mic button, a voice entry point). */
  voiced: boolean;
  /** Listen is on: the microphone is open already, so hearing a reply turns nothing on. */
  listening: boolean;
};

/**
 * Whether the app opens the window now. Not after a typed request with Listen off: that would
 * switch the microphone on when nobody asked for it.
 */
export function opensReplyWindow(s: ReplyWindowState): boolean {
  return s.android && !s.spoken && (s.voiced || s.listening);
}

/** Why it was not opened, for the log. */
export function replyWindowLabel(s: ReplyWindowState): string {
  if (!s.android) return 'not on this phone';
  if (s.spoken) return 'opens when the voice ends';
  if (opensReplyWindow(s)) return s.listening ? 'opened (Listen on)' : 'opened (asked aloud)';
  return 'not opened (typed, Listen off)';
}
