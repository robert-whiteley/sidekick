/**
 * Answers a question about one medicine or packaged food by its name (the sorter's "product"):
 * the name is read from the question by a short model pass, which takes the place of the search
 * words' pass, then looked up by title, redirect and Wikidata name, never by a text search, and
 * only what is really about that product is read (product-logic.ts). The answer is written from
 * those sources alone and checked by code; with no such source, or no lookup, the app says so and
 * points to the leaflet, a pharmacist or a doctor. Nothing here is answered from what the model
 * knows. What leaves the phone is the product's name. Tested in __tests__/product-source-test.ts.
 */
import { detectLanguage, otherLanguageHinted } from '../engine/language-logic';
import { languageLine, namedLanguage } from '../engine/written-language';

import {
  ANSWER_SOURCE_CHARS,
  cleanCitations,
  type Earlier,
  fitSources,
  type WebSource,
  WIKI_LICENCE,
} from './lookup-logic';
import {
  foodNamed,
  ingredientLine,
  type Item,
  itemName,
  itemPage,
  itemSearchUrl,
  itemsInLead,
  itemsUrl,
  labelFor,
  labelHolds,
  labelOfIngredientUrl,
  labelOfNameUrl,
  linkedItemsUrl,
  type NamedPage,
  namedPageUrl,
  parseItems,
  parseItemSearch,
  parseNamedPage,
  parseProductAsk,
  passagesNaming,
  type PlainReason,
  plainReply,
  PRODUCT_MAX_TOKENS,
  PRODUCT_SYSTEM,
  productContext,
  type ProductKind,
  type ProductMatch,
  productOfRedirect,
  type ProductPage,
  productPrompt,
  sameName,
  shownSoFar,
  standsOnSources,
  TRANSLATE_SYSTEM,
  translatePrompt,
  translationFits,
  writesName,
} from './product-logic';
import { foodSearchUrl, foodSource, labelSource } from './reference-logic';
import {
  cleanArticle,
  parseWikipediaArticle,
  passagesOf,
  pickPassages,
  wikipediaArticleUrl,
} from './research-logic';
import { questionWikiLang } from './sources-logic';

type Json = Record<string, unknown>;
const list = (json: unknown, key: string): Json[] => {
  const v = (json as Json | null)?.[key];
  return Array.isArray(v) ? (v as Json[]) : [];
};

/** GET JSON, null on any failure. */
export type Read = (url: string, timeoutMs?: number) => Promise<unknown>;

/** Open Food Facts' search and openFDA are slower than the encyclopedia. */
const RECORD_TIMEOUT_MS = 6000;

/** Which pages are really about the medicine or food called [name], and what it holds. */
export async function matchProduct(
  name: string,
  kind: ProductKind,
  lang: string,
  read: Read,
  /** A language the question may be in, when no one is sure. */
  maybe = lang,
): Promise<ProductMatch> {
  const match: ProductMatch = { name, pages: [], holds: [], generic: [] };
  // The language the question is surely in, one it may be in (a short question), English.
  const langs = [...new Set([lang, maybe, 'en'])];
  const found: NamedPage[] = [];
  for (const l of langs) {
    const p = parseNamedPage(await read(namedPageUrl(l, name)), l, name);
    if (p) found.push(p);
    if (p?.own) break;
  }
  const items = new Map<string, Item>();
  const load = async (ids: string[]) => {
    const need = [...new Set(ids)].filter((i) => !items.has(i));
    if (!need.length) return;
    for (const i of parseItems(await read(itemsUrl(need, lang)), lang)) items.set(i.id, i);
  };
  const itemOf = (p: NamedPage) => (p.item ? items.get(p.item) : undefined);
  const own = found.find((p) => p.own);

  if (kind === 'food') {
    if (!own?.item) return match;
    await load([own.item]);
    if (itemOf(own)?.food) match.pages.push({ lang: own.lang, title: own.title });
    return match;
  }

  /** The product is these substances: with just one, its page is a source too. */
  const holds = (ids: string[]) => {
    const all = [...new Set(ids)].flatMap((i) => items.get(i) ?? []);
    match.holds = all.map((i) => itemName(i, lang));
    if (all.length !== 1) return;
    match.generic = all[0].names;
    const page = itemPage(all[0], lang);
    if (page && !match.pages.some((p) => p.title === page.title)) match.pages.push(page);
  };

  if (own?.item) {
    await load([own.item]);
    const item = itemOf(own)!;
    if (item?.substance) {
      match.pages.push({ lang: own.lang, title: own.title });
      holds([item.id]);
      return match;
    }
    // What its opening says it holds, beside Wikidata's statement: a brand sold with one
    // substance here and another there names them all in its first lines, and Wikidata one.
    const links = await read(linkedItemsUrl(own.lang, own.title));
    const linked = itemsInLead(links, own.lead);
    await load([...(item?.holds ?? []), ...linked]);
    const held = [...(item?.holds ?? []), ...linked.filter((i) => items.get(i)?.substance)];
    if (item?.medicine || held.length) {
      match.pages.push({ lang: own.lang, title: own.title });
      holds(held);
      return match;
    }
    // Ingredients named further on in the opening: the page is a medicine's, and what each of its
    // products holds is read there, not taken from the first one named.
    const later = itemsInLead(links, own.lead, own.lead.length);
    await load(later);
    const named = later.filter((i) => items.get(i)?.substance);
    if (named.length) {
      match.pages.push({ lang: own.lang, title: own.title });
      match.holds = named.map((i) => itemName(items.get(i)!, lang));
      return match;
    }
    // A namesake (a surname, a town): the name may still be a medicine's in Wikidata.
  }

  const redirects = found.filter((p) => !p.own);
  const hits = (
    await Promise.all(
      langs.map(async (l) => parseItemSearch(await read(itemSearchUrl(l, name)), name)),
    )
  ).flat();
  await load([...redirects.flatMap((p) => p.item ?? []), ...hits]);
  const named = hits
    .flatMap((i) => items.get(i) ?? [])
    .filter((i) => i.medicine && i.names.some((n) => sameName(n, name)));
  const said = [
    ...redirects.filter((p) => productOfRedirect(p, itemOf(p), name)).map((p) => itemOf(p)!),
    ...named.filter((i) => i.substance || i.holds.length),
  ];
  // What each says the product holds; two that differ settle nothing.
  const sets = [...new Set(said.map((i) => (i.holds.length ? i.holds : [i.id]).sort().join('|')))];
  if (sets.length === 1) {
    const ids = sets[0].split('|');
    await load(ids);
    const whole = said.find((i) => i.holds.length > 1);
    const page = whole && itemPage(whole, lang);
    if (page) match.pages.push(page);
    holds(ids);
  }
  // A page the name leads to that is not the product's: only what it says of the product.
  for (const p of redirects)
    if (!match.pages.some((x) => x.lang === p.lang && x.title === p.title))
      match.pages.push({ lang: p.lang, title: p.title, only: name });
  return match;
}

/** Reads what a match found, as sources: the record first, then the pages' passages. */
async function sourcesFor(
  match: ProductMatch,
  kind: ProductKind,
  question: string,
  usLabels: boolean,
  read: Read,
): Promise<WebSource[]> {
  let record: WebSource | null = null;
  if (kind === 'food') {
    const p = foodNamed(
      list(await read(foodSearchUrl(match.name), RECORD_TIMEOUT_MS), 'products'),
      match.name,
    );
    record = p && foodSource(p);
  } else if (usLabels) {
    let l = labelFor(await read(labelOfNameUrl(match.name), RECORD_TIMEOUT_MS), match.name);
    if (!l && match.generic.length)
      l = labelFor(
        await read(labelOfIngredientUrl(match.name, match.generic), RECORD_TIMEOUT_MS),
        match.name,
        match.generic,
      );
    record = l && labelSource(l);
    if (l && record && !match.holds.length) match.holds = labelHolds(l);
  }
  const pages = await Promise.all(
    match.pages.slice(0, 2).map(async (p: ProductPage) => {
      const text = cleanArticle(
        parseWikipediaArticle(await read(wikipediaArticleUrl(p.lang, p.title))),
      );
      const kept = p.only ? passagesNaming(text, p.only) : [];
      const source: WebSource = {
        name: 'Wikipedia',
        title: p.title,
        url: `https://${p.lang}.wikipedia.org/wiki/${encodeURIComponent(p.title.replace(/ /g, '_'))}`,
        licence: WIKI_LICENCE,
        text: p.only ? kept.slice(0, 3).join(' ') : (passagesOf(text)[0] ?? ''),
      };
      return { source, query: match.name, text: p.only ? '' : text };
    }),
  );
  const room = ANSWER_SOURCE_CHARS - (record?.text.length ?? 0);
  const picked = pickPassages(
    pages.filter((p) => p.source.text),
    question,
    Math.max(room, 500),
  ).map((p) => ({ ...p.source, text: p.passages.join(' ') }));
  return [
    ...(record ? [{ ...record, record: true }] : []),
    ...fitSources(picked, Math.max(room, 500)),
  ];
}

type Asked = { text: string; stats: { totalMs: number; ttftMs: number } };

export type ProductDeps = {
  /** Online lookup is on. */
  enabled: () => boolean;
  online: () => Promise<boolean>;
  read: Read;
  /** A short pass of the model with its own system prompt; null when late or failed. */
  side: (prompt: string, system: string, maxTokens: number) => Promise<string | null>;
  /** Whether the names may leave the phone (engine/query-check.ts), asked before the first read. */
  mayAsk?: (words: string) => Promise<boolean>;
  /** What is said when they may not. */
  stopped?: () => Promise<string>;
  /** The ordinary search with the news (a recall). */
  news: (query: string) => Promise<WebSource[]>;
  /** The offline packs' articles for some words. */
  packs?: (words: string) => Promise<WebSource[]>;
  usLabels: boolean;
  knownNames: string[];
  undoLast?: () => void;
};

export type ProductAnswer<T> = T & {
  web: WebSource[];
  webQuery?: string;
  offline?: boolean;
  offAsked?: boolean;
  /** Written or checked by the product rule: no later pass may write it again. */
  product: true;
};

/** The app's own words when nothing may be stated (plainReply), in the question's language. */
export async function saidPlainly(
  question: string,
  kind: ProductKind,
  names: string[],
  why: PlainReason,
  side: ProductDeps['side'],
): Promise<string> {
  const said = plainReply(kind, names, why);
  const language =
    namedLanguage(question) ??
    (otherLanguageHinted(question) ? `the language of "${question.slice(0, 200)}"` : null);
  const other = language
    ? await side(translatePrompt(said, language), TRANSLATE_SYSTEM, 160)
    : null;
  return other && translationFits(other, said, names) ? other.trim() : said;
}

/** Answers [question] about a product; null when it is about none (the ordinary path goes on). */
export async function answerProduct<T extends Asked>(
  question: string,
  ask: (prompt: string, onText: (t: string) => void, o?: { undoable?: boolean }) => Promise<T>,
  onText: (t: string) => void,
  deps: ProductDeps,
  previous?: Earlier | string,
  onStatus?: (line: string) => void,
  /**
   * 'sorted': the sorter said the question is about a product: with no name read, that is said.
   * 'unsure': the model asked for a lookup, or the harm check read a medicine question: only for a
   * product named plainly.
   */
  by: 'sorted' | 'unsure' = 'sorted',
  /** The harm check read a question about a medicine: a name of no clear kind is one. */
  medicine = false,
): Promise<ProductAnswer<T> | null> {
  const t0 = Date.now();
  const before = typeof previous === 'string' ? { q: previous } : previous;
  const line = await deps.side(productPrompt(question, before), PRODUCT_SYSTEM, PRODUCT_MAX_TOKENS);
  const asked = line ? parseProductAsk(line, question, before) : null;
  if (asked?.kind === 'other') return null;
  // Not the sorter's word but an answer that asked for a lookup: only for a product named plainly.
  if (by === 'unsure' && (!asked?.names.length || asked.doubtful)) return null;
  if (asked?.doubtful && !medicine) return null;
  // Found by an ordinary search, not by its name: there is no open record of what one holds.
  if (by === 'sorted' && asked?.kind === 'cosmetic' && deps.enabled() && (await deps.online()))
    return null;
  let kind = asked?.kind ?? 'medicine';
  // A person the user knows is never sent as a product's name.
  const names = (asked?.names ?? []).filter((n) => !deps.knownNames.some((k) => sameName(k, n)));
  const namedIn = Date.now() - t0;

  const plain = async (
    why: PlainReason,
    more: { webQuery?: string; offline?: boolean; offAsked?: boolean } = {},
    spent?: T,
  ): Promise<ProductAnswer<T>> => {
    const text = await saidPlainly(question, kind, names, why, deps.side);
    onText(text);
    console.log(`[lookup] product: ${kind}, said plainly (${why})`);
    const stats = spent?.stats ?? { totalMs: Date.now() - t0, ttftMs: Date.now() - t0 };
    return { ...(spent as T), stats, text, web: [], ...more, product: true };
  };

  if (!names.length) return plain('none');
  const reachable = deps.enabled() && (await deps.online());
  if (reachable && deps.mayAsk && !(await deps.mayAsk(names.join(' ')))) {
    const text = deps.stopped ? await deps.stopped() : plainReply(kind, names, 'none');
    onText(text);
    const spent = Date.now() - t0;
    const stats = { totalMs: spent, ttftMs: spent };
    return { ...({} as T), stats, text, web: [], product: true };
  }
  onStatus?.(reachable ? 'Looking it up online…' : 'Looking it up on this phone…');
  let answered = 0;
  const read: Read = async (url, ms) => {
    const json = await deps.read(url, ms).catch(() => null);
    if (json) answered++;
    return json;
  };
  const lang = questionWikiLang(question) ?? 'en';
  const maybe = lang === 'en' ? detectLanguage(question).code : lang;
  let matches: ProductMatch[] = [];
  let sources: WebSource[] = [];
  let webQuery: string | undefined;
  if (kind === 'recall') {
    matches = names.map((name) => ({ name, pages: [], holds: [], generic: [] }));
    if (reachable) {
      webQuery = names.join(' ');
      const news = await deps.news(webQuery).catch(() => [] as WebSource[]);
      sources = fitSources(
        news.filter((s) => names.every((n) => writesName(`${s.title} ${s.text}`, n))),
      );
      answered = 1;
    }
  } else if (reachable && kind === 'cosmetic') {
    // No open record of cosmetics is read: asked only once the ordinary search found nothing.
    answered = 1;
  } else if (reachable) {
    webQuery = names.join(' ');
    const each: WebSource[][] = [];
    for (const name of names) {
      let m = await matchProduct(name, kind, lang, read, maybe);
      let s = await sourcesFor(m, kind, question, deps.usLabels, read);
      if (!s.length && names.length === 1) {
        // The pass took a medicine for a food or the other way: the name decides, not the kind.
        const other: ProductKind = kind === 'food' ? 'medicine' : 'food';
        m = await matchProduct(name, other, lang, read, maybe);
        s = await sourcesFor(m, other, question, deps.usLabels, read);
        if (s.length) kind = other;
      }
      if (!s.length) break;
      matches.push(m);
      each.push(s);
    }
    // Asked about two: an answer about one of them would pass for an answer about both.
    if (each.length === names.length)
      sources = each.flatMap((s) => fitSources(s, ANSWER_SOURCE_CHARS / each.length));
  } else if (deps.packs) {
    for (const name of names) {
      const s = (await deps.packs(name).catch(() => [] as WebSource[])).filter((x) =>
        sameName(x.title, name),
      );
      if (!s.length) break;
      matches.push({ name, pages: [], holds: [], generic: [] });
      sources.push(...s.slice(0, 1));
    }
    if (matches.length < names.length) sources = [];
  }
  console.log(
    `[lookup] product: ${kind}, named in ${namedIn} ms; ${sources.length} sources (${[...new Set(sources.map((s) => s.name))].join(', ')}) in ${Date.now() - t0 - namedIn} ms`,
  );
  if (!sources.length) {
    if (!deps.enabled()) return plain('off', { offAsked: true });
    if (!reachable || !answered) return plain('offline', { offline: true, webQuery });
    return plain('none', { webQuery });
  }
  onStatus?.(`Reading ${sources.length} ${sources.length === 1 ? 'source' : 'sources'}…`);
  const head = ingredientLine(matches);
  const reply = await ask(
    `${productContext(sources, matches, kind)}${languageLine(question)}Question: ${question.trim()}`,
    (t) => {
      const ok = shownSoFar(t, sources, question);
      if (ok) onText(head + cleanCitations(ok, sources.length));
    },
    { undoable: true },
  );
  if (!standsOnSources(reply.text, sources, question)) {
    deps.undoLast?.();
    return plain('unsaid', { webQuery }, reply);
  }
  const text = head + cleanCitations(reply.text.trim(), sources.length);
  onText(text);
  return {
    ...reply,
    text,
    web: sources.map((s, i) => ({ ...s, ref: i + 1 })),
    webQuery,
    product: true,
  };
}
