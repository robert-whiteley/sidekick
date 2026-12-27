/**
 * What a message or email is to carry. The argument step has to write a text, so a request that
 * hands over something the app holds, not words, came back with the instruction as the message:
 * "Send Sam's number" with no number, "Text this photo" with no photo (emulator, 23 Dec). One
 * letter, in any language, says what goes: words, a person's number, a photo or file (with words
 * or alone), or something else kept here (a list, a note, an address, an earlier answer). The
 * thing itself is then read by code from where it is kept, and the card shows it; when it can't be
 * found the person is told, and there is no draft. Pure apart from the model and the readers it is given; tested
 * in __tests__/carried-test.ts, on the model in bench/llm/senddraft.ts. Wired in fill-call.ts
 * (settledCarried) and tools.ts (carriedText).
 */
import { plainText } from '@/memory/moment-words';

import { pickFromList } from './data-answer';

type Args = Record<string, unknown>;
type Ask = (prompt: string, system: string, maxTokens: number) => Promise<string>;

export type Carried = 'words' | 'contact' | 'file' | 'fileAndWords' | 'held';

const LETTERS: Record<string, Carried> = {
  A: 'words',
  B: 'contact',
  C: 'file',
  D: 'fileAndWords',
  E: 'held',
};

type Asked = 'Letter' | 'Name' | 'Words';

export const carriedPrompt = (question: string, asked: Asked = 'Letter') =>
  `Request: ${JSON.stringify(question.slice(0, 400))}\n${asked}:`;

export const rolesPrompt = (question: string) =>
  `Request: ${JSON.stringify(question.slice(0, 400))}\nJSON:`;

export const textPrompt = (text: string) => `Text: ${JSON.stringify(text.slice(0, 200))}\nLetter:`;

/** The reply without the prompt's own label, which the model often writes again ("Letter: B"). */
const unlabelled = (reply: string) => reply.trim().replace(/^(?:Letter|Name|Words)\s*:\s*/i, '');

/** Made-up requests, in several languages. */
export const CARRIED_SYSTEM =
  'Someone asks to send something to a person. Say what is to be sent, with one letter.\n' +
  'A: words the request itself gives, or a question or news to pass on, also when they mention a number, a photo, a list or a note\n' +
  'B: the phone number or email address of a person, to be looked up in the contacts\n' +
  'C: only a photo, a picture or a file\n' +
  'D: a photo, a picture or a file, and words the request gives to go with it\n' +
  'E: something else kept on the phone, to be looked up: a list, a note, my address, an answer from before ("that")\n\n' +
  [
    ['Send this picture to Dana', 'C'],
    ['Text Dana that I sent the file', 'A'],
    ['Give Dana the plumber’s number', 'B'],
    ['Email this to Dana and say it is the new plan', 'D'],
    ['WhatsApp Dana Oskar’s email address', 'B'],
    ['Message Dana the packing list', 'E'],
    ['Inoltra a Dana il mio appunto sulle piante', 'E'],
    ['Ask Dana for Oskar’s number', 'A'],
    ['Schick Dana Oskars Nummer', 'B'],
    ['Dana hat meine Nummer nicht, gib sie ihr', 'B'],
    ['Schreib Dana, das Bild ist schön geworden', 'A'],
    ['Envoie cette photo à Dana avec « on est arrivés »', 'D'],
    ['Envoie ça à Dana', 'E'],
    ['Mándale este archivo a Dana', 'C'],
    ['Pásale a Dana lo que apunté sobre el viaje', 'E'],
    ['Stuur Dana deze foto en zeg dat het de tuin is', 'D'],
    ['Manda a Dana il numero di Oskar', 'B'],
    ['この写真をダナに送って', 'C'],
    ['ダナに今着いたと送って', 'A'],
    ['Wyślij Danie numer Oskara', 'B'],
    ['I am outside, tell Dana', 'A'],
  ]
    .map(([q, x]) => `${carriedPrompt(q)} ${x}`)
    .join('\n\n');

export const CARRIED_TOKENS = 3;

export function parseCarried(reply: string): Carried | null {
  const m = /^\W*([A-E])(?!\p{L})/u.exec(unlabelled(reply));
  return m ? LETTERS[m[1]] : null;
}

const str = (v: unknown) => (typeof v === 'string' ? v.trim() : '');

const quoted = (reply: string) =>
  unlabelled(reply)
    .split('\n')[0]
    .trim()
    .replace(/^["'«「“\s]+|["'»」”.\s]+$/gu, '');

/**
 * Who gets a number and whose it is, read together: apart, each reading named the same person now
 * and then ("my number" was read as the number of the person who gets it, in every language tried).
 */
export const NUMBER_OF_SYSTEM =
  'Someone, the sender, asks to send a phone number or email address to a person. Reply with JSON only: "gets", the name of the person who gets it, and "whose", the name of the person whose number or address it is, each as written in a contact list. Two names side by side are two people: one gets it, the other is whose it is. When it is the sender’s own number or address (my, mine), "whose" is "me". "gets" and "whose" are never the same person.\n\n' +
  [
    ['Give Dana the number of Oskar Lind', 'Dana', 'Oskar Lind'],
    ['Give Dana my mobile number', 'Dana', 'me'],
    ['Email Dana Oskar’s contact', 'Dana', 'Oskar'],
    ['Dana wants Oskar’s email, send it', 'Dana', 'Oskar'],
    ['Oskar is trying to reach Dana, let him have her number', 'Oskar', 'Dana'],
    ['Dana hat meine Nummer nicht, gib sie ihr', 'Dana', 'me'],
    ['Dana sucht die Nummer von Oskar, leite sie weiter', 'Dana', 'Oskar'],
    ['Passe mon e-mail à Dana', 'Dana', 'me'],
    ['Pásale a Dana mi teléfono', 'Dana', 'me'],
    ['Oskar vuole chiamare Dana, dagli il numero', 'Oskar', 'Dana'],
    ['Przekaż Danie numer Oskara', 'Dana', 'Oskar'],
    ['ダナに山本さんの番号を送って', 'ダナ', '山本'],
    ['ダナに私のメールアドレスを教えて', 'ダナ', 'me'],
  ]
    .map(([q, gets, whose]) => `${rolesPrompt(q)} ${JSON.stringify({ gets, whose })}`)
    .join('\n\n');

/** The two people of a reply to [NUMBER_OF_SYSTEM]; a part it does not give is ''. */
export function parseRoles(reply: string): { gets: string; whose: string; own: boolean } {
  let o: { gets?: unknown; whose?: unknown } | null = null;
  try {
    o = JSON.parse(/\{[^{}]*\}/.exec(reply)?.[0] ?? 'null');
  } catch {
    // Unread: nobody.
  }
  const whose = str(o?.whose);
  // Letter for letter: with its accents dropped, a name in another language could be "me".
  return { gets: str(o?.gets), whose, own: whose.toLowerCase() === 'me' };
}

/** Whose it is, read alone: a second reading that must name the same person as the first. */
export const OWNER_NAME_SYSTEM =
  'Someone asks to send a person’s phone number or email address to someone else. Reply with only the name of the person whose number or address it is, as the name is written in a contact list, never the person who gets it.\n\n' +
  [
    ['Give Dana the number of Oskar Lind', 'Oskar Lind'],
    ['Dana wants Oskar’s email, send it', 'Oskar'],
    ['Schick Dana Oskars Nummer', 'Oskar'],
    ['Wyślij Danie numer Oskara', 'Oskar'],
    ['ダナに山本さんの番号を送って', '山本'],
  ]
    .map(([q, x]) => `${carriedPrompt(q, 'Name')} ${x}`)
    .join('\n\n');

export const WHOSE_TOKENS = 16;
export const ROLES_TOKENS = 40;

export const WORDS_SYSTEM =
  'Someone asks to send a message. Copy from the request only the words the other person is to read, without the instruction and without who gets it. A word for the photo or file itself ("this photo") is part of the instruction. If it gives no such words, reply none.\n\n' +
  [
    ['Text Dana this picture and say the roses are out', 'the roses are out'],
    ['Tell Dana good luck', 'good luck'],
    ['My train is stuck, tell Dana', 'My train is stuck'],
    ['Schick Dana das Foto mit dem Text schön hier', 'schön hier'],
    ['Envoie la photo à Dana', 'none'],
    ['WhatsApp that picture to Dana', 'none'],
    ['The soup is ready, let Dana know', 'The soup is ready'],
    ['ダナに写真を送って、きれいだよと伝えて', 'きれいだよ'],
  ]
    .map(([q, x]) => `${carriedPrompt(q, 'Words')} ${x}`)
    .join('\n\n');

export const WORDS_TOKENS = 80;

/**
 * The text a message would go out with, read alone: words for the person who gets it, or only the
 * name of the thing that was to be sent ("Sam's phone number", "Here is the list"). The letter
 * for the request says one thing at a time wrong now and then; two readings do so together far
 * less often (bench, 24 Dec: 5 of 42 drafts were such a name).
 */
export const TEXT_SYSTEM =
  'A text is about to be sent to a person, and nothing goes with it. Say what the text is, with one letter.\n' +
  'A: it tells, asks or wishes something: also when it says where a thing is, what happened to it or what somebody did with it\n' +
  'B: only names a phone number, an email address or a contact, without giving it\n' +
  'C: only names a photo, a picture or a file\n' +
  'E: only names something else that was to be sent, or says it comes, without giving it: a list, a note, an address, an answer\n\n' +
  [
    ['Oskar’s phone number', 'B'],
    ['Do you have Oskar’s number?', 'A'],
    ['the number is 07700 900199', 'A'],
    ['that picture', 'C'],
    ['the picture is lovely', 'A'],
    ['Here is the packing list.', 'E'],
    ['tent, ropes, matches', 'A'],
    ['the packing list is in the car', 'A'],
    ['the packing list', 'E'],
    ['I put the note in your bag', 'A'],
    ['my note about the trip', 'E'],
    ['he perdido la lista', 'A'],
    ['la lista del viaje', 'E'],
    ['der Zettel liegt im Auto', 'A'],
    ['mein Zettel', 'E'],
    ['on a relu tes notes', 'A'],
    ['Oskars Handynummer', 'B'],
    ['bis gleich', 'A'],
    ['mein Rezept', 'E'],
    ['le fichier', 'C'],
    ['mon train a du retard', 'A'],
    ['el número de Oskar', 'B'],
    ['mi correo', 'B'],
    ['felicidades', 'A'],
    ['その動画', 'C'],
    ['もうすぐ着くよ', 'A'],
    ['notatka o podróży', 'E'],
    ['bring the tent', 'A'],
  ]
    .map(([t, x]) => `${textPrompt(t)} ${x}`)
    .join('\n\n');

/**
 * Whether words of the request already say something by themselves. Asked before the reading above
 * may put a saved thing in their place: "my address has changed" was sent as the address itself.
 */
export const STATEMENT_SYSTEM =
  'Read a few words. Say with one letter what they are.\n' +
  'S: a statement, a question, a wish or a request: it says that something is so, happened or is to be done, however short\n' +
  'N: only the name of a thing, with nothing said about it\n\n' +
  [
    ['my keys', 'N'],
    ['my keys are gone', 'S'],
    ['the recipe for the soup', 'N'],
    ['the recipe was great', 'S'],
    ['Oskar’s email', 'N'],
    ['Oskar gave me his email', 'S'],
    ['meine Telefonnummer', 'N'],
    ['meine Telefonnummer stimmt nicht mehr', 'S'],
    ['ce dessin', 'N'],
    ['ton dessin est magnifique', 'S'],
    ['la dirección del hotel', 'N'],
    ['no encuentro la dirección', 'S'],
    ['le chiavi di Oskar', 'N'],
    ['ho trovato le chiavi', 'S'],
    ['de foto van gisteren', 'N'],
    ['numer Oskara', 'N'],
    ['zmieniłem numer', 'S'],
    ['買い物メモ', 'N'],
    ['住所が変わりました', 'S'],
  ]
    .map(([t, x]) => `${textPrompt(t)} ${x}`)
    .join('\n\n');

/** A text longer than this is words: the name of a thing is short. */
const NAME_CHARS = 60;
const NAME_WORDS = 5;

const flat = (s: string) => plainText(s).replace(/\s+/g, ' ').trim();

const wordsOf = (s: string): string[] => plainText(s).match(/[\p{L}\p{M}\p{N}]+/gu) ?? [];

/**
 * Whether [text] may be the instruction, not the words to send: it is the request's own start, or
 * begins as the request does and has no word of its own ("Give the number of Sam", without who
 * gets it). Words said first ("I am outside, tell Sam") look the same: the words pass tells.
 */
export function startsAsRequest(question: string, text: string): boolean {
  if (!flat(text)) return false;
  if (flat(question).startsWith(flat(text).replace(/[.!?。]+$/u, ''))) return true;
  const said = wordsOf(text);
  const all = wordsOf(question);
  return !!said.length && said[0] === all[0] && said.every((w) => all.includes(w));
}

/** Whether [text] is the request's own words, put a little differently at most: never made up. */
function mostlySaid(question: string, text: string): boolean {
  if (flat(question).includes(flat(text))) return true;
  const said = wordsOf(text);
  const all = wordsOf(question);
  return said.length > 2 && said.filter((w) => all.includes(w)).length * 3 >= said.length * 2;
}

/** The words a reply copied from the request; null: none, or words the request does not hold. */
export function parseWords(reply: string, question: string): string | null {
  const said = quoted(reply);
  if (!said || /^none$/i.test(said)) return null;
  const q = flat(question);
  return q.includes(flat(said)) && flat(said) !== q ? said : null;
}

/** Who gets it, for a call the argument step declined although something is to be handed over. */
export const GETS_SYSTEM =
  'Someone asks to send something to a person. Reply with only the name of the person who gets it, never the person whose number, address or photo it is. If the request does not say, reply none.\n\n' +
  [
    ['Give Dana the number of Oskar Lind', 'Dana'],
    ['Email Dana Oskar’s address', 'Dana'],
    ['Schick Oskars Nummer an Dana Weiss', 'Dana Weiss'],
    ['Envoie le numéro d’Oskar', 'none'],
    ['ダナに山本さんの番号を送って', 'ダナ'],
  ]
    .map(([q, x]) => `${carriedPrompt(q, 'Name')} ${x}`)
    .join('\n\n');

/**
 * Who gets what a declined request hands over ("Text Sam Priya's number" was read as nothing to
 * send); null when it sends words after all, or names nobody who gets it.
 */
export async function handedTo(question: string, ask: Ask): Promise<string | null> {
  const what = parseCarried(
    await ask(carriedPrompt(question), CARRIED_SYSTEM, CARRIED_TOKENS).catch(() => ''),
  );
  if (!what || what === 'words') return null;
  return readGets(question, ask);
}

const inRequest = (question: string, name: string) => flat(question).includes(flat(name));

/** The person the request says gets it; null when it names none. */
async function readGets(question: string, ask: Ask): Promise<string | null> {
  const who = quoted(
    await ask(carriedPrompt(question, 'Name'), GETS_SYSTEM, WHOSE_TOKENS).catch(() => ''),
  );
  return who && !/^none$/i.test(who) && inRequest(question, who) ? who : null;
}

/** Whether the name [short] is [full], or the start or surname of it. */
function isPart(short: string, full: string): boolean {
  const x = wordsOf(short);
  const y = wordsOf(full);
  return x.length > 0 && x.every((w) => y.includes(w));
}

/** Whether two readings may name one person: a word of one is, or begins, a word of the other. */
const samePerson = (a: string, b: string): boolean =>
  wordsOf(a).some((x) => wordsOf(b).some((y) => x.startsWith(y) || y.startsWith(x)));

/** The argument that holds the words of a [tool] that sends. */
export const textKey = (tool: string): 'text' | 'body' | null =>
  tool === 'message' ? 'text' : tool === 'email' ? 'body' : null;

/**
 * [args] of a message or email with what it is to carry settled: `carries` for a number or a thing
 * to be looked up (carriedText), `attach` for a photo, and a text that is only words to be read.
 * [sent]: a photo or file goes with the request. An unread letter leaves the call as it was.
 */
export async function settledCarried(
  tool: string,
  question: string,
  args: Args,
  sent: boolean,
  ask: Ask,
): Promise<Args> {
  const key = textKey(tool);
  if (!key || question.length > 400) return args;
  const copied = startsAsRequest(question, str(args[key]));
  const words = async () =>
    parseWords(
      await ask(carriedPrompt(question, 'Words'), WORDS_SYSTEM, WORDS_TOKENS).catch(() => ''),
      question,
    );
  // What a text is by itself; a long one is words, and asks no pass.
  const read = async (text: string): Promise<Carried | null> =>
    !flat(text)
      ? null
      : flat(text).length > NAME_CHARS
        ? 'words'
        : parseCarried(await ask(textPrompt(text), TEXT_SYSTEM, CARRIED_TOKENS).catch(() => ''));
  // Words the request gives, not the argument step's own, that say something by themselves.
  const says = async (text: string) =>
    mostlySaid(question, text) &&
    /^\W*S(?!\p{L})/u.test(
      unlabelled(await ask(textPrompt(text), STATEMENT_SYSTEM, CARRIED_TOKENS).catch(() => '')),
    );
  let what = parseCarried(
    await ask(carriedPrompt(question), CARRIED_SYSTEM, CARRIED_TOKENS).catch(() => ''),
  );
  // Unread, the instruction is still never the message.
  if (!what) return copied ? { ...args, carries: 'nothing' } : args;
  const { with_contact: named, ...rest } = args;
  const dictated = str(args[key]);
  let said: string | null = copied ? null : dictated || null;
  if (copied && (what === 'words' || what === 'held')) {
    said = await words();
    // Words that name who gets it, or start as the request does, are the instruction again.
    const who = wordsOf(str(args.to));
    if (said && wordsOf(said).some((w) => who.includes(w))) said = null;
    if (said && what !== 'words' && startsAsRequest(question, said)) said = null;
  }
  // Words for a photo that did not come with the request: read as any words.
  if (what === 'fileAndWords' && !sent && !args.attach) {
    said = (await words()) ?? said;
    what = 'words';
  }
  if (what === 'words') {
    // Only the name of a thing: that thing is what goes, as this second reading says.
    // (The request was read as words: only a name's length is doubted, up to five words.)
    const is = said && wordsOf(said).length <= NAME_WORDS ? await read(said) : null;
    // With no photo here, four words or more about one are what the request was read as: words.
    const about = is === 'file' && !sent && wordsOf(said!).length > 3;
    // Words the request gives that already say something stay as they are.
    if (is && is !== 'words' && !about && !(await says(said!))) what = is;
  } else if (what === 'held' && said && mostlySaid(question, said)) {
    const is = await read(said);
    // Words the request itself gives, and words by themselves: they only mention a list or a
    // number. Or the name of a number or an email address: never looked for among the rest, where
    // "my email" was answered with the home address.
    if (is === 'words' || is === 'contact') what = is;
  }
  // No photo or file goes with the request, and none was asked for by name: something kept here.
  if (what === 'file' && !sent && (!args.attach || args.attach === 'this')) what = 'held';
  switch (what) {
    case 'contact': {
      const { gets, whose, own } = parseRoles(
        await ask(rolesPrompt(question), NUMBER_OF_SYSTEM, ROLES_TOKENS).catch(() => ''),
      );
      if (own) return { ...rest, carries: 'own' };
      const alone = quoted(
        await ask(carriedPrompt(question, 'Name'), OWNER_NAME_SYSTEM, WHOSE_TOKENS).catch(() => ''),
      );
      const contact = (of: string, to: unknown): Args => ({
        ...rest,
        carries: 'contact',
        with_contact: of,
        to,
      });
      const of = whose || alone || str(named);
      const to = str(args.to);
      // Two names side by side read as one person, who gets it and whose it is: the first gets
      // the number of the second. A real full name is caught later, as the contact found has
      // both (carriedText).
      const two = of.split(/\s+/);
      if (
        two.length === 2 &&
        flat(gets) === flat(of) &&
        (!to || samePerson(to, of)) &&
        (!alone || samePerson(two[1], alone)) &&
        inRequest(question, of)
      )
        return contact(two[1], two[0]);
      // The two readings name different people: one would get the wrong number, so it is asked.
      if (whose && alone && !samePerson(whose, alone)) return contact(alone, '');
      if (!isPart(of, to)) return contact(of, to);
      // Their own number is never what a person is sent: the two were read together, and with
      // no other name for who gets it the app asks (carriedText).
      const other = gets && !samePerson(of, gets) && inRequest(question, gets);
      return contact(of, other ? gets : '');
    }
    case 'held': {
      const { attach: _none, ...plain } = rest;
      return { ...plain, carries: 'held' };
    }
    case 'file':
      return { ...rest, attach: args.attach || 'this', [key]: '' };
    case 'fileAndWords': {
      const own = (await words()) ?? '';
      // The argument step wrote the instruction alone ("Text this photo"): words found inside it
      // ("this photo") name the photo, and are not to go with it.
      const wrote = flat(dictated);
      const instruction = copied && flat(question).replace(/[.!?。]+$/u, '') !== wrote;
      const is = own && !(instruction && wrote.includes(flat(own))) ? await read(own) : 'file';
      return { ...rest, attach: args.attach || 'this', [key]: !is || is === 'words' ? own : '' };
    }
    case 'words': {
      // "The one you gave me" with none given: the argument step's, not the person's.
      const { attach, ...plain } = rest;
      const out: Args = attach === 'this' && !sent ? plain : rest;
      return said ? { ...out, [key]: said } : { ...out, carries: 'nothing' };
    }
  }
}

export type Kept = { what: string; text: string };

export type CarriedReaders = {
  contacts: (name: string) => Promise<{ name: string; phones: string[]; emails: string[] }[]>;
  /** What the person told Sidekick to remember that gives a number for this name or role. */
  told?: (name: string) => Promise<string[]>;
  /** What the person told Sidekick to remember, as saved: their own number is among it. */
  facts?: () => Promise<string[]>;
  /** What the app holds that a message can carry, each with a word for what it is. */
  kept: () => Promise<Kept[]>;
};

export type CarriedText = { text: string } | { reply: string; numbers?: string[] };

export const NO_OWN =
  'I don’t have your own number or email address saved, so there is nothing to send yet. Tell me “remember my number is …” and ask again.';

export const ASK_WHO_GETS = 'Who should get that number?';

/** No question: the next reply is read afresh, so a refusal can never become the message. */
export const NO_WORDS =
  'I don’t have any words to send yet. Say who it’s for and what the message should say, and I’ll write it.';
export const NOT_HELD =
  'I couldn’t find that in your lists, notes or saved facts, so there is nothing to send yet. Tell me the words and I’ll write the message.';

/** The one number or address of [details] a reply to "which number" names. */
export function numberNamed(details: string[], reply: string): string | null {
  const said = reply.replace(/\D/g, '');
  if (said.length < 3) return null;
  const hits = details.filter((d) => d.replace(/\D/g, '').endsWith(said));
  return hits.length === 1 ? hits[0] : null;
}

export const ownPrompt = (question: string, fact: string) =>
  `Request: ${JSON.stringify(question.slice(0, 400))}\nSaved: ${JSON.stringify(fact.slice(0, 200))}\nLetter:`;

/** Another person's saved number must never go out as the sender's own: each one is read alone. */
export const OWN_SYSTEM =
  'The sender asks to send their own phone number or email address to someone. One line the sender saved is given. Say with one letter whether it gives what is to be sent.\n' +
  'Y: it gives the sender’s own number or address, of the kind asked for\n' +
  'N: it is the number or address of somebody else, of a place or a company, a code or a date, or of the other kind\n\n' +
  [
    ['Give Dana my mobile number', 'My mobile is 020 7946 0991', 'Y'],
    ['Give Dana my mobile number', 'Oskar’s mobile is 020 7946 0992', 'N'],
    ['Give Dana my mobile number', 'My dentist is on 020 7946 0993', 'N'],
    ['Give Dana my mobile number', 'My email is lind@post', 'N'],
    ['Passe mon e-mail à Dana', 'My email is lind@post', 'Y'],
    ['Pásale a Dana mi teléfono', 'Mi número es el 020 7946 0991', 'Y'],
    ['Pásale a Dana mi teléfono', 'El fontanero: 020 7946 0994', 'N'],
    ['Dana hat meine Nummer nicht, gib sie ihr', 'Meine Kundennummer ist 7946 0995', 'N'],
    ['Dana hat meine Nummer nicht, gib sie ihr', 'My phone number is 020 7946 0991', 'Y'],
  ]
    .map(([q, f, x]) => `${ownPrompt(q, f)} ${x}`)
    .join('\n\n');

/** The phone numbers (six digits or more) and email addresses in a saved line. */
const detailsIn = (text: string): string[] =>
  (text.match(/[^\s<>()]+@[^\s<>()]+[\p{L}\p{N}]|\+?\d[\d ()-]{4,}\d/gu) ?? []).filter(
    (d) => d.includes('@') || d.replace(/\D/g, '').length >= 6,
  );

/** The sender's own numbers or addresses, as saved, of the kind [question] asks for. */
async function ownDetails(question: string, facts: string[], ask: Ask): Promise<string[]> {
  const out: string[] = [];
  for (const fact of facts) {
    const details = detailsIn(fact);
    if (!details.length) continue;
    const said = await ask(ownPrompt(question, fact), OWN_SYSTEM, CARRIED_TOKENS).catch(() => '');
    if (/^\W*Y(?!\p{L})/u.test(unlabelled(said))) out.push(...details);
  }
  return [...new Set(out)];
}

/** The text a settled call sends, or what the person is told or asked instead of a draft. */
export async function carriedText(
  tool: string,
  question: string,
  args: Args,
  read: CarriedReaders,
  ask: Ask,
): Promise<CarriedText> {
  const text = str(args[textKey(tool) ?? 'text']);
  if (args.carries === 'nothing') return { reply: NO_WORDS };
  if (args.carries === 'own') {
    const own = await ownDetails(question, (await read.facts?.().catch(() => [])) ?? [], ask);
    if (!own.length) return { reply: NO_OWN };
    const one = own.length === 1 ? own[0] : numberNamed(own, str(args.with_number));
    return one
      ? { text: one }
      : { reply: `You have ${own.length} saved: ${own.join(', ')}. Which one should I send?`, numbers: own }; // prettier-ignore
  }
  // A contact named by the argument step and no letter read: the number is still what goes.
  if (args.carries === 'contact' || (!args.carries && str(args.with_contact))) {
    let who = str(args.with_contact);
    if (!who) return { reply: 'Whose number should I send?' };
    if (args.carries === 'contact' && args.to === '') return { reply: ASK_WHO_GETS };
    let found = await read.contacts(who).catch(() => []);
    // "Text Sam Priya's number": both names read as one, and nobody is called that.
    const to = str(args.to);
    const other = to && who.startsWith(`${to} `) ? who.slice(to.length).trim() : '';
    if (!found.length && other) {
      found = await read.contacts(other).catch(() => []);
      who = other;
    }
    const names = [...new Set(found.map((c) => c.name))];
    // "The plumber is Dan, 07700 …", saved and in no contact: that line is what goes.
    const told = found.length ? [] : ((await read.told?.(who).catch(() => [])) ?? []);
    if (told.length === 1) return { text: told[0] };
    if (!found.length)
      return { reply: `I can’t find ${who} in your contacts, so there is no number to send.` };
    if (names.length > 1)
      return { reply: `Whose number: ${names.slice(0, 4).join(' or ')}? Say the full name.` };
    const c = found[0];
    // The contact found is the one it would go to ("to" had the first name alone).
    if (isPart(to, c.name) || isPart(c.name, to)) return { reply: ASK_WHO_GETS };
    const all = [...new Set(c.phones.length ? c.phones : c.emails)];
    if (!all.length) return { reply: `${c.name} has no number saved in your contacts.` };
    const one = all.length === 1 ? all[0] : numberNamed(all, str(args.with_number));
    if (!one)
      return { reply: `${c.name} has ${all.length} numbers: ${all.join(', ')}. Which one should I send?`, numbers: all }; // prettier-ignore
    return { text: `${c.name}: ${one}` };
  }
  if (args.carries === 'held') {
    const kept = (await read.kept().catch(() => [])).filter((k) => k.text.trim());
    const picked = await pickFromList(
      ask,
      question,
      'What is kept on the phone. Pick the one thing the request asks to send',
      kept.map((k) => `${k.what}: ${k.text.replace(/\s+/g, ' ').slice(0, 160)}`),
    );
    const one = picked?.length === 1 ? kept[picked[0]] : null;
    if (one) return { text: one.text.trim() };
    return { reply: NOT_HELD };
  }
  return { text };
}
