/**
 * Research (lite), pure parts: the model plans a few searches, the phone reads the pages they
 * find, keeps only the passages that match, and the model writes a short report with numbered
 * sources. Only search words (names taken out) and the result pages' addresses leave the phone.
 *
 * Built for a CPU-only phone: one short planning pass and one report pass, nothing per page. The
 * page reading (choosing what goes in the prompt) is plain code, so 6 pages cost seconds, not a
 * model pass each. Tested in __tests__/research-test.ts.
 */
import { browserSearchLink } from './sources-logic';
import {
  cleanModelQuery,
  clipText,
  stripNames,
  WIKI_RESULTS,
  type WebSource,
} from './lookup-logic';

/** At most this many searches per research request (each runs every enabled source). */
export const MAX_QUERIES = 4;
/** Pages fetched and read in full (Wikipedia articles through its API, other pages as HTML). */
export const MAX_PAGES = 6;
/** Sources quoted in the report prompt. */
export const MAX_REPORT_SOURCES = 6;
/**
 * Wikimedia requests one research search makes (Wikipedia's top hit and a full-text search; Wikidata's figures are a third, asked only when the minute has room left over the reads). Each
 * phone stays under Wikimedia's 10 a minute (rate-limit.ts), so the plan is trimmed to fit.
 */
export const WIKI_PER_SEARCH = 2;
/** Wikipedia articles left room for when the plan is trimmed to the Wikimedia budget. */
export const MIN_WIKI_READS = 3;

/** How many of [n] planned searches fit with [wikiLeft] Wikimedia requests left (at least 1). */
export function searchesWithin(n: number, wikiLeft: number): number {
  return Math.max(1, Math.min(n, Math.floor((wikiLeft - MIN_WIKI_READS) / WIKI_PER_SEARCH)));
}

/**
 * The pages to read, in [order], at most [max]: Wikipedia pages only while the budget lasts,
 * other sites in their place (they aren't limited).
 */
export function chooseReads<T>(
  order: T[],
  max: number,
  wikiLeft: number,
  isWiki: (x: T) => boolean,
): T[] {
  const out: T[] = [];
  let left = wikiLeft;
  for (const x of order) {
    if (out.length >= max) break;
    if (isWiki(x)) {
      if (left <= 0) continue;
      left--;
    }
    out.push(x);
  }
  return out;
}

/**
 * Pages read from the first search (the request's own words, sent while the model plans) before
 * the plan is in: half of [MAX_PAGES]. The other half is kept for the planned searches (one or
 * more each), so every part of the plan is still read, in one round of reads after it.
 */
export const EARLY_READS = 3;

/**
 * Which result to read next, while searches are still coming in (research.ts reads a search's
 * pages as soon as it answers, instead of after the last one). The order is the one the reads
 * had when they waited for every search: each search's first result, then each one's second,
 * and so on; among the same rank, the earlier search first. Pure; tested in research-test.ts.
 */
/** A wish for the next read, or wishes best first. */
export type Prefer<T> = ((x: T) => boolean) | ((x: T) => boolean)[];

export class ReadPlan<T> {
  private waiting: { item: T; k: number; qi: number; wiki: boolean }[] = [];
  private perSearch = new Map<number, number>();
  private wikiTaken = 0;
  /** Results chosen for reading, in the order they were chosen. */
  readonly chosen: T[] = [];
  constructor(readonly max: number) {}

  /** The results of search number [qi], best first. */
  add(items: T[], qi: number, isWiki: (x: T) => boolean) {
    items.forEach((item, k) => this.waiting.push({ item, k, qi, wiki: isWiki(item) }));
    this.waiting.sort((a, b) => a.k - b.k || a.qi - b.qi);
  }

  /**
   * The next result to read, or null: at most [cap] per search, Wikipedia pages only while
   * [wikiLeft] Wikimedia requests are left, [max] in all.
   */
  next(cap: number, wikiLeft: number, prefer?: Prefer<T>): T | null {
    if (this.chosen.length >= this.max) return null;
    const ok = (w: { qi: number; wiki: boolean }) =>
      (this.perSearch.get(w.qi) ?? 0) < cap && (!w.wiki || wikiLeft > 0);
    // A result the caller prefers (a site not read yet) first; else the best that is allowed.
    // A list of wishes is tried best first: the first one anything meets decides.
    const wishes = prefer ? (Array.isArray(prefer) ? prefer : [prefer]) : [];
    let i = -1;
    for (const wish of wishes) {
      i = this.waiting.findIndex((w) => ok(w) && wish(w.item));
      if (i >= 0) break;
    }
    if (i < 0) i = this.waiting.findIndex(ok);
    if (i < 0) return null;
    const [w] = this.waiting.splice(i, 1);
    this.perSearch.set(w.qi, (this.perSearch.get(w.qi) ?? 0) + 1);
    if (w.wiki) this.wikiTaken++;
    this.chosen.push(w.item);
    return w.item;
  }

  /** Wikipedia pages chosen so far (each one Wikimedia request). */
  get wikiReads(): number {
    return this.wikiTaken;
  }

  /** Results not read, in reading order (their search snippets fill the places left). */
  left(): T[] {
    return this.waiting.map((w) => w.item);
  }
}

/**
 * How many of [n] planned searches fit, with [wikiLeft] Wikimedia requests left and [wikiRead]
 * Wikipedia pages already read: those count towards [MIN_WIKI_READS]'s room (at least 1).
 */
export function plannedWithin(n: number, wikiLeft: number, wikiRead: number): number {
  return searchesWithin(n, wikiLeft + Math.min(wikiRead, MIN_WIKI_READS));
}

/**
 * Characters of source text in the report prompt (~1,100 tokens). On the Pixel 5 every prompt
 * token is read before the first word, and the model's window is 4,096 tokens for prompt + answer.
 */
export const REPORT_SOURCE_CHARS = 4400;
/** Each quoted passage. */
export const PASSAGE_CHARS = 420;
export const PAGE_TIMEOUT_MS = 6000;
export const MAX_PAGE_BYTES = 1_500_000;
export const PLAN_MAX_TOKENS = 90;
export const REPORT_MAX_TOKENS = 420;

export function planPrompt(topic: string, now: Date): string {
  return (
    `Today is ${now.toISOString().slice(0, 10)}. Plan web research on the request below. Write ` +
    `${MAX_QUERIES - 1} or ${MAX_QUERIES} different short web search queries (at most 6 words ` +
    'each) that together cover what is needed: the main topic first, then the parts it asks ' +
    'about. Use plain keywords that an encyclopedia or news search would match. Reply with JSON ' +
    `only: {"queries":["...","..."]}\nRequest: ${topic.trim()}`
  );
}

/**
 * The model's plan → search words: each query cleaned (no quotes or labels, names out, ≤8
 * words), duplicates dropped, at most MAX_QUERIES. Accepts JSON, a JSON list or one per line.
 * Empty when nothing usable is left (the caller then searches the request's own words).
 */
export function parsePlan(reply: string, knownNames: string[]): string[] {
  let raw: unknown[] = [];
  const json = /[[{][\s\S]*[\]}]/.exec(reply.replace(/```(?:json)?/g, ''))?.[0];
  if (json) {
    try {
      const o = JSON.parse(json) as unknown;
      raw = Array.isArray(o)
        ? o
        : o && typeof o === 'object'
          ? (((o as Record<string, unknown>).queries ??
              (o as Record<string, unknown>).searches ??
              []) as unknown[])
          : [];
    } catch {
      raw = [];
    }
  }
  if (!Array.isArray(raw) || !raw.length) {
    // One query per line; a single line of prose ("no idea") is not a plan.
    const lines = reply
      .split('\n')
      .map((l) => l.replace(/^\s*(?:[-*•]|\d+[.)])\s*/, '').trim())
      .filter((l) => l && !/^[{}[\]]/.test(l) && !l.endsWith(':') && l.split(/\s+/).length <= 10);
    raw = lines.length >= 2 ? lines : [];
  }
  const out: string[] = [];
  const seen = new Set<string>();
  for (const r of raw) {
    if (typeof r !== 'string') continue;
    const q = cleanModelQuery(r, knownNames);
    if (!q) continue;
    const key = q.toLowerCase().replace(/[^a-z0-9 ]/g, '');
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(q);
    if (out.length >= MAX_QUERIES) break;
  }
  return out;
}

/** The request itself as search words, when the model gave no usable plan. */
export function fallbackQueries(topic: string, knownNames: string[]): string[] {
  const q = stripNames(topic, knownNames)
    .replace(
      /^(please\s+)?(can you\s+|could you\s+)?(do (some |a bit of )?(deep )?research (on|into|about)|research|look into|find out (about|everything about)?|write (me )?a (short )?report (on|about)|dig into|investigate)\s+/i,
      '',
    )
    .replace(/[?.!]+$/, '')
    .trim();
  const words = q.split(/\s+/).filter(Boolean).slice(0, 10).join(' ');
  if (words.length < 2) return [];
  // Also the bare keywords: a long sentence often matches nothing in an encyclopedia search.
  const keys = termsOf(q)
    .filter((t, i, all) => !all.includes(`${t}s`))
    .slice(0, 6)
    .join(' ');
  return keys && keys !== words.toLowerCase() ? [words, keys] : [words];
}

/** Wikipedia's own search, several articles per query (the quick lookup takes only the top one). */
export function wikipediaSearchUrl(query: string, limit = 3, lang = 'en'): string {
  const p = new URLSearchParams({
    action: 'query',
    format: 'json',
    formatversion: '2',
    list: 'search',
    srsearch: query,
    srlimit: String(limit),
    srprop: 'snippet',
  });
  return `https://${lang}.wikipedia.org/w/api.php?${p.toString()}`;
}

export function parseWikipediaSearch(json: unknown, lang = 'en'): WebSource[] {
  const hits = (json as { query?: { search?: { title?: unknown; snippet?: unknown }[] } } | null)
    ?.query?.search;
  if (!Array.isArray(hits)) return [];
  return hits.flatMap((h) => {
    const title = typeof h.title === 'string' ? h.title : '';
    if (!title) return [];
    const snippet = typeof h.snippet === 'string' ? h.snippet : '';
    return [
      {
        name: 'Wikipedia',
        title,
        url: `https://${lang}.wikipedia.org/wiki/${encodeURIComponent(title.replace(/ /g, '_'))}`,
        text: clipText(
          decodeEntities(
            snippet
              .replace(/<[^>]*>/g, ' ')
              .replace(/\s+/g, ' ')
              .trim(),
          ),
        ),
        licence: 'CC BY-SA 4.0',
      },
    ];
  });
}

/** Wikipedia page title from an article URL, or null for any other address. */
export function wikipediaTitle(url: string): { lang: string; title: string } | null {
  const m = /^https:\/\/([a-z-]{2,12})\.(?:m\.)?wikipedia\.org\/wiki\/([^?#]+)/.exec(url);
  if (!m) return null;
  try {
    return { lang: m[1], title: decodeURIComponent(m[2]).replace(/_/g, ' ') };
  } catch {
    return null;
  }
}

/** The whole article as plain text, through the API (no HTML to clean up). */
export function wikipediaArticleUrl(lang: string, title: string): string {
  const p = new URLSearchParams({
    action: 'query',
    format: 'json',
    formatversion: '2',
    prop: 'extracts',
    explaintext: '1',
    redirects: '1',
    titles: title,
  });
  return `https://${lang}.wikipedia.org/w/api.php?${p.toString()}`;
}

export function parseWikipediaArticle(json: unknown): string {
  const pages = (json as { query?: { pages?: { extract?: unknown }[] } } | null)?.query?.pages;
  const text = Array.isArray(pages) ? pages[0]?.extract : '';
  return typeof text === 'string' ? text : '';
}

/**
 * The article with the source of its opening beside it, in the same one request: the box of facts
 * at its top (articleFacts), which the plain text leaves out.
 */
export function wikipediaArticleFactsUrl(lang: string, title: string): string {
  const p = new URLSearchParams({
    prop: 'extracts|revisions',
    rvprop: 'content',
    rvslots: 'main',
    rvsection: '0',
  });
  return `${wikipediaArticleUrl(lang, title).replace('&prop=extracts', '')}&${p.toString()}`;
}

/** Most of the fact box's value kept: a list of twenty names is not one fact. */
const FACT_CHARS = 110;

/** [text] from its first "{{" to the matching "}}" (inside), or null; [end]: past it. */
function firstTemplate(
  text: string,
  from: number,
): { body: string; start: number; end: number } | null {
  const start = text.indexOf('{{', from);
  if (start < 0) return null;
  let depth = 0;
  for (let i = start; i < text.length - 1; i++) {
    const two = text.slice(i, i + 2);
    if (two === '{{') depth++;
    else if (two === '}}') {
      depth--;
      if (!depth) return { body: text.slice(start + 2, i), start, end: i + 2 };
    } else continue;
    i++;
  }
  return null;
}

/** [body] at its own "|"s, not those of a link or a template inside it. */
function ownParts(body: string): string[] {
  const out: string[] = [''];
  let depth = 0;
  for (let i = 0; i < body.length; i++) {
    const two = body.slice(i, i + 2);
    if (two === '{{' || two === '[[') depth++;
    else if (two === '}}' || two === ']]') depth--;
    else {
      if (body[i] === '|' && !depth) out.push('');
      else out[out.length - 1] += body[i];
      continue;
    }
    out[out.length - 1] += two;
    i++;
  }
  return out;
}

/**
 * A unit template's own figure ("829.8|m|ft|0", "6|ft|2|in"): each number with the unit after it,
 * not the units it is shown in as well, which read as "829.8 m ft 0". Any other values as they are.
 */
function measured(values: string[]): string[] {
  const word = (v: string) => /^\s*\p{L}/u.test(v);
  if (!/^\s*[\d.,]+\s*$/.test(values[0]) || !values.some(word)) return values;
  const out: string[] = [];
  for (let i = 0; i < values.length;) {
    const unit = values.findIndex((v, k) => k >= i && word(v));
    if (unit <= i) break;
    out.push(...values.slice(i, unit + 1));
    i = unit + 1;
  }
  return out;
}

const withoutNotes = (source: string) =>
  source
    .replace(/<!--[\s\S]*?-->/g, ' ')
    .replace(/<ref\b[^>]*\/>/gi, ' ')
    .replace(/<ref\b[\s\S]*?<\/ref>/gi, ' ');

/** Wiki markup as plain words: links by their label, templates by their own values. */
function plainWiki(text: string): string {
  let t = text;
  // Innermost first: a template's values, without its name and its named options.
  // A footnote's text is no part of the value beside it.
  for (let i = 0; i < 6 && t.includes('{{'); i++)
    t = t.replace(/\{\{([^{}]*)\}\}/g, (_, body: string) => {
      const values = body
        .replace(/\[\[[^\]|]*\|([^\]]*)\]\]/g, '$1')
        .split('|')
        .slice(1)
        .filter((a) => !/=|_|:\/\//.test(a) && a.length <= 60);
      return values.length ? ` ${measured(values).join(' ')} ` : ' ';
    });
  return decodeEntities(
    t
      .replace(/\[\[[^\][]*\|([^\][]*)\]\]/g, '$1')
      .replace(/\[\[([^\][]*)\]\]/g, '$1')
      .replace(/<br\b[^>]*>|\n\s*\*/gi, ', ')
      .replace(/<[^>]*>/g, ' ')
      .replace(/\{\{|\}\}|'{2,}/g, ' '),
  )
    .replace(/\s+/g, ' ')
    .replace(/^[\s,*]+|[\s,]+$/g, '')
    .trim();
}

/**
 * The facts in the box at the top of an article ("completed: 1973"), from the opening's source
 * (wikipediaArticleFactsUrl): the template with the most named values, whatever it is called, so
 * it reads every language's articles. Pictures, map points and addresses are no fact. Empty when
 * the article has no such box.
 */
export function articleFacts(json: unknown): string[] {
  const page = (
    json as {
      query?: { pages?: { revisions?: { slots?: { main?: { content?: unknown } } }[] }[] };
    } | null
  )?.query?.pages?.[0];
  const content = page?.revisions?.[0]?.slots?.main?.content;
  if (typeof content !== 'string') return [];
  // A footnote's citation is a template with many named values too.
  const source = withoutNotes(content);
  let best: string[] = [];
  for (let t = firstTemplate(source, 0); t; t = firstTemplate(source, t.end)) {
    const rows = ownParts(t.body)
      .slice(1)
      .flatMap((part) => {
        const eq = part.indexOf('=');
        if (eq < 1) return [];
        const key = part.slice(0, eq).replace(/_/g, ' ').trim();
        const value = plainWiki(part.slice(eq + 1));
        if (!key || !value || /\.\p{L}{3,4}$/u.test(value) || /:\/\/|\d\.\d{4,}/.test(value))
          return [];
        // A flag template's code ("GRE") stands for a name only a reader of the page sees.
        if (/^[A-Z]{2,3}$/.test(value)) return [];
        return [`${key}: ${clipText(value, FACT_CHARS)}`];
      });
    if (rows.length > best.length) best = rows;
  }
  return best.length >= 3 ? best : [];
}

/** Only plain https pages are fetched (no local addresses, no credentials in the URL). */
export function fetchablePage(url: string): boolean {
  let u: URL;
  try {
    u = new URL(url);
  } catch {
    return false;
  }
  if (u.protocol !== 'https:' || u.username || u.password) return false;
  const h = u.hostname.toLowerCase();
  if (h === 'duckduckgo.com' && (u.pathname === '/' || !u.pathname)) return false;
  return !(
    h === 'localhost' ||
    h.endsWith('.local') ||
    h.endsWith('.internal') ||
    /^(\d+\.){3}\d+$/.test(h) ||
    h.includes(':')
  );
}

const ENTITIES: Record<string, string> = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
  nbsp: ' ',
  ndash: '–',
  mdash: '—',
  hellip: '…',
  rsquo: '’',
  lsquo: '‘',
  rdquo: '”',
  ldquo: '“',
};

export function decodeEntities(s: string): string {
  return s.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (all, e: string) => {
    if (e[0] === '#') {
      const n = e[1].toLowerCase() === 'x' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
      return Number.isFinite(n) && n > 0 && n < 0x110000 ? String.fromCodePoint(n) : ' ';
    }
    return ENTITIES[e.toLowerCase()] ?? all;
  });
}

/**
 * A page's readable text: the paragraphs (and list items, headings) of its main part, without
 * scripts, menus, headers, footers, forms or cookie banners. One paragraph per line. A small
 * reader, not a browser: good enough for articles, which is what search results mostly are.
 */
export function htmlToText(html: string): string {
  let h = html
    .slice(0, MAX_PAGE_BYTES)
    .replace(/<!--[\s\S]*?-->/g, ' ')
    .replace(
      /<(script|style|noscript|svg|template|iframe|head|nav|header|footer|aside|form|button|select|figure)\b[\s\S]*?<\/\1\s*>/gi,
      ' ',
    );
  // The article or main element, when there is one, holds the text worth reading.
  const main =
    /<article\b[\s\S]*?<\/article\s*>/i.exec(h)?.[0] ?? /<main\b[\s\S]*?<\/main\s*>/i.exec(h)?.[0];
  if (main && main.length > 500) h = main;
  const blocks: string[] = [];
  const re = /<(p|li|h[1-4]|blockquote|dd|td)\b[^>]*>([\s\S]*?)<\/\1\s*>/gi;
  for (let m = re.exec(h); m; m = re.exec(h)) {
    const text = decodeEntities(m[2].replace(/<[^>]+>/g, ' '))
      .replace(/\s+/g, ' ')
      .trim();
    if (!text) continue;
    const heading = /^h/i.test(m[1]);
    // Menus, bylines, share buttons and cookie lines are short; headings are kept as context.
    if (!heading && text.length < 40) continue;
    if (
      /\b(cookies?|subscribe|sign up|newsletter|javascript|advertisement)\b/i.test(text) &&
      text.length < 200
    )
      continue;
    blocks.push(heading ? `## ${text}` : text);
  }
  return blocks.join('\n');
}

/** Wikipedia's plain text minus the sections that are only lists of links. */
export function cleanArticle(text: string): string {
  const cut =
    /\n={2,}\s*(See also|References|Notes|Further reading|External links|Sources|Bibliography|Citations)\s*={2,}[\s\S]*$/i;
  return (
    text
      .replace(cut, '')
      // Spaces of the line only: an empty section's heading took the next one's line into its own.
      .replace(/^[^\S\n]*={2,}[^\S\n]*(.+?)[^\S\n]*={2,}[^\S\n]*$/gm, '## $1')
      .replace(/\n{2,}/g, '\n')
      .trim()
  );
}

/** Paragraph-sized pieces (~PASSAGE_CHARS), each tagged with the heading it sits under. */
export function passagesOf(text: string, max = PASSAGE_CHARS): string[] {
  const out: string[] = [];
  let heading = '';
  for (const line of text.split('\n')) {
    const l = line.trim();
    if (!l) continue;
    if (l.startsWith('## ')) {
      heading = l.slice(3);
      continue;
    }
    // The full stops of scripts with no space after them end a sentence too ("。").
    const sentences = l.match(
      /[^.!?\u3002\uff01\uff1f\u0964]+[.!?\u3002\uff01\uff1f\u0964]+["')\]\u300d]*\s*|[^.!?\u3002\uff01\uff1f\u0964]+$/g,
    ) ?? [l];
    let cur = '';
    for (const s of sentences) {
      if (cur && cur.length + s.length > max) {
        out.push(tag(heading, cur));
        cur = '';
      }
      cur += s;
    }
    if (cur.trim().length >= 40) out.push(tag(heading, cur));
  }
  return out;
}

const tag = (heading: string, text: string) =>
  `${heading ? `(${heading}) ` : ''}${clipText(text.trim(), PASSAGE_CHARS)}`;

const STOP = new Set(
  'the and are was were what when where which who why how you your for with that this did does have has from about into than then them they their there these those its can could would should will more most much many some any also not but all out over under after before between research report find look tell give write short deep compare comparison versus best good bad pros cons known called named referred'.split(
    ' ',
  ),
);

/** Topic words: lower-case, 3+ letters, common words out; a plural also matches its singular. */
export function termsOf(text: string): string[] {
  const out = new Set<string>();
  for (const w of text.toLowerCase().split(/[^\p{L}\p{N}]+/u)) {
    if (w.length < 3 || STOP.has(w)) continue;
    out.add(w);
    if (w.length > 4 && w.endsWith('s')) out.add(w.slice(0, -1));
  }
  return [...out];
}

/** How well [passage] matches [terms] (research and the quick lookup's reranking). */
export function passageScore(passage: string, terms: string[]): number {
  const p = ` ${passage.toLowerCase()} `;
  let s = 0;
  for (const t of terms) {
    if (p.includes(t)) s += 1 + Math.min(2, (p.split(t).length - 2) * 0.25);
  }
  // Numbers and dates are often the facts a report needs.
  if (/\d/.test(passage)) s += 0.3;
  return s;
}

/** Share of the request's words a page must contain (title + best passages) to be quoted. */
export const MIN_RELEVANCE = 0.5;

/** Share of [terms] (plurals folded into their singular) found in [text]. */
export function relevance(text: string, terms: string[]): number {
  const base = terms.filter((t) => !(t.endsWith('s') && terms.includes(t.slice(0, -1))));
  if (!base.length) return 1;
  const t = text.toLowerCase();
  return base.filter((w) => t.includes(w)).length / base.length;
}

export type ReadPage = {
  source: WebSource;
  /** The search words that found it. */
  query: string;
  /** The page's full readable text ('' when it couldn't be fetched: the snippet is used). */
  text: string;
  /** The rows of an article's fact box (articleFacts), read by a quick lookup. */
  facts?: string[];
};

export type Picked = { source: WebSource; passages: string[] };

/**
 * What goes in the report prompt: from each page, the passages that best match the request and
 * the search that found it, within REPORT_SOURCE_CHARS. Each source gets its best passage first
 * (so every source can be cited), then the rest of the room goes to the best passages overall.
 * A page that couldn't be fetched keeps its search snippet.
 */
export function pickPassages(
  pages: ReadPage[],
  topic: string,
  budget = REPORT_SOURCE_CHARS,
): Picked[] {
  const topicTerms = termsOf(topic);
  const all = pages.map((p, order) => {
    const terms = [...new Set([...topicTerms, ...termsOf(p.query)])];
    const pieces = p.text ? passagesOf(p.text) : [];
    // The opening of an article is its summary: a small head start.
    const scored = pieces
      .map((text, i) => {
        const s = passageScore(text, terms);
        return { text, s: s > 0 ? s + (i === 0 ? 0.8 : i < 3 ? 0.3 : 0) : 0 };
      })
      .filter((x) => x.s > 0.5)
      .sort((a, b) => b.s - a.s);
    if (!scored.length && p.source.text) scored.push({ text: p.source.text, s: 0.1 });
    const head = scored
      .slice(0, 3)
      .map((x) => x.text)
      .join(' ');
    return {
      source: p.source,
      scored,
      rel: relevance(`${p.source.title} ${head}`, topicTerms),
      order,
    };
  });
  // Off-topic pages (a full-text search for "heat pumps in older houses" also finds "Breast
  // pump"): kept only if they cover enough of the request's words, best first; at least two stay.
  const usable = all.filter((r) => r.scored.length);
  const enough = usable.filter((r) => r.rel >= MIN_RELEVANCE);
  const ranked = (
    enough.length >= 2 ? enough : [...usable].sort((a, b) => b.rel - a.rel).slice(0, 2)
  )
    .sort((a, b) => b.rel - a.rel || a.order - b.order)
    .slice(0, MAX_REPORT_SOURCES);
  const picked: Picked[] = ranked.map((r) => ({ source: r.source, passages: [] }));
  let used = 0;
  // Round 1: every source's best passage.
  ranked.forEach((r, i) => {
    const best = r.scored[0];
    if (best && used + best.text.length <= budget) {
      picked[i].passages.push(best.text);
      used += best.text.length;
    }
  });
  // Then the best remaining passages, whichever page they are on (at most 3 per page).
  const rest = ranked
    .flatMap((r, i) => r.scored.slice(1, 3).map((x) => ({ ...x, i })))
    .sort((a, b) => b.s - a.s);
  for (const x of rest) {
    if (used + x.text.length > budget) continue;
    picked[x.i].passages.push(x.text);
    used += x.text.length;
  }
  return picked.filter((p) => p.passages.length);
}

/** The words two texts share, at least this long, count as one word in two forms ("built" is not). */
const STEM_CHARS = 5;
/** [word] holds [term], or is another form of it: a long shared beginning ("constructed"). */
function sameWord(word: string, term: string): boolean {
  if (word === term) return true;
  const n = Math.max(STEM_CHARS, Math.ceil(Math.max(word.length, term.length) * 0.6));
  return word.length >= n && term.length >= n && word.slice(0, n) === term.slice(0, n);
}

/** The words of [text] to match on; a script written without spaces gives its pairs of letters. */
function matchWords(text: string): string[] {
  return termsOf(text).flatMap((w) =>
    /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Thai}]/u.test(w)
      ? Array.from({ length: Math.max(1, w.length - 1) }, (_, i) => w.slice(i, i + 2))
      : [w],
  );
}

/**
 * A quick lookup's share of the room for the page most about the question: more when that page is
 * titled by what the question names, less when it is only the nearest found.
 */
const NAMED_PAGE_SHARE = 0.8;
const MAIN_PAGE_SHARE = 0.55;
/** A word in fewer passages than this weighs no more: one chance mention is not the subject. */
const RARE_IN = 3;
/** The head start of an article's opening over the rest of it. */
const LEAD_BONUS = 2;
/** The opening of each page, whatever it matches: what the page is about. */
const LEAD_CHARS = 300;
/** The named page's fact box: the rows that match the question first. */
const FACTS_CHARS = 500;

/**
 * The rows of a fact box within [room]: those that hold a word asked for, then in order. The
 * thing's own name says nothing here: a row that only repeats it (its name, a picture's caption)
 * is left out unless it holds one.
 */
function factRows(facts: string[], terms: string[], title: string[], room: number): string {
  const inTitle = (w: string) => title.some((t) => sameWord(w, t));
  const wanted = terms.filter((t) => !inTitle(t));
  const kept: number[] = [];
  let used = 0;
  facts
    .map((row, i) => {
      const words = matchWords(row);
      const value = matchWords(row.slice(row.indexOf(': ') + 1));
      const s = wanted.filter((t) => words.some((w) => sameWord(w, t))).length;
      return { row, i, s: !s && value.some(inTitle) ? -1 : s };
    })
    .filter((x) => x.s >= 0)
    .sort((a, b) => b.s - a.s || a.i - b.i)
    .forEach(({ row, i }) => {
      if (used + row.length + 2 > room) return;
      kept.push(i);
      used += row.length + 2;
    });
  return kept
    .sort((a, b) => a - b)
    .map((i) => facts[i])
    .join('; ');
}

/** [text]'s words in small letters, one space around each. */
function plainWords(text: string): string {
  const words = text
    .toLowerCase()
    .split(/[^\p{L}\p{N}]+/u)
    .filter(Boolean);
  return ` ${words.join(' ')} `;
}

/**
 * [title] has the same words as another of [titles], and it is that other one the question or its
 * search writes as it stands: two things' pages ("House of the Bridge", "Bridge House").
 */
function wordsOfAnother(title: string, titles: string[], ...texts: string[]): boolean {
  const written = (t: string) => texts.some((x) => plainWords(x).includes(plainWords(t)));
  const sorted = (t: string) => plainWords(t).trim().split(' ').sort().join(' ');
  if (!sorted(title) || written(title)) return false;
  return titles.some((t) => t !== title && sorted(t) === sorted(title) && written(t));
}

/** [title] names a year or other number, and none of the question's own. */
function otherNumber(title: string[], terms: string[]): boolean {
  const numbers = (ws: string[]) => ws.filter((w) => /^\d+$/.test(w));
  const own = numbers(title);
  return own.length > 0 && numbers(terms).length > 0 && !own.some((n) => terms.includes(n));
}

/**
 * What a quick lookup's answer reads of the pages (lookup.ts readPages). A research report's
 * choice (pickPassages) counts the question's words in each passage; on one article about the
 * very thing asked its name is in every passage, so the ones that repeat the name most won over
 * the one line with the fact (docs/BENCH.md "Wrong facts from the right page"). Here a word weighs
 * by how rare it is on the page, so the name weighs nothing and "winner" or "height" much; any
 * form of a word counts; and an article's opening, its own summary of when, who and how big, is
 * given first and read before the rest where nothing else tells the passages apart.
 */
export function answerPassages(pages: ReadPage[], question: string, budget: number): Picked[] {
  const asked = matchWords(question);
  const titles = pages.map((p) => p.source.title);
  const all = pages
    .map((p, order) => {
      const terms = [...new Set([...asked, ...matchWords(p.query)])];
      const title = matchWords(p.source.title);
      const named = title.length
        ? title.filter((t) => terms.some((a) => sameWord(t, a))).length / title.length
        : 0;
      const covered = terms.length
        ? terms.filter((a) => title.some((t) => sameWord(t, a))).length / terms.length
        : 0;
      // Another year's page of the same contest is not the page asked about.
      const about =
        named +
        covered -
        (wordsOfAnother(p.source.title, titles, question, p.query) ? 1 : 0) -
        (otherNumber(title, terms) ? 1 : 0);
      const main = named === 1;
      if (!p.text)
        return {
          p,
          main,
          order,
          terms,
          title,
          about,
          lead: '',
          scored: [{ text: p.source.text, s: 0 }],
        };
      const leadText = p.text.split('\n## ')[0];
      // An article of one short line has no passage of its own: the whole of it.
      const pieces = passagesOf(p.text);
      if (!pieces.length) pieces.push(clipText(p.text, PASSAGE_CHARS));
      const leads = passagesOf(leadText).length;
      const words = pieces.map(matchWords);
      const weight = new Map(
        terms.map((t) => {
          const n = words.filter((ws) => ws.some((w) => sameWord(w, t))).length;
          return [t, n ? Math.log((pieces.length + 1) / Math.max(n, RARE_IN)) : 0] as const;
        }),
      );
      const scored = pieces
        .map((text, i) => {
          const hit = terms.reduce(
            (sum, t) => sum + (words[i].some((w) => sameWord(w, t)) ? (weight.get(t) ?? 0) : 0),
            0,
          );
          return { text, i, s: hit * (/\d/.test(text) ? 1.1 : 1) + (i < leads ? LEAD_BONUS : 0) };
        })
        .sort((a, b) => b.s - a.s || a.i - b.i);
      return { p, main, order, terms, title, about, lead: pieces[0] ?? '', scored };
    })
    .filter((x) => x.lead || x.scored[0].text)
    .sort((a, b) => b.about - a.about || a.order - b.order);
  let used = 0;
  const picked: Picked[] = [];
  all.forEach((x, k) => {
    const share = x.main ? NAMED_PAGE_SHARE : MAIN_PAGE_SHARE;
    const room = k === 0 && all.length > 1 ? budget * share : budget;
    const passages: string[] = [];
    if (x.lead && used + 120 < budget) {
      const lead = clipText(x.lead, Math.min(LEAD_CHARS, budget - used));
      passages.push(lead);
      used += lead.length;
    }
    if (k === 0 && x.p.facts?.length) {
      const facts = factRows(x.p.facts, x.terms, x.title, Math.min(FACTS_CHARS, room - used));
      if (facts) passages.push(`(${facts})`);
      used += facts.length;
    }
    for (const c of x.scored) {
      if (c.text === x.lead || !c.text) continue;
      // The last one is cut to the room left, at a sentence's end where there is one.
      if (room - used < 120) break;
      const text = clipText(c.text, room - used);
      passages.push(text);
      used += text.length;
    }
    if (passages.length) picked.push({ source: x.p.source, passages });
  });
  return picked;
}

const host = (url: string) => {
  try {
    return new URL(url).hostname.replace(/^www\./, '');
  } catch {
    return '';
  }
};

export function reportPrompt(topic: string, picked: Picked[], now: Date): string {
  const blocks = picked
    .map((p, i) => {
      const where = [p.source.domain || host(p.source.url), p.source.date]
        .filter(Boolean)
        .join(', ');
      return `[${i + 1}] ${p.source.title}${where ? ` (${where})` : ''}\n${p.passages.join('\n')}`;
    })
    .join('\n\n');
  return (
    `Today is ${now.toISOString().slice(0, 10)}. Sources found online (may be incomplete or out ` +
    `of date):\n\n${blocks}\n\nWrite a short research report for this request: ${topic.trim()}\n` +
    'Use only the sources above. Start with one or two sentences that answer the request. Then ' +
    '3 to 5 bullet points starting with "- ", each with the key facts and ending with its ' +
    'source numbers in brackets, like [2]. If the sources disagree or leave something out, ' +
    'say so in one last line. At most 200 words. No title.'
  );
}

/** The picked sources, numbered as in the report (shown as links under it). */
export function reportSources(picked: Picked[]): WebSource[] {
  return picked.map((p, i) => ({ ...p.source, ref: i + 1 }));
}

/**
 * The report as shown: citations that point past the source list are taken out (the small
 * model sometimes invents a [7]); everything else as written.
 */
export function cleanReport(text: string, sourceCount: number): string {
  return text
    .replace(/\[(\d+(?:\s*,\s*\d+)*)\]/g, (all, nums: string) => {
      const ok = nums
        .split(',')
        .map((n) => Number(n.trim()))
        .filter((n) => n >= 1 && n <= sourceCount);
      return ok.length ? `[${ok.join(', ')}]` : '';
    })
    .replace(/[ \t]+\n/g, '\n')
    .trim();
}

/** Progress lines, as each step starts. */
export const progress = {
  planning: 'Planning the research…',
  waiting: (s: number) => `Waiting ${s} s for Wikipedia's per-minute limit…`,
  searching: (i: number, n: number, q: string) => `Searching ${i} of ${n}: ${q}…`,
  reading: (i: number, n: number, site: string) => `Reading ${i} of ${n}: ${site}…`,
  writing: (n: number) => `Writing the report from ${n} ${n === 1 ? 'source' : 'sources'}…`,
};

export const siteName = (s: WebSource) => s.domain || host(s.url) || s.name;

export const RESEARCH_OFF_CARD = 'Researching needs the internet, and Online lookup is off.';
export const RESEARCH_OFFLINE =
  'Research needs Online on (tap Offline above the chat). Only search words and the pages ' +
  'found are fetched; nothing about you is sent.';
export const RESEARCH_NO_INTERNET = "There's no internet right now, so I can't research that.";
export const RESEARCH_NOTHING = "I couldn't find anything online for that. Try other words.";
/**
 * Nothing usable was found: the same, with the search as a link for the browser. Google's results
 * cannot be read by the app (its terms do not allow it), and the line says so.
 */
export const researchNothing = (topic: string, queries: string[] = []) => {
  const tried = [...new Set(queries.map((q) => q.trim()).filter(Boolean))].slice(0, 4);
  const what = tried.length
    ? `I searched Wikipedia, DuckDuckGo and news pages for ${tried.map((q) => `"${q}"`).join(', ')}, and none of it gave me an answer.`
    : 'I searched Wikipedia, DuckDuckGo and news pages, and none of it gave me an answer.';
  return `${what}\n\n${browserSearchLink(topic)}`;
};

/** Small words left out between the words of a phrase ("the jewel in the ring": jewel ring). */
const GLUE = new Set(['in', 'of', 'a', 'an', 'to', 'as', 'at', 'on', 'by', 'is', 'it', 'or']);

/**
 * The words of [text] in order, without common and small joining words. Other short words stay
 * ("Formula 1 World" is not "Formula E World").
 */
function wordsInOrder(text: string): string[] {
  return text
    .toLowerCase()
    .split(/[^\p{L}\p{N}]+/u)
    .filter((w) => w && !STOP.has(w) && !GLUE.has(w));
}

/** How many of the question's word pairs ("jewel ring") stand next to each other in [text]. */
function pairsIn(text: string, pairs: Set<string>): number {
  const w = wordsInOrder(text);
  const seen = new Set<string>();
  for (let i = 1; i < w.length; i++) {
    const p = `${w[i - 1]} ${w[i]}`;
    if (pairs.has(p)) seen.add(p);
  }
  return seen.size;
}

/** One of [hits] is titled by words of the question or its search: the page of a thing named there. */
export function titledIn(hits: WebSource[], question: string, query: string): boolean {
  const terms = [...matchWords(question), ...matchWords(query)];
  return hits.some((h) => {
    const title = matchWords(h.title);
    return title.length > 0 && title.every((t) => terms.some((a) => sameWord(t, a)));
  });
}

/**
 * The search words joined so that a page need hold only some of them; null for a single word.
 * Wikipedia's search wants every word on the page, and an article seldom writes the asking word
 * of a search ("Baujahr", "bouwjaar"): the thing's own page was missed, or nothing found at all.
 */
export function anyWordQuery(query: string): string | null {
  const words = query.split(/[^\p{L}\p{N}]+/u).filter(Boolean);
  return words.length > 1 ? words.join(' OR ') : null;
}

/**
 * [candidates] (Wikipedia's order) reranked by how well each title and matched passage fit the
 * question and the search words: its words, the question's words standing together as in the
 * question ("the jewel in the ring" beats "the jewel in the crown of Kashmir"), and a title whose
 * words all come from the question (usually the page asked about). Wikipedia's own order, which
 * already weighs phrases, keeps a head start. Runs on the phone: the question itself never
 * leaves it.
 */
export function rankCandidates(
  candidates: WebSource[],
  question: string,
  query: string,
  max = WIKI_RESULTS,
): WebSource[] {
  const terms = [...new Set([...termsOf(question), ...termsOf(query)])];
  if (!terms.length) return candidates.slice(0, max);
  const pairs = new Set<string>();
  // From the question only: the search words name things that other pages name too ("Elon
  // Musk" on his wife's page).
  const words = wordsInOrder(question);
  for (let i = 1; i < words.length; i++) pairs.add(`${words[i - 1]} ${words[i]}`);
  const titles = candidates.map((c) => c.title);
  return candidates
    .map((c, i) => {
      const titleTerms = termsOf(c.title);
      const inQuestion = titleTerms.length
        ? titleTerms.filter((t) => terms.includes(t)).length / titleTerms.length
        : 0;
      return {
        c,
        s:
          passageScore(`${c.title} ${c.text}`, terms) +
          1.5 * inQuestion +
          1.5 * pairsIn(`${c.title} ${c.text}`, pairs) -
          (otherNumber(titleTerms, terms) ? 3 : 0) -
          (wordsOfAnother(c.title, titles, question, query) ? 1.5 : 0) +
          Math.max(0, 1 - i * 0.2),
      };
    })
    .sort((a, b) => b.s - a.s)
    .slice(0, max)
    .map((x) => x.c);
}
