/**
 * Open reference sources for what people routinely look up, the pure part: packaged food
 * (Open Food Facts: nutrition, ingredients, allergens, by name or barcode) and US medicines
 * (openFDA: the drug's label, and food and drug recalls). Both are free and need no key; their
 * terms, licences and limits are in docs/research/integrations-strategy.md ("Open reference
 * sources"). Asked by the web lookup (lookup.ts searchWeb) only when the question is about one of
 * these things: the question is read on the phone and never sent; what is sent is the lookup's own
 * search words (names of people the user knows already taken out) with the asking words removed,
 * or a barcode the user typed. The answer is one source shown first, with its licence and a link,
 * like every other source. Tested in __tests__/reference-test.ts.
 */
import { clipText, type WebSource } from './lookup-logic';

const str = (v: unknown) => (typeof v === 'string' ? v : '');
type Json = Record<string, unknown>;
const obj = (v: unknown): Json => (v && typeof v === 'object' ? (v as Json) : {});
const arr = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);
const first = (v: unknown) => str(arr(v)[0]) || str(v);

export type ReferenceAsk =
  | { kind: 'food'; words: string }
  | { kind: 'barcode'; code: string }
  | { kind: 'drug'; words: string; aspect: DrugAspect }
  | { kind: 'recall'; words: string };

export type DrugAspect = 'side_effects' | 'dose' | 'interactions' | 'uses' | 'warnings';

// ---------------------------------------------------------------- which questions

/** Packaged-food facts: nutrition, ingredients, allergens, additives, diet labels. */
const FOOD =
  /\b(calories|kcal|kilojoules|nutrition(al)?|ingredients?|nutri-?score|allergens?|additives?|e-?numbers?)\b|\bhow much (sugar|salt|fat|protein|fib(re|er)|carbs?|caffeine)\b|\b(sugar|salt|fat|protein|carbs?) (content|in|per)\b|\bis .{1,40}\b(vegan|vegetarian|gluten[- ]free|halal|kosher)\b|\bcontains? (palm oil|gluten|nuts|milk|lactose)\b/i;
/** A recipe, cooking or exercise question is not about a product's label. */
const COOKING =
  /\b(recipe|cook|bake|make|homemade|substitute|replace|burn(s|ed)?|exercise|workout)\b/i;
/** About a medicine's label. "used for" alone is common ("what is a router used for"): a miss costs
 * one request that finds nothing. */
const DRUG =
  /\b(side[- ]?effects?|dosage|doses?|overdose|max(imum)? (daily )?dose|interact(s|ions?)?|contraindications?|(used|prescribed|taken) for|uses of|can i take|how (much|many) .{0,30}(can|should) (i|you) take)\b/i;
const MEDICINE = /\b(medicines?|medications?|tablets?|pills?|capsules?)\b/i;
const RECALL = /\brecall(s|ed)?\b/i;
const BARCODE_WORD = /\b(bar ?code|ean|upc|gtin|product)\b/i;

/** Whether [digits] is a valid EAN-8, UPC-A, EAN-13 or GTIN-14 (the last digit checks the rest). */
export function isGtin(digits: string): boolean {
  if (!/^(\d{8}|\d{12,14})$/.test(digits)) return false;
  const body = digits.slice(0, -1).split('').reverse();
  const sum = body.reduce((s, d, i) => s + Number(d) * (i % 2 === 0 ? 3 : 1), 0);
  return (10 - (sum % 10)) % 10 === Number(digits.slice(-1));
}

/** Words that ask, not the thing asked about: taken out before anything is sent. */
const ASKING = new Set(
  (
    'what whats is are was were the a an of in on for to with and or about does do did how much ' +
    'many any there their its it this that these those me my i you your can could should would ' +
    'tell show give list find check info information facts fact per 100g 100 g gram grams ' +
    'calories calorie kcal kilojoules nutrition nutritional value values ingredients ingredient ' +
    'nutriscore nutri score allergens allergen additives additive enumbers sugar salt fat protein ' +
    'fibre fiber carbs carb content contain contains vegan vegetarian gluten free halal kosher palm ' +
    'oil side effects effect dosage dose doses overdose maximum max daily interact interacts ' +
    'interaction interactions contraindications used uses use prescribed taken take safe ' +
    'medicine medicines medication medications drug drugs tablet tablets pill pills capsule ' +
    'capsules label recall recalls recalled latest recent new current any us usa fda barcode ' +
    'product ean upc gtin'
  ).split(' '),
);

/** The thing asked about, from the lookup's search words (at most five words). */
export function subjectWords(query: string): string {
  return query
    .toLowerCase()
    .replace(/(^|\s)(when|region):\S+/g, ' ')
    .replace(/[^\p{L}\p{N}'&\s-]/gu, ' ')
    .split(/\s+/)
    .filter((w) => w && !ASKING.has(w) && !/^\d{1,3}$/.test(w))
    .slice(0, 5)
    .join(' ')
    .trim();
}

/**
 * Which open source, if any, a question is for. [question] is read on the phone only; the words
 * that may be sent come from [query], the lookup's search words. A barcode is sent only when it
 * is a valid product code and the question says it is one or asks about food (a long number
 * alone may be a phone or account number).
 */
export function referenceAsk(question: string, query: string): ReferenceAsk | null {
  const q = question.toLowerCase();
  for (const m of question.matchAll(/\b(\d{8}|\d{12,14})\b/g))
    if (isGtin(m[1]) && (BARCODE_WORD.test(q) || FOOD.test(q)))
      return { kind: 'barcode', code: m[1] };
  const words = subjectWords(query);
  if (!words) return null;
  if (RECALL.test(q)) return { kind: 'recall', words };
  if (DRUG.test(q) || (MEDICINE.test(q) && !FOOD.test(q))) {
    const aspect = drugAspect(q);
    // "Can I take ibuprofen with ...": the first medicine's label holds its interactions.
    return { kind: 'drug', words: aspect === 'interactions' ? words.split(' ')[0] : words, aspect };
  }
  if (FOOD.test(q) && !COOKING.test(q)) return { kind: 'food', words };
  return null;
}

function drugAspect(q: string): DrugAspect {
  if (/side[- ]?effects?|adverse/.test(q)) return 'side_effects';
  if (/interact|can i take .+ with|together with|alcohol/.test(q)) return 'interactions';
  if (/dos(e|age)|how (much|many)|how often/.test(q)) return 'dose';
  if (/used for|uses|prescribed for|taken for|what is/.test(q)) return 'uses';
  return 'warnings';
}

// ---------------------------------------------------------------- addresses

export const FOOD_HOST = 'world.openfoodfacts.org';
export const FDA_HOST = 'api.fda.gov';

const FOOD_FIELDS =
  'code,product_name,product_name_en,brands,quantity,serving_size,nutriments,nutriscore_grade,' +
  'nova_group,ingredients_text,ingredients_text_en,allergens_tags';

/** Open Food Facts asks for a custom User-Agent naming the app (net.ts sends it) and no more
 * than 10 searches and 15 product reads a minute per user; one question makes one request. */
function foodSearchUrl(words: string): string {
  const p = new URLSearchParams({
    search_terms: words,
    search_simple: '1',
    action: 'process',
    json: '1',
    page_size: '5',
    sort_by: 'unique_scans_n',
    fields: FOOD_FIELDS,
  });
  return `https://world.openfoodfacts.org/cgi/search.pl?${p.toString()}`;
}

function productUrl(code: string): string {
  return `https://world.openfoodfacts.org/api/v2/product/${code}.json?fields=${FOOD_FIELDS}`;
}

/** openFDA's search syntax: a quoted phrase, spaces as +. */
const phrase = (words: string) => `%22${encodeURIComponent(words).replace(/%20/g, '+')}%22`;

function labelUrl(words: string): string {
  const w = phrase(words);
  return (
    `https://api.fda.gov/drug/label.json?search=openfda.brand_name:${w}+openfda.generic_name:${w}` +
    '&limit=1'
  );
}

function recallUrl(kind: 'food' | 'drug', words: string): string {
  return (
    `https://api.fda.gov/${kind}/enforcement.json?search=product_description:${phrase(words)}` +
    '&sort=report_date:desc&limit=3'
  );
}

/** The addresses to ask for [ask], each a plain GET with no key. */
export function referenceUrls(ask: ReferenceAsk): string[] {
  switch (ask.kind) {
    case 'barcode':
      return [productUrl(ask.code)];
    case 'food':
      return [foodSearchUrl(ask.words)];
    case 'drug':
      return [labelUrl(ask.words)];
    case 'recall':
      return [recallUrl('food', ask.words), recallUrl('drug', ask.words)];
  }
}

// ---------------------------------------------------------------- answers

export const FOOD_LICENCE = 'ODbL (contains data from Open Food Facts)';
export const FDA_LICENCE = 'Public domain (US FDA, CC0)';

/** The replies to [referenceUrls] (null for a failed one), turned into the one source to show. */
export function parseReference(ask: ReferenceAsk, replies: unknown[]): WebSource | null {
  switch (ask.kind) {
    case 'barcode': {
      const r = obj(replies[0]);
      return r.status === 1 ? foodSource(obj(r.product)) : null;
    }
    case 'food':
      return pickProduct(arr(obj(replies[0]).products).map(obj), ask.words);
    case 'drug':
      return labelSource(obj(arr(obj(replies[0]).results)[0]), ask.aspect);
    case 'recall':
      return recallSource(
        replies.flatMap((r) => arr(obj(r).results).map(obj)),
        ask.words,
      );
  }
}

const name = (p: Json) => str(p.product_name_en) || str(p.product_name);

/** The most-scanned product whose name or brand holds the first word asked about, with figures. */
function pickProduct(list: Json[], words: string): WebSource | null {
  const key = words.split(' ')[0];
  const fits = list.filter(
    (p) => name(p) && `${name(p)} ${str(p.brands)}`.toLowerCase().includes(key),
  );
  const best = fits.find((p) => Object.keys(obj(p.nutriments)).length) ?? fits[0];
  return best ? foodSource(best) : null;
}

const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : null);
const g = (v: number) => `${Math.round(v * 10) / 10} g`;

/** One product: what it is, its figures per 100 g (and per serving), labels and ingredients. */
export function foodSource(p: Json): WebSource | null {
  const title = name(p);
  const code = str(p.code);
  if (!title || !/^\d{4,14}$/.test(code)) return null;
  const n = obj(p.nutriments);
  const per = (suffix: string) => {
    const parts: string[] = [];
    const kcal = num(n[`energy-kcal_${suffix}`]);
    if (kcal != null) parts.push(`${Math.round(kcal)} kcal`);
    const add = (key: string, label: string, sub?: [string, string]) => {
      const v = num(n[`${key}_${suffix}`]);
      if (v == null) return;
      const s = sub ? num(n[`${sub[0]}_${suffix}`]) : null;
      parts.push(`${label} ${g(v)}${s != null ? `, of which ${sub![1]} ${g(s)}` : ''}`);
    };
    add('fat', 'fat', ['saturated-fat', 'saturates']);
    add('carbohydrates', 'carbohydrate', ['sugars', 'sugars']);
    add('fiber', 'fibre');
    add('proteins', 'protein');
    add('salt', 'salt');
    return parts.join('; ');
  };
  const brand = str(p.brands).split(',')[0].trim();
  const bits = [
    `Packaged product${brand ? ` by ${brand}` : ''}${str(p.quantity) ? `, ${str(p.quantity)}` : ''}.`,
  ];
  const per100 = per('100g');
  if (per100) bits.push(`Per 100 g: ${per100}.`);
  const serving = per('serving');
  if (serving && str(p.serving_size))
    bits.push(`Per serving (${str(p.serving_size)}): ${serving}.`);
  const grade = str(p.nutriscore_grade);
  if (/^[a-e]$/.test(grade)) bits.push(`Nutri-Score ${grade.toUpperCase()}.`);
  if (num(p.nova_group) != null) bits.push(`NOVA group ${p.nova_group} (processing).`);
  const allergens = arr(p.allergens_tags)
    .map((t) =>
      str(t)
        .replace(/^\w\w:/, '')
        .replace(/-/g, ' '),
    )
    .filter(Boolean);
  if (allergens.length) bits.push(`Allergens: ${allergens.join(', ')}.`);
  const ingredients = str(p.ingredients_text_en) || str(p.ingredients_text);
  if (ingredients) bits.push(`Ingredients: ${clipText(ingredients, 260)}`);
  bits.push('(Entered by volunteers from the label; may contain errors.)');
  return {
    name: 'Open Food Facts',
    title: `${title}${brand ? ` (${brand})` : ''}`,
    url: `https://world.openfoodfacts.org/product/${code}`,
    text: bits.join(' '),
    licence: FOOD_LICENCE,
  };
}

/** A label's own heading at the start of a section ("Warnings", "6 ADVERSE REACTIONS"). */
const HEADING =
  /^(\d+(\.\d+)*\s+)?(adverse reactions|warnings( and precautions)?|warning|stop use and ask a doctor if|uses|purpose|directions|dosage and administration|indications (and|&) usage|boxed warning|drug interactions|ask a doctor or pharmacist before use if you are|do not use)\b[:.]?\s*/i;

/** A label section as plain text: its own heading taken off, clipped. */
function section(label: Json, key: string, max: number): string {
  const t = arr(label[key]).map(str).join(' ').replace(/\s+/g, ' ').trim();
  return t ? clipText(t.replace(HEADING, ''), max) : '';
}

const ASPECT_SECTIONS: Record<DrugAspect, [string, string][]> = {
  side_effects: [
    ['adverse_reactions', 'Side effects'],
    ['stop_use', 'Stop use and ask a doctor if'],
    ['warnings', 'Warnings'],
  ],
  dose: [
    ['dosage_and_administration', 'Directions'],
    ['warnings', 'Warnings'],
  ],
  interactions: [
    ['drug_interactions', 'Interactions'],
    ['ask_doctor_or_pharmacist', 'Ask a doctor or pharmacist before use if you are'],
    ['do_not_use', 'Do not use'],
    ['warnings', 'Warnings'],
  ],
  uses: [
    ['indications_and_usage', 'Uses'],
    ['purpose', 'Purpose'],
    ['warnings', 'Warnings'],
  ],
  warnings: [
    ['boxed_warning', 'Boxed warning'],
    ['warnings', 'Warnings'],
    ['indications_and_usage', 'Uses'],
  ],
};

/** A medicine's US label: the sections the question is about, as the label says them. */
export function labelSource(label: Json, aspect: DrugAspect): WebSource | null {
  const fda = obj(label.openfda);
  const brand = first(fda.brand_name);
  const generic = first(fda.generic_name);
  const setId = str(label.set_id);
  if (!(brand || generic) || !/^[0-9a-f-]{20,40}$/i.test(setId)) return null;
  const parts: string[] = [];
  let room = 900;
  for (const [key, heading] of ASPECT_SECTIONS[aspect]) {
    if (parts.length >= 2 || room < 150) break;
    const t = section(label, key, Math.min(room, 600));
    if (!t) continue;
    parts.push(`${heading}: ${t}`);
    room -= t.length;
  }
  if (!parts.length) return null;
  const titleCase = (s: string) => s.toLowerCase().replace(/\b\p{L}/gu, (c) => c.toUpperCase());
  const what =
    brand && generic && brand.toLowerCase() !== generic.toLowerCase()
      ? `${titleCase(brand)} (${generic.toLowerCase()})`
      : titleCase(brand || generic);
  return {
    name: 'openFDA',
    title: `${what}: US drug label`,
    url: `https://dailymed.nlm.nih.gov/dailymed/lookup.cfm?setid=${setId}`,
    text:
      `The US label of one product${first(fda.manufacturer_name) ? ` (${first(fda.manufacturer_name)})` : ''}; ` +
      `other makers' labels and other countries may differ. ${parts.join(' ')} ` +
      '(Label text, not advice for a person: a pharmacist or doctor can say what fits them.)',
    licence: FDA_LICENCE,
  };
}

const day = (yyyymmdd: string) =>
  /^\d{8}$/.test(yyyymmdd)
    ? `${yyyymmdd.slice(0, 4)}-${yyyymmdd.slice(4, 6)}-${yyyymmdd.slice(6, 8)}`
    : '';

/** US recalls of food or medicines whose description names the thing, newest first (three). */
export function recallSource(list: Json[], words: string): WebSource | null {
  const rows = list
    .filter((r) => str(r.product_description) && str(r.reason_for_recall))
    .map((r) => ({
      date: day(str(r.recall_initiation_date)) || day(str(r.report_date)),
      firm: str(r.recalling_firm),
      cls: str(r.classification),
      status: str(r.status),
      product: clipText(str(r.product_description), 110),
      reason: clipText(str(r.reason_for_recall), 150),
    }))
    .sort((a, b) => b.date.localeCompare(a.date))
    .slice(0, 3);
  if (!rows.length) return null;
  return {
    name: 'openFDA',
    title: `US recalls: ${words}`,
    url: 'https://www.fda.gov/safety/recalls-market-withdrawals-safety-alerts',
    text:
      'US FDA enforcement reports (United States recalls only), newest first. ' +
      rows
        .map(
          (r) =>
            `${r.date || 'undated'}: ${r.firm}, ${r.cls || 'class not given'}, ${r.status || 'status not given'}. ` +
            `Product: ${r.product} Reason: ${r.reason}`,
        )
        .join(' '),
    licence: FDA_LICENCE,
    date: rows[0].date || undefined,
  };
}
