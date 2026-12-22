/**
 * The last answer shown in the chat, as text: said again by "repeat that" (quick-commands.ts)
 * and saved as a file by "save that as a PDF" (save-as.ts). State only.
 */
let last = '';

export function setLastAnswer(text: string) {
  if (text.trim()) last = text;
}

/** A new chat: "save that" and "repeat that" are not about the old one's answer. */
export function forgetLastAnswer() {
  last = '';
}

export const lastAnswerText = () => last;
