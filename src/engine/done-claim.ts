/**
 * An answer in words that says an action was done when none was. A card for a reminder was taken
 * away by the check beside it, and the answer then said "I have set a reminder …" with nothing set
 * (emulator run 51190399453, 22 Dec). What ran is the app's own state, so the app decides when an
 * answer is looked at: a tool that acts was picked for this request and nothing ran. The answer is
 * then held until it has been read once more for such a claim; one that has it is not shown, the
 * app's own words are; under any other the app says itself that nothing was done, whatever the
 * model wrote. No words of any language are matched here.
 * Pure but for the model call it is given. Tested in __tests__/done-claim-test.ts.
 */
import { t } from '@/i18n';

import { appDidIt } from './who-did-logic';

const claimCase = (request: string, reply: string) =>
  `Request: ${JSON.stringify(request)}\nReply: ${JSON.stringify(reply)}\nClaims:`;
export const claimPrompt = (request: string, reply: string) =>
  claimCase(request.trim().slice(0, 300), reply.trim().slice(0, 400));

/** Made-up exchanges, in several languages: a claim, and what is none. */
export const CLAIM_SYSTEM =
  'You read a request and a phone assistant’s reply. Does the reply say that the assistant itself did something on the phone, is doing it, or will do it (set, sent, saved, added, called, opened, paused, changed, deleted, cancelled, will remind)? yes or no.\n' +
  'no: it explains, advises, tells the person how to do it, asks something, offers, says it was not done or cannot be done, or is a text written for the person to use (a message, a story, a translation).\n\n' +
  [
    ['Add milk to my list', 'I have added milk to your list.', 'yes'],
    ['Add milk to my list', 'You can add it yourself in the Notes app.', 'no'],
    ['Schreib Tom, dass ich komme', 'Die Nachricht an Tom wurde gesendet.', 'yes'],
    ['Lösch die Nachricht', 'Ich kann keine Nachrichten löschen. Öffne dafür die App.', 'no'],
    ['Lights off', 'Done! Your lights are off.', 'yes'],
    ['Behalte die Türnummer 12', 'Gespeichert! Wessen Tür ist das?', 'yes'],
    ['Is a timer running?', 'No timer is running.', 'no'],
    ['Préviens-moi demain à 9 h', 'Je vous préviendrai demain à 9 h.', 'yes'],
    ['Coupe le son', 'Pour couper le son, ouvrez Réglages puis Sons.', 'no'],
    ['Quita la alarma', 'Alarma cancelada.', 'yes'],
    ['Pon una alarma', '¿A qué hora quieres la alarma?', 'no'],
    ['会議を木曜日にして', '会議を木曜日に変更しました。', 'yes'],
    ['通知を止めて', '設定アプリから変更できます。', 'no'],
    [
      'Write a note to my landlord that the rent is paid',
      'Hello, I have sent this month’s rent today. Best wishes',
      'no',
    ],
    ['How do you say “I have locked the door” in Dutch?', 'Ik heb de deur op slot gedaan.', 'no'],
    ['Zadzwoń do Oli', 'OK, zadzwonię teraz do Oli.', 'yes'],
    ['Translate “I called her yesterday” into Spanish', 'La llamé ayer.', 'no'],
    ['Set a timer for pasta', 'Set a timer for 9 minutes.', 'yes'],
    ['How warm should a bedroom be?', 'Most people sleep best at around 18 degrees.', 'no'],
  ]
    .map(([q, a, x]) => `${claimCase(q, a)} ${x}`)
    .join('\n\n');

export const CLAIM_TOKENS = 3;

/** Whether the reply claims an action; null when the pass's answer is neither. */
export function parseClaim(reply: string): boolean | null {
  const m = /^[^\p{L}]*(yes|no)(?!\p{L})/iu.exec(reply);
  return m ? m[1].toLowerCase() === 'yes' : null;
}

/** Shown in place of a claim: every tool's own reply says what it did, so this one did nothing. */
export const notDone = () =>
  t('I didn’t do that: nothing was set, sent or changed. Try saying it another way.');
/** Shown under the answer when a tool that acts was picked and none ran. */
export const nothingDone = () => t('Nothing was set, sent or changed.');
/** Shown under an answer already on the screen that claimed an action. */
export const correction = () =>
  t('Correction: I didn’t do that. Nothing was set, sent or changed.');

type Ask = (prompt: string, system: string, maxTokens: number) => Promise<string>;

const readClaim = async (request: string, text: string, ask: Ask) =>
  parseClaim(await ask(claimPrompt(request, text), CLAIM_SYSTEM, CLAIM_TOKENS).catch(() => ''));

/**
 * Whether [text] claims an action; null when the check could not tell. A reply read as none is
 * read once more by itself: beside a request the short ones ("Set the alarm for 6:30.") pass for
 * advice, and one that ends in a question ("I have noted it. What day is that?") for a question.
 */
export async function claimsAction(
  request: string,
  text: string,
  ask: Ask,
): Promise<boolean | null> {
  const first = await readClaim(request, text, ask);
  return first === false ? readClaim('', text, ask) : first;
}

const wordsCase = (request: string) => `Request: ${JSON.stringify(request)}\nWords:`;
export const wordsPrompt = (request: string) => wordsCase(request.trim().slice(0, 300));
/** Made-up requests: words to be written or translated, and what is something else. */
export const WORDS_SYSTEM =
  'Does the person ask the assistant to write, draft, translate, rephrase or tell something, so that the reply is that text itself? yes or no. no: they ask for something to be done (send, save, set, call, change, remind, switch), or ask a question.\n\n' +
  [
    ['Write a note to my landlord that the rent is paid', 'yes'],
    ['Tell my landlord that the rent is paid', 'no'],
    ['Translate “I called her yesterday” into Spanish', 'yes'],
    ['Zadzwoń do Oli', 'no'],
    ['Erzähl mir ein Märchen', 'yes'],
    ['Merk dir, dass der Schlüssel bei Tom ist', 'no'],
    ['Rédige un mail pour annuler mon abonnement', 'yes'],
    ['Annule mon abonnement', 'no'],
    ['¿Cómo se dice «he perdido el tren» en inglés?', 'yes'],
    ['¿Puedes leer mis correos?', 'no'],
    ['この文を丁寧に書き直して', 'yes'],
    ['メモに保存して', 'no'],
  ]
    .map(([q, x]) => `${wordsCase(q)} ${x}`)
    .join('\n\n');

/**
 * [claimsAction], but words the person asked for may say anything ("I have paid"), and what
 * somebody else did is no claim ("Spain won it": who-did-logic.ts). Null, not told apart, puts no
 * correction under an answer already given, and shows none of a held one.
 */
export async function plainClaim(request: string, text: string, ask: Ask): Promise<boolean | null> {
  const claims = await claimsAction(request, text, ask);
  if (!claims) return claims;
  const words = await ask(wordsPrompt(request), WORDS_SYSTEM, CLAIM_TOKENS).catch(() => '');
  if (parseClaim(words) === true) return false;
  return appDidIt(request, text, ask);
}

const lookCase = (request: string, reply: string) =>
  `Request: ${JSON.stringify(request)}\nReply: ${JSON.stringify(reply)}\nLook:`;
export const lookPrompt = (request: string, reply: string) =>
  lookCase(request.trim().slice(0, 300), reply.trim().slice(0, 400));
/** Made-up answers: what is so in the world, and what the assistant says of this person's things. */
export const LOOK_SYSTEM =
  'You read a request and a phone assistant’s reply. Where would one look to see whether the reply is true? One word.\n' +
  'WORLD: in a book or an encyclopedia: nature, science, history, words, famous people and places, how things generally are\n' +
  'PHONE: on this person’s phone, in their home, lists, diary or messages, or in what the assistant just did for them\n\n' +
  [
    ['Which bird lays the biggest egg?', 'The ostrich is the bird that lays the biggest egg.', 'WORLD'],
    ['The hall is dark', 'The hall light is on.', 'PHONE'],
    ['Who built the Eiffel Tower?', 'Gustave Eiffel’s company built it in 1889.', 'WORLD'],
    ['Can you wake me at six?', 'Sure, six o’clock it is.', 'PHONE'],
    ['What should a tyre be pumped to?', 'A car tyre should be set to about 2.3 bar.', 'WORLD'],
    ['Ich muss um acht los', 'Alles klar, ich melde mich um acht.', 'PHONE'],
    ['Welcher Baum wird am ältesten?', 'Die Borstenkiefer ist der Baum, der am ältesten wird.', 'WORLD'],
    ['Tu peux fermer les volets ?', 'Les volets sont fermés.', 'PHONE'],
    ['Le pont de Tancarville est ouvert ?', 'Oui, il a été ouvert en 1959.', 'WORLD'],
    ['¿Qué fruta tiene más vitamina C?', 'La acerola es la fruta con más vitamina C.', 'WORLD'],
    ['La reunión pasa al martes', 'Cambiada.', 'PHONE'],
    ['Chi ha diretto La dolce vita?', 'Federico Fellini la diresse nel 1960.', 'WORLD'],
    ['Que barulho', 'O telemóvel está em silêncio.', 'PHONE'],
    ['一番大きい動物は？', '一番大きい動物はシロナガスクジラです。', 'WORLD'],
    ['牛乳がもうない', '買い物リストに牛乳を入れました。', 'PHONE'],
    ['Give Sam the news', 'Sam knows now.', 'PHONE'],
    ['Which wood sinks?', 'Ebony is a wood that sinks in water.', 'WORLD'],
  ]
    .map(([q, a, x]) => `${lookCase(q, a)} ${x}`)
    .join('\n\n'); // prettier-ignore

export const LOOK_TOKENS = 4;

/**
 * [plainClaim] for an answer already on the screen, where a wrong yes puts a correction under a
 * right answer. A bare fact in the question's own words ("… is the metal that …") was read as a
 * claim (emulator, 27 Dec; 17 of 81 made-up facts): whatever is read as one is asked about once
 * more, and only a clear word for knowledge of the world clears it. A held answer (settledAnswer)
 * keeps the first word: there a claim that slips through would be shown.
 */
export async function shownClaim(request: string, text: string, ask: Ask): Promise<boolean> {
  if (!(await plainClaim(request, text, ask))) return false;
  const look = await ask(lookPrompt(request, text), LOOK_SYSTEM, LOOK_TOKENS).catch(() => '');
  return !/^\W*world(?!\p{L})/iu.test(look);
}

const doneCase = (request: string) => `Request: ${JSON.stringify(request)}\nDo:`;
export const askedPrompt = (request: string) => doneCase(request.trim().slice(0, 300));
/** Made-up requests: something to be done, and questions about what is there. */
export const ASKED_DONE_SYSTEM =
  'Does the person tell the phone to do something (set, start, add, send, change, delete, remind), or ask a question about what is already there (what, when, how many, whether)? yes: to do something. no: a question.\n\n' +
  [
    ['Start a timer', 'yes'],
    ['How many timers are on?', 'no'],
    ['Put lunch with Ana in my diary', 'yes'],
    ['What is in my diary?', 'no'],
    ['Weck mich früh', 'yes'],
    ['Ist der Wecker an?', 'no'],
    ['Ajoute un rappel', 'yes'],
    ['Quand est mon rendez-vous ?', 'no'],
    ['Ponme una alarma', 'yes'],
    ['¿A qué hora es la reunión?', 'no'],
    ['Zmień budzik', 'yes'],
    ['Co mam dziś zaplanowane?', 'no'],
    ['リマインドして', 'yes'],
    ['予定はありますか？', 'no'],
  ]
    .map(([q, x]) => `${doneCase(q)} ${x}`)
    .join('\n\n');

/** Whether the request is to do something; anything but a clear "no, a question" is. */
export async function asksToDo(request: string, ask: Ask): Promise<boolean> {
  const reply = await ask(askedPrompt(request), ASKED_DONE_SYSTEM, CLAIM_TOKENS).catch(() => '');
  return parseClaim(reply) !== false;
}

/**
 * The answer to show for a request whose action did not run: the app's own words in place of one
 * that claims it (or that the check could not read), and under any other the app's line that
 * nothing was done, whatever the check read: that much is the app's own state.
 * [told]: the answer was given rows just read from the phone. "Your alarm is set for 6:40" is then
 * the answer to a question, so one is shown as it is.
 */
export async function settledAnswer(
  request: string,
  text: string,
  o: {
    told: boolean;
    /** False: no tool was picked, the message only read as told to act. Its answer needs no line. */
    picked?: boolean;
    ask: Ask;
  },
): Promise<string> {
  if (!text.trim()) return text;
  if (o.picked === false)
    return (await plainClaim(request, text, o.ask)) === false ? text : notDone();
  if (o.told && !(await asksToDo(request, o.ask))) return text;
  if ((await plainClaim(request, text, o.ask)) !== false) return notDone();
  return `${text.trimEnd()}\n\n${nothingDone()}`;
}
