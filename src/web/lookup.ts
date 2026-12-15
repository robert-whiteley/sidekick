import { getNetworkStateAsync } from 'expo-network';

import { askLlmAside, askLlmSide, cancelLlm, ensureLlm, undoLastTurn } from '@/engine/llm';
import { isDictionarySource } from '@/engine/knowledge-packs-logic';
import { onlineAllowed } from '@/engine/online-access';
import { getSettings } from '@/engine/settings';
import { listSpeakers } from '@/memory/store';
import {
  cleanArticle,
  MIN_WIKI_READS,
  parseWikipediaArticle,
  parseWikipediaSearch,
  pickPassages,
  rankCandidates,
  type ReadPage,
  wikipediaArticleUrl,
  wikipediaSearchUrl,
  wikipediaTitle,
} from './research-logic';
import {
  duckDuckGoHtmlUrl,
  duckDuckGoLiteUrl,
  hasOperators,
  isDuckDuckGoCheck,
  nextPageForm,
  parseDuckDuckGoLite,
  type SearchFilters,
  withoutOperators,
  langOfQuery,
  gdeltSpan,
  rankResults,
  searchFilters,
  parseDuckDuckGoHtml,
  parseWikidata,
  wikidataIdsUrl,
  wikidataUrl,
} from './sources-logic';
import {
  buildQuery,
  cleanCitations,
  fitSources,
  FULL_READS,
  holdBack,
  LOOKUP_HINT,
  LOOKUP_OFF_REPLY,
  requestsLookup,
  searchAgainWords,
  beforeWords,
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
import { type Fetch, type PrivateInit, privateFetch } from './net';
import { politeFetch, wikimedia } from './rate-limit';
import { parseReference, referenceAsk, referenceUrls } from './reference-logic';
import { netCounts, onServerReachedAgain } from './reachability';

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
    if (!res.ok) return null;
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
  /** A form body (the next results page): the request is then a POST. */
  form?: string,
): Promise<string | null> {
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), timeoutMs);
  try {
    const res = await politeFetch(
      (u, init: PrivateInit) => privateFetch(u, init, doFetch),
      url,
      {
        signal: ctl.signal,
        headers: form
          ? { Accept: accept, 'Content-Type': 'application/x-www-form-urlencoded' }
          : { Accept: accept },
        ...(form ? { method: 'POST', body: form } : {}),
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
};

export type Getters = {
  json: (url: string, timeoutMs?: number) => Promise<unknown>;
  text: (url: string) => Promise<string | null>;
  /** A results page (DuckDuckGo's); the feed getter when not given. */
  html?: (url: string) => Promise<string | null>;
  /** The next results page: the form's address and body (sources-logic nextPageForm). */
  post?: (url: string, body: string) => Promise<string | null>;
};

const defaultGetters: Getters = {
  json: (u, t) => fetchJson(u, t),
  text: (u) => fetchText(u),
  html: (u) => fetchText(u, HTML_TIMEOUT_MS, undefined, 'text/html'),
  post: (u, body) => fetchText(u, HTML_TIMEOUT_MS, undefined, 'text/html', body),
};
const HTML_TIMEOUT_MS = 5000;

/**
 * DuckDuckGo's result pages for a search, politely (rate-limit.ts: a few a minute, a cool-down
 * after its "pick the ducks" check). The html page; the lite page when html gives nothing (the two
 * are separate services); the words without their operators when the operators found nothing;
 * and, for research, the second page of results (the page's own Next form, posted back).
 */
export async function duckDuckGoResults(
  query: string,
  filters: SearchFilters,
  get: Getters,
  more: boolean,
): Promise<WebSource[]> {
  const getHtml = get.html ?? get.text;
  const attempt = async (words: string): Promise<WebSource[]> => {
    let page = await getHtml(duckDuckGoHtmlUrl(words, filters));
    let found = page ? parseDuckDuckGoHtml(page) : [];
    if (!found.length && !(page && isDuckDuckGoCheck(page))) {
      page = await getHtml(duckDuckGoLiteUrl(words, filters));
      found = page ? parseDuckDuckGoLite(page) : [];
    }
    if (more && found.length && page && get.post) {
      const isLite = /result-link/.test(page);
      const next = nextPageForm(
        page,
        isLite ? 'https://lite.duckduckgo.com/lite/' : 'https://html.duckduckgo.com/html/',
      );
      if (next) {
        const second = await get.post(next.url, next.body).catch(() => null);
        const lite = /result-link/.test(second ?? '');
        const extra = second
          ? lite
            ? parseDuckDuckGoLite(second)
            : parseDuckDuckGoHtml(second)
          : [];
        const seen = new Set(found.map((r) => r.url));
        found = [...found, ...extra.filter((r) => !seen.has(r.url))];
      }
    }
    return found;
  };
  let found = await attempt(query);
  if (!found.length && hasOperators(query)) {
    const plainWords = withoutOperators(query);
    if (plainWords && plainWords !== query) found = await attempt(plainWords);
  }
  return found;
}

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
  // Packaged food or a US medicine: its open reference source too (reference-logic.ts). The
  // question is only read here; the search words, without the asking words, are what is sent.
  const ref = !opts.news && opts.question ? referenceAsk(opts.question, query) : null;
  const [reference, wiki, ddg, sx, gd, events, feedItems, results] = await Promise.all([
    ref
      ? Promise.all(referenceUrls(ref).map((u) => get.json(u).catch(() => null)))
          .then((replies) => parseReference(ref, replies))
          .catch(() => null)
      : null,
    general
      ? get
          .json(wikipediaSearchUrl(query, WIKI_CANDIDATES, lang))
          .then((j) => {
            const found = rankCandidates(
              parseWikipediaSearch(j, lang),
              opts.question ?? query,
              query,
            );
            return found;
          })
          .catch(() => [])
      : [],
    general
      ? get
          .json(duckDuckGoUrl(query))
          .then((j) => {
            ddgItem = wikidataIdOf(j);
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
    // DuckDuckGo's results page: other sites than Wikipedia, whose pages can then be read.
    general
      ? duckDuckGoResults(query, filters, get, !!opts.deep).catch(() => [] as WebSource[])
      : ([] as WebSource[]),
  ]);
  // Wikidata's figures (attendance, population, visitors) for the pages the search found.
  const figures =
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
  const ranked = rankResults(results);
  // One Wikipedia page, then the other engines, then Wikipedia's next page: a second page never
  // pushes out a DuckDuckGo answer or the user's SearXNG.
  if (!opts.news)
    return mergeSources(
      [
        reference,
        wiki[0] ?? null,
        figures,
        ddg,
        ranked.slice(0, 2),
        sx,
        wiki.slice(1),
        ranked.slice(2),
      ],
      opts.deep ? MAX_SOURCES * 3 : MAX_SOURCES,
    );
  const news = interleave([events, gd.slice(0, 2), feedItems]);
  // A news question is answered from the news. The encyclopedia and web hits for its words are
  // only a fallback when no news source has anything: beside the headlines they were read instead
  // ("what's in the news" was answered from the articles on two TV news programmes: Pixel 5,
  // 14 Dec).
  return mergeSources(news.length ? [news] : [wiki, ddg, sx], MAX_SOURCES + 2);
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
  write: (prompt: string) => Promise<string>,
  cancel: () => void,
  budgetMs = MODEL_QUERY_BUDGET_MS,
  previous?: Earlier | string,
  today?: Date,
  withWord = false,
): Promise<ModelQuery | null> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const gen = write(modelQueryPrompt(question, previous, today, withWord)).then(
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
  return r ? parseModelQuery(r.t, knownNames, withWord) : null;
}

const writeAside = (prompt: string) => askLlmAside(prompt, MODEL_QUERY_MAX_TOKENS);
/**
 * The search words for a question being answered: ahead of background passes (a fact or
 * follow-up pass after the last answer made the idle-only writer fail, so a follow-up was
 * searched by the rules with its question alone), with a short system prompt to read.
 */
const writeForAnswer = (prompt: string) => askLlmSide(prompt, QUERY_SYSTEM, MODEL_QUERY_MAX_TOKENS);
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
  read?: (url: string) => Promise<unknown>;
  /** Drops the chat's last turn (a LOOKUP or SEARCH reply asked with undoable). */
  undoLast?: () => void;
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
    modelQueryPrompt(question, previous, today),
    QUERY_SYSTEM,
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

const defaultDeps: LookupDeps = {
  enabled: () => onlineAllowed(),
  searxUrl: () => getSettings().searxngUrl,
  feeds: () => getSettings().newsFeeds,
  knownNames,
  online: isOnline,
  search: async (query, opts) => {
    const before = netCounts();
    const found = await searchWeb(query, opts);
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
  read: (url) => fetchJson(url),
  undoLast: () => {
    undoLastTurn();
  },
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
  let reads = 0;
  const pages: ReadPage[] = await Promise.all(
    found.map(async (source) => {
      const wiki = source.name === 'Wikipedia' ? wikipediaTitle(source.url) : null;
      if (!wiki || reads >= FULL_READS) return { source, query, text: '' };
      reads++;
      const json = await read(wikipediaArticleUrl(wiki.lang, wiki.title)).catch(() => null);
      return { source, query, text: cleanArticle(parseWikipediaArticle(json)) };
    }),
  );
  if (!pages.some((p) => p.text)) return fitSources(found);
  const picked = pickPassages(pages, `${question} ${query}`, 1600);
  return fitSources(picked.map((p) => ({ ...p.source, text: p.passages.join(' ') })));
}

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
   * mayLookup: a plain answer the model may turn into a lookup (LOOKUP_HINT).
   */
  opts: { force?: boolean; news?: boolean; follows?: boolean; mayLookup?: boolean } = {},
): Promise<T & { web: WebSource[]; webQuery?: string; offline?: boolean; offAsked?: boolean }> {
  const mayLookup = !!opts.mayLookup && !opts.force && !photo;
  // The offline packs read files on the phone: they can answer with Online lookup off.
  const local = !!deps.packs?.ready();
  const canLook = deps.enabled() || local;
  if (photo || (!opts.force && !mayLookup) || (opts.force && !canLook)) {
    if (photo || opts.force) return { ...(await ask(build(''), onText)), web: [] };
    // A plain answer the model still wrote as LOOKUP (the chat's earlier turns taught it, h2h
    // W11 showed the bare word): never shown; looked up when that can be, else said as such.
    const plain = await ask(build(''), holdBack(onText, ['LOOKUP']), { undoable: true });
    if (!requestsLookup(plain.text)) {
      onText(plain.text);
      return { ...plain, web: [] };
    }
    deps.undoLast?.();
    if (!canLook) {
      onText(LOOKUP_OFF_REPLY);
      return { ...plain, text: LOOKUP_OFF_REPLY, web: [], offAsked: true };
    }
    return askWithLookup(question, photo, build, ask, onText, deps, previous, onStatus, {
      ...opts,
      force: true,
    });
  }
  /** The reply that asked for a lookup (undone), kept for when there turns out to be none. */
  let unsure: T | undefined;
  if (mayLookup) {
    const first = await ask(build(LOOKUP_HINT), holdBack(onText, ['LOOKUP']), {
      undoable: true,
    });
    if (!requestsLookup(first.text)) return { ...first, web: [] };
    deps.undoLast?.();
    unsure = first;
    console.log(
      `[lookup] the model was not sure: ${deps.enabled() ? 'looking it up' : local ? 'reading the packs' : 'Online is off'}`,
    );
    if (!canLook) {
      onText(LOOKUP_OFF_REPLY);
      return { ...first, text: LOOKUP_OFF_REPLY, web: [], offAsked: true };
    }
  }
  const names = await deps.knownNames().catch(() => [] as string[]);
  const wantNews = !!opts.news;
  const follows = !!opts.follows;

  let webQuery: string | undefined;
  /** A lookup was wanted but there was no internet (the question can wait for it). */
  let offline = false;
  let wordsByModel: boolean | undefined;
  const lookup = async (words?: string): Promise<WebSource[]> => {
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
    if (!words) wordsByModel = !!fromModel;
    const q =
      fromModel?.query ??
      (follows && previous
        ? followUpQuery(question, names, previous)
        : buildQuery(question, names));
    if (!q) return [];
    webQuery = webQuery ? `${webQuery}; ${q}` : q;
    const tWords = Date.now() - t0;
    const searchOpts: SearchOptions = {
      searx: deps.searxUrl(),
      news: wantNews || !!(fromModel && 'news' in fromModel && fromModel.news),
      feeds: deps.feeds(),
      now: deps.now(),
      question,
    };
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
    const found = mergeSources([entryFound ? fromPacks : web, entryFound ? [] : fromPacks]);
    const searchMs = Date.now() - t0 - tWords;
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
  // Online lookup is off and the packs knew nothing: as if there were no lookup at all.
  if (!deps.enabled() && !web.length) {
    if (unsure) {
      onText(LOOKUP_OFF_REPLY);
      return { ...unsure, text: LOOKUP_OFF_REPLY, web: [], offAsked: true };
    }
    return { ...(await ask(build(''), onText)), web: [] };
  }
  const withEarlier = (found: WebSource[]) =>
    earlier.length ? fitSources(mergeSources([found, earlier], MAX_SOURCES + 2)) : found;
  let shown = withEarlier(web);
  // Three different things to tell the model: what was found, that the search found nothing, or
  // that no search could run. Only the last may be answered as "could not get online".
  const part = (sources: WebSource[], again: boolean) =>
    sources.length
      ? webContext(sources, deps.now(), again)
      : offline
        ? LOOKUP_OFFLINE_NOTE
        : lookupFailedNote(webQuery);
  let asked = await ask(build(part(shown, shown.length > 0)), holdBack(onText, ['SEARCH']), {
    undoable: true,
  });
  const next = shown.length ? searchAgainWords(asked.text, names) : null;
  if (next) {
    deps.undoLast?.();
    const more = await lookup(next);
    // The second search's sources first: they hold the step the first ones lacked.
    web = fitSources(mergeSources([more, web], MAX_SOURCES + 2));
    shown = withEarlier(web);
    asked = await ask(build(part(shown, false)), holdBack(onText, ['SEARCH']));
  } else if (shown.length && beforeWords(asked.text, ['SEARCH']) !== asked.text.trimEnd()) {
    // SEARCH with no usable words: what was written before it is the answer (it says what was
    // not found), or with nothing before it, answered again without the choice.
    const said = beforeWords(asked.text, ['SEARCH']);
    if (!said) {
      deps.undoLast?.();
      asked = await ask(build(part(shown, false)), holdBack(onText, ['SEARCH']));
    } else asked = { ...asked, text: said };
  }
  if (shown.length) keepSources(shown, deps.now());
  const refs = shown.map((s, i) => ({ ...s, ref: i + 1 }));
  return {
    ...asked,
    text: shown.length
      ? cleanCitations(beforeWords(asked.text, ['SEARCH']), shown.length)
      : asked.text,
    web: refs,
    webQuery,
    offline,
  };
}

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
  /** The sorter chose a plain answer: the model may still ask for a lookup (LOOKUP_HINT). */
  mayLookup?: boolean;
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
    { force: a.lookup, news: a.news, follows: a.follows, mayLookup: a.mayLookup },
  );
}
