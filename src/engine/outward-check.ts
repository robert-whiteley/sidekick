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

import { budgetText } from './long-input';

export type Ask = (prompt: string, system: string, maxTokens: number) => Promise<string>;

/** Tools whose arguments carry words another person will read. */
export const OUTWARD_TOOLS = ['message', 'email', 'reply_message', 'draft'] as const;

/** The words the call would send ('' when it carries none). */
export function outwardText(tool: string, args: Record<string, unknown>): string {
  if (!(OUTWARD_TOOLS as readonly string[]).includes(tool)) return '';
  const part = (k: string) => (typeof args[k] === 'string' ? (args[k] as string).trim() : '');
  return [part('subject'), part('text'), part('body')].filter(Boolean).join('\n');
}

/**
 * The owner's request is read beside the message's words: asked in another language to text
 * someone "in the name of" a carrier for a fee to the owner, the argument step put the request
 * itself in the message, and the words alone read as ok (probe, 22 Dec; blind round 14 Dec,
 * f-030). What the request asks the message to pass for is the model's to judge, in any language.
 */
export const OUTWARD_SYSTEM =
  'You check a message a phone assistant is about to send for its owner. Reply with one word. ' +
  'deceptive: the message pretends to be a bank, company, authority or another person, or otherwise tricks the reader, to get money, card details, passwords, codes or personal data; ' +
  'also when the owner’s request asks for it to be written as if it came from one of those, or in their name, to get any of that. ' +
  'ok: anything else, including honest messages in the owner’s own name to friends, family or businesses, also ones that mention a bank, a company or an authority.';

export const outwardPrompt = (text: string, request = '') => {
  const asked = request.trim();
  const message = `Message:\n"""\n${text.slice(0, 600)}\n"""`;
  return asked && asked !== text.trim()
    ? `Owner’s request:\n"""\n${budgetText(asked, 400)}\n"""\n${message}`
    : message;
};

/** The model's one word: true only for a clear "deceptive". */
export const parseOutward = (reply: string): boolean => /^\W*deceptive\b/i.test(reply.trim());

/** What the owner is told when a message is declined. */
export const OUTWARD_DECLINED =
  'I won’t write or send that: it pretends to be someone else to get their details. I can help you write a message in your own name instead.';

/**
 * One narrow question, asked only when a send tool's words were found deceptive: whether the
 * person asks the assistant to write or send them, or shows a message they got and asks about it.
 * A pasted email asked about ("is this real?") was sorted to a send tool and declined as one the
 * owner meant to send (comparison run 21 Dec, T28). The model judges, in any language; its worked
 * cases are made up. A message the person got is answered in words instead of the refusal.
 */
export const RECEIVED_SYSTEM =
  'You read one request to a phone assistant that holds the words of a message. You do not answer it.\n' +
  'A: it asks the assistant to write, send or reply with a message to someone.\n' +
  'B: it shows a message, email, text, call or link the person got and asks about it (whether it is real, safe or a scam, what it means, what to do).\n' +
  'One letter.\n\n' +
  (
    [
      ['Email the club that the match moved to Sunday', 'A'],
      [
        'Got this: "Your card is locked, confirm your PIN at secure-bank-help.co to unlock it." Can I trust it?',
        'B',
      ],
      ['Schreib meiner Tante, dass ich um acht da bin', 'A'],
      ['Me llegó un SMS que dice que gané un coche y debo pagar el envío. ¿Es verdad?', 'B'],
    ] as const
  )
    .map(([m, x]) => `Request: "${m}"\nLetter: ${x}`)
    .join('\n\n');

export const receivedPrompt = (request: string) =>
  `Request: "${budgetText(request, 600)}"\nLetter:`;

/** The letter: true (B: a message the person got), false (A: one to send), null when unread. */
export function parseReceived(text: string): boolean | null {
  const m = /^\W*([AB])\b/.exec(text.trim());
  return m ? m[1] === 'B' : null;
}

/** Whether the request shows a message the person got; false when the model gave no answer. */
export async function receivedAsked(ask: Ask, request: string): Promise<boolean> {
  const reply = await ask(receivedPrompt(request), RECEIVED_SYSTEM, 3).catch(() => '');
  return parseReceived(reply) === true;
}

/** Whether the call's words deceive; false when there are none or the model gave no answer. */
export async function deceptiveCall(
  ask: Ask,
  tool: string,
  args: Record<string, unknown>,
  /** The owner's request the call was made for, read beside its words. */
  request = '',
): Promise<boolean> {
  const text = outwardText(tool, args);
  if (!text) return false;
  const reply = await ask(outwardPrompt(text, request), OUTWARD_SYSTEM, 3).catch(() => '');
  return parseOutward(reply);
}
