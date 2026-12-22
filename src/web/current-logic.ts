/**
 * Latest results and recent events, pure parts: Wikipedia's current page for a news question
 * (the season, election or event article of this year), the part of it that answers or was
 * edited most lately, and how fresh what was found is.
 *
 * The page. Season, election and event pages carry their year in the title in every language
 * ("2026–27 NBA season", "Formel-1-Weltmeisterschaft 2026"). The pages with this year (and last
 * year: a season spans two) in a title are asked for, ranked by the search words; the page is
 * the hit whose title is made of the search words, with as few other words as possible ("NBA
 * standings" is the NBA season, not one team's season nor another league's), the newer year
 * first. A title that is mostly other words is no match, and no page is used.
 *
 * Its newest part. The page's last edits (with the lead, one request) say which sections were
 * edited lately: MediaWiki writes the section's heading into the summary of every section edit
 * (`/* Heading *\/`, in every language). The section whose heading the question names
 * ("standings") comes first, then the one edited most lately. Each is read as the page shows it
 * (the parse API's HTML of the page, cut at its headings on the phone), so a table built by a
 * template has its rows;
 * tables are quoted as rows, their first and last. No question text is sent: only the search
 * words and the page's title (lookup.ts).
 *
 * Freshness: every dated source (this page, Wikipedia's current events, GDELT, the user's feeds)
 * gives the day of its information. An answer that rests on a current page is told to say it;
 * a news answer whose newest source is older than STALE_DAYS (or has no dated source at all) is
 * told it may be out of date, and opens the web search by itself afterwards (assistant.ts,
 * docs/decisions/0018).
 */
import { ANSWER_SOURCE_CHARS, type WebSource, clipText } from './lookup-logic';
import { passageScore, termsOf } from './research-logic';

/** A section edited within this many days counts as edited lately. */
export const CURRENT_DAYS = 14;
/** A news answer whose newest source is older than this is not fresh: the web search opens. */
export const STALE_DAYS = 7;
/** Most room the current page's text takes in the answer prompt (part of ANSWER_SOURCE_CHARS). */
export const CURRENT_CHARS = 900;
/** Its room at least, however much the news found would take. */
export const CURRENT_MIN_CHARS = 450;
/** The article's opening, before its sections. */
const LEAD_CHARS = 200;
/** A second section is quoted only with this much room left. */
const SECTION_MIN_CHARS = 200;
/** Edits read from the page's history. */
export const HISTORY_EDITS = 30;
/** Sections quoted at most. */
export const MAX_SECTIONS = 2;
/** Hits asked for per year: the page wanted is among the first few dozen, rarely the first. */
export const CURRENT_CANDIDATES = 40;
/** Search words sent at most. */
const SEARCH_WORDS = 12;
/** Words of a section's table headers the question must hold for the tables to be what it asks. */
const HEADER_WORDS = 2;
/** Header cells read per section: its first tables say what it is of. */
const HEADER_CELLS = 40;

/**
 * The words of a section's own table headers and captions (not those of the sections under it):
 * what its tables list ("Grand Prix", "Winning driver"; "Team", "Points").
 */
function headerWords(html: string): Set<string> {
  const under = html.search(/<h[2-6][\s>]/);
  const own = under < 0 ? html : html.slice(0, under);
  const out = new Set<string>();
  let cells = 0;
  // Data tables only (MediaWiki's own class): a box of links at the page's foot has headers too.
  for (const t of own.matchAll(/<table\b[^>]*\bwikitable\b[^>]*>([\s\S]*?)<\/table>/g))
    for (const m of t[1].matchAll(/<(th|caption)\b[^>]*>([\s\S]*?)<\/\1>/g)) {
      if (++cells > HEADER_CELLS) return out;
      for (const w of nameWords(m[2].replace(/<[^>]*>/g, ' '))) out.add(w);
    }
  return out;
}

/**
 * How much of what a title's words say must be the question's for the page to be the current
 * one (currentCandidates). A little under half: the league's name beside one word as rare among
 * the titles found ("2025–26 Ashes series") is about even, and passes.
 */
export const TITLE_MATCH = 0.45;
/**
 * A page smaller than this (bytes of wikitext) is a list of pages of the same name or a stub,
 * not an account of a season or an event.
 */
export const MIN_PAGE_BYTES = 3000;
/** One line (a paragraph or a table row) quoted at most this long. */
const LINE_CHARS = 400;

const DAY_MS = 86_400_000;

type Json = Record<string, unknown>;
const obj = (v: unknown): Json => (v && typeof v === 'object' ? (v as Json) : {});
const str = (v: unknown) => (typeof v === 'string' ? v : '');

/** Whole days from [day] (YYYY-MM-DD or an ISO time) to [now]; never below 0 (a clock behind). */
export function ageDays(day: string, now: Date): number | null {
  const t = Date.parse(day.length === 10 ? `${day}T00:00:00Z` : day);
  if (!Number.isFinite(t)) return null;
  const today = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
  const then = new Date(t);
  const d = Date.UTC(then.getUTCFullYear(), then.getUTCMonth(), then.getUTCDate());
  return Math.max(0, Math.round((today - d) / DAY_MS));
}

/**
 * The current page's room in the answer prompt beside news that takes [newsChars]: what the
 * news leaves, between CURRENT_MIN_CHARS and CURRENT_CHARS, so the headlines keep their room.
 */
export function currentRoom(newsChars: number): number {
  return Math.max(CURRENT_MIN_CHARS, Math.min(CURRENT_CHARS, ANSWER_SOURCE_CHARS - newsChars));
}

// ---------------------------------------------------------------- the page

/** A year, alone or as a span ("2026", "2026–27", "2026/2027"). */
const YEAR_SPAN = /\b((?:19|20)\d\d)(?:\s*[-–—/]\s*(\d{4}|\d{2}))?\b/g;

/** The last year a title or a question names (a span's end: "2026–27" is 2027), or null. */
export function lastYear(text: string): number | null {
  let last: number | null = null;
  for (const m of text.matchAll(YEAR_SPAN)) {
    const from = Number(m[1]);
    const to = m[2]
      ? m[2].length === 4
        ? Number(m[2])
        : Math.floor(from / 100) * 100 + Number(m[2])
      : from;
    // "2026-12" is a month, not a span to 2012.
    const y = to >= from && to - from <= 5 ? to : from;
    if (last === null || y > last) last = y;
  }
  return last;
}

/** Letters without their accents, one case. */
const fold = (s: string) => s.normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase();

/**
 * The words of a title, a heading or a question as searched and counted: no years, no word of
 * one or two letters (articles and particles in most languages), numbers kept ("Ligue 1").
 */
export function nameWords(text: string): string[] {
  return allWords(text).filter((w) => w.length >= 3 || /^\p{N}+$/u.test(w));
}

/** Every word of a name, the short ones too ("La Liga", "Formula E"), without the years. */
const allWords = (text: string) =>
  fold(text.replace(YEAR_SPAN, ' '))
    .split(/[^\p{L}\p{N}]+/u)
    .filter(Boolean);

/** Letters an ending may differ by ("Japan", "Japanese"; "eleição", "eleições"). */
const ENDING = 3;

/**
 * The same word, or two forms of one: they start alike (four letters or more) and differ only
 * in a short ending. "Champions" and "championship", "final" and "finalissima" are not.
 */
function sameWord(a: string, b: string): boolean {
  if (a === b) return true;
  let n = 0;
  while (n < a.length && n < b.length && a[n] === b[n]) n++;
  return n >= 4 && a.length - n <= ENDING && b.length - n <= ENDING;
}

/**
 * The name's words that the question holds: the same word or a form of it (a short word only
 * as it is), and the run of words that one of the question's [initials] abbreviates ("US" for
 * "United States", in any language's own initials).
 */
function matchedWords(own: string[], words: string[], initials: string[]): boolean[] {
  const hit = own.map((w) =>
    words.some((q) => (w.length < 3 || q.length < 3 ? w === q : sameWord(w, q))),
  );
  const firsts = own.map((w) => w[0]).join('');
  for (const q of initials)
    for (let at = firsts.indexOf(q); at >= 0; at = firsts.indexOf(q, at + 1))
      for (let k = 0; k < q.length; k++) hit[at + k] = true;
  return hit;
}

/** The question's words written as initials: two to five capital letters ("US", "NBA"). */
const initialsOf = (text: string) =>
  [...text.matchAll(/(?<![\p{L}\p{N}])\p{Lu}{2,5}(?![\p{L}\p{N}])/gu)].map((m) => fold(m[0]));

/**
 * How much of [name] (a title or a heading) is made of the question's [words]: the share of its
 * words found among them (or abbreviated by one of the question's [initials]), each word counted
 * by its [weight] (1 unless given); how many and which of its longer words (nameWords); [topic]:
 * one of those is also among [about]. A name with no words of its own (a bare year) is 0.
 */
export function nameMatch(
  name: string,
  words: string[],
  about: string[] = [],
  weight: (word: string) => number = () => 1,
  initials: string[] = [],
): { share: number; found: number; topic: boolean; matched: string[] } {
  const own = allWords(name);
  const hit = matchedWords(own, words, initials);
  const sum = (ws: string[]) => ws.reduce((n, w) => n + weight(w), 0);
  const all = sum(own);
  const counted = new Set(nameWords(name));
  const matched = own.filter((w, i) => hit[i] && counted.has(w));
  return {
    share: all > 0 ? sum(own.filter((_, i) => hit[i])) / all : 0,
    found: matched.length,
    topic: matched.some((w) => about.some((a) => sameWord(w, a))),
    matched,
  };
}

/**
 * The searches for a news question's current page, one per year: the pages with the year in a
 * title (CirrusSearch's intitle:, which reads redirects too), ranked by the search words (any
 * of them: a question's filler words must not all be on the page). The years: those the words
 * name, or else this year and the last (a season that began last year, last winter's election).
 * Each hit says when it was last changed and the redirect that matched. Empty with no words.
 */
export function currentSearchUrls(query: string, lang: string, now: Date): string[] {
  const words = [...new Set(nameWords(query))].slice(0, SEARCH_WORDS);
  if (!words.length) return [];
  return searchYears(query, now).map((year) =>
    searchUrl(lang, `intitle:${year} ${words.join(' OR ')}`, CURRENT_CANDIDATES),
  );
}

/** The years searched: those the words name, or else this year and the last. */
function searchYears(query: string, now: Date): string[] {
  const named = [...new Set([...query.matchAll(YEAR_SPAN)].map((m) => m[1]))].slice(0, 2);
  const y = now.getUTCFullYear();
  return named.length ? named : [String(y), String(y - 1)];
}

const searchUrl = (lang: string, srsearch: string, limit: number) =>
  `https://${lang}.wikipedia.org/w/api.php?${new URLSearchParams({
    action: 'query',
    format: 'json',
    formatversion: '2',
    list: 'search',
    srsearch,
    srlimit: String(limit),
    srprop: 'timestamp|redirecttitle|size',
  }).toString()}`;

/** Hits asked for by the second search. */
const REFINE_CANDIDATES = 20;

/**
 * One more search, after the first found [best] with other words in its title: the pages whose
 * title holds the same year and all of the words it shares with the question, by the search's
 * own order (the better known first). The first search ranks by the page's whole text, so the
 * page with just those words for a title ("2026–27 Premier League") can be missing among dozens
 * of longer titles that hold them (other countries' leagues, a darts league). Null when the
 * title is already made of the question's words alone and ends in this year.
 */
export function refineSearchUrl(best: Candidate, query: string, now: Date): string | null {
  if (!best.matched.length) return null;
  const names = `${best.title} ${best.alias ?? ''}`;
  const years = searchYears(query, now);
  // A page that ends in last year: this year's page of the same name is asked for.
  const behind = lastYear(query) === null && (lastYear(names) ?? 0) < now.getUTCFullYear();
  if (best.share >= 1 && !behind) return null;
  const year = behind ? years[0] : years.find((y) => names.includes(y));
  if (!year) return null;
  // A number beside one of those words in the question is part of the name ("Formula 1",
  // "Ligue 1"): a title that spells it out ("Formula One") is then found by its redirect.
  const asked = allWords(query);
  const beside = asked.filter(
    (w, i) =>
      /^\p{N}+$/u.test(w) &&
      [asked[i - 1], asked[i + 1]].some((n) => n && best.matched.some((m) => sameWord(m, n))),
  );
  return searchUrl(
    best.lang,
    [
      `intitle:${year}`,
      ...[...new Set([...best.matched, ...beside])].map((w) => `intitle:${w}`),
    ].join(' '),
    REFINE_CANDIDATES,
  );
}

/**
 * The names a question writes: its capitalised words, the first of a sentence aside (in the
 * scripts that have capitals; none elsewhere), folded. A page that is to answer the question
 * has to mention them.
 */
export function askedNames(question: string): string[] {
  const out: string[] = [];
  for (const m of question.matchAll(/[\p{L}\p{M}]+/gu)) {
    const w = m[0];
    if (w.length < 3 || w[0] === w[0].toLowerCase()) continue;
    const before = question.slice(0, m.index).trimEnd();
    if (!before || /[.!?¿¡:;"“«(]$/u.test(before)) continue;
    out.push(fold(w));
  }
  return [...new Set(out)];
}

/** At least this share of the question's names (the title's own aside) must be on the page. */
export const NAMES_ON_PAGE = 2 / 3;

/**
 * Whether the page ([title], [html] as shown) mentions what the question is about: of the names
 * the question writes that the title does not hold, NAMES_ON_PAGE are in its text. A year's
 * list that shares the question's common words ("2026 in public domain" for a question about
 * one book) says nothing of the thing asked, and an answer read its silence as a "no".
 */
export function pageMentions(question: string, title: string, html: string): boolean {
  const own = allWords(title);
  const names = askedNames(question).filter((n) => !own.some((w) => sameWord(w, n)));
  if (!names.length) return true;
  const text = fold(html.replace(/<[^>]*>/g, ' '));
  const found = names.filter((n) => text.includes(n.length > 5 ? n.slice(0, -1) : n)).length;
  return found / names.length >= NAMES_ON_PAGE;
}

/** A hit of the current page's search. */
export type CurrentHit = {
  title: string;
  /** The redirect to it that matched the search ("2026 Formula 1 season"), when one did. */
  alias?: string;
  /** The page's size in bytes, as the search gives it. */
  size?: number;
  lang: string;
  url: string;
  /** When the page was last changed (ISO time). */
  edited?: string;
};

/** A hit whose title matches: the share of its words that are the question's, and which. */
export type Candidate = CurrentHit & { share: number; matched: string[] };

const pageUrl = (lang: string, title: string) =>
  `https://${lang}.wikipedia.org/wiki/${encodeURIComponent(title.replace(/ /g, '_'))}`;

export function parseCurrentSearch(json: unknown, lang: string): CurrentHit[] {
  const hits = obj(obj(json).query).search;
  if (!Array.isArray(hits)) return [];
  return hits.map(obj).flatMap((h) => {
    const title = str(h.title);
    if (!title) return [];
    return [
      {
        title,
        lang,
        url: pageUrl(lang, title),
        ...(str(h.redirecttitle) ? { alias: str(h.redirecttitle) } : {}),
        ...(str(h.timestamp) ? { edited: str(h.timestamp) } : {}),
        ...(typeof h.size === 'number' ? { size: h.size } : {}),
      },
    ];
  });
}

/**
 * How much a word of a title says, among the titles the searches gave ([names]): one that many
 * of them hold ("season", "election", "in", "de": every such page has it) says little, one that
 * few hold (the league's or the country's name) says much. Known from the hits alone, so in any
 * language and with no list of words. Even over one or two names.
 */
function wordWeights(names: string[]): (word: string) => number {
  const held = new Map<string, number>();
  for (const name of names)
    for (const w of new Set(allWords(name))) held.set(w, (held.get(w) ?? 0) + 1);
  return (word) => Math.log(1 + names.length / (held.get(word) ?? 1));
}

/**
 * The current page's candidates among the hits of its searches, best first. A candidate's
 * title (or the redirect that matched) names a year and is made of the search words: at least
 * [least] (TITLE_MATCH) of what its words say (wordWeights) is theirs, so a page about something
 * else that shares the common words ("2026 Gambian presidential election" for Chile's, a club's
 * season for its league's, "Formula E" for "Formula 1") is passed over. A title that shares one
 * word only must share a word the question is about: a word in [found], the titles the
 * encyclopedia's own search gave for the same words. A page of a few lines (MIN_PAGE_BYTES: a
 * list of pages of one name) is no candidate. A title that ends before last year is not
 * current, unless the words name that year (this year's page of the same name is asked for by
 * refineSearchUrl). Best: the largest share; of one name for two years the newer; then the most
 * of the words, then the search's own order (the better known page: "Formula One" before
 * "Formula E" for "Formula 1", which neither title spells).
 */
export function currentCandidates(
  hits: CurrentHit[],
  query: string,
  now: Date,
  found: string[] = [],
  least = TITLE_MATCH,
): Candidate[] {
  const words = [...new Set(allWords(query))];
  // The words the question is about, as far as the titles found for it say.
  const about = found.flatMap(nameWords);
  const asked = lastYear(query);
  const oldest = now.getUTCFullYear() - 1;
  const seen = new Set<string>();
  const fresh = hits.filter(
    (h) => (h.size ?? MIN_PAGE_BYTES) >= MIN_PAGE_BYTES && !seen.has(h.url) && seen.add(h.url),
  );
  const initials = initialsOf(query);
  // Among the titles that name a year: the encyclopedia's own hits are mostly not such pages.
  const weight = wordWeights(
    fresh
      .flatMap((h) => [h.title, ...(h.alias ? [h.alias] : [])])
      .filter((name) => lastYear(name) !== null),
  );
  return fresh
    .flatMap((hit, rank) => {
      const scored = [hit.title, ...(hit.alias ? [hit.alias] : [])]
        .map((name) => ({
          year: lastYear(name),
          words: allWords(name).join(' '),
          ...nameMatch(name, words, about, weight, initials),
        }))
        .filter(
          (m) =>
            m.year !== null &&
            (asked !== null || m.year >= oldest) &&
            (m.topic || m.found > 1) &&
            m.share >= least &&
            m.found > 0,
        )
        .sort((a, b) => b.share - a.share || b.found - a.found)[0];
      return scored ? [{ hit, rank, ...scored }] : [];
    })
    .sort(
      (a, b) =>
        b.share - a.share ||
        // The same name for two years: the newer one.
        (a.words === b.words ? (b.year ?? 0) - (a.year ?? 0) : 0) ||
        b.found - a.found ||
        a.rank - b.rank,
    )
    .map((c) => ({ ...c.hit, share: c.share, matched: c.matched }));
}

const api = (lang: string, params: Record<string, string>) =>
  `https://${lang}.wikipedia.org/w/api.php?${new URLSearchParams({
    format: 'json',
    formatversion: '2',
    redirects: '1',
    ...params,
  }).toString()}`;

/**
 * The page's last edits (when, the summary with the section edited, whether minor) and its
 * opening as plain text, in one request.
 */
export function historyUrl(lang: string, title: string): string {
  return api(lang, {
    action: 'query',
    prop: 'revisions|extracts',
    titles: title,
    rvprop: 'timestamp|comment|flags',
    rvlimit: String(HISTORY_EDITS),
    exintro: '1',
    explaintext: '1',
  });
}

/**
 * The page as it is shown (the parse API's HTML: templates and tables filled in), whole: one
 * request the servers keep ready, where a section alone is rendered anew each time.
 */
export function pageHtmlUrl(lang: string, title: string): string {
  return api(lang, {
    action: 'parse',
    page: title,
    prop: 'text',
    disablelimitreport: '1',
    disableeditsection: '1',
    disabletoc: '1',
  });
}

export type Edit = { at: string; section?: string; minor: boolean };

const firstPage = (json: unknown): Json => {
  const pages = obj(obj(json).query).pages;
  return obj(Array.isArray(pages) ? pages[0] : null);
};

/** The edits of a history reply, newest first. */
export function parseHistory(json: unknown): Edit[] {
  const revs = firstPage(json).revisions;
  if (!Array.isArray(revs)) return [];
  return revs.map(obj).flatMap((r) => {
    const at = str(r.timestamp);
    if (!at) return [];
    // MediaWiki's own mark for a section edit, whatever the wiki's language.
    const m = /\/\*\s*(.*?)\s*\*\//.exec(str(r.comment));
    const section = m?.[1] ? m[1] : undefined;
    return [{ at, section, minor: !!r.minor }];
  });
}

/** The page's opening (plain text) of a history reply. */
export const parseLead = (json: unknown): string => str(firstPage(json).extract);

/** A section of the page: its heading, how deep it lies, and its HTML with the sections under it. */
export type Section = { level: number; heading: string; html: string };

/** The HTML of a page reply. */
export const parsePageHtml = (json: unknown): string => str(obj(obj(json).parse).text);

/**
 * The page's sections in its order, cut at its headings (h2 to h6, as MediaWiki writes them in
 * every language). Each holds the sections under it.
 */
export function htmlSections(html: string): Section[] {
  const heads = [...html.matchAll(/<h([2-6])\b[^>]*>([\s\S]*?)<\/h\1\s*>/g)].map((m) => ({
    level: Number(m[1]),
    heading: htmlText(m[2]),
    at: m.index,
    end: m.index + m[0].length,
  }));
  return heads.flatMap((h, i) => {
    if (!h.heading) return [];
    const next = heads.slice(i + 1).find((n) => n.level <= h.level);
    return [
      { level: h.level, heading: h.heading, html: html.slice(h.end, next?.at ?? html.length) },
    ];
  });
}

/** A heading as compared: no markup, one case, single spaces. */
const headingKey = (h: string) =>
  fold(htmlText(h))
    .replace(/[\s_]+/g, ' ')
    .trim();

/**
 * The sections edited lately (non-minor, within CURRENT_DAYS), most edited first, then the most
 * lately edited; each with the time of its last edit.
 */
export function editedSections(edits: Edit[], now: Date): { heading: string; at: string }[] {
  const by = new Map<string, { heading: string; at: string; n: number; order: number }>();
  edits.forEach((e, order) => {
    if (e.minor || !e.section) return;
    const age = ageDays(e.at, now);
    if (age === null || age > CURRENT_DAYS) return;
    const key = headingKey(e.section);
    if (!key) return;
    const had = by.get(key);
    if (had) had.n++;
    else by.set(key, { heading: e.section, at: e.at, n: 1, order });
  });
  return [...by.values()]
    .sort((a, b) => b.n - a.n || a.order - b.order)
    .map(({ heading, at }) => ({ heading, at }));
}

/**
 * The sections to quote, at most MAX_SECTIONS: first the one the question names, by every word
 * of its heading ("Standings", "League table"; not "Route to the final" for a question about
 * the final) or by two or more words of its tables' headers ("Grand Prix", "Winning driver"),
 * the heading first, then the rarer header words among the page's sections; of two alike the
 * one edited lately, then the later in the page, where a season's account has got to. Then
 * those edited most lately. A section inside one already taken is left out (it is read with
 * it). [title]: the page's, whose words do not count among the header words. [at]: the time of the section's last edit, when the history names it; [named]: the
 * question names it.
 */
export function pickSections(
  sections: Section[],
  edits: Edit[],
  question: string,
  now: Date,
  title = '',
): (Section & { at?: string; named?: boolean })[] {
  const edited = editedSections(edits, now);
  const editOf = (s: Section) =>
    edited.find((e) => headingKey(e.heading) === headingKey(s.heading));
  const words = [...new Set(nameWords(question))];
  const asks = (w: string) => words.some((q) => sameWord(w, q));
  // The title's own words are in every table of the page: they name none of them.
  const titleWords = nameWords(title);
  const ofTitle = (w: string) => titleWords.some((t) => sameWord(w, t));
  // What each section's own tables are of: the words of their header cells and captions.
  const headers = sections.map((s) => headerWords(s.html));
  const weight = (w: string) =>
    Math.log(1 + sections.length / (headers.filter((h) => h.has(w)).length || 1));
  const named = sections
    .map((s, order) => {
      const heading = nameWords(s.heading).filter((w) => !ofTitle(w));
      // Named by its heading (every word of it), or by two or more words of its tables' headers.
      const full = heading.length > 0 && heading.every(asks);
      const cols = [...headers[order]].filter((w) => asks(w) && !ofTitle(w));
      const score = (full ? 100 + heading.length : 0) + cols.reduce((n, w) => n + weight(w), 0);
      return { s, order, score, ok: full || cols.length >= HEADER_WORDS };
    })
    .filter((m) => m.ok)
    .sort(
      (a, b) =>
        b.score - a.score || Number(!!editOf(b.s)) - Number(!!editOf(a.s)) || b.order - a.order,
    )
    .map((m) => m.s);
  const lately = edited.flatMap((e) => {
    const s = sections.find((x) => headingKey(x.heading) === headingKey(e.heading));
    return s ? [s] : [];
  });
  /** Whether [inner] is [outer] or lies under it. */
  const within = (inner: Section, outer: Section) => {
    const from = sections.indexOf(outer);
    const at = sections.indexOf(inner);
    if (at < from) return false;
    for (let i = from + 1; i <= at; i++) if (sections[i].level <= outer.level) return false;
    return true;
  };
  const out: Section[] = [];
  for (const s of [...named.slice(0, 1), ...lately]) {
    if (out.length >= MAX_SECTIONS) break;
    if (out.some((o) => within(s, o) || within(o, s))) continue;
    out.push(s);
  }
  return out.map((s) => ({
    ...s,
    at: editOf(s)?.at,
    ...(s === named[0] ? { named: true } : {}),
  }));
}

// ---------------------------------------------------------------- a section's HTML as lines

const ENTITIES: Record<string, string> = {
  nbsp: ' ',
  ndash: '–',
  mdash: '—',
  amp: '&',
  minus: '−',
  quot: '"',
  lt: '<',
  gt: '>',
  apos: "'",
  times: '×',
};

const decode = (s: string) =>
  s
    .replace(/&#(x[0-9a-f]+|\d+);/gi, (m, n: string) => {
      const code = n[0] === 'x' || n[0] === 'X' ? parseInt(n.slice(1), 16) : Number(n);
      return code > 0 && code < 0x110000 ? String.fromCodePoint(code) : m;
    })
    .replace(/&(\w+);/g, (m, e: string) => ENTITIES[e.toLowerCase()] ?? m)
    // Joiners and marks that only steer line breaks and text direction.
    .replace(/[\u200b-\u200f\u2060\ufeff]/g, '');

/** A piece of HTML with no markup (a heading's line). */
function htmlText(html: string): string {
  return decode(html.replace(/<[^>]*>/g, ''))
    .replace(/\s+/g, ' ')
    .trim();
}

/** What a section is made of, in order: a heading under it, a paragraph or list item, a table. */
export type Block =
  { kind: 'head'; text: string } | { kind: 'text'; text: string } | { kind: 'table'; rows: Row[] };

/** Tags with nothing inside. */
const VOID = new Set(['br', 'img', 'hr', 'link', 'meta', 'input', 'wbr', 'col', 'source', 'area']);
/** Tags whose inside is not the page's text. */
const UNREAD = new Set(['style', 'script', 'figure', 'audio', 'video', 'math', 'svg']);
/**
 * Classes MediaWiki itself gives to what is not the page's text, in every language: footnote
 * lists and marks, edit links, boxes of links and notices, what is hidden on a phone.
 */
const UNREAD_CLASS =
  /(^|[\s"])(reference|references|reflist|mw-references-wrap|mw-editsection|navbox|metadata|noprint|mw-empty-elt|thumb|gallery|hatnote|sortkey|legend)([\s"]|$)/;
/** Tags that end a line of text. */
const BLOCK = new Set([
  'p',
  'div',
  'li',
  'dd',
  'dt',
  'ul',
  'ol',
  'dl',
  'blockquote',
  'section',
  'center',
  'h1',
  'h2',
  'h3',
  'h4',
  'h5',
  'h6',
  'table',
  'tr',
  'caption',
  'tbody',
  'thead',
]);

type OpenTable = {
  rows: { cells: string[]; head: boolean }[];
  row: { cells: string[]; head: boolean } | null;
  /** Text of the cell being read (null between cells). */
  cell: string | null;
};

/**
 * A section's HTML (the parse API's) as blocks: headings, paragraphs and list items, and
 * tables as rows of cells. A table inside a table's cell is a block of its own, after it
 * (layout tables hold the real ones). Footnotes, pictures and boxes of links are left out.
 */
export function htmlBlocks(html: string): Block[] {
  const out: Block[] = [];
  const tables: OpenTable[] = [];
  /** Open tags, each with whether its inside is skipped. */
  const open: { tag: string; skip: boolean }[] = [];
  let skipping = 0;
  let line = '';
  let heading = false;
  const flush = () => {
    const text = decode(line).replace(/\s+/g, ' ').trim();
    line = '';
    if (text) out.push({ kind: heading ? 'head' : 'text', text });
  };
  const endCell = (t: OpenTable) => {
    if (t.cell === null) return;
    t.row?.cells.push(decode(t.cell).replace(/\s+/g, ' ').trim());
    t.cell = null;
  };
  const endRow = (t: OpenTable) => {
    endCell(t);
    if (t.row && t.row.cells.some(Boolean)) t.rows.push(t.row);
    t.row = null;
  };
  const say = (text: string) => {
    const t = tables[tables.length - 1];
    if (t) {
      if (t.cell !== null) t.cell += text;
    } else line += text;
  };
  const token =
    /<!--[\s\S]*?-->|<(\/?)([a-zA-Z][a-zA-Z0-9]*)((?:"[^"]*"|'[^']*'|[^>"'])*)>|([^<]+)|</g;
  for (const m of html.matchAll(token)) {
    if (m[4] !== undefined) {
      if (!skipping) say(m[4]);
      continue;
    }
    if (!m[2]) continue; // a comment, or a stray "<"
    const tag = m[2].toLowerCase();
    const closing = m[1] === '/';
    if (!closing) {
      if (VOID.has(tag) || m[3].endsWith('/')) {
        if (tag === 'br' && !skipping) say(' ');
        continue;
      }
      const skip = UNREAD.has(tag) || UNREAD_CLASS.test(/class="([^"]*)"/.exec(m[3])?.[1] ?? '');
      open.push({ tag, skip });
      if (skip) skipping++;
      if (skipping) continue;
      const t = tables[tables.length - 1];
      if (tag === 'table') {
        if (!t) flush();
        tables.push({ rows: [], row: null, cell: null });
      } else if (t) {
        if (tag === 'tr') {
          endRow(t);
          t.row = { cells: [], head: true };
        } else if (tag === 'td' || tag === 'th') {
          endCell(t);
          t.row ??= { cells: [], head: true };
          t.row.head = t.row.head && tag === 'th';
          t.cell = '';
        } else if (BLOCK.has(tag)) say(' ');
      } else if (BLOCK.has(tag)) {
        flush();
        heading = /^h[1-6]$/.test(tag) || tag === 'dt';
      }
      continue;
    }
    // A closing tag: back to the tag it closes (HTML left open inside it closes with it).
    const at = open.map((o) => o.tag).lastIndexOf(tag);
    if (at < 0) continue;
    for (const o of open.splice(at)) if (o.skip) skipping--;
    if (skipping) continue;
    const t = tables[tables.length - 1];
    if (tag === 'table' && t) {
      endRow(t);
      tables.pop();
      if (t.rows.length) out.push({ kind: 'table', rows: t.rows });
    } else if (t) {
      if (tag === 'tr') endRow(t);
      else if (tag === 'td' || tag === 'th') endCell(t);
      else if (BLOCK.has(tag)) say(' ');
    } else if (BLOCK.has(tag)) {
      flush();
      heading = false;
    }
  }
  flush();
  return out;
}

type Row = { cells: string[]; head: boolean };

/**
 * A table's rows as lines (cells between " · "): its header row, then the first [head] and the
 * last [tail] rows, "…" between when rows are left out. A standings table leads with the
 * leader, a results list ends with the latest; in a long table only the full rows count (most
 * cells filled: a results table's rows yet to be played are not).
 */
export function tableLines(
  rows: Row[],
  head: number,
  tail: number,
): { header?: Row; lines: string[] } {
  const filled = (r: Row) => r.cells.filter(Boolean).length;
  const body = rows.filter((r) => !r.head);
  const most = Math.max(0, ...body.map(filled));
  const header = rows.find((r) => r.head && filled(r) > 1);
  const full =
    body.length > head + tail ? body.filter((r) => filled(r) >= Math.ceil(most * 0.75)) : body;
  const keep =
    full.length > head + tail
      ? [...full.slice(0, head), ...(tail ? [null, ...full.slice(-tail)] : [])]
      : full;
  return { ...(header ? { header } : {}), lines: keep.map((r) => (r ? rowLine(r) : '…')) };
}

const rowLine = (r: Row) => clipText(r.cells.filter(Boolean).join(' · '), LINE_CHARS);

/** Rows kept per table, most first: tried in turn until the section fits its room. */
const TABLE_ROWS: [head: number, tail: number][] = [
  [3, 2],
  [2, 1],
  [1, 0],
];

/**
 * The blocks as lines. [rows]: a table's first and last rows kept, or null to leave the block
 * out (a paragraph too). A header row the same as the table's before it is said once, and one
 * that differs only in its first cell (a league's divisions, each named in its table's corner)
 * gives that cell alone.
 */
function blockLines(
  blocks: Block[],
  rows: (i: number) => [head: number, tail: number] | null,
): string[] {
  const out: string[] = [];
  let last: string[] = [];
  blocks.forEach((b, i) => {
    if (b.kind === 'head') return void out.push(`${b.text}:`);
    const keep = rows(i);
    if (!keep) return;
    if (b.kind === 'text') return void out.push(clipText(b.text, LINE_CHARS));
    const t = tableLines(b.rows, ...keep);
    if (!t.lines.length) return;
    const cells = t.header?.cells ?? [];
    const rest = (c: string[]) => c.slice(1).join('\n');
    if (t.header && cells.join('\n') !== last.join('\n')) {
      if (last.length === cells.length && cells.length > 2 && rest(last) === rest(cells)) {
        if (cells[0]) out.push(`${cells[0]}:`);
      } else out.push(rowLine(t.header));
      last = cells;
    }
    out.push(...t.lines);
  });
  // A heading with nothing under it (its table was empty or left out) says nothing.
  return out.filter(
    (l, i) => !(l.endsWith(':') && (i + 1 >= out.length || out[i + 1].endsWith(':'))),
  );
}

const size = (lines: string[]) => lines.join('\n').length;

/**
 * The part of a section to quote within [room]: all of it when it fits. Otherwise, of a section
 * that is mostly tables: every table's leader (its first row), then more rows of the tables in
 * turn (TABLE_ROWS), then the paragraphs between, as far as each fits (a league's table before
 * the rules under it). Of any other: all of it with tables cut to fewer rows if that fits, else
 * its last lines (new results and events are added at the end of a season's or an election's
 * account) and the line that best matches the question, in the page's order.
 */
export function sectionExcerpt(blocks: Block[], terms: string[], room: number): string {
  if (room < 80) return '';
  const least = TABLE_ROWS.length - 1;
  const tables = blocks.flatMap((b, i) => (b.kind === 'table' ? [i] : []));
  const texts = blocks.flatMap((b, i) => (b.kind === 'text' ? [i] : []));
  const leaders = tables.length >= texts.length;
  for (const level of leaders ? TABLE_ROWS.slice(0, 1) : TABLE_ROWS) {
    const all = blockLines(blocks, () => level);
    if (size(all) <= room) return all.join('\n');
  }
  if (leaders) {
    // Each block's level in TABLE_ROWS; none: left out.
    const level = new Map<number, number>(tables.map((i) => [i, least]));
    const lines = () =>
      blockLines(blocks, (i) => (level.has(i) ? TABLE_ROWS[level.get(i) ?? least] : null));
    const tryWith = (i: number, l: number) => {
      const had = level.get(i);
      level.set(i, l);
      if (size(lines()) <= room) return true;
      if (had === undefined) level.delete(i);
      else level.set(i, had);
      return false;
    };
    // Tables from the end are left out while even their leaders do not fit.
    for (let k = tables.length - 1; k > 0 && size(lines()) > room; k--) level.delete(tables[k]);
    for (const i of tables) if (level.has(i)) for (let l = least - 1; l >= 0 && tryWith(i, l); l--);
    for (const i of texts) tryWith(i, 0);
    const got = lines();
    return size(got) <= room ? got.join('\n') : clipText(got.join('\n'), room);
  }
  const lines = blockLines(blocks, () => TABLE_ROWS[0]);
  const picked = new Set<number>();
  let used = 0;
  const take = (i: number) => {
    if (i < 0 || i >= lines.length || picked.has(i)) return;
    const len = lines[i].length + 1;
    if (used + len > room) return;
    picked.add(i);
    used += len;
  };
  // The newest line first, then the one that best matches the question, then the lines before.
  take(lines.length - 1);
  const best = terms.length
    ? lines
        .map((l, i) => ({ i, s: passageScore(l, terms) }))
        .sort((a, b) => b.s - a.s || b.i - a.i)[0]
    : undefined;
  if (best && best.s > 0.5) take(best.i);
  for (let i = lines.length - 2; i >= 0 && used < room - 80; i--) take(i);
  return [...picked]
    .sort((a, b) => a - b)
    .map((i) => lines[i])
    .join('\n');
}

/**
 * The opening's sentences that fit in [room], in their order: the first (what the page is),
 * the one that best matches the question, then the others from the start. Whole sentences, so
 * no name is cut in two (an answer copied "José…" from a clipped one); only a first sentence
 * longer than the room is clipped. Sentences end at the marks most scripts share.
 */
export function openingExcerpt(lead: string, terms: string[], room: number): string {
  const lines = lead
    .split(/\n+/)
    .flatMap((p) => p.split(/(?<=[.!?])\s+(?=\p{Lu}|\p{N})|(?<=[。！？])/u))
    .map((l) => l.trim())
    .filter(Boolean);
  if (!lines.length || room < 40) return '';
  if (lines[0].length > room) return clipText(lines[0], room);
  const picked = new Set<number>([0]);
  let used = lines[0].length;
  const take = (i: number) => {
    if (picked.has(i) || used + lines[i].length + 1 > room) return;
    picked.add(i);
    used += lines[i].length + 1;
  };
  const best = terms.length
    ? lines
        .map((l, i) => ({ i, s: passageScore(l, terms) }))
        .sort((x, y) => y.s - x.s || x.i - y.i)[0]
    : undefined;
  if (best && best.s > 0.5) take(best.i);
  for (let i = 1; i < lines.length && used < room - 60; i++) take(i);
  return [...picked]
    .sort((x, y) => x - y)
    .map((i) => lines[i])
    .join(' ');
}

/**
 * What the current page says now, within [room]: its opening, then the sections picked (each
 * under its heading; [parts]: a section with its HTML, in pickSections' order); and the time
 * of the newest edit among the sections quoted (the page's last edit when none is dated). Null
 * when nothing readable is left.
 *
 * The opening's share (openingExcerpt): with a section the question names (a league's table),
 * its first sentence or two, to say what the page is about. With sections that were merely
 * edited lately, up to half the room: the opening of an event's or an election's page says how
 * it ended, and the section edited last may be about anything. With no section, all of it.
 */
export function currentExcerpt(
  lead: string,
  parts: { heading: string; html: string; at?: string; named?: boolean }[],
  edits: Edit[],
  question: string,
  room = CURRENT_CHARS,
): { text: string; at?: string } | null {
  const terms = termsOf(question);
  const named = parts.some((p) => p.named);
  const opening = openingExcerpt(
    lead,
    terms,
    named ? Math.min(LEAD_CHARS, Math.floor(room / 4)) : parts.length ? Math.floor(room / 2) : room,
  );
  const quoted: string[] = [];
  let used = opening.length;
  let at: string | undefined;
  for (const p of parts) {
    // The first section takes the room it needs; the next what is left, if that is worth it.
    const left = room - used - p.heading.length - 5;
    if (left < (quoted.length ? SECTION_MIN_CHARS : 80)) break;
    const body = sectionExcerpt(htmlBlocks(p.html), terms, left);
    if (!body) continue;
    quoted.push(`## ${p.heading}\n${body}`);
    used += p.heading.length + 5 + body.length;
    if (p.at && (!at || p.at > at)) at = p.at;
  }
  const text = [opening, ...quoted].filter(Boolean).join('\n');
  if (!text) return null;
  return { text, at: at ?? edits[0]?.at };
}

/** The current page as a source: credited to Wikipedia, dated by its newest part's last edit. */
export function currentSource(hit: CurrentHit, excerpt: { text: string; at?: string }): WebSource {
  const at = excerpt.at ?? hit.edited;
  return {
    name: 'Wikipedia',
    title: hit.title,
    url: hit.url,
    text: excerpt.text,
    licence: 'CC BY-SA 4.0',
    ...(at ? { date: at.slice(0, 10) } : {}),
    // Kept whole and first, beside the news and not in a headline's place: it is already the
    // page's part that matters (lookup.ts readPages, askWithLookup).
    record: true,
    current: true,
  };
}

// ---------------------------------------------------------------- freshness

/** The newest day among the dated sources, and how many days before [now] it is. */
export function newestDay(sources: WebSource[], now: Date): { day: string; age: number } | null {
  let best: { day: string; age: number } | null = null;
  for (const s of sources) {
    if (!s.date) continue;
    const age = ageDays(s.date, now);
    if (age === null) continue;
    if (!best || age < best.age) best = { day: s.date.slice(0, 10), age };
  }
  return best;
}

/**
 * A news answer's sources are not fresh enough: none is dated, or the newest is older than
 * STALE_DAYS. Then the web search opens by itself after the answer.
 */
export function staleNews(sources: WebSource[], now: Date): boolean {
  const n = newestDay(sources, now);
  return !n || n.age > STALE_DAYS;
}

/**
 * The prompt's line on dates: when the answer rests on a current page (what it says changes
 * from day to day), say when the information is from; and whenever the newest dated source is
 * older than STALE_DAYS, say so and that it may be out of date. Fresh headlines alone get no
 * line: their dates are in the source list, and the answer is asked as it was before.
 */
export function freshnessNote(sources: WebSource[], now: Date): string {
  const n = newestDay(sources, now);
  if (!n) return '';
  const old = n.age > STALE_DAYS;
  if (!old && !sources.some((s) => s.current)) return '';
  return (
    "A source's date is when it was published or last updated. Say how recent the " +
    'information is: give the date of the source you answer from. ' +
    (sources.some((x) => x.current)
      ? 'If a source does not mention what is asked, that is not a no: say the sources do not say. '
      : '') +
    (old
      ? `The newest source is from ${n.day}, ${n.age} days ago: say it may be out of date. `
      : '')
  );
}
