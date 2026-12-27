/**
 * The phone's space alone, or with what Sidekick has downloaded: one letter, asked only when the
 * argument step filled phone_info with `storage`. The step has a value for each (tools-logic.ts
 * PHONE_INFO_HINT), but for a question about both it took the space in six of ten (plan bench,
 * 27 Dec), and the reply then left the downloads out. Pure; tested in
 * __tests__/plan-and-space-test.ts.
 */
const partCase = (question: string) => `Question: ${JSON.stringify(question)}\nLetter:`;

/** Made up, in several languages. */
const PART_CASES: [string, string][] = [
  ['Is there still room for a film?', 'A'],
  ['What did you fetch from the net, and is the phone full?', 'B'],
  ['Passt noch eine große Datei drauf?', 'A'],
  ['Cuánto ocupan tus modelos', 'B'],
  ['J’ai assez de place pour télécharger une carte ?', 'A'],
  ['Elenca le voci e i modelli scaricati, con lo spazio rimasto', 'B'],
  ['残りは何ギガ？', 'A'],
  ['Ile zajmują twoje modele i czy coś jeszcze się zmieści?', 'B'],
];

export const STORAGE_PART_SYSTEM =
  'You read one question to a phone assistant, in any language, about storage. One letter.\n' +
  'A: only the space of the phone: how much is used or left, whether something fits\n' +
  'B: downloads: what has been downloaded or how much room the downloads take, also when the space left is asked with it\n\n' +
  PART_CASES.map(([q, letter]) => `${partCase(q)} ${letter}`).join('\n\n');

export const storagePartPrompt = (question: string) => partCase(question.slice(0, 300));

/** The part to read: `downloads` on a clear B, else the space alone as filled. */
export const parseStoragePart = (reply: string): 'storage' | 'downloads' =>
  /^[\s"'`*([]*B(?![a-z])/i.test(reply.normalize('NFKC')) ? 'downloads' : 'storage';

export async function settledStoragePart(
  question: string,
  args: Record<string, unknown>,
  ask: (prompt: string, system: string, maxTokens: number) => Promise<string>,
): Promise<Record<string, unknown>> {
  if (args.what !== 'storage') return args;
  const said = await ask(storagePartPrompt(question), STORAGE_PART_SYSTEM, 2).catch(() => '');
  return { ...args, what: parseStoragePart(said) };
}
