import { getNetworkStateAsync } from 'expo-network';

import { askLlmAside, askLlmSide, cancelLlm, ensureLlm } from '@/engine/llm';
import { getSettings } from '@/engine/settings';
import { listSpeakers } from '@/memory/store';
import {
  buildQuery,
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
  parseSearx,
  parseModelQuery,
  parseWikipediaPages,
  searxUrl,
  USER_AGENT,
  webContext,
  type WebSource,
  wikipediaUrl,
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
import { offlineContext } from './encyclopedia-logic';
import { type Fetch, type PrivateInit, privateFetch } from './net';
import { politeFetch } from './rate-limit';
import { netCounts, onServerReachedAgain } from './reachability';

export type { WebSource };

/** Time kept for the request itself when waiting for a Wikimedia slot or a retry. */
const REQUEST_ROOM_MS = 1000;

// One shared view with the weather, research and shared pages (reachability.ts).
export { netCounts, onServerReachedAgain };

/** GET JSON with a timeout; any failure is null (the answer then stays offline). */
export async function fetchJson(
  url: string,
  timeoutMs = LOOKUP_TIMEOUT_MS,
  doFetch?: Fetch,
): Promise<unknown> {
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
): Promise<string | null> {
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), timeoutMs);
  try {
    const res = await politeFetch(
      (u, init: PrivateInit) => privateFetch(u, init, doFetch),
      url,
      {
        signal: ctl.signal,
        headers: {
          Accept: 'application/rss+xml, application/atom+xml, application/xml, text/xml',
        },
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
};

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
  const base = normaliseSearxUrl(opts.searx);
  const words = opts.news ? topicWords(query) : [];
  const general = !opts.news || words.length > 0;
  const gdelt = opts.news ? gdeltUrl(query) : null;
  const feeds = opts.news
    ? [...new Set(opts.feeds.map(normaliseFeedUrl).filter((u): u is string => !!u))].slice(
        0,
        MAX_FEEDS,
      )
    : [];
  const [wiki, ddg, sx, gd, events, feedItems] = await Promise.all([
    general
      ? get
          .json(wikipediaUrl(query))
          .then((j) => parseWikipediaPages(j))
          .catch(() => [])
      : [],
    general
      ? get
          .json(duckDuckGoUrl(query))
          .then(parseDuckDuckGo)
          .catch(() => null)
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
  ]);
  // One Wikipedia page, then the other engines, then Wikipedia's next page: a second page never
  // pushes out a DuckDuckGo answer or the user's SearXNG.
  if (!opts.news) return mergeSources([wiki[0] ?? null, ddg, sx, wiki.slice(1)]);
  const news = interleave([events, gd.slice(0, 2), feedItems]);
  return mergeSources([news, wiki, ddg, sx], MAX_SOURCES + 2);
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
): Promise<ModelQuery | null> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const gen = write(modelQueryPrompt(question, previous, today)).then(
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
  return r ? parseModelQuery(r.t, knownNames) : null;
}

const writeAside = (prompt: string) => askLlmAside(prompt, MODEL_QUERY_MAX_TOKENS);
/**
 * The search words for a question being answered: ahead of background passes (a fact or
 * follow-up pass after the last answer made the idle-only writer fail, so a follow-up was
 * searched by the rules with its question alone), with a short system prompt to read.
 */
const writeForAnswer = (prompt: string) => askLlmSide(prompt, QUERY_SYSTEM, MODEL_QUERY_MAX_TOKENS);
const QUERY_SYSTEM = 'You write web searches for a phone assistant. Reply with one line only.';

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
   * The optional encyclopedia kept on the phone (encyclopedia.ts): searched there, with the same
   * search words, when the internet is off or cannot be reached. Nothing is sent.
   */
  offlineCopy?: {
    ready: () => boolean;
    search: (words: string) => Promise<WebSource[]>;
    snapshot: () => string;
  };
  /**
   * Gemma's search words (names already stripped) and whether it reads the question as news, or
   * null to use the rule-based query. [previous]: the exchange just before, for a follow-up
   * that leans on it.
   */
  writeQuery: (
    question: string,
    names: string[],
    previous?: Earlier | string,
  ) => Promise<ModelQuery | null>;
  now: () => Date;
};

async function knownNames(): Promise<string[]> {
  return (await listSpeakers().catch(() => []))
    .flatMap((s) => [s.name, s.suggestedName])
    .filter((n): n is string => !!n);
}

let lastUnreachable = false;

// Loaded when first needed: it opens a database file.
const encyclopedia = () =>
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  require('./encyclopedia') as typeof import('./encyclopedia');

const defaultDeps: LookupDeps = {
  enabled: () => getSettings().webLookup,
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
  offlineCopy: {
    ready: () => encyclopedia().encyclopediaReady(),
    search: (words) => encyclopedia().searchEncyclopedia(words),
    snapshot: () => encyclopedia().encyclopediaSnapshot(),
  },
  // Loading the model isn't counted in the budget: the answer needs it next anyway.
  writeQuery: async (question, names, previous) => {
    await ensureLlm();
    const budget = previous ? MODEL_QUERY_FOLLOWUP_BUDGET_MS : MODEL_QUERY_BUDGET_MS;
    return queryFromModel(question, names, writeForAnswer, cancelLlm, budget, previous, new Date());
  },
  now: () => new Date(),
};

/**
 * Asks the model, looking things up online first when [opts.force] (the model chose a lookup,
 * decide.ts, or the question waited until back online). `build` makes the full prompt around the
 * web part. Only search words go online: Gemma's short query for the question (in a throwaway
 * chat that sees nothing else), or a trimmed question if that is late, with known names taken
 * out of both. Any lookup failure falls back to the offline answer. `webQuery` is the query
 * used, if a lookup ran (for the browser link).
 */
export async function askWithLookup<T extends Asked>(
  question: string,
  photo: boolean,
  build: (webPart: string) => string,
  /** undoable: the turn may be dropped from the chat afterwards (see LookupDeps.undoLast). */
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
   * without the model keep its words too.
   */
  opts: { force?: boolean; news?: boolean; follows?: boolean } = {},
): Promise<T & { web: WebSource[]; webQuery?: string; offline?: boolean }> {
  // The encyclopedia kept on the phone (an optional download) stands in when the internet is
  // off or out of reach. It has no news.
  const copy = deps.offlineCopy?.ready() ? deps.offlineCopy : null;
  if (photo || !opts.force || (!deps.enabled() && !copy))
    return { ...(await ask(build(''), onText)), web: [] };
  const names = await deps.knownNames().catch(() => [] as string[]);
  const wantNews = !!opts.news;
  const follows = !!opts.follows;

  let webQuery: string | undefined;
  /** A lookup was wanted but there was no internet (the question can wait for it). */
  let offline = false;
  /** The sources are entries of the copy on the phone, not from an online search. */
  let fromCopy = false;
  const lookup = async (): Promise<WebSource[]> => {
    const net = deps.enabled() && (await deps.online());
    if (!net && !copy) {
      offline = true;
      return [];
    }
    onStatus?.(net ? 'Looking it up online…' : 'Looking it up in the offline encyclopedia…');
    const t0 = Date.now();
    const fromModel = await deps.writeQuery(question, names, previous).catch(() => null);
    const q =
      fromModel?.query ??
      (follows && previous
        ? followUpQuery(question, names, previous)
        : buildQuery(question, names));
    if (!q) return [];
    webQuery = q;
    const tWords = Date.now() - t0;
    const searchOpts: SearchOptions = {
      searx: deps.searxUrl(),
      news: wantNews || !!fromModel?.news,
      feeds: deps.feeds(),
      now: deps.now(),
    };
    let found = net ? await deps.search(q, searchOpts).catch(() => [] as WebSource[]) : [];
    const noNet = !net || (!found.length && !!deps.unreachable?.());
    if (noNet && copy && !searchOpts.news) {
      found = await copy.search(q).catch(() => [] as WebSource[]);
      fromCopy = found.length > 0;
    }
    // Nothing from anywhere and Online is on: the question can wait for the internet.
    if (noNet && !found.length && deps.enabled()) offline = true;
    onStatus?.(
      found.length
        ? `Reading ${found.length} ${found.length === 1 ? 'source' : 'sources'}…`
        : net
          ? 'Nothing found online'
          : 'Nothing found in the offline encyclopedia',
    );
    // Timings only (no question text) for checking budgets on a phone.
    console.log(
      `[lookup] words by ${fromModel ? 'model' : 'rules'} in ${tWords} ms; ${found.length} sources (${[...new Set(found.map((w) => w.name))].join(', ')}) in ${Date.now() - t0 - tWords} ms${searchOpts.news ? ' · news' : ''}`,
    );
    return found;
  };

  const web = await lookup();
  // Three different things to tell the model: what was found, that the search found nothing, or
  // that no search could run. Only the last may be answered as "could not get online".
  const webPart = fromCopy
    ? offlineContext(web, copy?.snapshot() ?? '')
    : web.length
      ? webContext(web, deps.now())
      : offline || !deps.enabled()
        ? LOOKUP_OFFLINE_NOTE
        : lookupFailedNote(webQuery);
  return {
    ...(await ask(build(webPart), onText)),
    web,
    webQuery,
    offline,
  };
}
