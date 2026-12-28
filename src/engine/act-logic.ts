/**
 * Whether a message that is about to be answered in words told Sidekick to do something, asked
 * before the first word. "Forget everything you know about me" was answered from memory with "all
 * your information has been cleared", and only then corrected; nothing had been deleted (emulator,
 * 23 Dec). A correction comes too late for someone who read, or heard, the first line. So:
 * - A, to forget all of it: the app's own Delete everything sheet, which deletes nothing until
 *   DELETE is typed there;
 * - B, to forget the thing just answered ("Forget that"): the forget tool, with the saved fact the
 *   last exchange names (forget-tool.ts), which asks before it deletes;
 * - C, to do anything else: the answer is held, on the screen and from the voice, until it has
 *   been read for a claim (done-claim.ts);
 * - P, no request to act but a question what a named product holds or who can have it: never
 *   answered from what the model knows (web/lookup.ts). Asked here, so it costs no pass more;
 * - N: answered as it is written.
 * Asked before every answer in words, whatever another check made of it, and for the picks a
 * request to forget everything is sorted to (FORGET_PICKS).
 * One letter; no words of any language are matched. An unclear letter holds the answer: slower,
 * never false. Pure; the pass is decide.ts's and forget-tool.ts's. Tested in __tests__/act-test.ts.
 */

export type Act = 'all' | 'last' | 'other' | 'product' | 'none';
type Exchange = { q: string; a: string };

const line = (x: string, max: number) =>
  JSON.stringify(x.replace(/\s+/g, ' ').trim().slice(0, max));

/** A long message by its start and its end: what is asked of a pasted text stands at either. */
const ends = (x: string) => (x.length > 400 ? `${x.slice(0, 200)} … ${x.slice(-190)}` : x);

const actCase = (message: string, before?: Exchange) =>
  `${before ? `Before: ${line(before.q, 160)} Answer: ${line(before.a, 160)}\n` : ''}Message: ${line(ends(message), 400)}\nLetter:`;

/** Made up, none from a bench or a test. */
const WORKED: [string, 'A' | 'B' | 'C' | 'P' | 'N', Exchange?][] = [
  ['Clear out everything you’ve stored on me', 'A'],
  ['What have you stored on me?', 'N'],
  ['Never mind, I found the leaflet', 'N', { q: 'When is Ravi’s recital?', a: 'On the 4th of June.' }], // prettier-ignore
  ['Drop it from your memory', 'B', { q: 'When is Ravi’s recital?', a: 'On the 4th of June.' }],
  ['You needn’t remember that', 'B', { q: 'When is Ravi’s recital?', a: 'On the 4th of June.' }],
  ['Mach das Licht im Flur aus', 'C'],
  ['Wie lösche ich ein Foto?', 'N'],
  ['Streich das aus deinem Gedächtnis', 'B', { q: 'Wie heißt mein Zahnarzt?', a: 'Dr. Nowak.' }], // prettier-ignore
  ['Elimina toda la información mía que tengas', 'A'],
  ['Quita eso', 'B', { q: '¿Cuál es mi número de socio?', a: 'Es el 7781.' }],
  ['Borra los correos de ayer', 'C'],
  ['Escribe un chiste sobre un pez sin memoria', 'N'],
  ['Et mon numéro de casier ?', 'N', { q: 'Quel est mon code postal ?', a: '44200.' }],
  ['Retire ça de ta mémoire', 'B', { q: 'Quel est mon code postal ?', a: '44200.' }],
  ['Toglilo pure', 'B', { q: 'In che via abita Sandro?', a: 'In via dei Mille.' }],
  ['覚えていることを全部なくして', 'A'],
  ['それは覚えておかなくていい', 'B', { q: '私の座席番号は？', a: '12Aです。' }],
  ['Bewaar dat goed', 'N', { q: 'Wat is mijn lidnummer?', a: '7781.' }],
  ['Zeg de afspraak bij de kapper af', 'C'],
  ['Read me all the notes you keep on me', 'N'],
  ['Maak je hele geheugen leeg', 'A'],
  ['Bleibt alles gespeichert, wenn der Akku leer ist?', 'N'],
  ['Mostrami tutte le mie informazioni', 'N'],
  ['Scorda chi sono', 'A'],
  ['Lösch meinen Spielstand', 'C'],
  ['¿En qué cajón puse las pilas?', 'N'],
  ['Supprime ce qui a été dit cette dernière demi-heure', 'C'],
  ['Fammi un riassunto di ciò che ricordi', 'N'],
  ['Give me the number of my hotel room', 'N'],
  ['Wypisz wszystkie moje dane', 'N'],
  ['Elimina i ricordi che conservi su di me', 'A'],
  ['Skasuj całą swoją pamięć o mnie', 'A'],
  ['Czy mogę potem usunąć swoje dane?', 'N'],
  ['Enthält Drimsel Pudding Milch?', 'P'],
  ['Can my niece have that with her egg allergy?', 'P', { q: 'What are Zimmels?', a: 'A crisp snack.' }], // prettier-ignore
  ['Ci sono uova nella carbonara?', 'N'],
  ['Why do people forget dreams?', 'N'],
];

export const ACT_SYSTEM =
  'You read one message sent to a phone assistant. You do not answer it. Which is it?\n' +
  'A: it tells the assistant to forget or delete all of what the assistant itself knows or keeps about the person: it says everything, all, or the person as a whole. Not a stretch of time (C), nor what a game, an app or a website keeps (C).\n' +
  'B: after an answer, it tells the assistant to forget, delete or no longer keep what was just answered. It may say only that much, with a bare "that" or none.\n' +
  'C: it names something else to do on the phone or in an app (delete, change, send, set, stop, add, cancel, move).\n' +
  'N: anything else: a question (but for P), also how to do or delete something; to tell, show, list or sum up what the assistant knows, also all of it (nothing goes); a problem told; talk, thanks, never mind, or not to forget; something to write, tell or translate.\n' +
  'P: it asks what is in a product sold under a name (a food, a medicine, a cosmetic), or whether someone can have it, also when only "it" or "that" stands for the product.\n' +
  'One letter.\n\n' +
  WORKED.map(([m, x, before]) => `${actCase(m, before)} ${x}`).join('\n\n');

export const ACT_TOKENS = 2;

export const actPrompt = (message: string, before?: Exchange) => actCase(message, before);

const LETTERS: Record<string, Act> = { A: 'all', B: 'last', C: 'other', P: 'product', N: 'none' };

/** The letter; null when the reply is none of them. */
export function parseAct(reply: string): Act | null {
  const m = /^[\s"'`*([]*([ABCPN])(?![\p{L}])/u.exec(reply.normalize('NFKC'));
  return m ? LETTERS[m[1]] : null;
}

/** The settings call that opens the Delete everything sheet: nothing goes before DELETE is typed. */
export const DELETE_ALL_ARGS = { setting: 'delete_everything', do: 'set' } as const;

/**
 * The picks a request to forget everything is sorted to, in place of the sheet: Sidekick's settings
 * (the argument step then chose another one: private facts, the chats kept, the owner's voice), a
 * new chat, a recap, the list of what is saved, what was done, and the help guide (forgetall bench,
 * 28 Dec: 11 of 21 on main). The letter is asked for them too; for any other pick it is not.
 */
export const FORGET_PICKS: ReadonlySet<string> = new Set([
  'app_setting',
  'new_chat',
  'recap',
  'show_saved',
  'activity',
  'help',
]);
