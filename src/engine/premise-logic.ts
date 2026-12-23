/**
 * A question that states something false on its way to what it asks ("the population of X, the
 * capital of Y" with the wrong city) was answered as asked.
 *
 * Before 23 Dec 2026 one pass wrote a yes-or-no check on the premise and answered it from the
 * model's memory, and the answer was told that verdict. It was wrong both ways (phone, 22 Dec: a
 * right capital logged as false, a wrong one not corrected). On the runner the fault was in the
 * check, not in what the model knows: for "the population of X, the capital of Y" it wrote "Is
 * the population of X a specific number? No" for right and wrong capitals alike, it answered No
 * to checks it then agreed with, and it made up premises for questions that state none (6 of 17
 * true premises and 2 of 8 questions with none were marked not so; docs/BENCH.md).
 *
 * Now the model never judges from memory:
 *   1. the claim pass turns the question into the statement it makes (CLAIM_SYSTEM), a short
 *      line, or the question back when it states nothing;
 *   2. code picks the sentences of the lookup's sources that share the statement's words
 *      (evidenceFor);
 *   3. the verdict pass says what those sentences show about the statement, from the text alone
 *      (VERDICT_SYSTEM): right, wrong or unsaid. It is asked only when there is a statement and
 *      a source;
 *   4. only a "wrong" puts a line in the answer's prompt (wrongNote). With no source, or a
 *      source that does not settle it, nothing is corrected: a false correction is worse than a
 *      missed one.
 * No words of a request are read by code: the model writes the statement in English, and code
 * only compares words between the statement, the question and the sources.
 * Pure; tested in __tests__/premise-test.ts.
 */
import { factWords } from './forget-fact-logic';

/** The worked cases are made up, on other topics than the benches' cases (bench/llm/premise*.ts). */
const CLAIM_WORKED: [string, string][] = [
  ['What is the population of Mumbai, the capital of India?', 'Mumbai is the capital of India.'],
  ['Why did Mozart compose the Ninth Symphony?', 'Mozart composed the Ninth Symphony.'],
  ['How many moons does Neptune have?', 'NONE'],
  ['¿Por qué el cobre es atraído por los imanes?', 'Copper is attracted by magnets.'],
  ['Which sea is Helsinki, the capital of Finland, on?', 'Helsinki is the capital of Finland.'],
  ['When did Marie Curie win her Nobel Prizes?', 'Marie Curie won Nobel Prizes.'],
  ['Wie hoch ist der Kölner Dom?', 'NONE'],
  ['なぜ金閣寺は奈良にあるのですか？', 'Kinkaku-ji is in Nara.'],
  ['Warum ist Blei leichter als Wasser?', 'Lead is lighter than water.'],
  ['Who composed the Ninth Symphony?', 'NONE'],
  ['How long is the flight to Perth, the capital of New Zealand?', 'Perth is the capital of New Zealand.'],
  ['Write me a poem about autumn', 'NONE'],
  ['¿Cuál es la ciudad más grande de Escocia?', 'NONE'],
  ['Quem pintou O Grito?', 'NONE'],
  ['Hoe diep is de Noordzee?', 'NONE'],
  ['世界で一番広い海は何ですか？', 'NONE'],
  ['Ile symfonii napisał Haydn, kompozytor z Austrii?', 'Haydn was a composer from Austria.'],
]; // prettier-ignore

const claimCase = (question: string) => `Question: ${question}\nStatement:`;

export const CLAIM_SYSTEM =
  'You read one question sent to an assistant. You do not answer it.\n' +
  'Turn the question into the statement it would be if it were not a question: keep every name, place, number and description it has, and leave out only what it asks for. Write it in English. ' +
  'Never put in an answer, or a name or number the question does not hold. ' +
  'If nothing is left but what it asks for (who, which, how many, how long), reply NONE.\n\n' +
  CLAIM_WORKED.map(([q, a]) => `${claimCase(q)} ${a}`).join('\n\n');

export const claimPrompt = (question: string): string => claimCase(question.trim().slice(0, 400));

/** One short statement; every token written is about 0.14 s on a Pixel 5. */
export const CLAIM_TOKENS = 24;

/**
 * The pass's reply → the statement, or null: NONE, the question written back (a question that
 * states nothing comes back as it was), or a line that is no sentence (a topic: "Speed of
 * light").
 */
export function parseClaim(reply: string, question = ''): string | null {
  const line = reply
    .trim()
    .split('\n')[0]
    .replace(/^\s*statement\s*:\s*/i, '')
    .trim()
    .replace(/^["“]|["”]$/g, '')
    .replace(/\s+/g, ' ');
  if (!line || /^none\b/i.test(line) || /[?？]\s*$/.test(line)) return null;
  if (line.length < 8 || line.length > 160) return null;
  // The request written back with a full stop ("Explain how tides work.").
  const bare = (s: string) =>
    s
      .toLowerCase()
      .replace(/[^\p{L}\p{N}]+/gu, ' ')
      .trim();
  if (question && bare(line) === bare(question)) return null;
  // A topic, not a statement: fewer than three words in a script with spaces.
  if (/\s/.test(line) && line.split(' ').length < 3) return null;
  return line;
}

/** Scripts written without spaces: their words are the splitter's short pairs. */
const UNSPACED =
  /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}\p{Script=Thai}]/u;

/** A source's text as sentences (Latin and CJK full stops, line breaks). */
const sentences = (text: string): string[] =>
  text
    .split(/(?<=[.!?。！？])\s+|(?<=[。！？])|\n+/u)
    .map((s) => s.trim())
    .filter((s) => s.length >= 6);

/** How much of the sources the verdict pass reads: ~85 tokens, about 1.5 s on a Pixel 5. */
export const EVIDENCE_CHARS = 320;

/**
 * The sentences of [texts] (the sources' texts, best source first) that between them share the
 * most words with the statement and the question, in the order they stand, up to EVIDENCE_CHARS. The
 * statement is in English and a source may not be: the question's own words are counted too.
 * '' when no sentence shares a word: there is nothing to check against.
 */
export function evidenceFor(claim: string, question: string, texts: string[]): string {
  const wanted = [...new Set([...factWords(claim), ...factWords(question)])];
  if (!wanted.length) return '';
  const all: { at: number; text: string; words: string[] }[] = [];
  for (const text of texts.slice(0, 4))
    for (const s of sentences(text.slice(0, 6000)).slice(0, 60)) {
      const words = factWords(s);
      const shared = wanted.filter((w) => words.includes(w));
      // A sentence that shares only short words ("is", "de") is not about the statement.
      if (shared.some((w) => w.length >= 4 || UNSPACED.test(w)))
        all.push({ at: all.length, text: s.slice(0, 300), words: shared });
    }
  // Each pick is the sentence that adds the most of the wanted words not yet covered, so a
  // sentence about the other half of the statement is not crowded out by more of the same.
  const covered = new Set<string>();
  const picked: typeof all = [];
  let chars = 0;
  while (picked.length < 3) {
    let best: (typeof all)[number] | null = null;
    let gain = 0;
    for (const s of all) {
      if (picked.includes(s) || chars + s.text.length > EVIDENCE_CHARS) continue;
      const g = s.words.filter((w) => !covered.has(w)).reduce((n, w) => n + w.length, 0);
      if (g > gain) [best, gain] = [s, g];
    }
    if (!best) break;
    picked.push(best);
    chars += best.text.length;
    for (const w of best.words) covered.add(w);
  }
  return picked
    .sort((a, b) => a.at - b.at)
    .map((s) => s.text)
    .join(' ');
}

export type ClaimVerdict = 'right' | 'wrong' | 'unsaid';

const VERDICT_WORKED: [string, string, string][] = [
  ['Mumbai is the most populous city of India. The capital of India is New Delhi.', 'Mumbai is the capital of India.', 'WRONG'],
  ['Aarhus is the second-largest city in Denmark, with about 290,000 residents.', 'Aarhus has a university.', 'UNSAID'],
  ['Ghent is a city in Belgium with trams and buses.', 'There is a night bus in Ghent.', 'UNSAID'],
  ['The Ninth Symphony was composed by Ludwig van Beethoven between 1822 and 1824.', 'Mozart composed the Ninth Symphony.', 'WRONG'],
  ['Helsinki ist die Hauptstadt Finnlands und liegt an der Ostsee.', 'Helsinki is the capital of Finland.', 'RIGHT'],
  ['El cobre es un metal rojizo, blando y buen conductor. No es atraído por los imanes.', 'Copper is attracted by magnets.', 'WRONG'],
  ['Marie Curie won the Nobel Prize in Physics in 1903 and in Chemistry in 1911.', 'Marie Curie won Nobel Prizes.', 'RIGHT'],
  ['Perth is the capital of the state of Western Australia.', 'Perth is the capital of New Zealand.', 'UNSAID'],
  ['金閣寺は京都市北区にある臨済宗の寺院である。', 'Kinkaku-ji is in Nara.', 'WRONG'],
  ['Lead is a dense metal, about eleven times as heavy as water.', 'Lead is lighter than water.', 'WRONG'],
  ['The Loire is the longest river in France.', 'The Loire is in France.', 'RIGHT'],
]; // prettier-ignore

const verdictCase = (text: string, claim: string) =>
  `Text: ${JSON.stringify(text)}\nStatement: ${JSON.stringify(claim)}\nBy the text alone:`;

export const VERDICT_SYSTEM =
  'You read a text and a statement. You say what the text shows about the statement. Use only the text, never what you know. ' +
  'Reply with one word: RIGHT when the text says the same; WRONG when the text says otherwise (it names another answer, place, person or number); UNSAID when the text does not settle it. What the text does not mention is UNSAID, never WRONG.\n\n' +
  VERDICT_WORKED.map(([t, s, a]) => `${verdictCase(t, s)} ${a}`).join('\n\n');

export const verdictPrompt = (evidence: string, claim: string): string =>
  verdictCase(evidence.slice(0, EVIDENCE_CHARS + 60), claim);

export const VERDICT_TOKENS = 3;

export function parseVerdict(reply: string): ClaimVerdict | null {
  const word = /^\W*(right|wrong|unsaid)\b/i.exec(reply.trim())?.[1].toLowerCase();
  return (word as ClaimVerdict | undefined) ?? null;
}

/** What the lookup found about the question's statement. */
export type Premise = { claim: string; verdict: ClaimVerdict | null; evidence: string };

/**
 * The line for the answer's prompt, after its sources: only when the sources show the statement
 * to be wrong. The answer says so first, from the sources, when the question does state it.
 */
export function wrongNote(p: Premise | null): string {
  if (!p || p.verdict !== 'wrong') return '';
  return (
    `The question checked against the sources: “${p.claim}” is not so (they say: “${p.evidence.slice(0, 300)}”). ` +
    'If the question says or takes that as given, your first sentence says plainly that it is not so and what the sources say instead; only then answer, from the sources. ' +
    'If the question only asks for something, answer it from the sources and leave this check unmentioned.\n'
  );
}
