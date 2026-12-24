/**
 * Whether a call or message says who it goes to. The argument step must write a recipient, so
 * "text him" with nobody named before gave a card "To: him" with Send, and a question whether the
 * app can phone people a card "To: people" (emulator, 24 Dec). Asked only about a recipient that
 * is no contact, no number and nobody the chat named (fill-call.ts): one letter, in any language.
 * Pure apart from the model; tested in __tests__/who-named-test.ts, on the model in
 * bench/llm/whonamed.ts.
 */
type Ask = (prompt: string, system: string, maxTokens: number) => Promise<string>;

export type WhoNamed = 'named' | 'nobody' | 'can';

const LETTERS: Record<string, WhoNamed> = { A: 'named', B: 'nobody', C: 'can' };

export const whoNamedPrompt = (question: string, to: string) =>
  `Request: ${JSON.stringify(question.slice(0, 300))}\nTo: ${JSON.stringify(to.slice(0, 60))}\nLetter:`;

/** Made-up requests, in several languages. */
export const WHO_NAMED_SYSTEM =
  'Someone speaks to a phone assistant about a call or a message. Say whether "To" tells who gets it, with one letter.\n' +
  'A: it names one: a name, a nickname, a family member, a job, a company, a shop\n' +
  'B: it names nobody: it only points at someone (him, her, them), or is just anyone (someone, people), or is the request again with no name in it\n' +
  'C: the request asks whether the assistant is able to call or write at all, and wants no call or message now\n\n' +
  [
    ['Phone Oskar', 'Oskar', 'A'],
    ['Text him I am on my way', 'him', 'B'],
    ['Can you make phone calls to people?', 'people', 'C'],
    ['Can you call my sister?', 'my sister', 'A'],
    ['Sag ihr, dass es regnet', 'ihr', 'B'],
    ['Ruf meinen Zahnarzt an', 'meinen Zahnarzt', 'A'],
    ['Écris à quelqu’un que je suis là', 'quelqu’un', 'B'],
    ['Tu peux envoyer des messages ?', 'quelqu’un', 'C'],
    ['Llama a la peluquería', 'la peluquería', 'A'],
    ['Llámala', 'ella', 'B'],
    ['Schreib ihnen mal', 'Schreib ihnen mal', 'B'],
    ['Richiamala', 'Richiamala', 'B'],
    ['Phone Oskar back', 'Phone Oskar back', 'A'],
    ['彼女にメールして', '彼女', 'B'],
    ['お父さんに電話して', 'お父さん', 'A'],
    ['Umiesz wysyłać wiadomości?', 'ktoś', 'C'],
    ['Di a Dana che arrivo', 'Dana', 'A'],
  ]
    .map(([q, to, x]) => `${whoNamedPrompt(q, to)} ${x}`)
    .join('\n\n');

export const WHO_NAMED_TOKENS = 3;

export function parseWhoNamed(reply: string): WhoNamed | null {
  const m = /^\W*(?:Letter\s*:\s*)?([A-C])(?!\p{L})/u.exec(reply.trim());
  return m ? LETTERS[m[1]] : null;
}

const letters = (s: string) =>
  s
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();

/**
 * Whether [to] names someone in [question]; null when unread (the call then goes on as before).
 * The whole request copied in as the recipient ("Ruf ihn an") names nobody, whatever the letter.
 */
export async function whoNamed(question: string, to: string, ask: Ask): Promise<WhoNamed | null> {
  // Written with no word at all ("..."): nobody, and nothing to ask the model.
  if (!letters(to)) return 'nobody';
  const said = parseWhoNamed(
    await ask(whoNamedPrompt(question, to), WHO_NAMED_SYSTEM, WHO_NAMED_TOKENS).catch(() => ''),
  );
  return said === 'named' && letters(to) === letters(question) ? 'nobody' : said;
}
