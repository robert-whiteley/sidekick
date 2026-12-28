/**
 * Open reference sources for what people routinely look up, the pure part: packaged food
 * (Open Food Facts: nutrition, ingredients, allergens, by name or barcode) and US medicines
 * (openFDA: the drug's label, and food and drug recalls). Both are free and need no key; their
 * terms, licences and limits are in docs/research/integrations-strategy.md ("Open reference
 * sources"). Asked by the web lookup (lookup.ts searchWeb) only when the model said the question
 * is about one of these things (the sorter's "product" word): no word list decides it. The question is read on the phone and never sent; what is
 * sent is the lookup's own search words (names of people the user knows already taken out) with
 * the asking words removed, or a valid product code the user typed. Each record found is shown
 * first, kept whole, with its licence and a link. Tested in __tests__/reference-test.ts.
 */
import { clipText, type WebSource } from './lookup-logic';

const str = (v: unknown) => (typeof v === 'string' ? v : '');
type Json = Record<string, unknown>;
const obj = (v: unknown): Json => (v && typeof v === 'object' ? (v as Json) : {});
const arr = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);
const first = (v: unknown) => str(arr(v)[0]) || str(v);

/** What the model said a question is about (the sorter's "product", or the search pass's label). */
export type ReferenceLabel = 'food' | 'medicine' | 'recall' | 'product';

export type ReferenceAsk =
  | { kind: 'food'; words: string }
  | { kind: 'barcode'; code: string }
  | { kind: 'drug'; words: string }
  | { kind: 'recall'; words: string }
  /**
   * The model said a product's label or a recall, not which: each source, each one checked.
   * food only: openFDA is not relevant where the phone is (fdaRelevant), so only Open Food Facts.
   */
  | { kind: 'product'; words: string; foodOnly?: boolean };

/** US states' and territories' own codes: openFDA's labels and recalls are for these markets. */
const US_MARKET = new Set(['US', 'PR', 'GU', 'VI', 'AS', 'MP', 'UM']);

/**
 * Whether openFDA is worth asking from a phone in [country] (ISO code, null when unknown).
 * openFDA holds US drug labels and US recalls only: elsewhere a medicine has other brand names,
 * doses and warnings, and a US recall says nothing about what is sold there, so outside the US it
 * is not asked (Wikipedia answers about the medicine). Unknown country: asked, as before, and the
 * source says it is the US FDA's.
 */
export const fdaRelevant = (country: string | null | undefined): boolean =>
  !country || US_MARKET.has(country.toUpperCase());

/** Whether [digits] is a valid EAN-8, UPC-A, EAN-13 or GTIN-14 (the last digit checks the rest). */
export function isGtin(digits: string): boolean {
  if (!/^(\d{8}|\d{12,14})$/.test(digits)) return false;
  const body = digits.slice(0, -1).split('').reverse();
  const sum = body.reduce((s, d, i) => s + Number(d) * (i % 2 === 0 ? 3 : 1), 0);
  return (10 - (sum % 10)) % 10 === Number(digits.slice(-1));
}

/**
 * A product code typed in [text]: a run of 8 or 12 to 14 digits whose check digit is right (a
 * phone, account or order number almost never is). The model's label says whether it is asked
 * about as a product; this only checks the code.
 */
export function productCodeIn(text: string): string | null {
  for (const m of text.matchAll(/(?<![\d+])(\d{8}|\d{12,14})(?!\d)/g))
    if (isGtin(m[1])) return m[1];
  return null;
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
 * Which open source a question is for, from the model's [label] (never the question's words):  the
 * sorter's "product" (a label or a recall, kind not said: every source is asked) or a narrower
 * label (food, medicine, recall; the smoke check and tests). [question] is read on the phone only, for a product code typed in it (sent only when it
 * is a valid code and the model said the question is about a product); the words that may be sent
 * come from [query], the lookup's search words, with the asking words taken out.
 */
export function referenceAsk(
  label: ReferenceLabel | undefined,
  question: string,
  query: string,
  /** fda: openFDA is relevant where the phone is (fdaRelevant); default true. */
  where: { fda?: boolean } = {},
): ReferenceAsk | null {
  if (!label) return null;
  const fda = where.fda ?? true;
  const code =
    label === 'food' || label === 'product' ? productCodeIn(`${question} ${query}`) : null;
  if (code) return { kind: 'barcode', code };
  const words = subjectWords(query);
  if (!words) return null;
  switch (label) {
    case 'food':
      return { kind: 'food', words };
    case 'medicine':
      return fda ? { kind: 'drug', words } : null;
    case 'recall':
      return fda ? { kind: 'recall', words } : null;
    case 'product':
      return fda ? { kind: 'product', words } : { kind: 'product', words, foodOnly: true };
  }
}

// ---------------------------------------------------------------- addresses

export const FOOD_HOST = 'world.openfoodfacts.org';
export const FDA_HOST = 'api.fda.gov';

const FOOD_FIELDS =
  'code,product_name,product_name_en,brands,quantity,serving_size,nutriments,nutriscore_grade,' +
  'nova_group,ingredients_text,ingredients_text_en,allergens_tags';

/** Open Food Facts asks for a custom User-Agent naming the app (net.ts sends it) and no more
 * than 10 searches and 15 product reads a minute per user; one question makes one request. */
export function foodSearchUrl(words: string): string {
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

/**
 * The words openFDA is searched for: the subject words without numbers (a year or an amount
 * matches no name), at most four. Each is searched on its own (OR) and the replies come back by
 * relevance, so a word that is in no name (an extra word the search pass wrote) never empties
 * the reply, as one quoted phrase of all the words did ("no openFDA source" for a medicine's side
 * effects and for a food recall: Pixel 5, 20 Dec). Which reply fits is then counted on the phone
 * (fdaTerms in fdaHits).
 */
export function fdaTerms(words: string): string[] {
  return [
    ...new Set(
      words
        .split(/\s+/)
        .map((w) => w.replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, ''))
        .filter((w) => w.length >= 2 && !/^\p{N}+$/u.test(w)),
    ),
  ].slice(0, 4);
}

/** How many of [terms] are in [text] (case folded). */
export function fdaHits(text: string, terms: string[]): number {
  const t = text.toLowerCase();
  return terms.filter((w) => t.includes(w.toLowerCase())).length;
}

/** openFDA's search: each term in each field, any of them (+ is OR), as the API reads it. */
function anyOf(fields: string[], words: string): string {
  const terms = fdaTerms(words);
  return fields
    .flatMap((f) => terms.map((w) => `${f}:${encodeURIComponent(w).replace(/%20/g, '+')}`))
    .join('+');
}

/** Labels read per search: the one that names the most of the words is kept (namedLabel). */
const LABELS_READ = 3;
/** Recall reports read per search: the ones that name the most of the words are kept. */
const RECALLS_READ = 20;

function labelUrl(words: string): string {
  return (
    `https://api.fda.gov/drug/label.json?search=${anyOf(['openfda.brand_name', 'openfda.generic_name'], words)}` +
    `&limit=${LABELS_READ}`
  );
}

function recallUrl(kind: 'food' | 'drug', words: string): string {
  return (
    `https://api.fda.gov/${kind}/enforcement.json?search=${anyOf(['product_description'], words)}` +
    `&limit=${RECALLS_READ}`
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
    // Which one is not known: each is asked, and only a record that names the thing is kept.
    case 'product':
      if (ask.foodOnly) return [foodSearchUrl(ask.words)];
      return [
        labelUrl(ask.words),
        foodSearchUrl(ask.words),
        recallUrl('food', ask.words),
        recallUrl('drug', ask.words),
      ];
  }
}

// ---------------------------------------------------------------- answers

export const FOOD_LICENCE = 'ODbL (contains data from Open Food Facts)';
export const FDA_LICENCE = 'Public domain (US FDA, CC0)';

/**
 * The replies to [referenceUrls] (null for a failed one), turned into the sources to show: one,
 * or for a "product" ask each record that names the thing (a medicine's label, a food, recalls).
 * Each is marked as a record, so it is kept whole and first (lookup.ts readPages).
 */
export function parseReference(ask: ReferenceAsk, replies: unknown[]): WebSource[] {
  const label = () => namedLabel(arr(obj(replies[0]).results).map(obj), ask);
  const found = (() => {
    switch (ask.kind) {
      case 'barcode': {
        const r = obj(replies[0]);
        const found = r.status === 1 ? foodSource(obj(r.product)) : null;
        // Tied to the number asked about: the record never said it, so the answer had a product
        // and nothing that it was that number's, and said it knew nothing of the number (Pixel 5,
        // 22 Dec).
        if (found)
          return [{ ...found, text: `Barcode ${ask.code} is ${found.title}. ${found.text}` }];
        // Only when the database itself said it has none; no reply at all says nothing.
        return [r.status === 0 ? noProduct(ask.code) : null];
      }
      case 'food':
        return [pickProduct(arr(obj(replies[0]).products).map(obj), ask.words)];
      case 'drug':
        return [label()];
      case 'recall':
        return [recallSource(recallRows(replies), ask.words)];
      case 'product':
        if (ask.foodOnly) return [pickProduct(arr(obj(replies[0]).products).map(obj), ask.words)];
        return [
          label(),
          pickProduct(arr(obj(replies[1]).products).map(obj), ask.words),
          recallSource(recallRows(replies.slice(2)), ask.words),
        ];
    }
  })();
  return found.filter((x): x is WebSource => !!x).map((x) => ({ ...x, record: true }));
}

/** Said by Open Food Facts itself: it has no product with this code. */
const noProduct = (code: string): WebSource => ({
  name: 'Open Food Facts',
  title: `Barcode ${code}: not in the database`,
  url: `https://world.openfoodfacts.org/product/${code}`,
  text:
    `Barcode ${code} is not in the Open Food Facts database, which was just asked for it, so ` +
    'what product it is on is not known. The database holds mostly food and drink and is filled ' +
    'in by volunteers.',
});

/**
 * Whether a "not found" (404) from [url] is an answer to read: Open Food Facts says that it has no
 * product with a code that way, with a body that says so ("status": 0).
 */
export const missingIsAnswer = (url: string): boolean =>
  url.startsWith(`https://${FOOD_HOST}/api/v2/product/`);

const recallRows = (replies: unknown[]) => replies.flatMap((r) => arr(obj(r).results).map(obj));

/**
 * Of the labels found, the one whose brand or generic name holds the most of the words asked
 * about (the first of equals: openFDA's own order is by relevance); none when no name holds any.
 */
function namedLabel(labels: Json[], ask: ReferenceAsk): WebSource | null {
  if (!('words' in ask)) return null;
  const terms = fdaTerms(ask.words);
  const hits = (label: Json) => {
    const fda = obj(label.openfda);
    return fdaHits([...arr(fda.brand_name), ...arr(fda.generic_name)].map(str).join(' '), terms);
  };
  // A stable sort keeps openFDA's relevance order among labels that name as many words.
  const ranked = labels
    .map((label) => ({ label, n: hits(label) }))
    .filter((x) => x.n > 0)
    .sort((x, y) => y.n - x.n);
  for (const { label } of ranked) {
    const s = labelSource(label);
    if (s) return s;
  }
  return null;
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
  // Said when missing: silence about allergens would read as none.
  bits.push(
    allergens.length
      ? `Allergens: ${allergens.join(', ')}.`
      : 'Allergens: none entered, which does not mean it has none.',
  );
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

/**
 * The label's sections, in the order a reader needs them: what it is for, how to take it, what it
 * can do (side effects, when to stop), interactions, then the warnings. Each is clipped so they
 * all fit; the answer picks what the question is about.
 */
const SECTIONS: [string[], string][] = [
  [['boxed_warning'], 'Boxed warning'],
  [['indications_and_usage', 'purpose'], 'Uses'],
  [['dosage_and_administration'], 'Directions'],
  [['adverse_reactions'], 'Side effects'],
  [['stop_use'], 'Stop use and ask a doctor if'],
  [['drug_interactions', 'ask_doctor_or_pharmacist'], 'Interactions'],
  [['do_not_use'], 'Do not use'],
  [['warnings'], 'Warnings'],
];
const LABEL_CHARS = 1100;
const SECTION_CHARS = 260;

/** A medicine's US label: its main sections, as the label says them. */
export function labelSource(label: Json): WebSource | null {
  const fda = obj(label.openfda);
  const brand = first(fda.brand_name);
  const generic = first(fda.generic_name);
  const setId = str(label.set_id);
  if (!(brand || generic) || !/^[0-9a-f-]{20,40}$/i.test(setId)) return null;
  const parts: string[] = [];
  let room = LABEL_CHARS;
  for (const [keys, heading] of SECTIONS) {
    if (room < 120) break;
    const key = keys.find((k) => section(label, k, 10));
    const t = key ? section(label, key, Math.min(room, SECTION_CHARS)) : '';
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
  // Only the reports that name the most of the words asked about: searched word by word, a report
  // of another product sharing one word ("butter" for peanut butter) is left out when better ones
  // name more of them, and a report needs at least two words when two or more were asked.
  const terms = fdaTerms(words);
  const named = list.filter((r) => str(r.product_description) && str(r.reason_for_recall));
  const hits = (r: Json) => fdaHits(str(r.product_description), terms);
  const most = Math.max(0, ...named.map(hits));
  if (terms.length && most < Math.min(2, terms.length)) return null;
  const rows = named
    .filter((r) => !terms.length || hits(r) === most)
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
