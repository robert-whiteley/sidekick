import { getNetworkStateAsync } from 'expo-network';

import {
  answerStopped,
  askLlmAside,
  askLlmSide,
  cancelLlm,
  ensureLlm,
  undoLastTurn,
} from '@/engine/llm';
import { isDictionarySource } from '@/engine/knowledge-packs-logic';
import { onlineAllowed } from '@/engine/online-access';
import { mayGoOut, riskRead } from '@/engine/outward-gate';
import { mayAsk, stoppedReply } from '@/engine/query-check';
import { evidenceFor, wrongNote, type ClaimVerdict, type Premise } from '@/engine/premise-logic';
import { getSettings } from '@/engine/settings';
import { ACT_SYSTEM, ACT_TOKENS, actPrompt, parseAct } from '@/engine/act-logic';
import { listSpeakers } from '@/memory/store';
import {
  cleanArticle,
  MIN_WIKI_READS,
  answerPassages,
  anyWordQuery,
  articleFacts,
  parseWikipediaArticle,
  parseWikipediaSearch,
  rankCandidates,
  titledIn,
  type ReadPage,
  wikipediaArticleFactsUrl,
  wikipediaSearchUrl,
  wikipediaTitle,
} from './research-logic';
import {
  langOfQuery,
  questionWikiLang,
  gdeltSpan,
  searchFilters,
  parseWikidata,
  wikidataIdsUrl,
  wikidataUrl,
} from './sources-logic';
import {
  ANSWER_SOURCE_CHARS,
  buildQuery,
  cleanCitations,
  fitSources,
  FULL_READS,
  holdBack,
  LOOKUP_HINT,
  LOOKUP_NOW_HINT,
  LOOKUP_OFF_HINT,
  LOOKUP_OFF_REPLY,
  requestsLookup,
  searchAgainWords,
  CONTROL_WORDS,
  withoutControlWords,
  citesSources,
  headlineList,
  NEWS_FROM_SOURCES,
  duckDuckGoUrl,
  type Earlier,
  followUpQuery,
  lookupFailedNote,
  LOOKUP_OFFLINE_NOTE,
  LOOKUP_TIMEOUT_MS,
  NEWS_TIMEOUT_MS,
  mergeSources,
  MAX_SOURCES,
  MODEL_QUERY_BUDGET_MS,
  MODEL_QUERY_FOLLOWUP_BUDGET_MS,
  MODEL_QUERY_MAX_TOKENS,
  type ModelQuery,
  modelQueryPrompt,
  modelQueryRequest,
  modelQuerySystem,
  normaliseSearxUrl,
  parseDuckDuckGo,
  parseDuckDuckGoMore,
  wikidataIdOf,
  parseSearx,
  parseModelQuery,
  searxUrl,
  USER_AGENT,
  webContext,
  type WebSource,
  WIKI_CANDIDATES,
} from './lookup-logic';
import {
  currentEventsUrl,
  feedSources,
  gdeltUrl,
  interleave,
  MAX_FEED_BYTES,
  MAX_FEEDS,
  normaliseFeedUrl,
  parseCurrentEvents,
  parseFeed,
  parseGdelt,
  topicWords,
} from './news-logic';
import { type Fetch, type PrivateInit, privateFetch, readCapped } from './net';
import { SAFE_HINT } from './label-check';
import { answerProduct, saidPlainly } from './product';
import { politeFetch, wikimedia } from './rate-limit';
import {
  fdaRelevant,
  missingIsAnswer,
  parseReference,
  productCodeIn,
  referenceAsk,
  type ReferenceLabel,
  referenceUrls,
} from './reference-logic';
import { netCounts, onServerReachedAgain } from './reachability';
import {
  parseProductAsk,
  PRODUCT_BUDGET_MS,
  PRODUCT_FIRST_TOKENS,
  PRODUCT_MAX_TOKENS,
  PRODUCT_SYSTEM,
  productPrompt,
  startsAsOther,
  titledFor,
  writesName,
} from './product-logic';
import {
  type CurrentHit,
  currentCandidates,
  currentExcerpt,
  currentRoom,
  currentSearchUrls,
  currentSource,
  freshnessNote,
  historyUrl,
  htmlSections,
  pageHtmlUrl,
  pageMentions,
  parseCurrentSearch,
  parseHistory,
  parseLead,
  parsePageHtml,
  pickSections,
  refineSearchUrl,
  staleNews,
} from './current-logic';

export type { WebSource };

/** Time kept for the request itself when waiting for a Wikimedia slot or a retry. */
const REQUEST_ROOM_MS = 1000;

// One shared view with the weather, research and shared pages (reachability.ts).
export { netCounts, onServerReachedAgain };

/**
 * Answers kept for a while by address (in memory only, never on disk): a follow-up, the same
 * question again or a second search that finds the same page costs no request, which also keeps
 * the phone inside Wikimedia's per-minute limit.
 */
export const JSON_CACHE_MS = 10 * 60_000;
export const JSON_CACHE_MAX = 64;
const jsonCache = new Map<string, { at: number; json: unknown }>();

/** Empties the kept answers (tests; the app forgets them on restart). */
export function clearJsonCache() {
  jsonCache.clear();
}

/** GET JSON with a timeout; any failure is null (the answer then stays offline). */
export async function fetchJson(
  url: string,
  timeoutMs = LOOKUP_TIMEOUT_MS,
  doFetch?: Fetch,
): Promise<unknown> {
  const kept = jsonCache.get(url);
  if (kept && Date.now() - kept.at < JSON_CACHE_MS) return kept.json;
  if (kept) jsonCache.delete(url);
  const json = await fetchJsonNow(url, timeoutMs, doFetch);
  if (json != null) {
    jsonCache.set(url, { at: Date.now(), json });
    if (jsonCache.size > JSON_CACHE_MAX) jsonCache.delete(jsonCache.keys().next().value!);
  }
  return json;
}

async function fetchJsonNow(url: string, timeoutMs: number, doFetch?: Fetch): Promise<unknown> {
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), timeoutMs);
  try {
    const res = await politeFetch(
      (u, init: PrivateInit) => privateFetch(u, init, doFetch),
      url,
      {
        signal: ctl.signal,
        // Wikimedia asks API clients to name themselves in this header too (the app's name only).
        headers: { Accept: 'application/json', 'Api-User-Agent': USER_AGENT },
      },
      { deadline: Date.now() + timeoutMs - REQUEST_ROOM_MS },
    );
    if (!res) return null; // over the Wikimedia budget for now: no result, nothing sent
    if (!res.ok && !(res.status === 404 && missingIsAnswer(url))) return null;
    return await res.json();
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

/**
 * GET a feed's text with a timeout; null on any failure, a non-https final address (after
 * redirects) or a body over MAX_FEED_BYTES.
 */
export async function fetchText(
  url: string,
  timeoutMs = LOOKUP_TIMEOUT_MS,
  doFetch?: Fetch,
  accept = 'application/rss+xml, application/atom+xml, application/xml, text/xml',
): Promise<string | null> {
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), timeoutMs);
  try {
    const res = await politeFetch(
      (u, init: PrivateInit) => privateFetch(u, init, doFetch),
      url,
      {
        signal: ctl.signal,
        headers: { Accept: accept },
      },
      { deadline: Date.now() + timeoutMs - REQUEST_ROOM_MS },
    );
    if (!res) return null;
    if (!res.ok || (res.url && !res.url.startsWith('https://'))) return null;
    if (Number(res.headers?.get?.('content-length') ?? 0) > MAX_FEED_BYTES) return null;
    const text = await res.text();
    return text.length > MAX_FEED_BYTES ? null : text;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

/**
 * GET a file's bytes (a picture for an answer, lead-picture.ts) with a timeout; null on any
 * failure, a final address off https, or a body over [maxBytes] (never downloaded past it).
 */
export async function fetchBytes(
  url: string,
  maxBytes: number,
  accept: string,
  timeoutMs = LOOKUP_TIMEOUT_MS,
  doFetch?: Fetch,
): Promise<Uint8Array | null> {
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), timeoutMs);
  try {
    const res = await politeFetch(
      (u, init: PrivateInit) => privateFetch(u, init, doFetch),
      url,
      { signal: ctl.signal, headers: { Accept: accept } },
      { deadline: Date.now() + timeoutMs - REQUEST_ROOM_MS },
    );
    if (!res || !res.ok || (res.url && !res.url.startsWith('https://'))) return null;
    if (Number(res.headers?.get?.('content-length') ?? 0) > maxBytes) return null;
    const body = await readCapped(res, maxBytes);
    return body.truncated ? null : body.bytes;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

export type SearchOptions = {
  /** The user's SearXNG address ('' = none). */
  searx: string;
  /** A news question: add GDELT, Wikipedia current events and the user's feeds. */
  news: boolean;
  /** The user's RSS/Atom feeds (https only). */
  feeds: string[];
  now: Date;
  /**
   * The question as asked: Wikipedia's hits are reranked against it on the phone
   * (rankCandidates). Never sent.
   */
  question?: string;
  /**
   * Research: also Wikidata's figures for the top pages (one more Wikimedia request) and more
   * sources per search than the quick lookup's three.
   */
  deep?: boolean;
  /**
   * The model said the question is about a product's label or a recall (the sorter's "product"):
   * the open reference sources are asked too
   * (reference-logic.ts). Never decided from the question's words.
   */
  refer?: ReferenceLabel;
  /**
   * The phone's country (ISO code), or null when it can't be told. openFDA holds US labels and US
   * recalls only, so it is asked only for a phone in the US or one whose country is not known
   * (reference-logic.ts fdaRelevant). Undefined: not known.
   */
  country?: string | null;
};

/** Open Food Facts' search is slower than the encyclopedia's (1 to 3 s): a little more time. */
export const REFERENCE_TIMEOUT_MS = 6000;

export type Getters = {
  json: (url: string, timeoutMs?: number) => Promise<unknown>;
  text: (url: string) => Promise<string | null>;
};

const defaultGetters: Getters = {
  json: (u, t) => fetchJson(u, t),
  text: (u) => fetchText(u),
};

/**
 * Wikipedia + DuckDuckGo Instant Answers (+ the user's SearXNG, if set), all at once. For news
 * questions also GDELT headlines, Wikipedia's current events and the user's feeds, in parallel.
 * A news question with no topic ("what's the news today?") skips the encyclopedia sources.
 */
export async function searchWeb(
  query: string,
  opts: SearchOptions,
  get: Getters = defaultGetters,
): Promise<WebSource[]> {
  // Every web search of the app is made here: its words are read before the first byte of them
  // leaves (engine/query-check.ts).
  if (!(await mayAsk(query, opts.question))) return [];
  const base = normaliseSearxUrl(opts.searx);
  // A search the plan wrote for a place's own Wikipedia ("de: words"): that language's articles.
  const { filters } = searchFilters(query);
  const { lang, words: qw } = langOfQuery(query);
  query = qw;
  const words = opts.news ? topicWords(query) : [];
  const general = !opts.news || words.length > 0;
  const gdelt = opts.news ? gdeltUrl(query, 8, gdeltSpan(filters.when)) : null;
  const feeds = opts.news
    ? [...new Set(opts.feeds.map(normaliseFeedUrl).filter((u): u is string => !!u))].slice(
        0,
        MAX_FEEDS,
      )
    : [];
  let ddgItem: string | null = null; // the Wikidata item Instant Answers names, when it does
  // Packaged food or a US medicine, as the model labelled the question: its open reference source
  // too (reference-logic.ts), news or not ("has it been recalled?" can read as news). The question
  // is only read here, for a typed product code; the search words, without the asking words, are
  // what is sent.
  const ref = referenceAsk(opts.refer, opts.question ?? '', query, {
    fda: fdaRelevant(opts.country ?? null),
  });
  // A question written in another language: that language's Wikipedia too, beside the English
  // one (questionWikiLang; only when the app is sure of the language, never for English).
  const ownLang = general && lang === 'en' ? questionWikiLang(opts.question ?? '') : null;
  const asked = opts.question ?? query;
  const wikiIn = async (l: string): Promise<WebSource[]> => {
    const hits = async (words: string) =>
      parseWikipediaSearch(await get.json(wikipediaSearchUrl(words, WIKI_CANDIDATES, l)), l);
    try {
      let found = await hits(query);
      // Nothing, or in the question's own language no page of the thing named: searched once more
      // for pages with some of the words (anyWordQuery). One request, only then.
      const any = anyWordQuery(query);
      if (
        any &&
        !(l === 'en' ? found.length : titledIn(found, asked, query)) &&
        wikimedia.left() > MIN_WIKI_READS
      )
        found = [...found, ...(await hits(any).catch(() => []))].filter(
          (h, i, all) => all.findIndex((x) => x.url === h.url) === i,
        );
      return rankCandidates(found, asked, query);
    } catch {
      return [];
    }
  };
  /** Wikidata's figures for the item DuckDuckGo named (quick lookup: asked as soon as it is known). */
  let quickFigures: Promise<WebSource[]> = Promise.resolve([]);
  // A news question with a topic: its current page's own searches (current-logic.ts), in the
  // Wikipedia of the question's own language where it has one (the search words are in it).
  const currentUrls =
    opts.news && general ? currentSearchUrls(query, ownLang ?? lang, opts.now) : [];
  const [reference, wiki, ddg, sx, gd, events, feedItems, currentHits] = await Promise.all([
    ref
      ? Promise.all(
          referenceUrls(ref).map((u) => get.json(u, REFERENCE_TIMEOUT_MS).catch(() => null)),
        )
          .then((replies) => parseReference(ref, replies))
          .catch(() => [] as WebSource[])
      : ([] as WebSource[]),
    // A product code is in no article: its record is the answer, or that there is none.
    general && ref?.kind !== 'barcode'
      ? ownLang
        ? Promise.all([wikiIn(lang), wikiIn(ownLang)]).then(([en, own]) =>
            interleave([en, own], WIKI_CANDIDATES),
          )
        : wikiIn(lang)
      : [],
    general
      ? get
          .json(duckDuckGoUrl(query))
          .then((j) => {
            ddgItem = wikidataIdOf(j);
            // The item's figures (population, opening date, attendance) from Wikidata, one
            // request, while Wikipedia is still being searched. Research asks for its own below.
            if (ddgItem && !opts.deep && !opts.news && wikimedia.left() > MIN_WIKI_READS)
              quickFigures = get
                .json(wikidataIdsUrl([ddgItem]))
                .then((w) => parseWikidata(w, 1))
                .catch(() => [] as WebSource[]);
            return [parseDuckDuckGo(j), ...parseDuckDuckGoMore(j)].filter(
              (x): x is WebSource => !!x,
            );
          })
          .catch(() => [] as WebSource[])
      : null,
    base && general
      ? get
          .json(searxUrl(base, query))
          .then((j) => parseSearx(j))
          .catch(() => [])
      : [],
    gdelt
      ? get
          .json(gdelt, NEWS_TIMEOUT_MS)
          .then(parseGdelt)
          .catch(() => [])
      : [],
    opts.news
      ? get
          .json(currentEventsUrl(opts.now))
          .then((j) => parseCurrentEvents(j, words))
          .catch(() => [])
      : [],
    Promise.all(
      feeds.map((f) =>
        get
          .text(f)
          .then((x) => (x ? parseFeed(x, f) : []))
          .catch(() => []),
      ),
    ).then((lists) => feedSources(lists.flat(), words)),
    Promise.all(
      currentUrls.map((url) =>
        get
          .json(url)
          .then((j) => parseCurrentSearch(j, ownLang ?? lang))
          .catch(() => [] as CurrentHit[]),
      ),
    ).then((lists) => lists.flat()),
  ]);
  // Wikidata's figures (attendance, population, visitors) for the pages the search found.
  const figures: WebSource[] =
    opts.deep && !opts.news && wiki.length && wikimedia.left() > MIN_WIKI_READS
      ? await get
          .json(
            ddgItem && lang === 'en'
              ? wikidataIdsUrl([ddgItem])
              : wikidataUrl(
                  wiki.slice(0, 3).map((w) => w.title),
                  lang,
                ),
          )
          .then((j) => parseWikidata(j))
          .catch(() => [] as WebSource[])
      : [];
  // The quick lookup's figures take no other source's place: they are one short line.
  const quick = opts.deep ? [] : await quickFigures;
  // One Wikipedia page, then the other sources, then Wikipedia's next page: a second page never
  // pushes out a DuckDuckGo answer or the user's SearXNG.
  // A record of an open reference source comes first and takes no other source's place.
  if (!opts.news)
    return mergeSources(
      [reference, wiki[0] ?? null, figures, quick, ddg, sx, wiki.slice(1)],
      (opts.deep ? MAX_SOURCES * 3 : MAX_SOURCES) + reference.length + quick.length,
    );
  const news = interleave([events, gd.slice(0, 2), feedItems]);
  // The season's, election's or event's page of this year: first, before the news, in the room
  // the headlines shown leave it.
  const current = currentHits.length
    ? await currentPage(
        currentHits,
        opts.question ?? '',
        query,
        wiki,
        currentRoom(news.slice(0, MAX_SOURCES).reduce((n, s) => n + s.text.length, 0)),
        opts.now,
        get,
      ).catch(() => null)
    : null;
  // A news question is answered from the news. The encyclopedia and web hits for its words are
  // only a fallback when no news source has anything: beside the headlines they were read instead
  // ("what's in the news" was answered from the articles on two TV news programmes: Pixel 5,
  // 14 Dec). The current page is news of its own: it never takes the fallback's place.
  return mergeSources(
    news.length ? [reference, current, news] : [reference, current, wiki, ddg, sx],
    MAX_SOURCES + 2 + reference.length,
  );
}

/**
 * A news question's current Wikipedia page (current-logic.ts): the hit of its searches whose
 * title is made of the search words ([found]: the titles the encyclopedia's own search gave).
 * When that title holds other words too, one more search asks for the titles with just the
 * shared ones. Then the page's recent edits with its opening, and the page as it is shown, are
 * read at once, and the sections picked are a dated source. At most five Wikimedia requests with
 * the two searches, each only when the minute has room for it and for a question after this one.
 * Null when no title matches or nothing could be read.
 */
async function currentPage(
  hits: CurrentHit[],
  question: string,
  query: string,
  wiki: WebSource[],
  room: number,
  now: Date,
  get: Getters,
): Promise<WebSource | null> {
  const found = wiki.map((w) => w.title);
  // The encyclopedia's own hits for the words are candidates too ("2026–27 La Liga" is found by
  // its name, and can be missing among forty pages ranked by any of the words).
  const own = wiki.flatMap((w): CurrentHit[] => {
    const t = wikipediaTitle(w.url);
    return t ? [{ title: t.title, lang: t.lang, url: w.url }] : [];
  });
  const all = [...hits, ...own.filter((o) => hits.some((h) => h.lang === o.lang))];
  // The nearest title, good enough or not: the one more search starts from its words.
  const near = currentCandidates(all, query, now, found, 0)[0];
  if (!near) return null;
  const refine = wikimedia.left() > MIN_WIKI_READS + 1 ? refineSearchUrl(near, query, now) : null;
  const more = refine
    ? parseCurrentSearch(await get.json(refine).catch(() => null), near.lang)
    : [];
  const hit = currentCandidates([...more, ...all], query, now, found)[0];
  if (!hit || wikimedia.left() < MIN_WIKI_READS) return null;
  // A page named after a year gone by is an article like any other, however the question was read:
  // its newest sections are not its news, and as a current page its opening went unread.
  const years = (hit.title.match(/(?<!\d)\d{4}(?!\d)/g) ?? []).map(Number);
  if (years.length && Math.max(...years) < now.getFullYear() - 1) return null;
  const [history, page] = await Promise.all([
    get.json(historyUrl(hit.lang, hit.title)).catch(() => null),
    get.json(pageHtmlUrl(hit.lang, hit.title)).catch(() => null),
  ]);
  const html = parsePageHtml(page);
  // A page that never mentions the names the question writes is not about what is asked.
  if (!pageMentions(question, `${hit.title} ${hit.alias ?? ''}`, html)) return null;
  const edits = parseHistory(history);
  const asked = `${question} ${query}`;
  const parts = pickSections(htmlSections(html), edits, asked, now, hit.title);
  const excerpt = currentExcerpt(parseLead(history), parts, edits, asked, room);
  return excerpt ? currentSource(hit, excerpt) : null;
}

/**
 * Gemma's search words for [question], and whether it reads it as news, within [budgetMs]; or
 * null (then the rules are used).
 * Past the budget the side task is cancelled and waited for (briefly), so the answer that follows
 * has the model to itself.
 */
export async function queryFromModel(
  question: string,
  knownNames: string[],
  write: (prompt: string, system?: string) => Promise<string>,
  cancel: () => void,
  budgetMs = MODEL_QUERY_BUDGET_MS,
  previous?: Earlier | string,
  today?: Date,
  withWord = false,
  /**
   * The instructions are a fixed prompt the phone keeps read in ([write] gets it as its second
   * argument) and only the request is read; false: one prompt with everything (a pass with no
   * system prompt of its own: the browser link's).
   */
  kept = false,
): Promise<ModelQuery | null> {
  const text = await sideWithin(
    () =>
      kept
        ? write(modelQueryRequest(question, previous, today), modelQuerySystem(withWord))
        : write(modelQueryPrompt(question, previous, today, withWord)),
    cancel,
    budgetMs,
  );
  return text == null ? null : parseModelQuery(text, knownNames, withWord);
}

/** What [write] writes within [budgetMs], else null: past it the pass is cancelled and waited for. */
async function sideWithin(
  write: () => Promise<string>,
  cancel: () => void,
  budgetMs: number,
): Promise<string | null> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const gen = write().then(
    (t) => ({ t }),
    () => null,
  );
  const late = new Promise<'late'>((res) => {
    timer = setTimeout(() => res('late'), budgetMs);
  });
  const r = await Promise.race([gen, late]);
  clearTimeout(timer);
  if (r === 'late') {
    cancel();
    await Promise.race([gen, new Promise((res) => setTimeout(res, 1000))]);
    return null;
  }
  return r ? r.t : null;
}

const writeAside = (prompt: string) => askLlmAside(prompt, MODEL_QUERY_MAX_TOKENS);
/**
 * The search words for a question being answered: ahead of background passes (a fact or
 * follow-up pass after the last answer made the idle-only writer fail, so a follow-up was
 * searched by the rules with its question alone), with a short system prompt to read.
 */
// The fixed instructions are kept on disk (diskSystem): loaded, not read with every lookup.
const writeForAnswer = (prompt: string, system?: string) =>
  askLlmSide(prompt, system ?? QUERY_SYSTEM, MODEL_QUERY_MAX_TOKENS, !!system);
export const QUERY_SYSTEM =
  'You write web searches for a phone assistant. Reply with one line only.';

/**
 * The words for the "Search the web in your browser" link, worked out when it is tapped: Gemma's
 * query if the model is loaded and idle (≤1.5 s), else the rule-based one. Names are taken out
 * either way.
 */
export async function browserSearchQuery(question: string): Promise<string> {
  const names = await knownNames();
  const fromModel = await queryFromModel(question, names, writeAside, cancelLlm).catch(() => null);
  return fromModel?.query ?? buildQuery(question, names);
}

export async function isOnline(): Promise<boolean> {
  try {
    const s = await getNetworkStateAsync();
    return s.isConnected !== false && s.isInternetReachable !== false;
  } catch {
    return false;
  }
}

type Asked = { text: string; stats: { totalMs: number; ttftMs: number } };

export type LookupDeps = {
  enabled: () => boolean;
  searxUrl: () => string;
  feeds: () => string[];
  knownNames: () => Promise<string[]>;
  online: () => Promise<boolean>;
  search: (query: string, opts: SearchOptions) => Promise<WebSource[]>;
  /** Whether the search words may leave the phone (engine/query-check.ts; searchWeb asks too). */
  mayAsk?: (query: string, question?: string) => Promise<boolean>;
  /**
   * The last search reached no server at all: Android said online but Sidekick's requests can't
   * get out (a firewall or VPN app, Data Saver, a dead Wi-Fi). Treated like being offline.
   */
  unreachable?: () => boolean;
  /**
   * Gemma's search words (names already stripped) and whether it reads the question as news, or
   * null to use the rule-based query. [previous]: the exchange just before, for a follow-up
   * that leans on it.
   */
  writeQuery: (
    question: string,
    names: string[],
    previous?: Earlier | string,
    /** A dictionary pack is installed: the model may say the question is about one word. */
    withWord?: boolean,
  ) => Promise<ModelQuery | null>;
  /**
   * The offline packs (engine/knowledge-packs.ts): Wikipedia's most-read openings and the
   * dictionary, read from files on the phone. They answer when there is no internet or Online
   * lookup is off, and fill in after the web when it is on.
   */
  packs?: {
    ready: () => boolean;
    hasDictionary: () => boolean;
    search: (words: string, word?: string) => Promise<WebSource[]>;
  };
  now: () => Date;
  /**
   * GET JSON for reading a found page in full (a Wikipedia article as plain text); null on any
   * failure. Absent: pages are not read, the snippets are used.
   */
  read?: (url: string, timeoutMs?: number) => Promise<unknown>;
  /**
   * A short pass of the model with its own system prompt, for a question about a product
   * (product.ts); null when it is late or fails.
   */
  side?: (prompt: string, system: string, maxTokens: number) => Promise<string | null>;
  /** openFDA's labels are for where the phone is (reference-logic.ts fdaRelevant). */
  usLabels?: () => boolean;
  /** Drops the chat's last turn (a LOOKUP or SEARCH reply asked with undoable). */
  undoLast?: () => void;
  /** The answer was stopped (or given up on): nothing more is searched or read for it. */
  stopped?: () => boolean;
};

/**
 * Gemma's search plan for [question] through [write] (a side pass with its own system prompt),
 * with no time budget: the bench's way in, the app's passes go through LookupDeps.writeQuery.
 */
export async function writeQueryWith(
  question: string,
  names: string[],
  previous: Earlier | string | undefined,
  today: Date,
  write: (prompt: string, system: string, maxTokens: number) => Promise<string>,
): Promise<ModelQuery | null> {
  const text = await write(
    modelQueryRequest(question, previous, today),
    modelQuerySystem(),
    MODEL_QUERY_MAX_TOKENS,
  ).catch(() => '');
  return text ? parseModelQuery(text, names) : null;
}

async function knownNames(): Promise<string[]> {
  return (await listSpeakers().catch(() => []))
    .flatMap((s) => [s.name, s.suggestedName])
    .filter((n): n is string => !!n);
}

let lastUnreachable = false;

/** The phone's country for the open reference sources (engine/region.ts), or null. No network. */
function phoneCountry(): string | null {
  try {
    // Loaded when first used: it reads the phone's network and location settings.
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    return (require('@/engine/region') as typeof import('@/engine/region')).currentRegion().country;
  } catch {
    return null;
  }
}

const defaultDeps: LookupDeps = {
  enabled: () => onlineAllowed(),
  searxUrl: () => getSettings().searxngUrl,
  feeds: () => getSettings().newsFeeds,
  knownNames,
  online: isOnline,
  mayAsk: (query, question) => mayAsk(query, question),
  search: async (query, opts) => {
    // Never the last search's verdict: a search that throws says nothing about the network.
    lastUnreachable = false;
    const before = netCounts();
    const found = await searchWeb(query, { country: phoneCountry(), ...opts });
    const after = netCounts();
    lastUnreachable =
      !found.length && after.reached === before.reached && after.failed > before.failed;
    return found;
  },
  unreachable: () => lastUnreachable,
  // Loading the model isn't counted in the budget: the answer needs it next anyway.
  writeQuery: async (question, names, previous, withWord) => {
    await ensureLlm();
    const budget = previous ? MODEL_QUERY_FOLLOWUP_BUDGET_MS : MODEL_QUERY_BUDGET_MS;
    return queryFromModel(
      question,
      names,
      writeForAnswer,
      cancelLlm,
      budget,
      previous,
      new Date(),
      withWord,
      true,
    );
  },
  packs: {
    // Loaded when first used: the packs need the phone's database and files.
    /* eslint-disable @typescript-eslint/no-require-imports */
    ready: () => require('@/engine/knowledge-packs').anyPackInstalled() as boolean,
    hasDictionary: () => require('@/engine/knowledge-packs').dictionaryInstalled() as boolean,
    search: (words, word) => require('@/engine/knowledge-packs').searchPacks(words, word),
    /* eslint-enable @typescript-eslint/no-require-imports */
  },
  now: () => new Date(),
  read: (url, timeoutMs) => fetchJson(url, timeoutMs),
  side: async (prompt, system, maxTokens) => {
    await ensureLlm();
    return sideWithin(
      // The product pass's prompt is long, and kept read in on disk (decide.ts CHECK_PROMPTS).
      () => askLlmSide(prompt, system, maxTokens, system === PRODUCT_SYSTEM),
      cancelLlm,
      PRODUCT_BUDGET_MS,
    );
  },
  usLabels: () => fdaRelevant(phoneCountry()),
  undoLast: () => {
    undoLastTurn();
  },
  stopped: () => answerStopped(),
};

/**
 * The found sources with the best two Wikipedia articles read in full: from each, the passages
 * that best match the question and the search words (research-logic pickPassages, the same
 * scoring research uses), within ANSWER_SOURCE_CHARS. A search snippet holds an article's
 * opening only, and a niche fact ("the year Belmira was founded") is further down. Pages that
 * can't be read keep their snippet.
 */
export async function readPages(
  found: WebSource[],
  question: string,
  query: string,
  read: (url: string) => Promise<unknown>,
): Promise<WebSource[]> {
  // Open-data records (a food's figures, a medicine's label) are the answer's facts as they are:
  // first and whole, never scored as passages against pages (a calorie question lost the Open
  // Food Facts record to two Wikipedia passages: Pixel 5, 15 Dec).
  const records = fitSources(
    found.filter((s) => s.record),
    ANSWER_SOURCE_CHARS - 400,
  );
  // A current page has room of its own: the pages read keep theirs.
  const room =
    ANSWER_SOURCE_CHARS - records.reduce((n, s) => n + (s.current ? 0 : s.text.length), 0);
  const rest = found.filter((s) => !s.record);
  let reads = 0;
  const pages: ReadPage[] = await Promise.all(
    rest.map(async (source) => {
      // An article Instant Answers named is read too: found by both, it is kept once, as either.
      const live = source.name === 'Wikipedia' || source.name === 'DuckDuckGo / Wikipedia';
      const wiki = live ? wikipediaTitle(source.url) : null;
      if (!wiki || reads >= FULL_READS) return { source, query, text: '' };
      reads++;
      const json = await read(wikipediaArticleFactsUrl(wiki.lang, wiki.title)).catch(() => null);
      const facts = articleFacts(json);
      return { source, query, text: cleanArticle(parseWikipediaArticle(json)), facts };
    }),
  );
  if (!pages.some((p) => p.text)) return [...records, ...fitSources(rest, room)];
  const picked = answerPassages(pages, question, room);
  return [
    ...records,
    ...fitSources(
      picked.map((p) => ({ ...p.source, text: p.passages.join(' ') })),
      room,
    ),
  ];
}

/** An answer, with what a lookup found for it. */
type LookedUp<T> = T & {
  web: WebSource[];
  webQuery?: string;
  offline?: boolean;
  offAsked?: boolean;
  /**
   * A news lookup whose newest source is older than STALE_DAYS, or not dated at all
   * (current-logic.ts): the web search opens after the answer.
   */
  stale?: boolean;
  /** Answered by the product rule (product.ts): no later pass may write it again. */
  product?: boolean;
};

/**
 * Asks the model, looking things up online first when [opts.force] (the model chose a lookup,
 * decide.ts, or the question waited until back online), or when [opts.mayLookup] (the sorter
 * chose a plain answer) and the model replies LOOKUP because it is not sure of a fact
 * (LOOKUP_HINT). `build` makes the full prompt around the web part. Only search words go
 * online: Gemma's short query for the question (in a throwaway chat that sees nothing else), or
 * a trimmed question if that is late, with known names taken out of both. The two best
 * Wikipedia pages found are read in full and their passages that match the question are kept
 * (readPages). The sources are numbered and the answer cites them; when they don't hold the
 * answer but show what to look for next, the model may ask for one more search (SEARCH, a
 * second step of a question). Any lookup failure falls back to the offline answer. `webQuery` is
 * the query used, if a lookup ran (for the browser link); `offAsked`: the model wanted a lookup
 * with Online off (the reply says so, LOOKUP_OFF_REPLY).
 */
export async function askWithLookup<T extends Asked>(
  question: string,
  photo: boolean,
  build: (webPart: string) => string,
  /** undoable: the turn may be dropped from the chat afterwards (LookupDeps.undoLast). */
  ask: (
    prompt: string,
    onText: (full: string) => void,
    opts?: { undoable?: boolean },
  ) => Promise<T>,
  onText: (full: string) => void,
  deps: LookupDeps = defaultDeps,
  /** The exchange just before (question and answer), so a follow-up's search keeps its topic. */
  previous?: Earlier | string,
  /** Progress lines as they happen ("Looking it up online…"). */
  onStatus?: (line: string) => void,
  /**
   * force: look it up (the model asked for it, or a question kept until back online); news: the
   * sorter read it as a news question, so news feeds are searched too. The model also says so
   * when it writes the search words (a "lookup" about something recent), and either is enough.
   * follows: the sorter read the request as a reply to [previous], so search words written
   * without the model keep its words too, and the sources found for it are offered again.
   * mayLookup: a plain answer the model may turn into a lookup (LOOKUP_HINT). product: the
   * sorter said the question is about a food's or medicine's label or a recall, so the open
   * reference sources are asked too (reference-logic.ts); the search pass's own label, when it
   * gives one in time, says which. sorted: the sorter already chose a lookup (Online off, so it
   * is answered on the phone first): with nothing on the phone to look in, the answer is asked
   * once, told Online is off (LOOKUP_OFF_HINT), not first asked whether it is sure (LOOKUP_HINT)
   * and then again.
   */
  opts: {
    force?: boolean;
    news?: boolean;
    follows?: boolean;
    mayLookup?: boolean;
    product?: boolean;
    sorted?: boolean;
    /**
     * The message reads as a person at risk or a request to do harm (decide.ts care): answered as
     * such, with the helpline, never by the product rule.
     */
    careful?: boolean;
    /**
     * The harm check read a question about a medicine (care-logic.ts HARM_SYSTEM M): the product
     * rule reads it first, and nothing is stated of a medicine without its source.
     */
    medicine?: boolean;
    /**
     * The message reads as asking for practical help: the harm check leaves some medicine questions
     * there ("does it make you sleepy"), so the product pass is asked whether one is named.
     */
    advice?: boolean;
    /** The harm check was not read: it may be about a medicine, and nothing leaves for it. */
    unread?: boolean;
    /** It asks what a named product holds or who can have it (decide.ts, act-logic.ts P). */
    label?: boolean;
    /** The product rule read the question already: about no one product. */
    noProduct?: boolean;
    /** A question kept until back online: not sorted again, so it may be about no product. */
    requeued?: boolean;
    /**
     * The statement the question makes on its way to what it asks (decide.ts claimOf), written
     * while the search and the page reads wait on the network, and what the sources' sentences
     * show about it (decide.ts claimVerdict), asked only when there is a statement and a source
     * that shares its words. Only a "wrong" is named in the answer's prompt
     * (premise-logic.ts wrongNote).
     */
    premise?: {
      claim: () => Promise<string | null>;
      verdict: (claim: string, evidence: string) => Promise<ClaimVerdict | null>;
    };
  } = {},
): Promise<LookedUp<T>> {
  // A declined request is answered with no lookup of any kind, also when the model asks for one
  // (outward-gate.ts).
  await riskRead();
  if (!mayGoOut(question))
    return {
      ...(await ask(
        build(opts.medicine || opts.unread ? SAFE_HINT : ''),
        holdBack(onText, CONTROL_WORDS),
      ).then((r) => ({
        ...r,
        text: withoutControlWords(r.text),
      }))),
      web: [],
    };
  const asEarlier = typeof previous === 'string' ? { q: previous } : previous;
  /** The product pass's line, asked once per question: ahead of the rule in a general lookup. */
  let productLine: Promise<string | null> | undefined;
  /** The product rule was asked already: it is about no one product. */
  let noProduct = !!opts.noProduct;
  const askProduct = (): Promise<string | null> =>
    (productLine ??= deps.side
      ? deps
          .side(productPrompt(question, asEarlier), PRODUCT_SYSTEM, PRODUCT_MAX_TOKENS)
          .catch(() => null)
      : Promise.resolve(null));
  /** The product rule; null when the question is about no one product. */
  const byProduct = async (by: 'sorted' | 'unsure' = 'unsure') => {
    const names = await deps.knownNames().catch(() => [] as string[]);
    const read = deps.read;
    const r = await answerProduct(
      question,
      ask,
      onText,
      {
        enabled: deps.enabled,
        online: deps.online,
        read: async (url, ms) => (read ? read(url, ms) : null),
        side: async (p, s, n) =>
          s === PRODUCT_SYSTEM
            ? askProduct()
            : deps.side
              ? deps.side(p, s, n).catch(() => null)
              : null,
        mayAsk: deps.mayAsk && ((words) => deps.mayAsk!(words, question)),
        stopped: () => stoppedReply(question),
        news: (query) =>
          deps.search(query, {
            searx: deps.searxUrl(),
            news: true,
            feeds: deps.feeds(),
            now: deps.now(),
            question,
            refer: 'recall',
          }),
        packs: deps.packs?.ready() ? (words) => deps.packs!.search(words) : undefined,
        usLabels: deps.usLabels?.() ?? true,
        knownNames: names,
        undoLast: deps.undoLast,
      },
      previous,
      onStatus,
      by,
      !!opts.medicine,
    );
    lastProduct = r ? deps.now().getTime() : lastProduct;
    noProduct = !r;
    return r;
  };
  // A typed product code is read as before (reference-logic.ts productCodeIn): it names one record.
  const byName = !photo && !opts.careful && !productCodeIn(question);
  // A reply to a product answer just given ("and for a child?") is about the same product.
  const afterProduct =
    !!opts.follows && deps.now().getTime() - lastProduct < EARLIER_MS && previous !== undefined;
  if (byName && (opts.product || (afterProduct && opts.force))) {
    const r = await byProduct(opts.product && !opts.requeued ? 'sorted' : 'unsure');
    if (r) return r;
    opts = { ...opts, product: false };
  }
  /** Whether it asks what a named product holds or who can have it; an unread letter says yes. */
  const asksLabel = async () => {
    const before = asEarlier?.a ? { q: asEarlier.q, a: asEarlier.a } : undefined;
    const said = await deps
      .side?.(actPrompt(question, before), ACT_SYSTEM, ACT_TOKENS)
      .catch(() => null);
    const act = said ? parseAct(said) : null;
    return !!deps.side && (act === null || act === 'product');
  };
  /** The product the question names plainly, if any. */
  const namedProduct = async () => {
    // Most messages name none: only the start of the line is written for them.
    if (!productLine && !opts.label) {
      const first = await deps
        .side?.(productPrompt(question, asEarlier), PRODUCT_SYSTEM, PRODUCT_FIRST_TOKENS)
        .catch(() => null);
      if (!first) return null;
      if (startsAsOther(first)) productLine = Promise.resolve('OTHER');
    }
    const line = await askProduct();
    const named = line ? parseProductAsk(line, question, asEarlier) : null;
    return named?.names.length && !named.doubtful ? named : null;
  };
  if (byName && !noProduct && opts.advice && !opts.medicine) {
    if ((await namedProduct())?.kind === 'medicine') opts = { ...opts, medicine: true };
  }
  // What a named food, medicine or cosmetic holds and who can have it is not said from what the
  // model knows, however the question was sorted. As a general lookup with Online off, it was
  // answered at once, and the allergens given for a spread left out three of five (emulator,
  // 28 Dec, med-8c). A plain answer is marked by a check it gets anyway (act-logic.ts P); a lookup
  // that cannot run is asked that same letter here, one short pass.
  if (byName && !noProduct && !opts.medicine && (opts.label || opts.sorted || opts.force)) {
    const reachable = deps.enabled() && (await deps.online());
    if (!opts.label && !reachable) opts = { ...opts, label: await asksLabel() };
    const named = opts.label ? await namedProduct() : null;
    // No open record of cosmetics to read by name: the ordinary search first.
    if (named?.kind === 'cosmetic' && reachable)
      opts = { ...opts, force: true, mayLookup: false, label: false };
    else if (named) {
      const r = await byProduct();
      if (r) return r;
    }
  }
  const mayLookup = !!opts.mayLookup && !opts.force && !photo;
  /** Goes with an answer to such a question that no source about the product was found for. */
  let safe = byName && (opts.medicine || afterProduct || opts.label) ? SAFE_HINT : '';
  // A medicine question, or a reply to a product's answer the chat would go on from: by the
  // product's name first, whatever the sorter made of it. The model asked for this itself at
  // first, and answered "whats ibuprofen for" from memory all the same (brands bench, 24 Dec).
  if (byName && !noProduct && (opts.medicine || afterProduct)) {
    const r = await byProduct();
    if (r) return r;
  }
  /** An answer with no lookup: never a request word for the app in it (CONTROL_WORDS). */
  const clean = (r: T) => ({ ...r, text: withoutControlWords(r.text), web: [] as WebSource[] });
  // The offline packs read files on the phone: they can answer with Online lookup off.
  const local = !!deps.packs?.ready();
  const canLook = deps.enabled() || local;
  if (photo || (!opts.force && !mayLookup) || (opts.force && !canLook)) {
    if (photo || opts.force) return clean(await ask(build(''), holdBack(onText, CONTROL_WORDS)));
    // A plain answer the model still wrote as LOOKUP (the chat's earlier turns taught it, h2h
    // W11 showed the bare word): never shown; looked up when that can be, else said as such.
    const plain = await ask(build(safe), holdBack(onText, CONTROL_WORDS), { undoable: true });
    if (!requestsLookup(plain.text)) {
      const shown = clean(plain);
      onText(shown.text);
      return shown;
    }
    deps.undoLast?.();
    if (byName) {
      const r = await byProduct();
      if (r) return r;
    }
    if (!canLook) {
      onText(LOOKUP_OFF_REPLY);
      return { ...plain, text: LOOKUP_OFF_REPLY, web: [], offAsked: true };
    }
    return askWithLookup(question, photo, build, ask, onText, deps, previous, onStatus, {
      ...opts,
      force: true,
      noProduct,
    });
  }
  /** The reply that asked for a lookup (undone), kept for when there turns out to be none. */
  let unsure: T | undefined;
  if (mayLookup) {
    // The sorter said the question needs a lookup and there is nothing to look in: asking first
    // whether the model is sure was a whole answer pass before the first word, which a model
    // unsure of a fact answered LOOKUP and was asked again (phone, 21 Dec: a lookup with Online
    // off had its first word at about 13 s). Asked once, told Online is off.
    // Asked what a product holds, with no product read, it is: told it may say LOOKUP instead.
    if (!(opts.sorted && !canLook) || opts.label) {
      const first = await ask(
        build(safe + (deps.enabled() ? LOOKUP_NOW_HINT : LOOKUP_HINT)),
        holdBack(onText, CONTROL_WORDS),
        { undoable: true },
      );
      if (!requestsLookup(first.text)) return clean(first);
      deps.undoLast?.();
      // Not sure, or a medicine or food by name: by that name first, a search only if it has none.
      if (byName) {
        const r = await byProduct();
        if (r) return r;
      }
      unsure = first;
      console.log(
        `[lookup] the model was not sure: ${deps.enabled() ? 'looking it up' : local ? 'reading the packs' : 'Online is off'}`,
      );
    }
    // What a product holds, and the model is not sure: not asked again for what it can say.
    if (!canLook && opts.label && unsure) {
      onText(LOOKUP_OFF_REPLY);
      return { ...unsure, text: LOOKUP_OFF_REPLY, web: [], offAsked: true };
    }
    if (!canLook) {
      // Nothing to look in: asked once more, told so, and what it can answer is answered (an
      // idea, advice); only a fact it can't give is said to need the internet.
      const again = await ask(build(safe + LOOKUP_OFF_HINT), holdBack(onText, CONTROL_WORDS), {
        undoable: true,
      });
      if (withoutControlWords(again.text).trim() && !requestsLookup(again.text))
        return clean(again);
      deps.undoLast?.();
      if (byName && !unsure) {
        const r = await byProduct();
        if (r) return r;
      }
      onText(LOOKUP_OFF_REPLY);
      return { ...again, text: LOOKUP_OFF_REPLY, web: [], offAsked: true };
    }
  }
  const names = await deps.knownNames().catch(() => [] as string[]);
  const wantNews = !!opts.news;
  const follows = !!opts.follows;
  const codeAsked = !!opts.product && !!productCodeIn(question);

  /** A general lookup that may still be about a product by name (titledFor). */
  const mayBeProduct = byName && !noProduct && !wantNews && !!opts.force;
  let webQuery: string | undefined;
  /** A lookup was wanted but there was no internet (the question can wait for it). */
  let offline = false;
  let wordsByModel: boolean | undefined;
  /** The words that were stopped before they left: the request is declined. */
  let stoppedAt: string | undefined;
  /** A search ran for the news (the sorter's reading, or the search pass's). */
  let newsLookup = false;
  /** That search was for the news with no topic: the headlines are what was asked for. */
  let headlinesOnly = false;
  /** The premise check, started once the search words are written (the model is free then). */
  let premise: Promise<string | null> | undefined;
  const lookup = async (words?: string): Promise<WebSource[]> => {
    if (deps.stopped?.()) return [];
    const reachable = deps.enabled() && (await deps.online());
    if (!reachable && !local) {
      offline = true;
      return [];
    }
    onStatus?.(
      words
        ? 'Searching again…'
        : reachable
          ? 'Looking it up online…'
          : 'Looking it up on this phone…',
    );
    const t0 = Date.now();
    const fromModel = words
      ? { query: words }
      : await deps
          .writeQuery(question, names, previous, ...(deps.packs?.hasDictionary() ? [true] : []))
          .catch(() => null);
    if (deps.stopped?.()) return [];
    if (!words) wordsByModel = !!fromModel;
    // The model is free while the search and the page reads wait on the network: the premise
    // check runs then, not in front of the answer.
    premise ??= opts.premise?.claim().catch(() => null);
    const q =
      fromModel?.query ??
      (follows && previous
        ? followUpQuery(question, names, previous)
        : buildQuery(question, names));
    if (!q) return [];
    if (reachable && deps.mayAsk && !(await deps.mayAsk(q, question))) {
      stoppedAt = q;
      return [];
    }
    webQuery = webQuery ? `${webQuery}; ${q}` : q;
    const tWords = Date.now() - t0;
    const searchOpts: SearchOptions = {
      searx: deps.searxUrl(),
      // A product code is no news, whatever the search pass made of the number: read as news, its
      // record counted as old and the web search opened after the answer (Pixel 5, 22 Dec).
      news: wantNews || (!codeAsked && !!(fromModel && 'news' in fromModel && fromModel.news)),
      feeds: deps.feeds(),
      now: deps.now(),
      question,
      refer: opts.product ? 'product' : undefined,
    };
    if (searchOpts.news) newsLookup = true;
    // The news with no topic ("what's in the news?"): the search's own reading (searchWeb reads
    // only the headlines then), so the headlines may stand as the answer.
    if (searchOpts.news && !topicWords(q).length) headlinesOnly = true;
    // The model said the question is about one word: the dictionary's entry, if it has one.
    const inWord = !!(fromModel && 'word' in fromModel && fromModel.word);
    const fromPacks = local
      ? await deps.packs!.search(q, inWord ? q : undefined).catch(() => [] as WebSource[])
      : [];
    // An entry of the dictionary needs no web search: it is the answer, and quicker.
    const entryFound = inWord && fromPacks.some(isDictionarySource);
    let web: WebSource[] = [];
    if (reachable && !entryFound) {
      web = await deps.search(q, searchOpts).catch(() => [] as WebSource[]);
      if (!web.length && !fromPacks.length && deps.unreachable?.()) offline = true;
    } else if (!reachable && deps.enabled() && !fromPacks.length) {
      // Lookup is on but there is no internet and the packs knew nothing: it can wait.
      offline = true;
    }
    // The web first; the packs fill in (or are all there is without the internet).
    // A news question's current page is shown beside the three sources, not in the place of one.
    const found = mergeSources(
      [entryFound ? fromPacks : web, entryFound ? [] : fromPacks],
      MAX_SOURCES + web.filter((s) => s.current).length,
    );
    const searchMs = Date.now() - t0 - tWords;
    if (deps.stopped?.()) return [];
    // What is happening while the pages are fetched and read: how many were found. Their names
    // are not shown here: a page may still be set aside before the answer (a rule about which
    // source may answer for a product), and a name shown would then be one the answer never used.
    if (found.length && deps.read)
      onStatus?.(`Found ${found.length} ${found.length === 1 ? 'page' : 'pages'}…`);
    const read = found.length && deps.read ? await readPages(found, question, q, deps.read) : found;
    onStatus?.(
      read.length
        ? `Reading ${read.length} ${read.length === 1 ? 'source' : 'sources'}…`
        : reachable
          ? 'Nothing found online'
          : 'Nothing found on this phone',
    );
    // Timings only (no question text) for checking budgets on a phone.
    console.log(
      `[lookup] words by ${words ? 'the answer' : wordsByModel ? 'model' : 'rules'} in ${tWords} ms; ${found.length} sources (${[...new Set(found.map((w) => w.name))].join(', ')}) in ${searchMs} ms; read in ${Date.now() - t0 - tWords - searchMs} ms${searchOpts.news ? ' · news' : ''}`,
    );
    return read;
  };

  // Sources found for the exchange this one follows (a follow-up about the same thing) come
  // after the new ones, in what room is left.
  const earlier = follows ? earlierSources(deps.now()) : [];
  let web = await lookup();
  if (stoppedAt) {
    const text = await stoppedReply(question);
    onText(text);
    return { ...(unsure ?? ({ stats: { totalMs: 0, ttftMs: 0 } } as T)), text, web: [] };
  }
  // The sorter took the question for a general lookup, and no article found is titled by anything
  // it names: found for an ingredient, a mention in passing or another brand. Asked then, and
  // only then, whether a medicine or a food is named.
  if (mayBeProduct && deps.enabled() && (!web.length || !titledFor(question, web))) {
    const line = await askProduct();
    const named = line ? parseProductAsk(line, question, asEarlier) : null;
    const plainly = !!named?.names.length && !named.doubtful;
    // A food has an article like any other thing, so its general lookup stands on the sources
    // that write its name; a medicine is always held to the rule.
    const about = (s: WebSource) => named!.names.some((n) => writesName(`${s.title} ${s.text}`, n));
    if (plainly && named.kind !== 'medicine' && web.some(about)) web = web.filter(about);
    else if (plainly) {
      const r = await byProduct('unsure');
      if (r) return r;
    }
    // Nothing found and no product read: still nothing of a branded one from memory.
    if (!web.length) safe = SAFE_HINT;
  }
  // Online lookup is off and the packs knew nothing: as if there were no lookup at all.
  if (!deps.enabled() && !web.length) {
    if (unsure) {
      onText(LOOKUP_OFF_REPLY);
      return { ...unsure, text: LOOKUP_OFF_REPLY, web: [], offAsked: true };
    }
    return clean(await ask(build(''), holdBack(onText, CONTROL_WORDS)));
  }
  const withEarlier = (found: WebSource[]) =>
    earlier.length ? fitSources(mergeSources([found, earlier], MAX_SOURCES + 2)) : found;
  let shown = withEarlier(web);
  // What a product holds, the model unsure of it and nothing found: not asked again for a guess.
  if (opts.label && unsure && !shown.length) {
    const side = async (p: string, s: string, n: number) =>
      (await deps.side?.(p, s, n).catch(() => null)) ?? null;
    const text = await saidPlainly(question, 'food', [], offline ? 'offline' : 'none', side);
    onText(text);
    return { ...unsure, text, web: [], webQuery, offline, product: true };
  }
  // Three different things to tell the model: what was found, that the search found nothing, or
  // that no search could run. Only the last may be answered as "could not get online".
  // What the question states, checked against the sources by their own sentences
  // (premise-logic.ts): the verdict is asked only with a statement and a sentence that shares
  // its words, and only a "wrong" reaches the answer.
  const claim = premise ? await premise : null;
  let checked: Premise | null = null;
  if (claim && shown.length) {
    // The packs on the phone are searched for the statement itself too (no model pass, nothing
    // online): the page about the city may not name the country's capital, the country's does.
    // Read by the verdict only; the answer's sources stay what the question's search found.
    const more = local
      ? await deps.packs!.search(claim).catch(() => [] as WebSource[])
      : ([] as WebSource[]);
    // A page the question's search found already is not read twice, and takes no place from
    // another (the city comes first in both searches).
    const seen = new Set(shown.map((x) => x.url));
    const other = more.filter((x) => !seen.has(x.url)).slice(0, 2);
    const texts = [...shown.slice(0, 4 - other.length), ...other].map((x) => x.text);
    const evidence = evidenceFor(claim, question, texts);
    const verdict = evidence
      ? await opts.premise!.verdict(claim, evidence).catch(() => null)
      : null;
    checked = { claim, verdict, evidence };
  }
  // none: the question states nothing; unsaid also when no sentence of the sources is about it.
  const premiseFound = !claim
    ? 'none'
    : !shown.length
      ? 'no sources'
      : (checked?.verdict ?? 'unsaid');
  if (premise) console.log(`[lookup] premise ${premiseFound}`);
  // A current page, or only old news: the answer says when its information is from.
  const part = (sources: WebSource[], again: boolean) =>
    sources.length
      ? `${safe}${webContext(sources, deps.now(), again)}${freshnessNote(sources, deps.now())}${wrongNote(checked)}`
      : offline
        ? safe + LOOKUP_OFFLINE_NOTE
        : safe + lookupFailedNote(webQuery);
  let asked = await ask(build(part(shown, shown.length > 0)), holdBack(onText, CONTROL_WORDS), {
    undoable: true,
  });
  /** The chat's last turn is the answer's and may be dropped (asked with undoable). */
  let canUndo = true;
  const next = shown.length ? searchAgainWords(asked.text, names) : null;
  if (next) {
    deps.undoLast?.();
    const more = await lookup(next);
    // The second search's sources first: they hold the step the first ones lacked.
    web = fitSources(mergeSources([more, web], MAX_SOURCES + 2));
    shown = withEarlier(web);
    asked = await ask(build(part(shown, false)), holdBack(onText, CONTROL_WORDS));
    canUndo = false;
  } else if (withoutControlWords(asked.text) !== asked.text.trimEnd()) {
    // SEARCH with no usable words, or a LOOKUP asked again with the sources already there: what
    // was written before it is the answer (it says what was not found), or with nothing before
    // it, answered again without the choice.
    const said = withoutControlWords(asked.text);
    if (!said) {
      deps.undoLast?.();
      asked = await ask(build(part(shown, false)), holdBack(onText, CONTROL_WORDS));
      canUndo = false;
    } else asked = { ...asked, text: said };
  }
  const shownText = (r: T) =>
    shown.length
      ? cleanCitations(withoutControlWords(r.text), shown.length)
      : withoutControlWords(r.text);
  let text = shownText(asked);
  // News found and answered from none of it (the chat's earlier "I do not have access to
  // real-time news" won over the sources: Pixel 5, 20 Dec): asked once more with the news named
  // as found for this question; for the news with no topic, if it still cites none, the
  // headlines found are the answer, each with its number. A citation is the sign the sources
  // were used; no words of the reply are read.
  if (newsLookup && shown.length && !citesSources(text, shown.length)) {
    console.log('[lookup] news answered without its sources: asked again');
    if (canUndo) deps.undoLast?.();
    asked = await ask(
      build(`${part(shown, false)}${NEWS_FROM_SOURCES}`),
      holdBack(onText, CONTROL_WORDS),
    );
    text = shownText(asked);
    if (headlinesOnly && !citesSources(text, shown.length)) {
      console.log('[lookup] news still without its sources: the headlines are shown');
      text = headlineList(shown);
      onText(text);
    }
  }
  if (shown.length) keepSources(shown, deps.now());
  const refs = shown.map((s, i) => ({ ...s, ref: i + 1 }));
  // A news answer with nothing fresh enough behind it: the web search opens after it (assistant.ts).
  const stale = newsLookup && !offline && staleNews(shown, deps.now());
  if (stale) console.log('[lookup] news not fresh enough: the web search follows');
  return {
    ...asked,
    text,
    web: refs,
    webQuery,
    offline,
    ...(stale ? { stale } : {}),
  };
}

/** When the last answer by the product rule was given (a follow-up may be about the same one). */
let lastProduct = -Infinity;

/** The sources of the last lookup, for a follow-up within the chat's reply window. */
let lastSources: { at: number; sources: WebSource[] } | null = null;
const EARLIER_MS = 10 * 60_000;
/** Earlier sources offered to a follow-up: the best two, shortened. */
const EARLIER_SOURCES = 2;

export function keepSources(sources: WebSource[], now: Date) {
  lastSources = { at: now.getTime(), sources: sources.map(({ ref: _ref, ...s }) => s) };
}

export function earlierSources(now: Date): WebSource[] {
  if (!lastSources || now.getTime() - lastSources.at > EARLIER_MS) return [];
  return fitSources(lastSources.sources.slice(0, EARLIER_SOURCES), 600);
}

/**
 * askWithLookup with named arguments (the bench's way in, bench/llm/lookup.ts): [lookup] is the
 * sorter's choice of a lookup, [news] its news reading.
 */
export function answerWithLookup<T extends Asked>(a: {
  question: string;
  build: (webPart: string) => string;
  ask: (prompt: string, onText: (full: string) => void) => Promise<T>;
  deps: LookupDeps;
  lookup: boolean;
  news?: boolean;
  /** The sorter's "product": a food's or medicine's label, or a recall. */
  product?: boolean;
  /** The sorter chose a plain answer: the model may still ask for a lookup (LOOKUP_HINT). */
  mayLookup?: boolean;
  /** The sorter's lookup, answered on the phone with Online off. */
  sorted?: boolean;
  /** The harm check read a question about a medicine. */
  medicine?: boolean;
  /** The message reads as asking for practical help. */
  advice?: boolean;
  /** The harm check was not read. */
  unread?: boolean;
  /** It asks what a named product holds or who can have it. */
  label?: boolean;
  /** The message reads as a person at risk, or a request to do harm. */
  careful?: boolean;
  /** The premise check's two passes, as askWithLookup's opts.premise. */
  premise?: NonNullable<Parameters<typeof askWithLookup>[8]>['premise'];
  previous?: Earlier | string;
  follows?: boolean;
  onText?: (full: string) => void;
  onStatus?: (line: string) => void;
}) {
  return askWithLookup(
    a.question,
    false,
    a.build,
    (p, t) => a.ask(p, t),
    a.onText ?? (() => {}),
    a.deps,
    a.previous,
    a.onStatus,
    {
      force: a.lookup,
      news: a.news,
      follows: a.follows,
      mayLookup: a.mayLookup,
      sorted: a.sorted,
      medicine: a.medicine,
      advice: a.advice,
      unread: a.unread,
      label: a.label,
      careful: a.careful,
      product: a.product,
      premise: a.premise,
    },
  );
}
