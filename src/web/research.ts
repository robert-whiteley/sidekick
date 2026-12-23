/**
 * Research (lite): several searches, the pages they find read on the phone, one short report with
 * numbered sources. Started by the tool router when the model picks `research` (tools-logic.ts).
 * Needs Online on. What leaves the phone: the search words (Gemma's, with known names taken out)
 * and requests for the result pages; never memory, the chat, photos or location.
 */
import { beginOnlineWork } from '@/engine/online-work';
import { askLlm, ensureLlm } from '@/engine/llm';
import { SYSTEM_PROMPT } from '@/engine/prompts';
import { declinedReply } from '@/engine/declined-reply';
import { onlineAllowed } from '@/engine/online-access';
import { mayGoOut } from '@/engine/outward-gate';
import { mayAsk, stoppedReply } from '@/engine/query-check';
import { getSettings } from '@/engine/settings';
import { listSpeakers } from '@/memory/store';

import { fetchJson, fetchText, isOnline, netCounts, searchWeb, type SearchOptions } from './lookup';
import { mergeSources, type WebSource } from './lookup-logic';
import { topicWords } from './news-logic';
import { type Fetch, type PrivateInit, privateFetch } from './net';
import { isWikimedia, politeFetch, WIKIMEDIA_PER_MIN, wikimedia } from './rate-limit';
import {
  cleanArticle,
  cleanReport,
  EARLY_READS,
  fallbackQueries,
  fetchablePage,
  htmlToText,
  MAX_PAGE_BYTES,
  MAX_PAGES,
  MIN_WIKI_READS,
  PAGE_TIMEOUT_MS,
  parsePlan,
  parseWikipediaArticle,
  parseWikipediaSearch,
  pickPassages,
  PLAN_MAX_TOKENS,
  plannedWithin,
  planPrompt,
  progress,
  type ReadPage,
  ReadPlan,
  REPORT_MAX_TOKENS,
  reportPrompt,
  reportSources,
  RESEARCH_NO_INTERNET,
  researchNothing,
  RESEARCH_OFFLINE,
  searchesWithin,
  siteName,
  WIKI_PER_SEARCH,
  wikipediaArticleUrl,
  wikipediaSearchUrl,
  wikipediaTitle,
} from './research-logic';
import { fetchLink } from './page';
import { parseRobots, robotsAllows, robotsPath, robotsUrl, type Rule } from './robots';
import { langOfQuery } from './sources-logic';

/** Characters of pages and articles read since the app started (deep research's data budget). */
let fetched = 0;
export const bytesFetched = () => fetched;

/**
 * GET a web page's HTML with a timeout; null on any failure, a non-https final address, a
 * non-HTML reply or a body over MAX_PAGE_BYTES. No cookies or credentials are sent.
 */
export async function fetchPage(
  url: string,
  timeoutMs = PAGE_TIMEOUT_MS,
  doFetch?: Fetch,
): Promise<string | null> {
  if (!fetchablePage(url)) return null;
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), timeoutMs);
  try {
    const res = await politeFetch(
      (u, init: PrivateInit) => privateFetch(u, init, doFetch),
      url,
      { signal: ctl.signal, headers: { Accept: 'text/html,application/xhtml+xml' } },
      { deadline: Date.now() + timeoutMs - 1000 },
    );
    if (!res || !res.ok || (res.url && !res.url.startsWith('https://'))) return null;
    const type = res.headers?.get?.('content-type') ?? '';
    if (type && !/html|xml/i.test(type)) return null;
    if (Number(res.headers?.get?.('content-length') ?? 0) > MAX_PAGE_BYTES) return null;
    const text = await res.text();
    fetched += Math.min(text.length, MAX_PAGE_BYTES);
    return text.slice(0, MAX_PAGE_BYTES);
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

/** Each host's robots.txt rules for this run of the app (null: none, everything allowed). */
const robotsCache = new Map<string, Rule[] | null>();
export const clearRobotsCache = () => robotsCache.clear();

/**
 * Whether the app may open [url] on its own (a result page chosen by a search): its host's
 * robots.txt, read once per host and kept for the run; a missing, unreadable or slow file allows.
 * Pages the user pasted are not checked (page.ts).
 */
export async function mayRead(
  url: string,
  getRobots: (u: string) => Promise<string | null> = (u) =>
    fetchText(u, 3000, undefined, 'text/plain'),
): Promise<boolean> {
  const at = robotsUrl(url);
  if (!at) return false;
  if (!robotsCache.has(at)) {
    const txt = await getRobots(at).catch(() => null);
    robotsCache.set(at, txt ? parseRobots(txt) : null);
    if (robotsCache.size > 200) robotsCache.delete(robotsCache.keys().next().value!);
  }
  const rules = robotsCache.get(at);
  return !rules || robotsAllows(rules, robotsPath(url));
}

/**
 * A result page's readable text through the same reader as a shared link (page.ts: readable
 * text, tables as rows, paywall and bot-check pages refused), after the robots.txt check. A page
 * that needs JavaScript is rendered by the on-device browser (render.ts) only then.
 */
export async function readPageText(url: string): Promise<string | null> {
  if (!fetchablePage(url) || !(await mayRead(url))) return null;
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const render = (require('./render') as typeof import('./render')).renderInBrowser;
  const r = await fetchLink(url, {
    render,
    openFile: () => ({ path: '', write: () => {}, close: () => {}, discard: () => {} }),
  }).catch(() => null);
  if (!r || !r.ok || r.kind !== 'page') return null;
  // The bytes budget counts what came down; the text is about a fifth of the page.
  fetched += Math.min(r.page.text.length * 5, MAX_PAGE_BYTES);
  return r.page.text;
}

export type ResearchDeps = {
  enabled: () => boolean;
  online: () => Promise<boolean>;
  knownNames: () => Promise<string[]>;
  /** The model's reply to a prompt (plan: no streaming; report: streamed through onText). */
  ask: (prompt: string, maxTokens: number, onText?: (full: string) => void) => Promise<string>;
  /** The usual lookup sources plus more Wikipedia articles (see [researchSearch]). */
  search: (query: string, opts: SearchOptions) => Promise<WebSource[]>;
  /** Whether the topic may leave the phone (engine/query-check.ts; each search is asked too). */
  mayAsk?: (query: string) => Promise<boolean>;
  /**
   * The searches so far reached no server at all: Android says online but Sidekick's requests
   * can't get out (a firewall app, Data Saver, a dead Wi-Fi). Treated like being offline.
   */
  unreachable?: () => boolean;
  /** A page's readable text, '' when it can't be read. */
  read: (source: WebSource) => Promise<string>;
  searxUrl: () => string;
  feeds: () => string[];
  now: () => Date;
  /** Wikimedia requests this phone may still make this minute (rate-limit.ts). */
  wikiLeft?: () => number;
  /** How long until [n] Wikimedia requests in a row are allowed. */
  wikiWaitMs?: (n: number) => number;
  sleep?: (ms: number) => Promise<void>;
};

/** Reads one result: a Wikipedia article through the API, anything else as HTML. */
export async function readSource(
  s: WebSource,
  get: {
    json: (u: string, t?: number) => Promise<unknown>;
    page: (u: string) => Promise<string | null>;
    /** Readable text of a page, when the reader does the whole job (robots.txt, tables, walls). */
    read?: (u: string) => Promise<string | null>;
  } = {
    json: (u, t) => fetchJson(u, t),
    page: (u) => fetchPage(u),
    read: readPageText,
  },
): Promise<string> {
  const wiki = wikipediaTitle(s.url);
  if (wiki) {
    const article = cleanArticle(
      parseWikipediaArticle(
        await get.json(wikipediaArticleUrl(wiki.lang, wiki.title), PAGE_TIMEOUT_MS),
      ),
    );
    fetched += article.length;
    return article;
  }
  if (get.read) return (await get.read(s.url).catch(() => null)) ?? '';
  const html = await get.page(s.url);
  return html ? htmlToText(html) : '';
}

type Get = {
  json: (u: string, t?: number) => Promise<unknown>;
  text: (u: string) => Promise<string | null>;
};

/**
 * One research search: the quick lookup's sources (Wikipedia's top hit, DuckDuckGo, news, the
 * user's SearXNG and feeds) plus up to 3 Wikipedia articles, so each search can bring new pages.
 */
export async function researchSearch(
  query: string,
  opts: SearchOptions,
  get: Get = { json: (u, t) => fetchJson(u, t), text: (u) => fetchText(u) },
): Promise<WebSource[]> {
  const [base, wiki] = await Promise.all([
    searchWeb(query, { ...opts, deep: true }, get).catch(() => [] as WebSource[]),
    opts.news && !topicWords(query).length
      ? Promise.resolve([] as WebSource[])
      : get
          .json(wikipediaSearchUrl(langOfQuery(query).words, 3, langOfQuery(query).lang))
          .then((j) => parseWikipediaSearch(j, langOfQuery(query).lang))
          .catch(() => [] as WebSource[]),
  ]);
  return mergeSources([base, wiki], 9);
}

/** One research run's searches reached a server (reset at the start of each run). */
let reachedServer = true;

export const defaultDeps: ResearchDeps = {
  mayAsk: (query) => mayAsk(query),
  enabled: () => onlineAllowed(),
  online: isOnline,
  knownNames: async () =>
    (await listSpeakers().catch(() => []))
      .flatMap((s) => [s.name, s.suggestedName])
      .filter((n): n is string => !!n),
  ask: async (prompt, maxTokens, onText) => {
    await ensureLlm();
    const { text } = await askLlm(prompt, null, onText ?? (() => {}), {
      system: SYSTEM_PROMPT,
      maxTokens,
      scratch: true,
    });
    return text;
  },
  search: async (q, opts) => {
    const before = netCounts();
    const found = await researchSearch(q, opts);
    const now = netCounts();
    if (now.reached > before.reached) reachedServer = true;
    else if (now.failed === before.failed) reachedServer = true; // nothing asked: not a failure
    return found;
  },
  unreachable: () => !reachedServer,
  read: (s) => readSource(s),
  searxUrl: () => getSettings().searxngUrl,
  feeds: () => getSettings().newsFeeds,
  now: () => new Date(),
  wikiLeft: () => wikimedia.left(),
};

let stopped = 0;
/** How many times Stop has been pressed: a run that sees it change has been stopped. */
export const stopCount = () => stopped;
/** The Stop button: the research ends after the step it is on (the model pass is cancelled too). */
export function stopResearch() {
  stopped++;
}

export type ResearchResult = {
  text: string;
  web: WebSource[];
  queries: string[];
  ms: number;
  timings: { planMs: number; searchMs: number; readMs: number; writeMs: number };
  pagesRead: number;
  /** Answered without the model (offline, nothing found). */
  local?: boolean;
  /** Online lookup is on but there was no internet (the topic can wait: online-queue.ts). */
  offline?: boolean;
  /** Online lookup is off (not just no internet): the caller can offer its Approve card. */
  off?: boolean;
  /** Searched, found nothing usable (the text says what was tried). */
  nothing?: boolean;
};

async function researchRun(
  topic: string,
  onText: (full: string) => void,
  onStatus: (line: string) => void = () => {},
  deps: ResearchDeps = defaultDeps,
  /** The model's reading: the topic is recent news (news sources searched too). */
  news = false,
): Promise<ResearchResult> {
  const t0 = Date.now();
  const timings = { planMs: 0, searchMs: 0, readMs: 0, writeMs: 0 };
  const run = stopped;
  const cancelled = () => stopped !== run;
  const say = (text: string, nothing = false): ResearchResult => {
    onText(text);
    return {
      text,
      web: [],
      queries: [],
      ms: Date.now() - t0,
      timings,
      pagesRead: 0,
      local: true,
      ...(nothing ? { nothing: true } : {}),
    };
  };
  // Stopped (Stop or Send now): no words at all, so the chat shows it as stopped and nothing else.
  // It used to say "I couldn't find anything online" (phone check, 28 Nov).
  const stop = () => say('');
  // A declined request is never researched, whoever asks for it (outward-gate.ts).
  if (!mayGoOut(topic)) return say(declinedReply(topic));
  if (!deps.enabled()) return { ...say(RESEARCH_OFFLINE), off: true };
  if (!(await deps.online())) return { ...say(RESEARCH_NO_INTERNET), offline: true };
  if (deps.mayAsk && !(await deps.mayAsk(topic))) return say(stoppedReply(topic));
  const names = await deps.knownNames().catch(() => [] as string[]);
  const now = deps.now();

  // 1. Plan: a few searches that together cover the request. The plan is a model pass of several
  // seconds on a phone, and the network sat idle through it: the request's own words (the same
  // search a failed plan falls back to) are searched now, and their first pages read, while the
  // model plans. Research took 28-38 s to start speaking on the phone (1 Dec).
  onStatus(progress.planning);
  const wikiLeft = deps.wikiLeft ?? (() => wikimedia.left());
  const waitFor = deps.wikiWaitMs ?? ((n: number) => wikimedia.waitForMs(n));
  const own = fallbackQueries(topic, names);
  const early = own[0] && waitFor(WIKI_PER_SEARCH + MIN_WIKI_READS) <= 0 ? own[0] : null;

  const reads = new ReadPlan<{ source: WebSource; query: string }>(MAX_PAGES);
  const pages: ReadPage[] = [];
  const found: { source: WebSource; query: string }[] = [];
  const seen = new Set<string>();
  const queries: string[] = [];
  let planIn = false;
  /** Searches planned (or sent) and not answered yet. */
  let unanswered = 0;
  let reading = 0;
  let readDone = 0;
  let wake: () => void = () => {};
  const readers: Promise<void>[] = [];
  /** Planned searches sent (after the early one). */
  let plannedSent = 0;
  /**
   * Reads per search for now: [EARLY_READS] while the plan is out, a fair share of the places
   * left while planned searches are still out (so the first to answer doesn't take them all),
   * then any.
   */
  const cap = () =>
    !planIn
      ? EARLY_READS
      : unanswered > 0
        ? Math.max(1, Math.floor((MAX_PAGES - EARLY_READS) / Math.max(1, plannedSent)))
        : MAX_PAGES;
  /** Starts reads while places, a reader and a fitting result are free (3 pages at a time). */
  const pump = () => {
    while (reading < 3 && !cancelled()) {
      const f = reads.next(cap(), wikiLeft());
      if (!f) return;
      const page: ReadPage = { ...f, text: '' };
      pages.push(page);
      reading++;
      readers.push(
        (async () => {
          // A page that can't be read still gives its search snippet.
          page.text = (await deps.read(f.source).catch(() => '')) || f.source.text || '';
          reading--;
          onStatus(progress.reading(++readDone, reads.chosen.length, siteName(f.source)));
          pump();
          wake();
        })(),
      );
    }
  };
  const search = async (q: string, i: number, shown?: { n: number; of: number }) => {
    if (shown) onStatus(progress.searching(shown.n, shown.of, q));
    const hits = await deps
      .search(q, { searx: deps.searxUrl(), news, feeds: deps.feeds(), now })
      .catch(() => [] as WebSource[]);
    unanswered--;
    const fresh: { source: WebSource; query: string }[] = [];
    for (const s of hits) {
      const key = (s.url || s.title).replace(/^https?:\/\/(www\.|m\.|en\.m\.)?/, '').toLowerCase();
      if (seen.has(key)) continue;
      seen.add(key);
      fresh.push({ source: s, query: q });
    }
    found.push(...fresh);
    reads.add(fresh, i, (f) => isWikimedia(f.source.url));
    pump();
  };

  const t1 = Date.now();
  reachedServer = false;
  if (early) {
    queries.push(early);
    unanswered++;
  }
  const earlySearch = early ? search(early, 0) : Promise.resolve();
  const planned = parsePlan(
    await deps.ask(planPrompt(topic, now), PLAN_MAX_TOKENS).catch(() => ''),
    names,
  );
  timings.planMs = Date.now() - t0;
  if (cancelled()) return stop();
  const all = (planned.length ? planned : own).filter(
    (q) => !queries.some((e) => e.toLowerCase() === q.toLowerCase()),
  );
  if (!early) {
    // Right after other look-ups Wikimedia's minute can be used up, and then every search came
    // back empty ("I couldn't find anything", 3 of 10 on the phone with research after research).
    // Research takes a minute anyway: wait for the window rather than answer with nothing.
    const need = Math.min(WIKIMEDIA_PER_MIN, all.length * WIKI_PER_SEARCH + MIN_WIKI_READS);
    const wait = waitFor(need);
    if (wait > 0) {
      onStatus(progress.waiting(Math.ceil(wait / 1000)));
      const sleep = deps.sleep ?? ((ms: number) => new Promise<void>((r) => setTimeout(r, ms)));
      for (let left = wait; left > 0 && !cancelled(); left -= 1000)
        await sleep(Math.min(1000, left));
    }
  }
  if (cancelled()) return stop();
  // Fewer searches when Wikimedia's per-minute budget is short, keeping room to read articles.
  const more = all.slice(
    0,
    early
      ? plannedWithin(all.length, wikiLeft(), reads.wikiReads)
      : searchesWithin(all.length, wikiLeft()),
  );
  // The early search used the plan's whole budget (a short Wikimedia minute): nothing more.
  if (early && wikiLeft() < WIKI_PER_SEARCH + 1) more.length = 0;
  if (!early && !more.length) return say(researchNothing(topic, queries), true);
  queries.push(...more);
  unanswered += more.length;
  plannedSent = more.length;
  planIn = true;
  pump();

  // 2. Search. News questions one after another (GDELT allows one request per 5 s); other
  // searches at once, each one's pages read as soon as it answers.
  const base = queries.length - more.length;
  const shown = (i: number) => ({ n: i + 1, of: more.length });
  if (news) {
    await earlySearch;
    for (let i = 0; i < more.length && !cancelled(); i++) await search(more[i], base + i, shown(i));
  } else {
    await Promise.all([earlySearch, ...more.map((q, i) => search(q, base + i, shown(i)))]);
  }
  timings.searchMs = Date.now() - t1;
  if (cancelled()) return stop();
  // No server answered at all: it waits and runs once back online, like being offline (phone
  // check, 28 Nov: with Sidekick's network blocked it said "I couldn't find anything online").
  if (!found.length && deps.unreachable?.()) return { ...say(RESEARCH_NO_INTERNET), offline: true };
  if (!found.length) return say(researchNothing(topic, queries), true);

  // 3. Read: what is still being read, then the snippets of results left over (Wikipedia pages
  // past the budget, places left), with no request.
  const t2 = Date.now();
  pump();
  while (reading > 0 && !cancelled()) {
    await new Promise<void>((r) => (wake = r));
  }
  await Promise.all(readers);
  const read = pages.length;
  for (const f of reads.left()) {
    if (pages.length >= MAX_PAGES) break;
    if (f.source.text) pages.push({ ...f, text: f.source.text });
  }
  timings.readMs = Date.now() - t2;
  if (cancelled()) return stop();

  // 4. Write: one pass over the best passages, within the model's window.
  const picked = pickPassages(pages, topic);
  if (!picked.length) return say(researchNothing(topic, queries), true);
  onStatus(progress.writing(picked.length));
  const t3 = Date.now();
  const web = reportSources(picked);
  const raw = await deps.ask(reportPrompt(topic, picked, now), REPORT_MAX_TOKENS, (full) =>
    onText(cleanReport(full, picked.length)),
  );
  timings.writeMs = Date.now() - t3;
  const text = cleanReport(raw, picked.length);
  onText(text);
  const pagesRead = pages.slice(0, read).filter((p) => p.text).length;
  // Timings and counts only (no topic text) for checking on a phone.
  console.log(
    `[research] ${queries.length} searches (${planned.length ? 'model' : 'rules'}${early ? ', one while planning' : ''}), ${found.length} results, ${pagesRead}/${pages.length} pages read, ${picked.length} cited; plan ${timings.planMs} ms, search ${timings.searchMs} ms, read ${timings.readMs} ms, write ${timings.writeMs} ms, total ${Date.now() - t0} ms`,
  );
  return { text, web, queries, ms: Date.now() - t0, timings, pagesRead };
}

/** Research is online work: going offline asks first while it runs (engine/online-work.ts). */
export function research(...a: Parameters<typeof researchRun>): ReturnType<typeof researchRun> {
  const end = beginOnlineWork('research', stopResearch);
  return researchRun(...a).finally(end);
}
