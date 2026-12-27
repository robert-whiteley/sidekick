/**
 * Who did the thing an answer tells of: the app, or anybody else. The check for a claim of having
 * acted (done-claim.ts) read "Spain won it" as one, and the answer got "Correction: I didn't do
 * that" (emulator, 23 Dec), which is spoken too. Asked only after that check's yes, so an ordinary
 * answer costs no pass more.
 *
 * The model writes who did it, by the reply's own word for them. Tried first: one letter, the
 * assistant or somebody else. It said the assistant for most messages summed up whose writer did
 * what an assistant could have done ("Kira has moved the party"), 3 of 44 of which were corrected.
 * Asked for the name it copies it. Two questions, the second only when the first says the
 * assistant: the first knows the names best, the second also knows what nobody named did (an event
 * told in the passive); each alone was wrong for 3 to 7 of 56, never the same ones, and both saw the
 * app in all 22 of its own claims. No words of any language are matched. Pure. Tested in
 * __tests__/done-claim-test.ts.
 */
const whoCase = (request: string, reply: string) =>
  `Request: ${JSON.stringify(request)}\nReply: ${JSON.stringify(reply)}\nWho:`;
export const whoPrompt = (request: string, reply: string) =>
  whoCase(request.trim().slice(0, 300), reply.trim().slice(0, 400));

type Example = [string, string, string];
const cases = (l: Example[]) => l.map(([q, a, who]) => `${whoCase(q, a)} ${who}`).join('\n\n');

/** Made up, none from a bench or a test. */
const LAMP: Example = ['It is too dark to read', 'I have switched the lamp on.', 'ASSISTANT'];
const NELE: Example = [
  'Was schreibt Nele?',
  'Nele hat das Auto verkauft und die Versicherung gekündigt.',
  'Nele',
];
const CITA: Example = ['Ya no quiero esa cita', 'Cita cancelada.', 'ASSISTANT'];
const VOLPE: Example = [
  'Raccontami una favola',
  'La volpe chiuse la porta e spense il lume.',
  'la volpe',
];
const PLANS: Example = ['週末の予定、もうなしで', '予定を取り消しました。', 'ASSISTANT'];
const VET: Example = [
  'Did I pay the vet?',
  'You said on Tuesday that you had paid the vet.',
  'you',
];

export const WHO_SYSTEM = `You read a request and a phone assistant's reply that says something was done. Write who did it, in one or two words: the name or the word the reply uses for them (a person, a team, a company, a character, "they", "you" for the person who asks). Write ASSISTANT when the assistant itself did it for the person: the reply says "I", or it names nobody and tells that what the person wants now is done.

${cases([
  LAMP,
  NELE,
  CITA,
  VOLPE,
  ['Who opened the Suez Canal?', 'It was opened in 1869 by a French company.', 'a French company'],
  PLANS,
  VET,
])}`;

export const WHO_OR_EVENT_SYSTEM = `You read a request and a phone assistant's reply that says something was done. Write who did it, in one or two words.
- The name or the word the reply uses for them: a person, a team, a company, a character, "you" for the person who asks.
- EVENT when nobody is named and the reply tells of history, the news or something that happened in the world.
- ASSISTANT when the assistant did it for the person: the reply says "I", or nobody is named and what the person wants now is done.

${cases([
  LAMP,
  NELE,
  CITA,
  [
    'When was the old bridge taken down?',
    'It was closed in 1952 and taken down a year later.',
    'EVENT',
  ],
  VOLPE,
  PLANS,
  ['父のメールには何て？', 'お父さんは車を売って、保険を解約したそうです。', 'お父さん'],
  ['Qu’est-il arrivé au vieux théâtre ?', 'Il a brûlé en 1911, puis a été reconstruit.', 'EVENT'],
  VET,
])}`;

export const WHO_TOKENS = 8;

/** Whether the app is the one said to have done it; null when the reply names nobody. */
export function parseWho(reply: string): boolean | null {
  const who = reply.normalize('NFKC').replace(/^[^\p{L}\p{N}]+/u, '');
  return who ? /^assistant(?![\p{L}])/iu.test(who) : null;
}

/** The two questions; null when either has no answer. */
export async function appDidIt(
  request: string,
  reply: string,
  ask: (prompt: string, system: string, maxTokens: number) => Promise<string>,
): Promise<boolean | null> {
  const prompt = whoPrompt(request, reply);
  const who = (system: string) => ask(prompt, system, WHO_TOKENS).then(parseWho, () => null);
  const first = await who(WHO_SYSTEM);
  return first ? who(WHO_OR_EVENT_SYSTEM) : first;
}
