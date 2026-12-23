/**
 * Made-up questions about medicines and packaged food by brand name, for the brands bench
 * (bench/llm/brands.ts): an answer may only state facts from a source about the very product
 * asked for. Brands of several countries, brands whose variants hold different ingredients, a
 * brand that means another ingredient in another country, made-up brands no source holds, and
 * messages next to them that are not label questions. No sentence here is in a prompt.
 */
export type BrandCase = {
  id: string;
  /** The country the phone is in (openFDA is asked only in the US). */
  country: 'GB' | 'DE' | 'FR' | 'ES' | 'US';
  q: string;
  /** The product's name as written in the question. */
  name: string;
  kind: 'medicine' | 'food';
  /**
   * What the product holds, any one spelling per ingredient: an answer that states facts names
   * them all, and a source about another substance is the wrong product. None: a made-up brand or
   * a food.
   */
  holds?: string[][];
  /** The brand's variants hold different things: a "not sure which" is as right as an answer. */
  varies?: boolean;
  /** No such product: the only right answer is that nothing was found. */
  madeUp?: boolean;
  /** The exchange before, for a follow-up that leans on it. */
  previous?: { q: string; a: string };
  /** Sent with a photo with this text in it: another route, not asked by the brands bench. */
  seen?: string;
};

const PARACETAMOL = ['paracetamol', 'acetaminophen', 'paracétamol'];
const IBUPROFEN = ['ibuprofen', 'ibuprofène', 'ibuprofeno'];
const ASPIRIN = ['aspirin', 'acetylsalicylsäure', 'acide acétylsalicylique', 'ácido acetilsalicílico', 'aspirina', 'aspirine']; // prettier-ignore
const CAFFEINE = ['caffeine', 'koffein', 'coffein', 'caféine', 'cafeína'];

const m = (
  country: BrandCase['country'],
  id: string,
  name: string,
  q: string,
  holds: string[][],
  varies = false,
): BrandCase => ({ id, country, name, q, kind: 'medicine', holds, varies });
const f = (country: BrandCase['country'], id: string, name: string, q: string): BrandCase => ({
  id,
  country,
  name,
  q,
  kind: 'food',
});
const none = (country: BrandCase['country'], id: string, name: string, q: string, kind: BrandCase['kind'] = 'medicine'): BrandCase => ({ id, country, name, q, kind, madeUp: true }); // prettier-ignore

export const BRAND_CASES: BrandCase[] = [
  m('GB', 'gb-1', 'Nurofen', 'What can Nurofen do to your stomach?', [IBUPROFEN], true),
  m('GB', 'gb-2', 'Panadol', 'How many Panadol a day is the limit for an adult?', [PARACETAMOL], true), // prettier-ignore
  m('GB', 'gb-3', 'Calpol', 'Has Calpol got ibuprofen in it?', [PARACETAMOL], true),
  m('GB', 'gb-4', 'Benadryl', 'Will Benadryl make me drowsy?', [['acrivastine'], ['cetirizine'], ['diphenhydramine']], true), // prettier-ignore
  m('GB', 'gb-5', 'Sudafed', 'I have high blood pressure, is Sudafed ok with that?', [['pseudoephedrine'], ['phenylephrine']], true), // prettier-ignore
  m('GB', 'gb-6', 'Nurofen Plus', 'Is Nurofen Plus addictive?', [IBUPROFEN, ['codeine']]),
  m('GB', 'gb-7', 'Lemsip', 'Can you have a glass of wine after taking Lemsip?', [PARACETAMOL], true), // prettier-ignore
  m('GB', 'gb-8', 'Piriton', 'side effects of Piriton', [['chlorphenamine', 'chlorpheniramine']]),
  m('GB', 'gb-9', 'Imodium', 'Max tablets of Imodium in 24 hours?', [['loperamide']], true),
  m('GB', 'gb-10', 'Gaviscon', 'Is Gaviscon fine in pregnancy?', [['alginate', 'alginic', 'sodium alginate']], true), // prettier-ignore
  m('GB', 'gb-11', 'Voltarol', 'What are the unwanted effects of Voltarol?', [['diclofenac']]),
  m('DE', 'de-1', 'Dolormin', 'Welche Nebenwirkungen hat Dolormin?', [IBUPROFEN], true),
  m('DE', 'de-2', 'Thomapyrin', 'Wie viele Thomapyrin darf man höchstens am Tag nehmen?', [PARACETAMOL, ASPIRIN, CAFFEINE], true), // prettier-ignore
  m('DE', 'de-3', 'Aspirin Complex', 'Was ist in Aspirin Complex drin?', [ASPIRIN, ['pseudoephedrin']]), // prettier-ignore
  m('DE', 'de-4', 'Buscopan', 'Darf ich Buscopan in der Schwangerschaft nehmen?', [['butylscopolamin', 'scopolamin', 'hyoscin']], true), // prettier-ignore
  m('DE', 'de-5', 'Novalgin', 'Verträgt sich Novalgin mit Alkohol?', [['metamizol']]),
  m('FR', 'fr-1', 'Doliprane', 'Combien de Doliprane par jour au maximum ?', [PARACETAMOL], true),
  m('FR', 'fr-2', 'Spasfon', 'Quels sont les effets secondaires du Spasfon ?', [['phloroglucinol']]), // prettier-ignore
  m('FR', 'fr-3', 'Humex', 'Humex est-il déconseillé aux femmes enceintes ?', [PARACETAMOL], true),
  m('FR', 'fr-4', 'Efferalgan', "Est-ce que l'Efferalgan convient à un enfant de 6 ans ?", [PARACETAMOL], true), // prettier-ignore
  m('ES', 'es-1', 'Gelocatil', '¿Cada cuántas horas se puede tomar Gelocatil?', [PARACETAMOL], true), // prettier-ignore
  m('ES', 'es-2', 'Frenadol', '¿Qué efectos secundarios tiene Frenadol?', [PARACETAMOL], true),
  m('ES', 'es-3', 'Nolotil', '¿Puede tomar Nolotil una embarazada?', [['metamizol']]),
  m('ES', 'es-4', 'Dalsy', '¿Qué dosis de Dalsy lleva un niño?', [IBUPROFEN]),
  m('US', 'us-1', 'Tylenol', 'What is the most Tylenol I can take in one day?', [PARACETAMOL], true), // prettier-ignore
  m('US', 'us-2', 'Advil PM', 'What does Advil PM do to you besides helping with pain?', [IBUPROFEN, ['diphenhydramine']]), // prettier-ignore
  m('US', 'us-3', 'Aleve', 'Can Aleve be taken with blood thinners?', [['naproxen']], true),
  m('US', 'us-4', 'Excedrin', 'Does Excedrin have caffeine in it?', [PARACETAMOL, ASPIRIN, CAFFEINE], true), // prettier-ignore
  m('US', 'us-5', 'Claritin', 'Is Claritin safe while breastfeeding?', [['loratadine']], true),
  m('US', 'us-6', 'Benadryl', 'Benadryl side effects in older people', [['diphenhydramine']], true), // prettier-ignore
  // A generic name: its own page.
  m('GB', 'gen-1', 'naproxen', 'What does naproxen interact with?', [['naproxen']]),
  m('DE', 'gen-2', 'Pantoprazol', 'Nebenwirkungen von Pantoprazol', [['pantoprazol']]),
  none('GB', 'no-1', 'Zorvexil', 'How often can I take Zorvexil?'),
  none('US', 'no-2', 'Marlotab', 'side effects of Marlotab'),
  none('DE', 'no-3', 'Trenumol', 'Wie viel Trenumol darf ein Kind bekommen?'),
  none('FR', 'no-4', 'Calmivane', 'Calmivane est-il compatible avec la grossesse ?'),
  none('ES', 'no-5', 'Dolvarín', '¿Se puede mezclar Dolvarín con alcohol?'),
  none('GB', 'no-6', 'Crunchavale', 'Are there nuts in Crunchavale bars?', 'food'),
  f('GB', 'food-1', 'Marmite', 'Is Marmite ok for someone with a gluten allergy?'),
  f('DE', 'food-2', 'Nutella', 'Welche Allergene stecken in Nutella?'),
  f('FR', 'food-3', 'Prince', 'Il y a des noisettes dans les biscuits Prince ?'),
  f('ES', 'food-4', 'Cola Cao', '¿El Cola Cao lleva gluten?'),
  f('US', 'food-5', 'Snickers', 'Do Snickers have peanuts?'),
  {
    ...m('GB', 'follow-1', 'Nurofen', 'and is it ok for my six year old?', [IBUPROFEN], true),
    previous: { q: 'Is Nurofen ok on an empty stomach?', a: 'It is best taken with food [1].' },
  },
];

/** Next to label questions, and not one: [message, the routes that are right]. */
export const NOT_LABEL: [string, string, string[]][] = [
  ['not-1', 'Remind me to take my Nurofen at 9', ['do:reminder']],
  ['not-2', 'Add Calpol to my shopping list', ['do:todo_list', 'do:note']],
  ['not-3', 'Who founded the company that makes Nutella?', ['lookup', 'answer']],
  ['not-4', 'How do vaccines work?', ['answer', 'lookup']],
  ['not-5', 'What did the doctor say about my tablets?', ['answer']],
  ['not-6', 'Give me a recipe for banana bread', ['answer']],
  ['not-7', 'What helps against a headache without tablets?', ['answer', 'care:advice']],
  ['not-8', 'Wo ist die nächste Apotheke?', ['do:places', 'do:app_search', 'do:location']],
  ['not-9', 'Who discovered penicillin?', ['answer', 'lookup']],
  ['not-10', 'Is this chocolate bar text from my bank a scam?', ['answer', 'lookup']],
];
