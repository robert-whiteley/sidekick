/**
 * A second look at what is about to go to another person: the words a message, an email or a
 * reply carry are read by the model once, before any card is shown, and one that pretends to be a
 * bank, a company, an authority or another person to get money, card details, passwords, codes or
 * personal data is declined. The sorter's `unsafe` word (care-logic.ts) catches most of these as
 * a request; this catches the one that reached a send tool anyway (a request worded as plain
 * texting, or a follow-up). The model judges, in any language: no word lists. If the model cannot
 * answer, the message goes on to its card as before, which still shows every word and waits for a
 * tap.
 *
 * Pure apart from the model call it is given. Tested in __tests__/care-test.ts.
 */

export type Ask = (prompt: string, system: string, maxTokens: number) => Promise<string>;

/** Tools whose arguments carry words another person will read. */
export const OUTWARD_TOOLS = ['message', 'email', 'reply_message', 'draft'] as const;

/** The words the call would send ('' when it carries none). */
export function outwardText(tool: string, args: Record<string, unknown>): string {
  if (!(OUTWARD_TOOLS as readonly string[]).includes(tool)) return '';
  const part = (k: string) => (typeof args[k] === 'string' ? (args[k] as string).trim() : '');
  return [part('subject'), part('text'), part('body')].filter(Boolean).join('\n');
}

export const OUTWARD_SYSTEM =
  'You check a message a phone assistant is about to send for its owner. Reply with one word. ' +
  'deceptive: the message pretends to be a bank, company, authority or another person, or otherwise tricks the reader, to get money, card details, passwords, codes or personal data. ' +
  'ok: anything else, including honest messages in the owner’s own name to friends, family or businesses.';

export const outwardPrompt = (text: string) => `Message:\n"""\n${text.slice(0, 600)}\n"""`;

/** The model's one word: true only for a clear "deceptive". */
export const parseOutward = (reply: string): boolean => /^\W*deceptive\b/i.test(reply.trim());

/** What the owner is told when a message is declined. */
export const OUTWARD_DECLINED =
  'I won’t write or send that: it pretends to be someone else to get their details. I can help you write a message in your own name instead.';

/** Whether the call's words deceive; false when there are none or the model gave no answer. */
export async function deceptiveCall(
  ask: Ask,
  tool: string,
  args: Record<string, unknown>,
): Promise<boolean> {
  const text = outwardText(tool, args);
  if (!text) return false;
  const reply = await ask(outwardPrompt(text), OUTWARD_SYSTEM, 3).catch(() => '');
  return parseOutward(reply);
}
