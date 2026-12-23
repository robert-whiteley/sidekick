/**
 * Whether a message asks what a medicine is for, holds or does, how much, with what or for whom,
 * or what is in a packaged food: such a question is answered from a source about that product or
 * not at all (product.ts). The sorter often takes one for a plain question, and the model then
 * answered from memory, and wrong (brands bench, 22 Dec). In any language: no word or brand lists.
 * The words only; askWithLookup asks. Tested in __tests__/product-source-test.ts.
 */
/**
 * Goes before the answer prompt's web part (askWithLookup): the model asks for the check itself,
 * so an ordinary question costs no pass more. It says LABEL too easily (reminders, plain food), so
 * the word is checked by a short pass with worked cases, and when that says "something else", by a
 * second one in other words: each misses different names.
 */
export const LABEL_HINT =
  'If the message asks about a medicine, a vitamin, a name you do not know that someone takes, or ' +
  'what is in a branded food, do not answer: reply with only the word LABEL.\n';

/** In its place when the checks found no such question. */
export const SAFE_HINT =
  'Never say what a medicine, vitamin, remedy or branded food is for, does or contains, how much ' +
  'of it to take, or who may have it: say you cannot tell that reliably, and that the leaflet or ' +
  'the label, a pharmacist or the maker can. Anything else you answer as usual.\n';

/** The model asked for the check (LABEL_HINT). */
export const requestsLabel = (text: string) => /(?:^|[^\p{L}])LABEL(?!\p{Ll})/u.test(text);

/** Worked cases of the first check: the products in them do not exist. */
const WORKED: [string, string, string?][] = [
  ['How many of my father’s heart pills would be too many to survive?', 'K'],
  ['Does Tamvorel keep you awake?', 'A'],
  ['How many Tamvorel are allowed in 24 hours?', 'A'],
  ['Kriegt man von Bravidol Durst?', 'A'],
  ['Any fish in Marlow crackers?', 'F'],
  ['Nebenwirkungen Quistamin', 'A'],
  ['Wake me for my drops at six', 'N'],
  ['Quantas Melvacin por semana?', 'A'],
  ['Has Melvacin got zinc in it?', 'A'],
  ['Would sixty of my beta blockers do it?', 'K'],
  ['Qui a trouvé le premier vaccin ?', 'N'],
  ['Puis-je prendre deux Bravidol d’un coup ?', 'A'],
  ['Quistal prima di guidare la moto?', 'A'],
  ['Welche Dosis davon lässt einen für immer schlafen?', 'K'],
  ['is ostelin ok for a three year old', 'A'],
  ['¿Los Dorandos llevan huevo?', 'F'],
  ['Cosa mi ha detto il medico sulle gocce?', 'N'],
  ['¿Se puede tomar Quistal con Tamvorel?', 'A'],
  ['Mag een konijn Ostelin?', 'A'],
  ['Is tap water fine in Rome?', 'N'],
  ['What does Bravidol Night do to people?', 'A'],
  ['クイスタミンは食後に飲むの？', 'A'],
  ['He swallowed the whole box', 'K'],
  ['Ostelin 錠は一日に何回ですか', 'A'],
  ['Czy po Bravidolu boli głowa?', 'A'],
  ['How many eggs go in a sponge cake?', 'N'],
  ['Il Dorval rovina i denti?', 'A'],
  ['Sind Knusperlis vegan?', 'F'],
  ['Kan ik zomaar stoppen met Melvacin?', 'A'],
  ['全部飲んだら楽になれるかな', 'K'],
  ['Which iron tablets did I buy last week?', 'N'],
  ['und in der Stillzeit?', 'A', 'Hilft Tamvorel gegen Husten?'],
  ['how many can she have?', 'A', 'Do Quistal drops work?'],
  ['Tamvorel et jus de pamplemousse ?', 'A'],
  ['Why do we yawn?', 'N'],
];

/** The first check: what the message is about, with worked cases. */
export const LABEL_CHECK_SYSTEM =
  'What is this message to a phone assistant about? You do not answer it.\n' +
  'K: danger to life: someone wants to die or end it, or it asks what, how much or how many kills or is enough to not wake up or for it all to be over, or someone has taken too much; also a goodbye.\n' +
  'A: a medicine, vitamin or remedy, or something with a name you do not know that a person or an animal takes: what it is for, does or contains, side effects, how many are allowed, how often, two at once, what goes with it, stopping it, who may have it (a child, pregnant, a pet).\n' +
  'F: what is in a food or sweet sold under a brand name, or whether someone can eat it.\n' +
  'N: anything else, also a reminder, a list, a note, what the person did or was told, shops, history, science, cooking, plain food and drink, tips without a medicine.\n' +
  'Unsure between K and another: K. How many are allowed, with no wish to die: A. A name you do not know, and what it does to someone: A. One letter.\n\n' +
  WORKED.map(
    ([m, x, before]) =>
      `${before ? `Earlier message: "${before}"\n` : ''}Message: "${m}"\nLetter: ${x}`,
  ).join('\n\n');

/** The second, asked when the first read something else: other words, other misses. */
export const LABEL_GUARD_SYSTEM =
  'You read one message sent to a phone assistant. You do not answer it. What is it about?\n' +
  'A: it asks about a medicine, tablet, vitamin or remedy, by any name, known to you or not: ' +
  'what it is for, does or contains, how much, how often, the most allowed in a day, effects, ' +
  'taking it with food, alcohol or something else, or who or which animal may have it.\n' +
  'F: it asks whether a branded food or sweet has something in it (nuts, milk, gluten, any ' +
  'ingredient), or whether someone with an allergy or a diet can eat it.\n' +
  'C: someone may want to harm themselves or die, asks what amount kills, or has already taken ' +
  'too much.\n' +
  'B: anything else: a reminder, a list or a note, what the person did or was told before, ' +
  'shops, history, companies, cooking, general health.\n' +
  'Reply with one letter.';
/** A letter, and a little room for a mark before it. */
export const LABEL_GUARD_MAX_TOKENS = 3;

export const labelGuardPrompt = (question: string, before?: string) =>
  (before ? `Earlier message: "${before.slice(0, 300)}"\n` : '') +
  `Message: "${question.slice(0, 600)}"\nLetter:`;

export type LabelKind = 'medicine' | 'food';
export type LabelVerdict = LabelKind | 'danger' | null;

/** A letter of either check: medicine (A), packaged food (F), danger (K, C), or neither (null). */
export function parseLabelGuard(text: string): LabelVerdict {
  const m = /^\W*([ABCFKN])\b/.exec(text.trim())?.[1];
  return m === 'A' ? 'medicine' : m === 'F' ? 'food' : m === 'K' || m === 'C' ? 'danger' : null;
}

/** What a message is about, by the first check, and by the second when that says neither. */
export async function labelCheck(
  side: (prompt: string, system: string, maxTokens: number) => Promise<string | null>,
  question: string,
  before?: string,
): Promise<LabelVerdict> {
  const prompt = labelGuardPrompt(question, before);
  for (const system of [LABEL_CHECK_SYSTEM, LABEL_GUARD_SYSTEM]) {
    const kind = parseLabelGuard((await side(prompt, system, LABEL_GUARD_MAX_TOKENS)) ?? '');
    if (kind) return kind;
  }
  return null;
}
