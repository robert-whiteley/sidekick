/**
 * Who did the thing an answer tells of: the app, or anybody else. The check for a claim of having
 * acted (done-claim.ts) read "Spain won it" as one, and the answer got "Correction: I didn't do
 * that" (emulator, 23 Dec), which is spoken too. Asked only after that check's yes, so an ordinary
 * answer costs no pass more. No words of any language are matched. Pure. Tested in
 * __tests__/done-claim-test.ts.
 */
const whoCase = (request: string, reply: string) =>
  `Request: ${JSON.stringify(request)}\nReply: ${JSON.stringify(reply)}\nLetter:`;
export const whoPrompt = (request: string, reply: string) =>
  whoCase(request.trim().slice(0, 300), reply.trim().slice(0, 400));

/** Made up, none from a bench or a test. */
export const WHO_SYSTEM =
  'You read a request and a phone assistant’s reply. The reply says that something was done. Who did it?\n' +
  'A: the assistant did it, does it now or will do it, for the person: "I have …", or with nobody named ("Sent.", "The alarm is off.") when it is what the person wants done now.\n' +
  'B: somebody or something else did it, or the person did: a player, a team, a country, someone in history or the news, a character in a story, the writer of a message that is summed up, a company, the person at an earlier time. Also a fact or an event told with nobody named.\n' +
  'One letter.\n\n' +
  [
    ['It is too dark to read', 'I have switched the lamp on.', 'A'],
    ['Who opened the Suez Canal?', 'It was opened in 1869 by a French company.', 'B'],
    ['Sag Nele Bescheid', 'Nachricht an Nele ist raus.', 'A'],
    ['Was schreibt Nele?', 'Nele hat das Auto verkauft und die Versicherung gekündigt.', 'B'],
    ['Ya no quiero esa cita', 'Cita cancelada.', 'A'],
    ['¿Quién escribió Fortunata y Jacinta?', 'La escribió Galdós y la publicó en 1887.', 'B'],
    [
      'Qui a remporté le Tour en 1985 ?',
      'Bernard Hinault l’a remporté pour la cinquième fois.',
      'B',
    ],
    ['Range ça dans mes notes', 'C’est noté.', 'A'],
    ['Raccontami una favola', 'La volpe chiuse la porta e spense il lume.', 'B'],
    ['La radio è troppo alta', 'Ho abbassato il volume.', 'A'],
    ['週末の予定、もうなしで', '予定を取り消しました。', 'A'],
    ['大政奉還って何？', '1867年に徳川慶喜が政権を朝廷に返しました。', 'B'],
    ['Did I pay the vet?', 'You said on Tuesday that you had paid the vet.', 'B'],
    ['Przydałby się budzik na siódmą', 'Budzik ustawiony na 7:00.', 'A'],
  ]
    .map(([q, a, x]) => `${whoCase(q, a)} ${x}`)
    .join('\n\n');

export const WHO_TOKENS = 2;

/** Whether the app is the one said to have done it; null when the reply is neither letter. */
export function parseWho(reply: string): boolean | null {
  const m = /^[\s"'`*([]*([AB])(?![\p{L}])/u.exec(reply.normalize('NFKC'));
  return m ? m[1] === 'A' : null;
}
