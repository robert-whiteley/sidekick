/**
 * Latest results and recent events, pure parts: Wikipedia's current page for a news question
 * (the season, election or event article that was edited lately), the part of it edited most
 * lately, and how fresh what was found is.
 *
 * A news question's Wikipedia search hits say when each page was last changed (srprop
 * timestamp, no extra request). The best hit changed within CURRENT_DAYS is the current page:
 * its recent edit history (timestamps and edit summaries) and its wikitext are read, two
 * requests at once. MediaWiki writes the edited section's heading into the summary of every
 * section edit (`/* Heading *\/`, in every language), so the sections edited most lately are
 * known without comparing versions. Their text (tables as rows, so a results table is read) goes
 * into the answer with the day of their last edit, after the article's opening. No question
 * text is sent: only the search words, as before (lookup.ts).
 *
 * Freshness: every dated source (this page, Wikipedia's current events, GDELT, the user's feeds)
 * gives the day of its information; the answer is told to say it, and a news answer whose
 * newest source is older than STALE_DAYS (or has no dated source at all) opens the web search
 * by itself afterwards (assistant.ts, docs/decisions/0018).
 */
import { type WebSource, clipText } from './lookup-logic';
import {
  MIN_RELEVANCE,
  passageScore,
  relevance,
  termsOf,
  wikipediaSearchUrl,
} from './research-logic';

/** A page changed within this many days counts as current. */
export const CURRENT_DAYS = 14;
/** A news answer whose newest source is older than this is not fresh: the web search opens. */
export const STALE_DAYS = 7;
/** Room for the current page's text in the answer prompt (part of ANSWER_SOURCE_CHARS). */
export const CURRENT_CHARS = 1150;
/** The article's opening, before its newest part. */
const LEAD_CHARS = 220;
/** The opening's room when no section was edited lately. */
const LEAD_ONLY_CHARS = 700;
/** Edits read from the page's history. */
export const HISTORY_EDITS = 30;
/** Sections of the newest edits taken. */
const MAX_SECTIONS = 2;
/** A table's first and last rows kept (a standings table leads with the leader, a results list ends with the latest). */
const TABLE_HEAD_ROWS = 2;
const TABLE_TAIL_ROWS = 2;

/** A template's text longer than this is a footnote, not a name or a value. */
const TEMPLATE_CHARS = 80;
/** One line (a paragraph or a table row) quoted at most this long. */
const LINE_CHARS = 1000;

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

/** Hits asked for in the current page's own search. */
export const CURRENT_CANDIDATES = 5;

const YEAR = /\b(19|20)\d\d\b/g;

/**
 * The search for a news question's current page: its words, with the page's title holding the
 * year (CirrusSearch's intitle:), the year the words name or else this year. Season, election
 * and event pages carry their year in the title in every language ("2026–27 NBA season",
 * "Championnat de France de football 2026-2027"). Each hit says when it was last changed.
 * Null with no words left.
 */
export function currentSearchUrl(query: string, lang: string, now: Date): string | null {
  const year = query.match(YEAR)?.[0] ?? String(now.getUTCFullYear());
  const words = query.replace(YEAR, ' ').replace(/\s+/g, ' ').trim();
  if (!words) return null;
  return wikipediaSearchUrl(`${words} intitle:${year}`, CURRENT_CANDIDATES, lang, true);
}

/**
 * The current page's candidates among the hits of its own search, in the search's order: those
 * changed within CURRENT_DAYS that are about the search words (title and matched passage hold at
 * least half of them, research-logic relevance), so a page that merely mentions them is passed
 * over. [lists]: per language, the question's own language first (its Wikipedia, where there is
 * one, is the one asked).
 */
export function currentCandidates(lists: WebSource[][], query: string, now: Date): WebSource[] {
  const terms = termsOf(query);
  return lists.flat().filter((hit) => {
    const age = hit.edited ? ageDays(hit.edited, now) : null;
    return age !== null && age <= CURRENT_DAYS && aboutIt(`${hit.title} ${hit.text}`, terms);
  });
}

/** Whether [text] holds enough of the search words (research's test for an on-topic page). */
export const aboutIt = (text: string, terms: string[]) => relevance(text, terms) >= MIN_RELEVANCE;

const api = (lang: string, params: Record<string, string>) =>
  `https://${lang}.wikipedia.org/w/api.php?${new URLSearchParams({
    action: 'query',
    format: 'json',
    formatversion: '2',
    redirects: '1',
    ...params,
  }).toString()}`;

/** The page's last edits: when, the summary (with the section edited) and whether minor. */
export function historyUrl(lang: string, title: string): string {
  return api(lang, {
    prop: 'revisions',
    titles: title,
    rvprop: 'timestamp|comment|flags',
    rvlimit: String(HISTORY_EDITS),
  });
}

/** The page's wikitext as it is now (tables and all: the plain-text extract leaves them out). */
export function wikitextUrl(lang: string, title: string): string {
  return api(lang, {
    prop: 'revisions',
    titles: title,
    rvprop: 'content|timestamp',
    rvslots: 'main',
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

/** The wikitext of a content reply, and when it was saved. */
export function parseWikitext(json: unknown): { text: string; at?: string } {
  const rev = obj(
    Array.isArray(firstPage(json).revisions) ? (firstPage(json).revisions as unknown[])[0] : null,
  );
  const text = str(obj(obj(rev.slots).main).content) || str(rev.content);
  return { text, at: str(rev.timestamp) || undefined };
}

/** A heading as compared: no markup, one case, single spaces. */
const headingKey = (h: string) =>
  inlinePlain(h)
    .toLowerCase()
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

// ---------------------------------------------------------------- wikitext to plain text

/** Removes each [[…]] (nested ones too) whose inside [drop] says so. */
function dropLinks(s: string, drop: (inner: string) => boolean): string {
  let out = '';
  let i = 0;
  while (i < s.length) {
    const start = s.indexOf('[[', i);
    if (start < 0) break;
    let depth = 0;
    let j = start;
    for (; j < s.length - 1; j++) {
      if (s[j] === '[' && s[j + 1] === '[') {
        depth++;
        j++;
      } else if (s[j] === ']' && s[j + 1] === ']') {
        depth--;
        j++;
        if (!depth) break;
      }
    }
    if (depth) break; // unbalanced: the rest stays as it is
    const inner = s.slice(start + 2, j - 1);
    out += s.slice(i, start) + (drop(inner) ? '' : s.slice(start, j + 1));
    i = j + 1;
  }
  return out + s.slice(i);
}

/** A file shown in the text (a picture or a map), in any wiki's language: its name ends in a file type. */
const isFile = (inner: string) =>
  /^[^|\]]*\.(jpe?g|png|svg|gif|webp|tiff?|ogg|ogv|webm|pdf)\s*(\||$)/i.test(inner);

/**
 * A template as text: its unnamed values (a name, a flag's country). Left out: a citation (many
 * named values), a parser function, a footnote (a long value), and option codes (a short
 * lower-case Latin word, such as a flag's display mode).
 */
function templateText(inner: string): string {
  const [name, ...params] = inner.split('|');
  if (name.trim().startsWith('#') || !params.length) return '';
  const named = params.filter((p) => /^\s*[^=\s][^=]*=/.test(p));
  if (named.length >= 3) return '';
  const text = params
    .filter((p) => !named.includes(p))
    .map((p) => p.trim())
    .filter((p) => p && !/^[a-z]{1,6}$/.test(p))
    .join(' ');
  return text.length > TEMPLATE_CHARS ? '' : text;
}

const ENTITIES: Record<string, string> = {
  nbsp: ' ',
  ndash: '–',
  mdash: '—',
  amp: '&',
  minus: '−',
  quot: '"',
};

/** Markup that sits inside a line: links, templates, formatting, tags. */
function inlinePlain(s: string): string {
  let t = dropLinks(s, isFile)
    .replace(/\[\[([^[\]]*)\]\]/g, (_m, inner: string) => inner.split('|').pop() ?? '')
    .replace(/\[https?:\/\/[^\s\]]+\s*([^\]]*)\]/g, '$1')
    .replace(/https?:\/\/\S+/g, '');
  for (let k = 0; k < 12; k++) {
    const next = t.replace(/\{\{([^{}]*)\}\}/g, (_m, inner: string) => templateText(inner));
    if (next === t) break;
    t = next;
  }
  return t
    .replace(/'{2,}/g, '')
    .replace(/<br\s*\/?>/gi, ' ')
    .replace(/<[^>]+>/g, '')
    .replace(/&(\w+);/g, (m, e: string) => ENTITIES[e.toLowerCase()] ?? m)
    .replace(/[ \t]+/g, ' ')
    .trim();
}

/** A table cell's text: its attributes (style="…" |) left out. */
const cellText = (c: string) => {
  const i = c.lastIndexOf('|');
  return (i >= 0 ? c.slice(i + 1) : c).trim();
};

/** A table's rows: the header row, the first and the last full rows (a row with most cells filled). */
function tableLines(rows: { cells: string[]; head: boolean }[]): string[] {
  const filled = (r: { cells: string[] }) => r.cells.filter(Boolean).length;
  const most = Math.max(0, ...rows.map(filled));
  const header = rows.find((r) => r.head && filled(r) > 1);
  const full = rows.filter((r) => !r.head && most > 0 && filled(r) >= Math.ceil(most * 0.75));
  const keep =
    full.length > TABLE_HEAD_ROWS + TABLE_TAIL_ROWS
      ? [...full.slice(0, TABLE_HEAD_ROWS), null, ...full.slice(-TABLE_TAIL_ROWS)]
      : full;
  const line = (r: { cells: string[] }) => r.cells.filter(Boolean).join(' · ');
  return [...(header ? [line(header)] : []), ...keep.map((r) => (r ? line(r) : '…'))];
}

/**
 * Wikitext as plain lines: paragraphs, list items, and tables as one line per row (cells
 * between " · "). References, comments, pictures and citations are left out.
 */
export function wikitextPlain(wikitext: string): string[] {
  const text = inlinePlain(
    wikitext
      .replace(/<!--[\s\S]*?-->/g, '')
      // A template alone on its line is a notice, a "main article" line or a box, not text.
      .replace(/^[ \t]*\{\{[^{}]*\}\}[ \t]*$/gm, '')
      .replace(/<ref[^>/]*\/>/gi, '')
      .replace(/<ref[^>]*>[\s\S]*?<\/ref>/gi, '')
      .replace(/<(gallery|math|score|timeline|graph|mapframe)[^>]*>[\s\S]*?<\/\1>/gi, ''),
  );
  // inlinePlain joined nothing across lines: tables still have their line structure.
  const out: string[] = [];
  let table: { cells: string[]; head: boolean }[] | null = null;
  let depth = 0;
  let row: { cells: string[]; head: boolean } | null = null;
  const endRow = () => {
    if (row && table && row.cells.some(Boolean)) table.push(row);
    row = null;
  };
  for (const raw of text.split('\n')) {
    const line = raw.trim();
    if (line.startsWith('{|')) {
      depth++;
      if (depth === 1) table = [];
      continue;
    }
    if (depth > 0) {
      if (line.startsWith('|}')) {
        depth--;
        if (!depth) {
          endRow();
          if (table) out.push(...tableLines(table));
          table = null;
        }
        continue;
      }
      if (depth > 1) continue; // a table inside a cell: left out
      if (line.startsWith('|-')) {
        endRow();
        continue;
      }
      if (line.startsWith('|+')) continue;
      const head = line.startsWith('!');
      if (head || line.startsWith('|')) {
        row ??= { cells: [], head };
        row.head = row.head && head;
        const cells = line.slice(1).split(head ? /!!|\|\|/ : /\|\|/);
        row.cells.push(...cells.map(cellText));
      } else if (row && line) {
        row.cells[row.cells.length - 1] = `${row.cells[row.cells.length - 1] ?? ''} ${line}`.trim();
      }
      continue;
    }
    const l = line.replace(/^[*#:;]+\s*/, '').trim();
    if (l && !/^__\w+__$/.test(l)) out.push(l);
  }
  return out;
}

export type Section = { level: number; heading: string; body: string };

/** The article's sections in order; the first (level 0, no heading) is its opening. */
export function wikiSections(wikitext: string): Section[] {
  const out: Section[] = [{ level: 0, heading: '', body: '' }];
  for (const line of wikitext.split('\n')) {
    const h = /^(={2,6})\s*(.+?)\s*\1\s*$/.exec(line.trim());
    if (h) out.push({ level: h[1].length, heading: h[2], body: '' });
    else out[out.length - 1].body += `${line}\n`;
  }
  return out;
}

/** A section with the sections under it. */
function withSubsections(sections: Section[], i: number): string {
  const level = sections[i].level;
  let body = sections[i].body;
  for (let j = i + 1; j < sections.length && sections[j].level > level; j++)
    body += `${sections[j].body}\n`;
  return body;
}

/**
 * The part of a section to quote: its last lines (new results and events are added at the end
 * of a season's or an election's account) and the line that best matches the question, in the
 * page's order, within [room].
 */
function sectionExcerpt(lines: string[], terms: string[], room: number): string {
  if (!lines.length || room < 80) return '';
  const picked = new Set<number>();
  let used = 0;
  const take = (i: number) => {
    if (i < 0 || picked.has(i)) return;
    const len = Math.min(lines[i].length, LINE_CHARS) + 1;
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
    .map((i) => clipText(lines[i], LINE_CHARS))
    .join('\n');
}

/**
 * What the current page says now: its opening, then the sections edited most lately (each
 * under its heading), within CURRENT_CHARS; and the time of the last edit of the section edited
 * most (the page's last edit when no section was named). Null when nothing readable is left.
 */
export function currentExcerpt(
  wikitext: string,
  edits: Edit[],
  question: string,
  now: Date,
  savedAt?: string,
): { text: string; at?: string } | null {
  if (!wikitext.trim()) return null;
  const sections = wikiSections(wikitext);
  const terms = termsOf(question);
  const parts: string[] = [];
  let used = 0;
  let at: string | undefined;
  for (const e of editedSections(edits, now)) {
    if (parts.length >= MAX_SECTIONS) break;
    const i = sections.findIndex(
      (s) => s.level > 0 && headingKey(s.heading) === headingKey(e.heading),
    );
    if (i < 0) continue;
    const heading = inlinePlain(sections[i].heading);
    const body = sectionExcerpt(
      wikitextPlain(withSubsections(sections, i)),
      terms,
      CURRENT_CHARS - used - heading.length - 4,
    );
    if (!body) continue;
    parts.push(`## ${heading}\n${body}`);
    used += heading.length + 4 + body.length;
    at ??= e.at;
  }
  // The article's opening first, in the room left (it says what the page is about); with no
  // section edited lately, the opening is all there is to read, so it gets more room (an
  // election's opening holds its result).
  const leadRoom = parts.length ? Math.min(LEAD_CHARS, CURRENT_CHARS - used - 1) : LEAD_ONLY_CHARS;
  const lead = leadRoom >= 80 ? clipText(wikitextPlain(sections[0].body).join(' '), leadRoom) : '';
  if (lead) parts.unshift(lead);
  if (!parts.length) return null;
  return { text: parts.join('\n'), at: at ?? edits[0]?.at ?? savedAt };
}

/** The current page as a source: credited to Wikipedia, dated by its newest part's last edit. */
export function currentSource(hit: WebSource, excerpt: { text: string; at?: string }): WebSource {
  const at = excerpt.at ?? hit.edited;
  return {
    name: 'Wikipedia',
    title: hit.title,
    url: hit.url,
    text: excerpt.text,
    licence: 'CC BY-SA 4.0',
    ...(at ? { date: at.slice(0, 10) } : {}),
    // Kept whole and first: it is already the page's part that matters (lookup.ts readPages).
    record: true,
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
 * The prompt's line on dates, when some source is dated: say when the information is from,
 * and that it may be out of date when the newest source is older than STALE_DAYS.
 */
export function freshnessNote(sources: WebSource[], now: Date): string {
  const n = newestDay(sources, now);
  if (!n) return '';
  return (
    "A source's date is when it was published or last updated. Say how recent the " +
    'information is: give the date of the source you answer from. ' +
    (n.age > STALE_DAYS
      ? `The newest source is from ${n.day}, ${n.age} days ago: say it may be out of date. `
      : '')
  );
}
