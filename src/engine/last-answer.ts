/**
 * The last answer shown in the chat, as text: said again by "repeat that" (quick-commands.ts)
 * and saved as a file by "save that as a PDF" (save-as.ts). State only.
 */
let last = '';

/**
 * The answer the person talked over, and how many answers have been given since. Asked to say the
 * last answer again after that, they mean the one cut off, not the newest: it is said once, for
 * the talk-over itself or the request right after it (phone, 27 Dec: the newest was repeated).
 */
let cut: { text: string; since: number } | null = null;

export function noteCutAnswer(text: string) {
  cut = text.trim() ? { text, since: 0 } : null;
}

/** An answer was given whole: a talk-over before it is one answer further back. */
export function answerGiven() {
  if (cut && ++cut.since > 1) cut = null;
}

/** What "say it again" says now, in place of [newest]: the answer cut off just before, once. */
export function takeCutAnswer(newest: string): string {
  const text = cut?.text;
  cut = null;
  return text ?? newest;
}

export function setLastAnswer(text: string) {
  if (text.trim()) last = text;
}

/** A new chat: "save that" and "repeat that" are not about the old one's answer. */
export function forgetLastAnswer() {
  last = '';
  cut = null;
}

export const lastAnswerText = () => last;
