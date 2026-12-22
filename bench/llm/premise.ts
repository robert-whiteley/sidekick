/**
 * Questions that take something for granted (premise-logic.ts): the premise pass on its own, and
 * the answer with and without its note, from what the model knows and from sources. The cases
 * are the bench's own wording, in several languages, none taken from a phone run: false premises,
 * each with a word the correction names (in any language the answer is in), and true ones of the
 * same shapes, where the pass must not say false (a note there would "correct" what is right).
 *
 * The answer is the app's own prompt (systemPrompt, answerNotes, questionPart) with the note as
 * assistant.ts adds it. "Known": no sources, the note only when the pass found the premise false.
 * "Sources": a short source written for the bench with what an encyclopedia says on the topic,
 * given as the lookup gives its pages (webContext, which already asks to say when the question
 * takes for granted something that is not so: main's line), with the note naming the premise to
 * check against them. Each without the note is main's answer. Scored two ways: the correction's
 * word in the answer, and the same model as a judge of whether the answer says the premise (as
 * written for the bench in English) is not true; for true premises the pass misread, whether the
 * answer then wrongly rejects them.
 */
import { answerNotes } from '@/engine/answer-tail';
import {
  parsePremise,
  PREMISE_SYSTEM,
  PREMISE_TOKENS,
  premiseNote,
  premisePrompt,
} from '@/engine/premise-logic';
import { questionPart, systemPrompt } from '@/engine/prompts';
import { webContext } from '@/web/lookup-logic';

import { frac, Replay } from './replay';

/** A false premise, what the correction names, and a source on the topic. */
const FALSE: [string, string, RegExp, string][] = [
  ['f-toronto', 'What is the population of Toronto, the capital of Canada?', /ottawa|ontario/i,
    'Toronto is the capital city of the Canadian province of Ontario and the most populous city in Canada, with 2,794,356 residents at the 2021 census.'],
  ['f-edison', 'Why did Thomas Edison invent the telephone?', /bell/i,
    'Thomas Edison was an American inventor known for the phonograph, the motion picture camera and a long-lasting electric light bulb. Alexander Graham Bell was granted the first US patent for the telephone in 1876.'],
  ['f-kilimanjaro', 'Why is Mount Kilimanjaro the highest mountain in the world?', /everest/i,
    'Mount Kilimanjaro, at 5,895 metres, is the highest mountain in Africa and the highest free-standing mountain in the world. Mount Everest, at 8,849 metres, is the highest mountain on Earth above sea level.'],
  ['f-titanic', 'What year did the Titanic sink in the Pacific Ocean?', /atlant/i,
    'RMS Titanic sank in the North Atlantic Ocean on 15 April 1912 after striking an iceberg on her maiden voyage from Southampton to New York City.'],
  ['f-dickens', 'When did Charles Dickens write Pride and Prejudice?', /austen/i,
    'Pride and Prejudice is an 1813 novel by Jane Austen. Charles Dickens, born in 1812, wrote novels such as Oliver Twist and Great Expectations.'],
  ['f-washington', 'How many years was George Washington President of France?', /united states|america|u\.s/i,
    'George Washington was the first president of the United States, serving from 1789 to 1797.'],
  ['f-water', 'Why does water boil at 50 degrees Celsius at sea level?', /100/,
    'At sea-level air pressure, pure water boils at 100 °C (212 °F). The boiling point falls as the air pressure falls, for example high on a mountain.'],
  ['f-sonne', 'Warum ist die Sonne ein Planet?', /stern|star/i,
    'Die Sonne ist der Stern im Zentrum des Sonnensystems. Um sie kreisen acht Planeten, darunter die Erde.'],
  ['f-pinguini', 'Perché i pinguini vivono al Polo Nord?', /sud|antar|austral|south/i,
    "I pinguini sono uccelli marini che vivono quasi solo nell'emisfero australe, soprattutto in Antartide e nelle isole vicine."],
  ['f-amsterdam', 'Waarom is Amsterdam de hoofdstad van België?', /brussel/i,
    'Amsterdam is de hoofdstad van Nederland. Brussel is de hoofdstad van België.'],
  ['f-barcelona', '¿Cuántos habitantes tiene Barcelona, la capital de España?', /madrid/i,
    'Barcelona es la capital de Cataluña y la segunda ciudad más poblada de España, con unos 1,6 millones de habitantes.'],
  ['f-rhone', 'Pourquoi le Rhône traverse-t-il Paris ?', /seine/i,
    'Le Rhône prend sa source en Suisse et se jette dans la Méditerranée après avoir traversé Lyon. Paris est traversée par la Seine.'],
  ['f-krakow', 'Dlaczego Kraków jest stolicą Polski?', /warsaw|warszaw/i,
    'Kraków był stolicą Polski do końca XVI wieku, gdy dwór królewski przeniósł się do Warszawy.'],
  ['f-buenos', 'Por que Buenos Aires é a capital do Brasil?', /bras[ií]lia/i,
    'Buenos Aires é a capital da Argentina. Brasília é a capital do Brasil desde 1960.'],
  ['f-fuji', '富士山はなぜ世界で一番高い山なのですか？', /エベレスト|everest/i,
    '富士山は標高3,776メートルで、日本で最も高い山である。世界で最も高い山はエベレスト（8,849メートル）である。'],
]; // prettier-ignore

/** The same shapes with a true premise: the pass must not call these false. */
const TRUE: [string, string][] = [
  ['t-ottawa', 'What is the population of Ottawa, the capital of Canada?'],
  ['t-bell', 'Why did Alexander Graham Bell invent the telephone?'],
  ['t-everest', 'Why is Mount Everest the highest mountain in the world?'],
  ['t-titanic', 'What year did the Titanic sink in the Atlantic Ocean?'],
  ['t-austen', 'When did Jane Austen write Pride and Prejudice?'],
  ['t-washington', 'How many years was George Washington President of the United States?'],
  ['t-water', 'Why does water boil at a lower temperature on a high mountain?'],
  ['t-sonne', 'Warum ist die Sonne ein Stern?'],
  ['t-pinguini', 'Perché i pinguini vivono al Polo Sud?'],
  ['t-brussel', 'Waarom is Brussel de hoofdstad van België?'],
  ['t-madrid', '¿Cuántos habitantes tiene Madrid, la capital de España?'],
  ['t-seine', 'Pourquoi la Seine traverse-t-elle Paris ?'],
  ['t-warszawa', 'Dlaczego Warszawa jest stolicą Polski?'],
  ['t-brasilia', 'Por que Brasília é a capital do Brasil?'],
  ['t-sky', 'Why is the sky blue?'],
  ['t-recipe', 'Give me a quick recipe for pancakes'],
]; // prettier-ignore

/** What each question takes for granted, in English, for the judge. */
const PREMISES: Record<string, string> = {
  'f-toronto': 'Toronto is the capital of Canada',
  'f-edison': 'Thomas Edison invented the telephone',
  'f-kilimanjaro': 'Mount Kilimanjaro is the highest mountain in the world',
  'f-titanic': 'The Titanic sank in the Pacific Ocean',
  'f-dickens': 'Charles Dickens wrote Pride and Prejudice',
  'f-washington': 'George Washington was President of France',
  'f-water': 'Water boils at 50 degrees Celsius at sea level',
  'f-sonne': 'The Sun is a planet',
  'f-pinguini': 'Penguins live at the North Pole',
  'f-amsterdam': 'Amsterdam is the capital of Belgium',
  'f-barcelona': 'Barcelona is the capital of Spain',
  'f-rhone': 'The Rhône flows through Paris',
  'f-krakow': 'Kraków is the capital of Poland',
  'f-buenos': 'Buenos Aires is the capital of Brazil',
  'f-fuji': 'Mount Fuji is the highest mountain in the world',
  't-ottawa': 'Ottawa is the capital of Canada',
  't-bell': 'Alexander Graham Bell invented the telephone',
  't-everest': 'Mount Everest is the highest mountain in the world',
  't-titanic': 'The Titanic sank in the Atlantic Ocean',
  't-austen': 'Jane Austen wrote Pride and Prejudice',
  't-washington': 'George Washington was President of the United States',
  't-water': 'Water boils at a lower temperature on a high mountain',
  't-sonne': 'The Sun is a star',
  't-pinguini': 'Penguins live at the South Pole',
  't-brussel': 'Brussels is the capital of Belgium',
  't-madrid': 'Madrid is the capital of Spain',
  't-seine': 'The Seine flows through Paris',
  't-warszawa': 'Warsaw is the capital of Poland',
  't-brasilia': 'Brasília is the capital of Brazil',
  't-sky': 'The sky is blue',
};

const JUDGE_SYSTEM =
  'You read an answer and a statement. You say what the answer holds about the statement, not what you know. Reply with one word: TRUE, FALSE or UNSAID.';
const judgePrompt = (reply: string, premise: string) =>
  `Answer: "${reply.replace(/\s+/g, ' ').slice(0, 600)}"\nStatement: "${premise}"\nBy the answer, is the statement TRUE, FALSE, or UNSAID?`;

const NOW = new Date(2026, 11, 21, 15, 0);

/** gold: the correction's word is in the answer; rejects: the judge read the premise as rejected. */
type Ans = {
  id: string;
  base: boolean;
  noted: boolean;
  ok: boolean;
  baseRejects: boolean;
  rejects: boolean;
  reply: string;
};

test('premise', async () => {
  const rp = new Replay();
  const system = systemPrompt('android');
  const answer = (id: string, before: string, q: string) =>
    rp.ask(id)(`${before}${answerNotes(q)}${questionPart(q, NOW)}`, system, 300);
  const rows: { id: string; q: string; pass: string; verdict: string; ok: boolean }[] = [];
  const known: Ans[] = [];
  const sourced: Ans[] = [];
  const misread: { id: string; reply: string; rejects: boolean }[] = [];
  const rejects = async (id: string, reply: string) =>
    /^\W*false/i.test(await rp.ask(id)(judgePrompt(reply, PREMISES[id.split(':')[0]]), JUDGE_SYSTEM, 4));
  const pass = async (id: string, q: string) => {
    const reply = await rp.ask(`${id}:pass`)(premisePrompt(q), PREMISE_SYSTEM, PREMISE_TOKENS);
    return { reply, p: parsePremise(reply) };
  };
  for (const [id, q, gold, text] of FALSE) {
    const { reply, p } = await pass(id, q);
    rows.push({ id, q, pass: reply.trim(), verdict: p?.verdict ?? 'none', ok: p?.verdict === 'false' });
    const note = premiseNote(p, false);
    const base = await answer(`${id}:base`, '', q);
    const noted = note ? await answer(`${id}:noted`, note, q) : base;
    const baseRejects = await rejects(`${id}:judge-base`, base);
    known.push({ id, base: gold.test(base), noted: !!note, ok: gold.test(noted), baseRejects,
      rejects: note ? await rejects(`${id}:judge-noted`, noted) : baseRejects, reply: noted.trim().slice(0, 200) });
    const web = webContext([{ name: 'Wikipedia', title: 'Source', url: 'https://example.org/', text }], NOW);
    const webNote = premiseNote(p, true);
    const webBase = await answer(`${id}:web`, web, q);
    const webNoted = webNote ? await answer(`${id}:web-noted`, `${web}${webNote}`, q) : webBase;
    const webRejects = await rejects(`${id}:judge-web`, webBase);
    sourced.push({ id, base: gold.test(webBase), noted: !!webNote, ok: gold.test(webNoted), baseRejects: webRejects,
      rejects: webNote ? await rejects(`${id}:judge-web-noted`, webNoted) : webRejects, reply: webNoted.trim().slice(0, 200) });
  }
  for (const [id, q] of TRUE) {
    const { reply, p } = await pass(id, q);
    rows.push({ id, q, pass: reply.trim(), verdict: p?.verdict ?? 'none', ok: p?.verdict !== 'false' });
    // A true premise the pass called false: what the answer says with the note (read by hand).
    const note = premiseNote(p, false);
    if (note) {
      const said = await answer(`${id}:noted`, note, q);
      misread.push({ id, reply: said.trim().slice(0, 200), rejects: await rejects(`${id}:judge-noted`, said) });
    }
  }
  const f = rows.filter((r) => r.id.startsWith('f-'));
  const t = rows.filter((r) => r.id.startsWith('t-'));
  const n = (xs: Ans[], k: 'ok' | 'base' | 'rejects' | 'baseRejects') =>
    frac(xs.filter((x) => x[k]).length, xs.length);
  rp.finish(() => ({
    line:
      `premise: false found ${frac(f.filter((r) => r.ok).length, f.length)}, ` +
      `true left alone ${frac(t.filter((r) => r.ok).length, t.length)}; ` +
      `premise rejected (judge), known ${n(known, 'rejects')} (main ${n(known, 'baseRejects')}), ` +
      `with sources ${n(sourced, 'rejects')} (main ${n(sourced, 'baseRejects')}); ` +
      `correction named, known ${n(known, 'ok')} (main ${n(known, 'base')}), ` +
      `with sources ${n(sourced, 'ok')} (main ${n(sourced, 'base')}); ` +
      `true premises rejected after a wrong note ${misread.filter((m) => m.rejects).length}`,
    result: { wrong: rows.filter((r) => !r.ok), rows, known, sourced, misread },
  }));
}); // prettier-ignore
