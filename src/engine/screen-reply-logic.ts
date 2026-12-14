/**
 * Reply drafts from what is on screen ("reply to this message", "say yes and suggest 3pm"). The
 * model writes the draft from the screen's text; it is handed over by the clipboard, the share
 * sheet or the Sidekick keyboard, and never typed into the other app by anything (the service
 * has no way to). Pure. Tests: __tests__/screen-reply-test.ts.
 */

/** How a draft leaves Sidekick. All three need the user's own next tap. */
export type ReplyDelivery = 'clipboard' | 'share' | 'keyboard';

export const REPLY_DELIVERIES: readonly ReplyDelivery[] = ['clipboard', 'share', 'keyboard'];

/** The most of the conversation that goes to the model: the end of it, where the last message is. */
export const REPLY_CONTEXT_CHARS = 1800;

/** The visible conversation as the model reads it: its end, tidy, with the user's instruction. */
export function replyPrompt(screen: string, instruction: string): string {
  const t = screen.replace(/\s+\n/g, '\n').trim();
  const tail = t.length > REPLY_CONTEXT_CHARS ? `…${t.slice(-REPLY_CONTEXT_CHARS)}` : t;
  const how = instruction.trim() || 'Write a short, friendly reply to the last message.';
  return (
    `The text on my screen (a conversation, newest message last):\n${tail}\n\n` +
    `${how}\nWrite only the reply I would send, in my voice, with no explanation and no quotes.`
  );
}

/** The model's words as a draft: no quotes around it, no "Reply:" label, no chatty lead-in. */
export function cleanDraft(raw: string): string {
  let t = raw.trim();
  t = t.replace(/^(?:sure|okay|ok|certainly|of course)[!.,]?\s+/i, '');
  t = t.replace(/^(?:here(?:'|’)?s[^:\n]*|draft|reply)\s*[:\-]\s*/i, '').trim();
  const q = /^["“”'‘](.*)["“”'’]$/s.exec(t);
  if (q) t = q[1].trim();
  return t.slice(0, 1000);
}

/** The line shown with the draft, saying where it went and what the user does next. */
export function deliveryLine(how: ReplyDelivery): string {
  switch (how) {
    case 'clipboard':
      return 'Copied. Paste it into the message yourself, then send.';
    case 'share':
      return 'Pick the app to share it to; nothing is sent until you do.';
    case 'keyboard':
      return 'Or switch to the Sidekick keyboard and tap Insert reply.';
  }
}

/** The keyboard hands a waiting draft over only for a short time, and then forgets it. */
export const KEYBOARD_DRAFT_MS = 10 * 60_000;
