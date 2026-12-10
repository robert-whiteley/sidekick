/**
 * More keyless web sources, the pure part: DuckDuckGo's own results page (the HTML version made
 * for browsers without scripts), Wikidata's structured figures, and Wikipedia in the language of
 * the place a question is about. Each is a public page or API that needs no account or key; only
 * the search words are sent (lookup.ts, through the one wrapper in net.ts). Google's results are
 * never fetched: its terms do not allow it, so a search that finds nothing is offered as a link
 * for the user's browser (browserSearchLink) and the app says it cannot read those results back.
 * Tested in __tests__/sources-test.ts.
 */
import { clipText, type WebSource } from './lookup-logic';
import { searchUrl } from './search-engine';

const str = (v: unknown) => (typeof v === 'string' ? v : '');
type Json = Record<string, unknown>;
const obj = (v: unknown): Json => (v && typeof v === 'object' ? (v as Json) : {});

// ---------- DuckDuckGo results page ----------

/** The results page for the search words (GET, no cookies; the words are the only thing sent). */
export function duckDuckGoHtmlUrl(query: string, f: SearchFilters = {}): string {
  const p: Record<string, string> = { q: query, kp: '1' }; // kp=1: safe search on
  if (f.region) p.kl = f.region; // region, like "de-de" or "uk-en"
  if (f.when) p.df = f.when; // d, w, m or y: past day, week, month, year
  return `https://html.duckduckgo.com/html/?${new URLSearchParams(p)}`;
}

/** Time and region limits a search can carry (DuckDuckGo df and kl, GDELT timespan). */
export type SearchFilters = { when?: 'd' | 'w' | 'm' | 'y'; region?: string };

/**
 * The plan writes a search as words, with optional filters the model chose for the question:
 * "when:y" (past day d, week w, month m, year y: for time-bound questions such as "latest" or
 * "this year") and "region:de-de". Operators (site:, intitle:, filetype:, quotes) stay in the
 * words, as DuckDuckGo reads them. Returns the words without the filters.
 */
export function searchFilters(q: string): { words: string; filters: SearchFilters } {
  const filters: SearchFilters = {};
  const words = q
    .replace(/(?:^|\s)when:([dwmy])\b/i, (_m, w: string) => {
      filters.when = w.toLowerCase() as SearchFilters['when'];
      return ' ';
    })
    .replace(/(?:^|\s)region:([a-z]{2}-[a-z]{2})\b/i, (_m, g: string) => {
      filters.region = g.toLowerCase();
      return ' ';
    })
    .replace(/\s+/g, ' ')
    .trim();
  return { words, filters };
}

/** GDELT's timespan for a filter (its units: d days, w weeks, m months). */
export const gdeltSpan = (when?: SearchFilters['when']) =>
  ({ d: '1d', w: '7d', m: '1m', y: '12m' })[when ?? 'w'];

/**
 * Result pages ranked for authority and variety: official and reference sites (.gov, .edu, .int,
 * Wikipedia, the big encyclopedias) first, then the rest, and no site twice until each has one.
 */
export function rankResults(list: WebSource[]): WebSource[] {
  const host = (s: WebSource) => {
    try {
      return new URL(s.url).hostname.replace(/^www\./, '');
    } catch {
      return s.url;
    }
  };
  const authority = (h: string) =>
    /(\.gov(\.[a-z]{2})?|\.edu|\.ac\.[a-z]{2}|\.int|\.mil)$/.test(h) ||
    /(wikipedia|britannica|statista|who\.int|worldbank|oecd)\./.test(h)
      ? 0
      : 1;
  const sorted = list
    .map((s, i) => ({ s, i, a: authority(host(s)) }))
    .sort((x, y) => x.a - y.a || x.i - y.i);
  const seen = new Set<string>();
  const first: WebSource[] = [];
  const rest: WebSource[] = [];
  for (const { s } of sorted) {
    const h = host(s);
    (seen.has(h) ? rest : first).push(s);
    seen.add(h);
  }
  return [...first, ...rest];
}

const ENT: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' };
const plain = (html: string) =>
  html
    .replace(/<[^>]*>/g, '')
    .replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (all, e: string) => {
      if (e[0] === '#') {
        const n = e[1].toLowerCase() === 'x' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
        return Number.isFinite(n) && n > 0 && n < 0x110000 ? String.fromCodePoint(n) : '';
      }
      return ENT[e.toLowerCase()] ?? all;
    })
    .replace(/\s+/g, ' ')
    .trim();

/** The page a result link leads to: DuckDuckGo wraps it as /l/?uddg=<address>. */
export function resultAddress(href: string): string | null {
  const raw = href.replace(/&amp;/g, '&');
  let url = raw;
  try {
    const u = new URL(raw.startsWith('//') ? `https:${raw}` : raw);
    if (/(^|\.)duckduckgo\.com$/.test(u.hostname)) {
      // An ad has no uddg address (it goes through y.js): left out.
      const to = u.searchParams.get('uddg');
      if (!to) return null;
      url = to;
    }
    const t = new URL(url);
    if (t.protocol !== 'https:' || /(^|\.)duckduckgo\.com$/.test(t.hostname)) return null;
    return t.toString();
  } catch {
    return null;
  }
}

/**
 * The results on DuckDuckGo's page, in its order: the site, the title and the snippet. Empty when
 * the page is a challenge or has changed (the other sources then carry the answer).
 */
export function parseDuckDuckGoHtml(html: string, max = 5): WebSource[] {
  const out: WebSource[] = [];
  const blocks = html.split(/class="result__a"/).slice(1);
  for (const b of blocks) {
    const href = /^[^>]*?href="([^"]+)"/.exec(b)?.[1] ?? /href="([^"]+)"/.exec(b)?.[1] ?? '';
    const title = plain(/>([\s\S]*?)<\/a>/.exec(b)?.[1] ?? '');
    const snippet = plain(/class="result__snippet"[^>]*>([\s\S]*?)<\/a>/.exec(b)?.[1] ?? '');
    const url = resultAddress(href);
    if (!url || !title) continue;
    let domain = '';
    try {
      domain = new URL(url).hostname.replace(/^www\./, '');
    } catch {}
    out.push({ name: 'DuckDuckGo', title, url, text: clipText(snippet || title), domain });
    if (out.length >= max) break;
  }
  return out;
}

// ---------- Wikidata ----------

/** The numbers worth reading out of an item: what it is called, its property and unit. */
const FIGURES: { id: string; label: string }[] = [
  { id: 'P1174', label: 'visitors per year' },
  { id: 'P1110', label: 'attendance' },
  { id: 'P1082', label: 'population' },
  { id: 'P1083', label: 'capacity' },
  { id: 'P3872', label: 'passengers per year' },
  { id: 'P1128', label: 'employees' },
  { id: 'P2124', label: 'members' },
  { id: 'P2139', label: 'revenue' },
  { id: 'P2046', label: 'area' },
  { id: 'P571', label: 'founded' },
];

/**
 * The items of a Wikipedia search's top pages, read in one request by the pages' titles (the
 * search gives titles, Wikidata links them to their items): labels, descriptions and figures.
 */
export function wikidataUrl(titles: string[], lang = 'en'): string {
  const p = new URLSearchParams({
    action: 'wbgetentities',
    sites: `${lang.replace(/[^a-z]/g, '')}wiki`,
    titles: titles
      .map((t) => t.replace(/_/g, ' ').replace(/\|/g, ' '))
      .slice(0, 3)
      .join('|'),
    props: 'labels|descriptions|claims',
    languages: 'en',
    format: 'json',
    origin: '*',
  });
  return `https://www.wikidata.org/w/api.php?${p}`;
}

type Claim = { value: string; year: number | null; rank: number; unit: string };

const grouped = (n: number) =>
  Math.abs(n) >= 1e4 || Number.isInteger(n)
    ? Math.round(n)
        .toString()
        .replace(/\B(?=(\d{3})+(?!\d))/g, ',')
    : String(n);

function claimsOf(entity: Json, prop: string): Claim[] {
  const list = obj(entity.claims)[prop];
  if (!Array.isArray(list)) return [];
  const out: Claim[] = [];
  for (const c of list.map(obj)) {
    const rank = c.rank === 'preferred' ? 2 : c.rank === 'deprecated' ? -1 : 1;
    if (rank < 0) continue;
    const v = obj(obj(obj(c.mainsnak).datavalue).value);
    const time = str(v.time);
    const amount = str(v.amount);
    let value = '';
    if (time) value = String(parseInt(time.replace(/^\+/, ''), 10) || '');
    else if (amount) value = grouped(Number(amount));
    if (!value || value === 'NaN') continue;
    // When the figure holds: the point in time or the year it ends, from the qualifiers.
    const q = obj(c.qualifiers);
    const when = (list2: unknown) => {
      const t = Array.isArray(list2) ? str(obj(obj(obj(list2[0]).datavalue).value).time) : '';
      return t ? parseInt(t.replace(/^\+/, ''), 10) : null;
    };
    out.push({ value, year: when(q.P585) ?? when(q.P580), rank, unit: '' });
  }
  return out;
}

/**
 * Wikidata's figures for each item as one source of short lines ("Nuremberg Christmas Market,
 * annual market in Germany: visitors per year 2,000,000 (2019)"); the latest figure of each kind.
 * Items with no such figure give nothing.
 */
export function parseWikidata(json: unknown, max = 2): WebSource[] {
  const entities = obj(obj(json).entities);
  const out: WebSource[] = [];
  for (const [id, raw] of Object.entries(entities)) {
    const e = obj(raw);
    const label = str(obj(obj(e.labels).en).value);
    if (!label) continue;
    const about = str(obj(obj(e.descriptions).en).value);
    const facts: string[] = [];
    for (const f of FIGURES) {
      const best = claimsOf(e, f.id).sort(
        (a, b) => b.rank - a.rank || (b.year ?? 0) - (a.year ?? 0),
      )[0];
      if (best)
        facts.push(
          `${f.label} ${best.value}${best.year && f.id !== 'P571' ? ` (${best.year})` : ''}`,
        );
    }
    if (!facts.length) continue;
    out.push({
      name: 'Wikidata',
      title: label,
      url: `https://www.wikidata.org/wiki/${id}`,
      text: clipText(`${label}${about ? `, ${about}` : ''}: ${facts.join('; ')}.`),
      licence: 'CC0',
    });
    if (out.length >= max) break;
  }
  return out;
}

// ---------- a place's own language ----------

/** Wikipedias worth asking for a place's own language (two letters; the list keeps a typo out). */
export const LOCAL_LANGS = [
  'de',
  'fr',
  'es',
  'it',
  'pt',
  'nl',
  'pl',
  'cs',
  'sv',
  'da',
  'no',
  'fi',
  'hu',
  'ro',
  'el',
  'tr',
  'ru',
  'uk',
  'ja',
  'zh',
  'ko',
  'ar',
  'he',
  'hi',
  'id',
  'th',
  'vi',
  'ca',
  'hr',
  'sk',
  'sl',
  'bg',
  'sr',
  'lt',
  'lv',
  'et',
] as const;

/**
 * A search the plan wrote for a place's own Wikipedia ("de: Christkindlesmarkt Besucher"): the
 * language and the words. No prefix, or a language not on the list, is the words as they are.
 */
export function langOfQuery(q: string): { lang: string; words: string } {
  q = searchFilters(q).words;
  const m = /^\s*([a-z]{2})\s*:\s*(\S.*)$/.exec(q);
  if (m && (LOCAL_LANGS as readonly string[]).includes(m[1]))
    return { lang: m[1], words: m[2].trim() };
  return { lang: 'en', words: q };
}

// ---------- nothing found: the browser ----------

/**
 * What to say when no source gave anything usable: a link that opens the search in the user's
 * browser, and the plain fact that the app cannot read those results back.
 */
export function browserSearchLink(query: string): string {
  return (
    `[Search Google in your browser](${searchUrl(query.replace(/^\s*[a-z]{2}\s*:\s*/, ''))}) ` +
    "(I can't read those results back, so you would read them yourself.)"
  );
}
