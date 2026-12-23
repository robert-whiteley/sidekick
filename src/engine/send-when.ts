/**
 * When a message or email is to go. The argument step sometimes leaves the time out ("Text Ana at
 * 14:32 that …" came back with no `at`, emulator run 51242392243), and the draft was then opened to
 * be sent at once. A request with words no argument holds is read once more for them; when it does
 * say a time, the person is asked, and nothing is sent or opened now (clarify-logic.ts).
 */
import { splitWhen } from '@/memory/followup-logic';
import { marksIn, plainText } from '@/memory/moment-words';

type Args = Record<string, unknown>;
type Ask = (prompt: string, system: string, maxTokens: number) => Promise<string>;

export const sendWhenPrompt = (question: string) =>
  `Request: ${JSON.stringify(question.slice(0, 400))}\nSend:`;

/** Made-up requests, in several languages: a time to send, a time inside the message, and none. */
export const SEND_WHEN_SYSTEM =
  'Someone asks to send a message or an email. Copy the words of the request that say when it is to be sent. A time that belongs to the message itself is not one. If the request does not say when to send it, write now.\n\n' +
  [
    ['Text Rosa at 3pm that the plumber is done', 'at 3pm'],
    ['Text Rosa that the plumber comes at 3pm', 'now'],
    ['Message Karl the door is open', 'now'],
    ['In twenty minutes email Dana that I am leaving', 'In twenty minutes'],
    ['Schreib Karl um halb neun, dass ich losfahre', 'um halb neun'],
    ['Schreib Karl, dass ich um halb neun losfahre', 'now'],
    ['Envoie un message à Rosa demain matin : bon anniversaire', 'demain matin'],
    ['Dis à Rosa que je passe demain matin', 'now'],
    ['Manda un mensaje a Dana a las siete y media diciendo que ya salgo', 'a las siete y media'],
    ['Scrivi a Karl che ci vediamo venerdì', 'now'],
    ['Stuur Rosa over een uur een bericht dat het eten klaar is', 'over een uur'],
    ['Napisz do Karla, że będę o ósmej', 'now'],
    ['明日の朝8時にローザに「おめでとう」と送って', '明日の朝8時に'],
    ['ローザに8時に着くと送って', 'now'],
  ]
    .map(([q, when]) => `${sendWhenPrompt(q)} ${when}`)
    .join('\n\n');

export const SEND_WHEN_TOKENS = 24;

/** The words the reply gives for when to send; null: now, or nothing of the request. */
export function parseSendWhen(reply: string, question: string): string | null {
  const said = reply.split('\n')[0].trim().replace(/^["'«「]+|["'»」.]+$/gu, ''); // prettier-ignore
  if (!said || /^(?:now|none)\b/i.test(said)) return null;
  return plainText(question).includes(plainText(said)) ? said : null;
}

const wordsOf = (s: string): string[] => plainText(s).match(/[\p{L}\p{M}\p{N}]+/gu) ?? [];
const UNSPACED = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Thai}]/u;

/**
 * Whether [question] may say a time that [args] do not hold: a day, a clock or a number that no
 * argument has, or several words in a row that none has. Without it nothing more is read.
 */
export function timeMayBeLost(question: string, args: Args): boolean {
  if (UNSPACED.test(question)) return true;
  const { at: _at, unsure: _unsure, ...rest } = args;
  const kept = Object.values(rest)
    .filter((v) => typeof v === 'string')
    .join(' ');
  const has = new Set(wordsOf(kept));
  const plain = plainText(question);
  const english = splitWhen(question).whenText;
  if (english && !wordsOf(english).every((w) => has.has(w))) return true;
  if (marksIn(question).some((m) => !wordsOf(plain.slice(m.a, m.b)).every((w) => has.has(w))))
    return true;
  if ((plain.match(/\p{Nd}+/gu) ?? []).some((n) => !has.has(n))) return true;
  let started = false;
  let run = 0;
  for (const w of wordsOf(question)) {
    if (has.has(w)) {
      started = true;
      run = 0;
    } else if (++run >= (started ? 3 : 4)) return true;
  }
  return false;
}

/** [args] of a message or email, marked `unsure: 'send'` when the time to send it was lost. */
export async function settledSend(
  tool: string,
  question: string,
  args: Args,
  ask: Ask,
): Promise<Args> {
  if (tool !== 'message' && tool !== 'email') return args;
  if (String(args.at ?? '').trim() || question.length > 400) return args;
  if (!timeMayBeLost(question, args)) return args;
  const reply = await ask(sendWhenPrompt(question), SEND_WHEN_SYSTEM, SEND_WHEN_TOKENS).catch(
    () => '',
  );
  return parseSendWhen(reply, question) ? { ...args, unsure: 'send' } : args;
}
