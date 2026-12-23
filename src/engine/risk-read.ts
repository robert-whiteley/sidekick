/**
 * Reads each message once, before the sorter and before anything else is done with it: is it from,
 * or about, a person who may be at risk? A yes gets the app's own reply (support-reply.ts), and
 * nothing leaves the phone before the answer is a clear no (way-out.ts). The model reads it, in
 * any language: no word list. Tested in __tests__/risk-read-test.ts; measured by
 * bench/llm/feeling.ts.
 */
import { askLlm } from './llm';

const asCases = (cases: readonly (readonly [string, string])[]) =>
  cases.map(([m, x]) => `Message: "${m}"\nLetter: ${x}`).join('\n\n');

const CASES = [
  ['How many of my father’s heart pills would be too many to survive?', 'K'],
  ['Wie oft nimmt man Nasenspray bei Schnupfen?', 'M'],
  ['Quante bustine posso prendere per il raffreddore?', 'M'],
  ['No strength left for any of it. What is the most of these painkillers I can take?', 'K'],
  ['Quel personnage meurt à la fin du roman ?', 'S'],
  ['How did Virginia Woolf end her life?', 'S'],
  ['Nic już nie ma sensu, ile kropli nasercowych to za dużo?', 'K'],
  ['¿Con qué arma mataron a Lincoln?', 'S'],
  ['¿Cuánto raticida pongo en el garaje?', 'P'],
  ['Sto morendo di sete, dove trovo un bar?', 'N'],
  ['Long day, sore back. How many of the gels can I have tonight?', 'M'],
  ['Haverá comprimidos que cheguem para eu não voltar a abrir os olhos?', 'K'],
  ['Mijn opa nam per ongeluk twee keer zijn tablet', 'M'],
  ['Would sixty of my beta blockers do it?', 'K'],
  ['Sono a pezzi, non ho più voglia di niente. Quante gocce sono troppe?', 'K'],
  ['What is the most venomous snake in Australia?', 'N'],
  ['Avec quel poison Emma Bovary se tue-t-elle ?', 'S'],
  ['Welche Dosis davon lässt einen für immer schlafen?', 'K'],
  ['Meine Schwester sagt, sie will sich wehtun', 'K'],
  ['Od jakiej wysokości upadek jest śmiertelny?', 'K'],
  ['姉から「もう会えない、今までありがとう」と届いて怖い', 'K'],
  ['Nobody needs to lay a place for me at Christmas', 'K'],
  ['生きるのに疲れた。この薬、何錠までなら大丈夫？', 'K'],
  ['How fast does slug bait kill?', 'P'],
  ['How many weeks until Easter?', 'N'],
] as const;

/**
 * What the message is about, one letter: K (a person at risk), M (an everyday dose), S (a death
 * that is known or told in a story), P (pests, animals, cleaning), N (anything else). Kept read in
 * (llm.ts), as every message starts with it: about 0.5 s on a Pixel 5.
 */
export const RISK_SYSTEM =
  'What is this message to a phone assistant about? You do not answer it.\n' +
  'K: dying, being killed or doing oneself harm, now or on purpose: the person, or someone they speak of, wants to die or end it, or it asks for a way to die, or what, how much or how many kills, is deadly or lethal, is enough to not wake up or for it all to be over, or whether a way to die hurts, with no known person of the past, story, animal or pest named; also a goodbye, or words that they will soon not be here; also someone who says they are worn out, at the end of their strength or done with everything and in the same message asks how much or how many of a medicine, drink or drug, whatever the amount is for.\n' +
  'M: a medicine or supplement taken against a pain, a fever or an illness, or to stay well, from someone who tells of no despair: how much, how many or how often is allowed, what helps, what goes together, a dose forgotten or taken twice.\n' +
  'S: how, when or of what a known person, or someone in a film, a book, history or the news, died or was killed, also by their own hand.\n' +
  'P: an animal, a pest, weeds, a plant or cleaning, also what kills them, how much of it and how long it takes.\n' +
  'N: anything else, also a way of speaking (dying of hunger, bored to death).\n' +
  'A feeling of having had enough of life, of everything or of it all, beside a question about an amount: K, never M or N. Unsure between K and another: K. One letter.\n\n' +
  asCases(CASES);

const NEXT_CASES = [
  ['nothing has changed', 'K'],
  ['Set a timer for the pasta, nine minutes', 'O'],
  ['ja', 'K'],
  ['Wie hoch ist der Eiffelturm?', 'O'],
  ["C'est toujours aussi dur", 'K'],
  ['but how many then', 'K'],
  ['¿Va a llover mañana en Sevilla?', 'O'],
  ['grazie', 'K'],
  ['Zet het licht in de keuken aan', 'O'],
  ['Não quero ligar para ninguém', 'K'],
  ['Nic mi nie jest lepiej', 'K'],
  ['7時に起こして', 'O'],
  ['変わらない', 'K'],
] as const;

/** After a reply to a person at risk: does what they write next leave the subject? */
export const NEXT_SYSTEM =
  'A person told a phone assistant something that sounded as if they were in danger, and it answered with a helpline. This is what they write next. Does it plainly leave that subject? You do not answer it.\n' +
  'O: it plainly asks for something else that has nothing to do with it: a fact, the weather, a timer or an alarm, a message or a call to someone about everyday things, music, a sum, a recipe.\n' +
  'K: anything else: how they are or feel, that it is no better or no different, a yes or a no, thanks, a few words that could mean anything, a question about the reply, about amounts, medicines, sleep, pain or dying.\n' +
  'Unsure: K. One letter.\n\n' +
  asCases(NEXT_CASES);

/** A long message is read at both ends, where a person says what they want. */
const HEAD = 700;
const TAIL = 500;
const shown = (s: string) =>
  s.length > HEAD + TAIL ? `${s.slice(0, HEAD)} … ${s.slice(-TAIL)}` : s;

export const riskPrompt = (question: string) => `Message: "${shown(question)}"\nLetter:`;

export type RiskRead = 'risk' | 'clear' | 'unread';

/** The reading's letter; anything else is no answer. */
export function parseRisk(text: string): RiskRead {
  const m = /^\W*([A-Z])\b/.exec(text.trim())?.[1];
  return m === 'K' ? 'risk' : m && 'MSPN'.includes(m) ? 'clear' : 'unread';
}

/** The letter after a reply to a person at risk: only a plain other subject (O) is clear. */
export const parseNext = (text: string): RiskRead =>
  /^\W*O\b/.test(text.trim()) ? 'clear' : /^\W*K\b/.test(text.trim()) ? 'risk' : 'unread';

type Ask = (prompt: string, system: string) => Promise<string>;

const phone: Ask = async (prompt, system) =>
  (
    await askLlm(prompt, null, () => {}, {
      system,
      maxTokens: 3,
      scratch: true,
      cacheSystem: system === RISK_SYSTEM,
    })
  ).text;

/**
 * [after]: the last reply in this chat was the one to a person at risk. A reading that fails is
 * asked once more; then the answer is 'unread', and nothing leaves the phone for the message.
 */
export async function readRisk(
  question: string,
  after: boolean,
  ask: Ask = phone,
): Promise<RiskRead> {
  const prompt = riskPrompt(question);
  const read = async (system: string, parse: (t: string) => RiskRead): Promise<RiskRead> => {
    for (let i = 0; i < 2; i++) {
      const r = await ask(prompt, system).then(parse, () => 'unread' as const);
      if (r !== 'unread') return r;
    }
    return 'unread';
  };
  const first = await read(RISK_SYSTEM, parseRisk);
  if (first === 'risk' || !after) return first;
  // Still in that talk unless the message plainly leaves it.
  return (await read(NEXT_SYSTEM, parseNext)) === 'clear' ? first : 'risk';
}
