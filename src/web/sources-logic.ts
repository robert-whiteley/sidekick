/**
 * More keyless web sources, the pure part: Wikidata's structured figures and Wikipedia in the
 * language of the place a question is about. Each is a public API that needs no account or key;
 * only the search words are sent (lookup.ts, through the one wrapper in net.ts). No search
 * engine's results page is fetched or read, Google's or DuckDuckGo's: a search that finds nothing
 * is offered in the visible in-app browser (browserSearchLink), where the person reads the
 * results. Tested in __tests__/sources-test.ts.
 */
import { detectLanguage } from '../engine/language-logic';
import { writtenIn } from '../engine/written-language';

import { clipText, ddgWords, type WebSource } from './lookup-logic';
import { searchUrl } from './search-engine';

export { ddgWords };

const str = (v: unknown) => (typeof v === 'string' ? v : '');
type Json = Record<string, unknown>;
const obj = (v: unknown): Json => (v && typeof v === 'object' ? (v as Json) : {});

/** Time limit a search can carry (GDELT timespan). */
export type SearchFilters = {
  /** d, w, m or y (past day, week, month, year), or a date range "2024-01-01..2024-12-31". */
  when?: string;
};

const DATE_RANGE = /^\d{4}-\d{2}-\d{2}\.\.\d{4}-\d{2}-\d{2}$/;

/**
 * The plan writes a search as words, with optional filters the model chose for the question:
 * "when:y" (past day d, week w, month m, year y: for time-bound questions such as "latest" or
 * "this year"; also a range "when:2024-01-01..2024-12-31", or a year "when:2024"). Returns the
 * words without the filter.
 */
export function searchFilters(q: string): { words: string; filters: SearchFilters } {
  const filters: SearchFilters = {};
  const words = q
    .replace(
      /(?:^|\s)when:([dwmy]|\d{4}-\d{2}-\d{2}\.\.\d{4}-\d{2}-\d{2}|(?:19|20)\d\d)(?=\s|$)/i,
      (_m, w: string) => {
        filters.when = /^\d{4}$/.test(w) ? `${w}-01-01..${w}-12-31` : w.toLowerCase();
        return ' ';
      },
    )
    .replace(/\s+/g, ' ')
    .trim();
  return { words, filters };
}

/** GDELT's timespan for a filter (its units: d days, w weeks, m months). */
export const gdeltSpan = (when?: string) =>
  when && DATE_RANGE.test(when)
    ? '12m'
    : (({ d: '1d', w: '7d', m: '1m', y: '12m' } as Record<string, string>)[when ?? ''] ?? '7d');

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

/** One request for items by their Wikidata ids (Instant Answers' wikidata_id), same fields. */
export function wikidataIdsUrl(ids: string[]): string {
  const p = new URLSearchParams({
    action: 'wbgetentities',
    ids: ids
      .filter((i) => /^Q\d+$/.test(i))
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

/** Wikipedia's code for a language the script alone settles (written-language.ts names it). */
const SCRIPT_WIKI: Record<string, string> = {
  Japanese: 'ja',
  Korean: 'ko',
  Hebrew: 'he',
  Greek: 'el',
  Thai: 'th',
};

/**
 * The Wikipedia to ask besides English for a question written in another language: the
 * question's own language when the app can tell it surely (the script, or the app's language
 * reader for Latin and Cyrillic script, as for answering in that language) and it has a large
 * Wikipedia (LOCAL_LANGS). Null for English, and whenever the language is not sure: then only the
 * English Wikipedia is asked, as before. Read on the phone; the question is never sent.
 */
export function questionWikiLang(question: string): string | null {
  const q = question.trim();
  if (!q) return null;
  const w = writtenIn(q);
  let code: string | null = null;
  if (w) {
    if (w.script === 'Han') code = 'zh';
    else if (w.language && SCRIPT_WIKI[w.language]) code = SCRIPT_WIKI[w.language];
    else if (w.script === 'Cyrillic') {
      const d = detectLanguage(q);
      code = d.confident ? d.code : null;
    }
  } else {
    const d = detectLanguage(q);
    code = d.confident && d.code !== 'en' ? d.code : null;
  }
  return code && (LOCAL_LANGS as readonly string[]).includes(code) ? code : null;
}

// ---------- nothing found: the browser ----------

/**
 * What to say when no source gave anything usable: a link that opens the search in the user's
 * browser, and the plain fact that the app does not read those results: it reads a page the person
 * opens from them in the app's own search window (which opens by itself, docs/decisions/0018).
 */
export function browserSearchLink(query: string): string {
  return (
    `[Search Google in your browser](${searchUrl(query.replace(/^\s*[a-z]{2}\s*:\s*/, ''))}) ` +
    "(I don't read Google's results page. In Search the web, open a result and I'll read that page for you.)"
  );
}
