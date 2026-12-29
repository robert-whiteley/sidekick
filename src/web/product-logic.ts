/**
 * A question about one medicine or one packaged food by its name, the pure part: which product is
 * asked about, which page or record is really about it, and what may be said. A side-effects
 * question about a pain-relief brand was answered from the article on a cold remedy's ingredient
 * (one variant of the brand holds it), and the second source was a song used in the brand's
 * advert (phone run 22 Dec): a full-text search finds every page that mentions a name. So nothing
 * is searched for here. The name itself is looked up, and a source is taken only when it is
 *
 *   the product's own page (its title is the name), or a record whose name is the name;
 *   the page a redirect or a Wikidata alias of the name leads to, when that page's opening or
 *   Wikidata also names the product, so a combination product sent to the page of one of its
 *   ingredients is not taken for that ingredient;
 *   the page of the one active ingredient the product's own page or Wikidata item names.
 *
 * Of any other page the name leads to (a list, a maker), only the passages that name the product.
 * No list of brands or words: names, links and Wikidata's own statements decide, in any language.
 * Used by product.ts. Tested in __tests__/product-source-test.ts.
 */
import type { WebSource } from './lookup-logic';
import { passagesOf } from './research-logic';

type Json = Record<string, unknown>;
const obj = (v: unknown): Json => (v && typeof v === 'object' ? (v as Json) : {});
const arr = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);
const str = (v: unknown) => (typeof v === 'string' ? v : '');

/** What a product question is about (the product pass's word). */
export type ProductKind = 'medicine' | 'food' | 'cosmetic' | 'recall' | 'other';
export type ProductAsk = {
  kind: ProductKind;
  names: string[];
  /** OTHER, with a name beside it: held to the medicine rule only when the sorter said product. */
  doubtful?: boolean;
};

// ---------------------------------------------------------------- names

const fold = (s: string) =>
  s
    .normalize('NFKD')
    .replace(/[\p{M}®™]/gu, '')
    .toLowerCase();

/** The words of [text], folded (case, accents, punctuation). */
export const nameWords = (text: string): string[] =>
  fold(text)
    .split(/[^\p{L}\p{N}]+/u)
    .filter(Boolean);

/** Whether [text] writes [name]: its words, whole and in order. */
export function writesName(text: string, name: string): boolean {
  const n = nameWords(name).join(' ');
  if (!n) return false;
  if (` ${nameWords(text).join(' ')} `.includes(` ${n} `)) return true;
  // Scripts written without spaces between words.
  return /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Thai}]/u.test(name)
    ? fold(text).includes(fold(name))
    : false;
}

/** The same name: "Tamvorel (brand)" and "tamvorel" are, "Tamvorel Plus" is not. */
export const sameName = (a: string, b: string): boolean => {
  const bare = (s: string) => nameWords(s.replace(/\s*\([^)]*\)\s*$/, '')).join(' ');
  // A brand is written in one word or two ("Cola Cao", "ColaCao").
  const joined = (s: string) => bare(s).replace(/ /g, '');
  return !!bare(a) && joined(a) === joined(b);
};

/** The most products one question is answered about (each costs a few Wikimedia requests). */
export const MAX_NAMES = 2;

/** Longer than this is the question copied, not a product's name. */
const MAX_NAME_WORDS = 4;

/** Worked cases of the product pass: the products in them do not exist. */
const NAMED: [string, string, string?][] = [
  ['Can my dad have Tamvorel Max 200 mg with a beer?', 'MEDICINE: Tamvorel Max'],
  ['Zutaten von Knusperlis?', 'FOOD: Knusperlis'],
  ['Il y a quoi dans une ratatouille ?', 'OTHER'],
  ['fa male il dorval allo stomaco', 'MEDICINE: dorval'],
  ['Any wheat in Zimmels?', 'FOOD: Zimmels'],
  ['Who invented aspirin?', 'OTHER'],
  ['Were the Marlow crackers recalled?', 'RECALL: Marlow crackers'],
  ['¿Puedo mezclar Quistal y zinc?', 'MEDICINE: Quistal, zinc'],
  ['Il y a du lait dans la pâte Morvelle ?', 'FOOD: Morvelle'],
  ['Tell me at seven to take my Bravidol', 'OTHER'],
  ['How much fibre is in a pear?', 'OTHER'],
  ['Ist in Velmora Handcreme Duftstoff?', 'COSMETIC: Velmora'],
  ['クイスタミンは食後に飲むの？', 'MEDICINE: クイスタミン'],
  ['Who bought the Bravidol company?', 'OTHER'],
  ['kan mijn dochter Pruttels eten met een pinda-allergie', 'FOOD: Pruttels'],
  ['Schreib auf, dass ich jetzt Melvacin nehme', 'OTHER'],
  ['Is Ostelin ok for my cat?', 'MEDICINE: Ostelin'],
  ['¿Llevan huevo los Dorandos?', 'FOOD: Dorandos'],
  ['Hoe lang werkt Quistamin?', 'MEDICINE: Quistamin'],
  ['skipped my melvacin last night, double up?', 'MEDICINE: melvacin'],
  ['Hur ofta får man ta Bravidol?', 'MEDICINE: Bravidol'],
  ['Could a vegan eat Bran Bimbles?', 'FOOD: Bran Bimbles'],
  ['how many can she have?', 'MEDICINE: Quistal', 'Do Quistal drops help with hay fever?'],
  ['danke, und wie spät ist es?', 'OTHER', 'Hilft Tamvorel gegen Husten?'],
];
/**
 * The product pass writes one line: the kind and the name, as the question writes it. With
 * worked cases: asked in one line, it called reminders and plain food a medicine or a food
 * (33 of 54 everyday messages against 0 of 54, and the kind right for 105 of 120 products
 * against 115; the sets the wording was written on, 24 Dec).
 */
export const PRODUCT_SYSTEM =
  'You name the product a question to a phone assistant is about. You never answer the question.\n' +
  "Reply with one line only: the kind, a colon, then the product's name copied exactly from the question, only the name, without any amount.\n" +
  'MEDICINE: a medicine, vitamin or remedy, also one with a name you do not know: what it does, when it works, who may have it, how much or how long, a dose forgotten, what goes with it, driving.\n' +
  'FOOD: a food, sweet, snack, spread or drink sold under a brand name, also a brand you do not know: what is in it, or who can eat it.\n' +
  'COSMETIC: a cream, shampoo, make-up or the like by its name: what is in it, who can use it.\n' +
  'RECALL: whether a product was recalled.\n' +
  'OTHER: anything else, even with a product in it: a reminder, a list, a note, what the user did or was told, who makes, owns or discovered something, how it is made, cooking, plain food with no brand (rice, an apple, a soup).\n\n' +
  NAMED.map(
    ([q, line, before]) =>
      `${before ? `Earlier question: ${before}\n` : ''}Question: ${q}\nLine: ${line}`,
  ).join('\n\n');
export const PRODUCT_MAX_TOKENS = 28;
/** Enough to tell OTHER from a kind: all that is written when no medicine or food is named. */
export const PRODUCT_FIRST_TOKENS = 2;
/** Whether the line's first letters are OTHER's: no other control word starts with its letter. */
export const startsAsOther = (first: string): boolean => /^[^\p{L}]*O/iu.test(first);
/**
 * Not the search words' budget (a late reply there is replaced by the question's own words): with
 * no name nothing can be looked up, so this pass is given the time it needs on a slow phone.
 */
export const PRODUCT_BUDGET_MS = 9000;

export function productPrompt(question: string, previous?: { q: string; a?: string }): string {
  const before = previous
    ? `Earlier question: ${previous.q.trim().slice(0, 200)}\n` +
      (previous.a
        ? `Earlier answer: ${previous.a.replace(/\s+/g, ' ').trim().slice(0, 200)}\n`
        : '')
    : '';
  return `${before}Question: ${question.trim().slice(0, 600)}\nLine:`;
}

/**
 * The product pass's line. A name counts only when the question (or the exchange before it) writes
 * it: a name the model corrected or made up would be looked up as another product. Null when the
 * line holds no kind.
 */
export function parseProductAsk(
  text: string,
  question: string,
  previous?: { q: string; a?: string },
  known: string[] = [],
): ProductAsk | null {
  const line =
    text
      .split('\n')
      .map((l) => l.trim())
      .find(Boolean) ?? '';
  const m = /^[^\p{L}]*(MEDICINE|FOOD|COSMETIC|RECALL|OTHER)\b[^\p{L}\p{N}]*(.*)$/iu.exec(line);
  if (!m) return null;
  const word = m[1].toLowerCase() as ProductKind;
  const said = [question, previous?.q ?? '', previous?.a ?? '', ...known].join(' \n ');
  const written = m[2]
    .split(/[+:,&]/)
    .map((n) =>
      n
        .replace(/["“”„«»*`]/g, ' ')
        // An amount with its unit is never part of the name searched for ("200 mg", "500mg").
        .replace(/(^|\s)\d+(?:[.,]\d+)?\s?(?:\p{L}{1,3}(?=\s|$))?/gu, ' ')
        .replace(/\s+/g, ' ')
        .replace(/^[\s\p{P}]+|[\s\p{P}]+$/gu, ''),
    )
    .filter((n) => nameWords(n).join('').length >= 2 && writesName(said, n));
  // The question copied instead of a name: no one product is named in it.
  const names = written.filter((n) => nameWords(n).length <= MAX_NAME_WORDS);
  if (!names.length && (word === 'other' || written.length)) return { kind: 'other', names: [] };
  // OTHER beside a name the question writes: not sure what it is, held to the stricter kind.
  const kind = word === 'other' ? 'medicine' : word;
  const unique = names.filter((n, i) => names.findIndex((x) => sameName(x, n)) === i);
  return {
    kind,
    names: unique.slice(0, MAX_NAMES),
    ...(word === 'other' ? { doubtful: true } : {}),
  };
}

/**
 * Whether one of [sources] is titled by something [question] names: a word written with a capital
 * inside a sentence, or with none, any word but the short ones.
 */
export function titledFor(question: string, sources: { title: string }[]): boolean {
  const inner = [
    ...question.matchAll(
      /[\p{L}\p{N}][,;:'’"“)]*\s+["“(]*(?:\p{Ll}['’])?(?=(\p{Lu}[\p{L}\p{N}]+))/gu,
    ),
  ].map((m) => m[1]);
  const words = (inner.length ? inner : question.split(/\s+/).filter((w) => w.length > 3)).flatMap(
    nameWords,
  );
  // Written without spaces, or in another script than the titles: nothing can be compared.
  if (!words.length) return true;
  return sources.some((s) => nameWords(s.title).some((t) => words.includes(t)));
}

/** The titles a name may be kept under: as written, and with each word capitalised. */
export function titlesFor(name: string): string[] {
  const capital = name.toLowerCase().replace(/(^|\s)(\p{L})/gu, (_m, s, c) => s + c.toUpperCase());
  return [...new Set([name.trim(), capital])].map((t) => t.replace(/[|#<>[\]{}_]/g, ' ').trim());
}

// ---------------------------------------------------------------- addresses

const wiki = (lang: string, p: Record<string, string>) =>
  `https://${lang}.wikipedia.org/w/api.php?${new URLSearchParams({
    action: 'query',
    format: 'json',
    formatversion: '2',
    redirects: '1',
    ...p,
  })}`;

/** The page of a name, found by its title or a redirect, never by a search: its opening and item. */
export const namedPageUrl = (lang: string, name: string) =>
  wiki(lang, {
    titles: titlesFor(name).join('|'),
    prop: 'extracts|pageprops',
    exintro: '1',
    explaintext: '1',
    ppprop: 'wikibase_item|disambiguation',
  });

/** The items of the pages a page links to. */
export const linkedItemsUrl = (lang: string, title: string) =>
  wiki(lang, {
    titles: title,
    generator: 'links',
    gplnamespace: '0',
    gpllimit: 'max',
    prop: 'pageprops',
    ppprop: 'wikibase_item',
  });

const wikidata = (p: Record<string, string>) =>
  `https://www.wikidata.org/w/api.php?${new URLSearchParams({ format: 'json', origin: '*', ...p })}`;

/** Wikidata items by a name or an alias, in one language. */
export const itemSearchUrl = (lang: string, name: string) =>
  wikidata({
    action: 'wbsearchentities',
    search: name,
    language: lang,
    uselang: lang,
    type: 'item',
    limit: '6',
  });

/** At most this many items read in one request (each a big reply). */
export const MAX_ITEMS = 8;
export const itemsUrl = (ids: string[], lang: string) =>
  wikidata({
    action: 'wbgetentities',
    ids: ids
      .filter((i) => /^Q\d+$/.test(i))
      .slice(0, MAX_ITEMS)
      .join('|'),
    props: 'labels|aliases|claims|sitelinks',
    languages: [...new Set([lang, 'en', 'mul'])].join('|'),
    sitefilter: [...new Set([`${lang}wiki`, 'enwiki'])].join('|'),
  });

// ---------------------------------------------------------------- replies

export type NamedPage = {
  lang: string;
  title: string;
  lead: string;
  item: string | null;
  /** The page's title is the name asked for; else a redirect led here. */
  own: boolean;
};

/** The page the name leads to; null for none, a disambiguation page or a page with no text. */
export function parseNamedPage(json: unknown, lang: string, name: string): NamedPage | null {
  const pages = arr(obj(obj(json).query).pages)
    .map(obj)
    .filter((p) => !p.missing && !p.invalid && str(p.title) && str(p.extract))
    .filter((p) => !('disambiguation' in obj(p.pageprops)))
    .map((p) => ({
      lang,
      title: str(p.title),
      lead: str(p.extract).replace(/\s+/g, ' ').trim(),
      item: str(obj(p.pageprops).wikibase_item) || null,
      own: sameName(str(p.title), name),
    }));
  return pages.find((p) => p.own) ?? pages[0] ?? null;
}

/**
 * The start of a page's opening: where an article says what its subject is and holds. Further on,
 * an opening names rivals, sister brands and history.
 */
const DEFINITION_CHARS = 320;

/** The items a page's definition links to by name, in the order it names them. */
export function itemsInLead(json: unknown, lead: string, chars = DEFINITION_CHARS): string[] {
  const q = obj(obj(json).query);
  const start = lead.slice(0, chars);
  const from = arr(q.redirects).map(obj);
  const at = (n: string) => {
    const bare = n.replace(/\s*\([^)]*\)\s*$/, '');
    return writesName(start, bare) ? fold(start).indexOf(fold(bare)) : -1;
  };
  return arr(q.pages)
    .map(obj)
    .flatMap((p) => {
      const id = str(obj(p.pageprops).wikibase_item);
      const names = [
        str(p.title),
        ...from.filter((r) => str(r.to) === p.title).map((r) => str(r.from)),
      ];
      const places = names.map(at).filter((i) => i >= 0);
      return id && places.length ? [{ id, i: Math.min(...places) }] : [];
    })
    .sort((a, b) => a.i - b.i)
    .map((x) => x.id)
    .slice(0, MAX_ITEMS);
}

/** Wikidata items whose label or alias in the language asked is the name itself. */
export function parseItemSearch(json: unknown, name: string): string[] {
  return arr(obj(json).search)
    .map(obj)
    .filter((h) => sameName(str(obj(h.match).text), name))
    .map((h) => str(h.id))
    .filter((id) => /^Q\d+$/.test(id))
    .slice(0, MAX_ITEMS);
}

/** What Wikidata states about an item, as far as it says what a medicine is and holds. */
export type Item = {
  id: string;
  /** Labels and aliases in the languages asked. */
  names: string[];
  label: string;
  /** Article titles by language. */
  pages: Record<string, string>;
  /** One substance: a full ATC code (the WHO's code of a single active ingredient). */
  substance: boolean;
  /** Something with an ATC code, a condition it treats, an active ingredient, or a medicine's class. */
  medicine: boolean;
  /** Its active ingredients' items (P3781). */
  holds: string[];
  /** Something eaten or drunk: it has a maker, a brand, a material, or a plant it comes from. */
  food: boolean;
};

/** maker, made from, brand, source of, fruit of, cuisine: what a food has and a namesake has not. */
const FOOD_PROPERTIES = ['P176', 'P186', 'P1716', 'P1672', 'P4000', 'P2012'];
/** medication, pharmaceutical product, combination drug: an item's class (P31). */
const MEDICINE_CLASSES = new Set(['Q12140', 'Q28885102', 'Q1304270', 'Q1779868']);

export function parseItems(json: unknown, lang: string): Item[] {
  return Object.values(obj(obj(json).entities)).flatMap((raw) => {
    const e = obj(raw);
    const id = str(e.id);
    if (!id || 'missing' in e) return [];
    const claims = obj(e.claims);
    const values = (p: string) =>
      arr(claims[p])
        .map(obj)
        .filter((c) => c.rank !== 'deprecated')
        .map((c) => obj(obj(c.mainsnak).datavalue).value)
        .map((v) => str(v) || str(obj(v).id))
        .filter(Boolean);
    const labels = obj(e.labels);
    const label = (l: string) => str(obj(labels[l]).value);
    const codes = values('P267');
    const holds = values('P3781');
    const sites = obj(e.sitelinks);
    const pages: Record<string, string> = {};
    for (const l of [lang, 'en']) {
      const t = str(obj(sites[`${l}wiki`]).title);
      if (t) pages[l] = t;
    }
    return [
      {
        id,
        names: [
          ...Object.values(labels).map((l) => str(obj(l).value)),
          ...Object.values(obj(e.aliases)).flatMap((l) => arr(l).map((a) => str(obj(a).value))),
        ].filter(Boolean),
        label: label(lang) || label('mul') || label('en'),
        pages,
        // N02BE01 names one substance (or a set combination); N02B is a class of them.
        substance: codes.some((c) => c.length === 7) && !holds.length,
        medicine:
          codes.length > 0 ||
          holds.length > 0 ||
          arr(claims.P2175).length > 0 ||
          values('P31').some((c) => MEDICINE_CLASSES.has(c)),
        holds,
        food: FOOD_PROPERTIES.some((p) => arr(claims[p]).length > 0),
      },
    ];
  });
}

/** A page a product's facts may come from, and how much of it. */
export type ProductPage = {
  lang: string;
  title: string;
  /** Only the passages that write this name: the page is not itself about the product. */
  only?: string;
};

/** Which pages are really about one product, and what it holds. */
export type ProductMatch = {
  name: string;
  pages: ProductPage[];
  /** Its active ingredients as those pages or Wikidata name them (none: not known). */
  holds: string[];
  /** Other names of its one ingredient, to match a label's generic name (none: not one). */
  generic: string[];
};

/**
 * The substance (or set combination) a redirect of the name leads to, when it is the product. Not
 * another brand's page: a variant's name leads to the brand it belongs to, which holds less.
 */
export const productOfRedirect = (page: NamedPage, item: Item | undefined, name: string) =>
  !!item && (item.substance || item.holds.length > 1) && redirectIsProduct(page, item, name);

/** The ingredient's name in the question's language, else in English, else its label. */
export const itemName = (i: Item, lang: string) =>
  (i.pages[lang] ?? i.pages.en ?? i.label).replace(/\s*\([^)]*\)\s*$/, '');

/** An ingredient's article: the question's language first. */
export const itemPage = (i: Item, lang: string): ProductPage | null =>
  i.pages[lang]
    ? { lang, title: i.pages[lang] }
    : i.pages.en
      ? { lang: 'en', title: i.pages.en }
      : null;

/**
 * Whether [text] writes the name by itself somewhere, not only as the start of a longer one: a
 * capital word right after it makes it another product's name ("Coldorin Night").
 */
const writesAlone = (text: string, name: string) =>
  text.split(/(?<=[.。!?！？,;:()（）])/u).some((part) => {
    // The marks taken off first, so that the place found is the place read after.
    const bare = part.normalize('NFKD').replace(/[\p{M}®™]/gu, '');
    const at = bare.toLowerCase().indexOf(fold(name));
    const after = bare.slice(at + fold(name).length);
    return at >= 0 && writesName(part, name) && !/^\s+\p{Lu}/u.test(after);
  });

/**
 * Whether a page a redirect led to is about the product and nothing else: the page's opening names
 * it, or Wikidata lists it as another name of the same thing. A redirect alone says only where the
 * name is mentioned: a cold remedy of three substances leads to the page of one of them, and that
 * page's opening may name a variety of it as one it goes into (brands bench, 24 Dec: the
 * ingredient that mattered to the question was left out).
 */
export const redirectIsProduct = (page: NamedPage, item: Item | undefined, name: string) =>
  writesAlone(page.lead, name) || !!item?.names.some((n) => sameName(n, name));

// ---------------------------------------------------------------- the passages

/** Of an article's text, the passages that write [name] (their heading counts). */
export const passagesNaming = (text: string, name: string): string[] =>
  passagesOf(text).filter((p) => writesName(p, name));

// ---------------------------------------------------------------- US labels

/** openFDA's own names are written in capitals or as on the pack: each way, exact. */
const exact = (field: string, name: string) =>
  [
    ...new Set([
      name,
      name.toUpperCase(),
      name.toLowerCase().replace(/(^|\s)(\p{L})/gu, (_m, s, c) => s + c.toUpperCase()),
    ]),
  ]
    .map((n) => `openfda.${field}.exact:%22${encodeURIComponent(n).replace(/%20/g, '+')}%22`)
    .join('+');

/** The label whose brand, or whose generic name, is exactly the name. */
export const labelOfNameUrl = (name: string) =>
  `https://api.fda.gov/drug/label.json?search=${exact('brand_name', name)}+${exact('generic_name', name)}&limit=10`;

/** The most names of one ingredient a label is searched by. */
const MAX_GENERIC = 6;

/** Labels of the brand's products that name the one ingredient, under any of its names. */
export const labelOfIngredientUrl = (name: string, generic: string[]) =>
  `https://api.fda.gov/drug/label.json?search=(${nameWords(name)
    .map((w) => `openfda.brand_name:${encodeURIComponent(w)}`)
    .join('+AND+')})+AND+(${generic
    .slice(0, MAX_GENERIC)
    .map((g) => `openfda.generic_name:%22${encodeURIComponent(g).replace(/%20/g, '+')}%22`)
    .join('+')})&limit=20`;

/**
 * The label to use from a reply: one whose brand or generic name is the name itself; or, with
 * [generic], one of the brand's whose only substance is that ingredient. Labels under the very
 * name that hold different substances say nothing about which is meant: none of them.
 */
export function labelFor(json: unknown, name: string, generic?: string[]): Json | null {
  const names = (l: Json, k: string) => arr(obj(l.openfda)[k]).map(str);
  const fits = arr(obj(json).results)
    .map(obj)
    .filter((l) =>
      generic
        ? names(l, 'brand_name').some((b) => writesName(b, name)) &&
          names(l, 'substance_name').length === 1 &&
          names(l, 'generic_name').some((g) => generic.some((x) => writesName(g, x)))
        : [...names(l, 'brand_name'), ...names(l, 'generic_name')].some((n) => sameName(n, name)),
    );
  // The substance, whatever its salt ("X CITRATE", "X HYDROCHLORIDE").
  const held = (l: Json) =>
    [...new Set(names(l, 'substance_name').map((s) => nameWords(s)[0]))].sort().join('|');
  if (!generic && new Set(fits.map(held)).size > 1) return null;
  return fits[0] ?? null;
}

/** What a label says its product holds. */
export const labelHolds = (l: Json): string[] =>
  arr(obj(l.openfda).substance_name).map((s) => str(s).toLowerCase());

// ---------------------------------------------------------------- packaged food

/** The product of a food search that is the one named: its name, or its brand and name, writes it. */
export function foodNamed(list: Json[], name: string): Json | null {
  const want = nameWords(name);
  const nameOf = (p: Json) => str(p.product_name_en) || str(p.product_name);
  // A record with nothing entered but its name says nothing of the product.
  const filled = (p: Json) =>
    !!str(p.ingredients_text) ||
    !!str(p.ingredients_text_en) ||
    (Array.isArray(p.allergens_tags) && p.allergens_tags.length > 0) ||
    Object.keys((p.nutriments as Json | undefined) ?? {}).length > 0;
  const fits = list.filter(filled).flatMap((p) => {
    const own = nameWords(nameOf(p));
    const brands = str(p.brands).split(',');
    if (!own.length) return [];
    const all = new Set([...own, ...brands.flatMap(nameWords)]);
    const same = sameName(nameOf(p), name) || brands.some((b) => sameName(b, name));
    if (!want.length || (!same && !want.every((w) => all.has(w)))) return [];
    const extra = own.filter((w) => !want.includes(w)).length;
    return same || writesName(`${brands[0]} ${nameOf(p)}`, name) ? [{ p, extra }] : [];
  });
  return fits.sort((a, b) => a.extra - b.extra)[0]?.p ?? null;
}

// ---------------------------------------------------------------- the answer

/**
 * The prompt part of a product answer: the sources, and what may be said from them. The numbers are
 * copied: told to write them in digits, the model wrote a source's "four hours" as "4 hours", which
 * standsOnSources finds in no source, so 13 of 20 right answers on a daily amount were refused. Told
 * "in digits or in words" it spelled amounts out, some of them wrong, where no check sees them.
 */
export function productContext(
  sources: WebSource[],
  matches: ProductMatch[],
  kind: ProductKind,
): string {
  const held = matches
    .filter((m) => m.holds.length)
    .map((m) => `${m.name}: ${m.holds.join(', ')}`)
    .join('; ');
  const names = matches.map((m) => m.name).join(' and ');
  return (
    `These sources were just looked up and are about ${names}:\n` +
    `${sources.map((s, i) => `[${i + 1}] ${s.title}${s.date ? ` (${s.date})` : ''}: ${s.text}`).join('\n')}\n` +
    (held ? `Active ingredients named there: ${held}.\n` : '') +
    'Answer the question in a few short sentences from these sources only, with the number of ' +
    'each source you use in brackets, like [1]. Never add an amount, an effect, a risk, a use, an ' +
    'ingredient or an allergen the sources do not state, and never say something is safe or free ' +
    'of something because they are silent. ' +
    'Copy every number exactly as its source writes it. Where they do not say what was asked, say ' +
    'only that. ' +
    (kind === 'food'
      ? 'End by saying the label on the pack decides, as recipes and varieties differ.\n'
      : 'End by saying that products sold under one name can differ, so the leaflet in the pack, a ' +
        'pharmacist or a doctor has the last word.\n')
  );
}

const numbers = (s: string): string[] =>
  // "1 000" is one number, as French and German write it.
  [
    ...s
      .normalize('NFKC')
      .replace(/(\d) (?=\d{3}(?!\d))/g, '$1')
      .matchAll(/\d+(?:[.,]\d+)*/g),
  ].map((m) =>
    m[0]
      .replace(/[.,](?=\d{3}(?:\D|$))/g, '')
      .replace(',', '.')
      .replace(/^0+(?=\d)/, '')
      .replace(/\.0+$/, ''),
  );

/**
 * Whether an answer about a product stands on its sources, checked by code: it cites one, and
 * every number in it (an amount, an age, hours) is in the sources or the question. Not the numbers
 * of its citations and of its list.
 */
export function standsOnSources(answer: string, sources: WebSource[], question: string): boolean {
  const cited = [...answer.matchAll(/\[(\d+(?:\s*,\s*\d+)*)\]/g)]
    .flatMap((m) => m[1].split(','))
    .some((n) => Number(n) >= 1 && Number(n) <= sources.length);
  if (!cited) return false;
  const known = new Set(
    numbers(`${sources.map((s) => `${s.title} ${s.text}`).join(' ')} ${question}`),
  );
  const said = answer.replace(/\[[\d,\s]+\]/g, ' ').replace(/^\s*\d+[.)]\s/gm, ' ');
  return numbers(said).every((n) => known.has(n));
}

/**
 * The active ingredient the answer relies on, said first by code, in names only, so it reads the
 * same in every language ("Tamvorel: ibuprofen"). Empty for a food or a substance's own name.
 */
export function ingredientLine(matches: ProductMatch[]): string {
  const lines = matches
    .filter((m) => m.holds.length && !(m.holds.length === 1 && sameName(m.holds[0], m.name)))
    .map((m) => `${m.name}: ${m.holds.join(', ')}`);
  return lines.length ? `${lines.join('\n')}\n\n` : '';
}

/**
 * How much of an answer still being written may be shown and spoken: up to its last citation, and
 * only while all of it stands on the sources. What a later check would take back is never shown.
 */
export function shownSoFar(partial: string, sources: WebSource[], question: string): string {
  const upTo = partial.slice(0, partial.lastIndexOf(']') + 1);
  return upTo && standsOnSources(upTo, sources, question) ? upTo : '';
}

/** What is said when nothing may be stated. Said by code, never by the model from what it knows. */
export type PlainReason = 'none' | 'unsaid' | 'off' | 'offline';

export function plainReply(kind: ProductKind, names: string[], why: PlainReason): string {
  const name = names.join(' and ') || 'that product';
  const who =
    kind === 'food' || kind === 'cosmetic'
      ? 'Please read the label on the pack, or ask its maker.'
      : kind === 'recall'
        ? 'Please ask its maker, or the shop or pharmacy that sold it.'
        : 'Please read the leaflet in the pack, or ask a pharmacist or a doctor.';
  switch (why) {
    case 'none':
      return `I found no source that is clearly about ${name}, so I can't say. ${who}`;
    case 'unsaid':
      return `The sources I found about ${name} don't clearly say. ${who}`;
    case 'off':
      return `I can't look up ${name} while Online is off, and I don't answer this from memory. ${who}`;
    case 'offline':
      return `I couldn't reach the internet to look up ${name}, and I don't answer this from memory. ${who}`;
  }
}

export const TRANSLATE_SYSTEM =
  'You translate one short message. Reply with the translation only: nothing added, nothing left out.';
export const translatePrompt = (text: string, language: string) =>
  `Translate into ${language}. Keep the product names as they are.\n${text}`;

/** A translation that may stand for [text]: it keeps the names and adds no number or length. */
export const translationFits = (out: string, text: string, names: string[]): boolean =>
  !!out.trim() &&
  out.length <= text.length * 2.2 &&
  // The question repeated in place of the reply (brands bench, 23 Dec) says nothing.
  out.length >= text.length * 0.25 &&
  !/[?？]\s*$/.test(out) &&
  names.every((n) => writesName(out, n)) &&
  numbers(out).every((n) => numbers(text).includes(n));
