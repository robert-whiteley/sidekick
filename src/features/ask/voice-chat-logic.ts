/**
 * Voice chat (the conversational mode): what its one status line says, when an empty turn is
 * worth a notice, and how a forgotten chat ends. Pure; tested in __tests__/voice-chat-test.ts.
 */

/** Voice chat with nothing said for this long ends by itself (the mic is never open for ever). */
export const VOICE_CHAT_IDLE_MS = 2 * 60_000;

export type VoiceChatState = 'listening' | 'thinking' | 'speaking';

/**
 * The one status voice chat shows. The mic stays open all through (it hears you over the voice
 * too), so "listening" is what it is whenever Sidekick is neither writing nor speaking.
 */
export function voiceChatState(o: { busy: boolean; speaking: boolean }): VoiceChatState {
  return o.speaking ? 'speaking' : o.busy ? 'thinking' : 'listening';
}

/**
 * What a turn that the speech-to-text returned [finalText] for does, given the live words
 * [partialText] seen while it ran. The final text empty while words were seen live is a
 * recognition that worked (the words are asked); "I didn't catch that" is for a turn where
 * nothing was recognised at all, and never in voice chat, where silence is simply not a turn
 * (phone, build 32: the notice flashed before the answer to a question that was heard).
 */
export function turnOutcome(o: { finalText: string; partialText: string; voiceChat: boolean }): {
  ask: string | null;
  notice: 'miss' | null;
} {
  const final = o.finalText.trim();
  if (final) return { ask: final, notice: null };
  const partial = o.partialText.trim();
  if (partial) return { ask: partial, notice: null };
  return { ask: null, notice: o.voiceChat ? null : 'miss' };
}

/** Whether voice chat has been quiet (nothing heard, nothing answered) long enough to end. */
export const voiceChatIdle = (lastActiveAt: number, now: number): boolean =>
  now - lastActiveAt >= VOICE_CHAT_IDLE_MS;

/** An answer being read out, or finished and waiting for the voice behind the one before it. */
export type ReadOut = { id: string; q: string; text: string; momentId?: number };

/** A talk-over is told to the app (its own event) at most this long after the voice stopped. */
export const BARGE_EVENT_MS = 500;
