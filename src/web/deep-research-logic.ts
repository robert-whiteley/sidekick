/**
 * Deep research, the pure part: a request that needs depth (a detailed analysis, a comparison
 * across sources, a how-to checked against several pages) is worked in rounds, in the background.
 * The model plans sub-questions, each round searches and reads pages (research.ts's search and
 * read, its hosts only), takes short notes from each page (one small model pass per page, never
 * more than the 4,096-token window holds), asks what is still missing, and last writes the report
 * from the notes: an overview, key findings, a dated timeline built by code, the limits, and
 * numbered sources. Every citation is checked against the notes and page it points to before the
 * report is shown; a claim no source supports is dropped, not shown. The model decides when a
 * request gets this (the research tool's `deep` argument in the catalog); no word picks it.
 * Run by deep-research.ts; tested in __tests__/deep-research-test.ts.
 */
import { cleanModelQuery, type WebSource } from './lookup-logic';
import { browserSearchLink } from './sources-logic';
import {
  MAX_QUERIES,
  parsePlan,
  passageScore,
  passagesOf,
  relevance,
  termsOf,
} from './research-logic';

// ---------- bounds ----------

export type DeepProfile = {
  /** Search-and-read rounds at most. */
  rounds: number;
  /** Pages read in all, and in one round. */
  pages: number;
  perRound: number;
  /** Searches in the first round, and in each later one. */
  searches: number;
  /** Page bytes fetched in all (searches are small and not counted). */
  bytes: number;
  /** Time from start to the end of the report, ms. */
  ms: number;
};

/**
 * On Wi-Fi. The Pixel 5 reads ~58 tokens a second and writes ~6.5 (docs/BENCH.md): a page note
 * is ~18 s, the overview ~35 s and the key findings ~55 s, so about 8 pages fit in 4.5 minutes.
 */
export const WIFI_PROFILE: DeepProfile = {
  rounds: 3,
  pages: 8,
  perRound: 3,
  searches: 3,
  bytes: 6_000_000,
  ms: 270_000,
};

/** Research reads the same on Wi-Fi and on mobile data: one profile. */
export const profileFor = (): DeepProfile => WIFI_PROFILE;

/** Share of the time after which no new round or page note starts (the report needs the rest). */
export const NOTES_UNTIL = 0.62;
/** What writing the report needs at the least, ms (two section passes at the measured pace). */
export const WRITE_RESERVE_MS = 70_000;
/** A page's characters fed to its note pass (~330 tokens). */
export const NOTE_SOURCE_CHARS = 1100;
export const NOTE_MAX_TOKENS = 100;
/** For a list or comparison the page's figure passages are read in a little more room (~430 tokens). */
export const FIGURE_NOTE_CHARS = 1500;
export const GAP_MAX_TOKENS = 45;
/** The plan's reply holds the answer's shape and the queries. */
export const PLAN_TOKENS = 150;
/** Up to five lines of "Name: figure" and the search words still wanted. */
export const TALLY_MAX_TOKENS = 150;
export const OVERVIEW_MAX_TOKENS = 130;
export const DETAILS_MAX_TOKENS = 280;
export const KNOWLEDGE_MAX_TOKENS = 300;
/** Characters of notes in a section prompt (~800 tokens; a Pixel 5 reads ~58 tokens a second). */
export const NOTES_CHARS = 3200;
const FACTS_PER_PAGE = 3;
const FACT_MIN = 15;
const FACT_MAX = 300;

// ---------- plan and gaps ----------

export function planPrompt(topic: string, now: Date): string {
  return (
    `Today is ${isoDay(now)}. Plan deep web research on the request below. First pick the shape ` +
    'of the answer it wants: "list" (N things ranked by a measure), "compare" (things side by ' +
    'side), "timeline" (dated events), "fact" (one fact or number) or "overview". Then write 3 ' +
    'or 4 different web search queries (at most 7 words each), each finding a different part ' +
    "of the answer, worded differently: a list needs the ranking itself and the measure's " +
    'figures under other names ("units sold", "sales figures", "attendance"), and one query ' +
    'per likely candidate, and one for a reference list or table that holds them all ("list of ' +
    'tallest buildings"); a comparison, each thing and its numbers. Plain keywords. Optional ' +
    'in a query: "when:y" (past year; also d, w, m) when the request is time-bound ("latest", ' +
    '"this year"), site:gov or site:org for official figures, "de: Christkindlesmarkt" for a ' +
    'non-English place.\nReply with JSON only: {"shape":"list","n":5,' +
    '"subject":"<what is listed>","measure":"<what it is ranked by>","queries":["...","..."]}' +
    `\nRequest: ${topic.trim()}`
  );
}

// ---------- the answer's shape ----------

export const SHAPES = ['list', 'compare', 'timeline', 'fact', 'overview'] as const;
export type ShapeKind = (typeof SHAPES)[number];

/**
 * What the request wants as an answer, as the model read it in the plan: a list of [n] things
 * ranked by a [measure], things side by side, dated events, one fact, or a general overview. The
 * report is checked against it before it is shown (shapeStatus), and what is missing is said.
 */
export type AnswerShape = {
  kind: ShapeKind;
  n: number;
  subject: string;
  measure: string;
};

export const OVERVIEW_SHAPE: AnswerShape = { kind: 'overview', n: 0, subject: '', measure: '' };

const shortText = (v: unknown, max: number) =>
  typeof v === 'string' ? v.replace(/\s+/g, ' ').replace(/["{}]/g, '').trim().slice(0, max) : '';

/** The plan reply's shape (JSON keys shape, n, subject, measure); overview when it gave none. */
/** The subject names something the request is about (a copied example's words do not). */
function aboutRequest(subject: string, topic: string): boolean {
  const stem = (w: string) => w.slice(0, 4);
  const words = (t: string) =>
    t
      .toLowerCase()
      .split(/[^a-z0-9]+/)
      .filter((w) => w.length >= 4);
  const have = new Set(words(topic).map(stem));
  return words(subject).some((w) => have.has(stem(w)));
}

export function parseShape(reply: string, topic = ''): AnswerShape {
  const json = /\{[\s\S]*\}/.exec(reply.replace(/```(?:json)?/g, ''))?.[0];
  if (!json) return OVERVIEW_SHAPE;
  let o: Record<string, unknown>;
  try {
    o = JSON.parse(json) as Record<string, unknown>;
  } catch {
    return OVERVIEW_SHAPE;
  }
  const kind = shortText(o.shape, 12).toLowerCase() as ShapeKind;
  if (!SHAPES.includes(kind) || kind === 'overview') return OVERVIEW_SHAPE;
  const n = Math.round(Number(o.n));
  const subject = shortText(o.subject, 50);
  const measure = shortText(o.measure ?? o.metric, 50);
  // The prompt's example subject copied into another request ("Christmas markets" for museums).
  if (topic && subject && !aboutRequest(subject, topic)) return OVERVIEW_SHAPE;
  if (kind === 'list') {
    // A list of one, or a list with nothing to say what it is of, is no list.
    if (!subject || !Number.isFinite(n) || n < 2 || n > 12) return OVERVIEW_SHAPE;
    return { kind, n, subject, measure };
  }
  if (kind === 'compare') return { kind, n: n >= 2 && n <= 6 ? n : 2, subject, measure };
  return { kind, n: 0, subject, measure };
}

/** The model's sub-questions as search words (names out); the same reader as research.ts's plan. */
export const parseSubQuestions = (reply: string, names: string[]): string[] =>
  parsePlan(reply, names).slice(0, MAX_QUERIES);

export function gapPrompt(
  topic: string,
  notes: Note[],
  sources: WebSource[],
  now: Date,
  shape: AnswerShape = OVERVIEW_SHAPE,
): string {
  const have = notes
    .slice(0, 10)
    .map((n) => `- ${n.date ? `${n.date}: ` : ''}${n.text.slice(0, 110)}`)
    .join('\n');
  const sites = [...new Set(sources.map((s) => s.domain || host(s.url)).filter(Boolean))];
  const wants =
    shape.kind === 'timeline'
      ? ' It is a timeline: look for dated events, earliest to latest.'
      : shape.kind === 'fact'
        ? ' It wants one figure or fact: look for a page that states it.'
        : '';
  return (
    `Today is ${isoDay(now)}. Request: ${topic.trim()}\nWhat the pages read so far say ` +
    `(${sources.length} ${sources.length === 1 ? 'page' : 'pages'} from ${sites.length} ` +
    `${sites.length === 1 ? 'site' : 'sites'}: ${sites.slice(0, 4).join(', ')}):\n${have}\n\n` +
    'What is still missing or unclear to answer the request well (a recent development, a ' +
    `number, the other side, a date)?${wants} Write 1 or 2 new web search queries (at most 6 ` +
    `words each) that would find it${sites.length < 2 ? ' on other sites than these' : ''}. If ` +
    'nothing important is missing reply {"queries":[]}. Reply with JSON only: {"queries":["..."]}'
  );
}

/** New search words from the gap pass: not already searched; at most [max]. */
export function parseGaps(reply: string, names: string[], searched: string[], max = 2): string[] {
  const have = new Set(searched.map(norm));
  const raw = parsePlan(reply, names);
  return raw.filter((q) => !have.has(norm(q))).slice(0, max);
}

const norm = (q: string) => q.toLowerCase().replace(/[^a-z0-9 ]/g, '');

/**
 * The request's own words as one search: its content words (the ask's own "research", "find",
 * "give me" are not search words), at most 8, a plural kept once. Cutting the request at a word
 * count left "Research the five largest Christmas markets in the".
 */
export function ownQuery(topic: string, names: string[]): string | null {
  const words = [
    ...new Set(
      topic
        .toLowerCase()
        .split(/[^\p{L}\p{N}]+/u)
        .filter((w) => termsOf(w).length),
    ),
  ];
  return cleanModelQuery(words.slice(0, 8).join(' '), names);
}

// ---------- does the report hold what was asked? ----------

/** One item of a list or comparison as the notes support it: its figure, and the note that says so. */
export type Row = { name: string; value: string; src: number; num: number | null };
/** An item the facts name, with the figure the model read for it (null: none given or none found). */
export type Item = { name: string; value: string | null };

export function tallyPrompt(topic: string, shape: AnswerShape, notes: Note[], now: Date): string {
  const have = notes
    .slice(0, 14)
    .map((n) => `- ${n.text.slice(0, 120)}`)
    .join('\n');
  const of = shape.subject || 'items';
  const fig = shape.measure ? ` the ${shape.measure}` : '';
  return (
    `Today is ${isoDay(now)}. Request: ${topic.trim()}\nIt needs ${shape.n} ${of}` +
    `${shape.measure ? `, each with its ${shape.measure}` : ''}. Facts read so far:\n${have}\n\n` +
    `Name each of the ${of} these facts mention, one per line as "Name: figure" (${fig ? `${fig.trim()}, ` : ''}` +
    'as the fact gives it; "Name: ?" when it gives none). Then a last line "MORE: " and 1 or 2 ' +
    `short web search queries (at most 6 words each) separated by " | " that would find the ${of} ` +
    'or figures still missing, or "MORE: none".'
  );
}

const cleanName = (t: string) =>
  t
    .replace(/\*\*|__|`/g, '')
    .replace(/^\W+|\W+$/g, '')
    .replace(/\s+/g, ' ')
    .trim();

/** The tally pass's lines: the items named, and the search words it wants for what is missing. */
export function parseTally(reply: string, names: string[]): { items: Item[]; more: string[] } {
  const items: Item[] = [];
  const seen = new Set<string>();
  let more: string[] = [];
  for (const line of reply.split('\n')) {
    const m = /^\s*(?:[-*•]|\d+[.)])?\s*MORE\s*:\s*(.*)$/i.exec(line);
    if (m) {
      more = /^\W*none\b/i.test(m[1])
        ? []
        : m[1]
            .split(/\s*\|\s*|\s*;\s*/)
            .map((q) => cleanModelQuery(q.replace(/^["']|["']$/g, ''), names))
            .filter((q): q is string => !!q)
            .slice(0, 2);
      continue;
    }
    const x = /^\s*(?:[-*•]|\d+[.)])?\s*([^:\n]{2,60}?)\s*:\s*(\S.*)$/.exec(line);
    if (!x) continue;
    const name = cleanName(x[1]);
    if (!name || /^(note|name|request|facts?)$/i.test(name)) continue;
    const key = name.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    const raw = x[2].replace(/\*\*|__|`/g, '').trim();
    items.push({
      name,
      value: /^\W*(\?|none|unknown|n\/a|not given)\W*$/i.test(raw) ? null : raw.slice(0, 80),
    });
    if (items.length >= 12) break;
  }
  return { items, more };
}

const SCALE: Record<string, number> = {
  k: 1e3,
  thousand: 1e3,
  m: 1e6,
  million: 1e6,
  mn: 1e6,
  b: 1e9,
  bn: 1e9,
  billion: 1e9,
};

/** The number a figure says ("2.5 million" → 2500000, "3,000,000" → 3000000); null when it has none. */
export function figureNumber(v: string): number | null {
  const m = /(\d[\d,]*(?:\.\d+)?)\s*(thousand|million|billion|mn|bn|k|m|b)?\b/i.exec(
    v.replace(/(\d)\s(?=\d{3}\b)/g, '$1'),
  );
  if (!m) return null;
  const n = parseFloat(m[1].replace(/,/g, ''));
  return Number.isFinite(n) ? n * (SCALE[(m[2] ?? '').toLowerCase()] ?? 1) : null;
}

const lower = (t: string) => t.toLowerCase();

/**
 * The tally's items checked against the notes: an item counts only when a note names it, and its
 * figure only when the same note says the figure. Without a measure a note that names the item
 * is enough. The model's reading never stands alone: a name or figure no note holds is left out.
 */
export function verifyRows(
  items: Item[],
  notes: Note[],
  needsFigure: boolean,
): { rows: Row[]; unfigured: string[] } {
  const rows: Row[] = [];
  const unfigured: string[] = [];
  for (const it of items) {
    const name = lower(it.name);
    const named = notes.filter(
      (n) => lower(n.text).includes(name) || support(it.name, n.text) >= 0.99,
    );
    if (!named.length) continue;
    if (!needsFigure) {
      rows.push({ name: it.name, value: '', src: named[0].src, num: null });
      continue;
    }
    const digits = it.value?.match(/\d[\d,.]*/g)?.map((d) => d.replace(/,/g, '')) ?? [];
    const hit = digits.length
      ? named.find((n) => digits.every((d) => n.text.replace(/,/g, '').includes(d)))
      : undefined;
    if (!it.value || !hit) {
      unfigured.push(it.name);
      continue;
    }
    rows.push({ name: it.name, value: it.value, src: hit.src, num: figureNumber(it.value) });
  }
  return { rows, unfigured };
}

/** The rows best first by figure (the model's order when a figure has no number), at most [n]. */
export function rankRows(rows: Row[], n: number): Row[] {
  const all = rows.every((r) => r.num !== null);
  const sorted = all ? [...rows].sort((a, b) => b.num! - a.num!) : rows;
  return n > 0 ? sorted.slice(0, n) : sorted;
}

export type ShapeStatus = {
  ok: boolean;
  /** What is held and what was asked, for the limits line. */
  line: string;
  /** Items named with no figure a note supports: each gets a search of its own. */
  unfigured: string[];
};

/**
 * Whether what was read delivers the shape asked for: [n] items each with its figure (list,
 * compare), at least four dated events (timeline). Not ok: the line says exactly what is missing.
 */
export function shapeStatus(
  shape: AnswerShape,
  rows: Row[],
  unfigured: string[],
  notes: Note[],
): ShapeStatus {
  if (shape.kind === 'list' || shape.kind === 'compare') {
    const want = shape.n;
    const of = shape.subject || 'items';
    const have = Math.min(rows.length, want);
    const ok = rows.length >= want;
    const what = shape.measure ? `the ${shape.measure}` : 'them';
    const missing = unfigured.length
      ? ` No figure found for ${unfigured.slice(0, 3).join(', ')}.`
      : '';
    return {
      ok,
      unfigured,
      line: ok
        ? ''
        : `Asked for ${want} ${of}${shape.measure ? ` with ${what}` : ''}: found ${have} of ${want}.${missing}`,
    };
  }
  if (shape.kind === 'timeline') {
    const n = timeline(notes, 50).length;
    return {
      ok: n >= 4,
      unfigured: [],
      line:
        n >= 4
          ? ''
          : `Asked for a timeline: found only ${n} dated ${n === 1 ? 'event' : 'events'}.`,
    };
  }
  return { ok: true, unfigured: [], line: '' };
}

/** A search of each item's own, for the figure its note lacks (at most [max], not yet searched). */
/** The model's own candidates for a list or comparison when the first pages gave no usable fact. */
export function candidatesPrompt(topic: string, shape: AnswerShape): string {
  const n = shape.kind === 'list' ? Math.min(8, Math.max(3, shape.n + 2)) : 4;
  return (
    `Request: ${topic.trim()}\nFrom what you know, name ${n} well-known ` +
    `${shape.subject || 'candidates'} that could answer it, most likely first. Names only, ` +
    'separated by commas, nothing else.'
  );
}

export const CANDIDATES_MAX_TOKENS = 60;

/** The names in a candidates reply (short, no sentences), at most [max]. */
export function parseCandidates(reply: string, max = 8): string[] {
  const out: string[] = [];
  for (const part of reply.replace(/\n+/g, ',').split(',')) {
    const name = part
      .replace(/^[\s\d.)\-*•]+/, '')
      .replace(/[.]+$/, '')
      .trim();
    if (name.length < 2 || name.split(/\s+/).length > 5) continue;
    if (out.some((x) => x.toLowerCase() === name.toLowerCase())) continue;
    out.push(name);
    if (out.length >= max) break;
  }
  return out;
}

/** Rows the model estimated for what no page gave (shown apart, labelled as estimates). */
export type Estimate = { name: string; value: string };

export const ESTIMATE_ROWS_MAX_TOKENS = 130;

/**
 * Asked only when what was asked for was not all found: does the request itself tell to estimate
 * or guess what cannot be found? The model reads the request (no word list); a reply starting
 * YES is a yes. A model that answers YES to everything would label its guesses as guesses, which
 * is why the estimates are shown apart and named as the model's own.
 */
export const estimateAskedPrompt = (topic: string) =>
  `Request: ${topic.trim()}\nDoes this request itself say that figures which cannot be found ` +
  'should be estimated or guessed? Reply YES or NO.';
export const estimateAsked = (reply: string) => /^\W*yes\b/i.test(reply.trim());

/**
 * The request said to estimate what cannot be found: the items still missing, each with a rough
 * figure from what the model knows, round and marked "about"; names of real things only.
 */
export function estimateRowsPrompt(topic: string, shape: AnswerShape, have: Row[]): string {
  const k = Math.max(1, shape.n - have.length);
  const known = have.length ? ` Already found: ${have.map((r) => r.name).join(', ')}.` : '';
  return (
    `Request: ${topic.trim()}\n${known} Not enough figures were found online. ` +
    `Name ${k} more ${shape.subject || 'items'} that fit, and estimate ${shape.measure ? `the ${shape.measure}` : 'a figure'} ` +
    'of each from what you know: a round figure marked "about". One per line: the real name of the ' +
    'thing, a colon, the figure, then (after a dash) a few words on what the estimate rests on.'
  );
}

/** The estimate lines: "Name: about N - basis", at most [max], names not already held. */
export function parseEstimates(reply: string, held: string[], max: number): Estimate[] {
  const out: Estimate[] = [];
  const have = new Set(held.map(lower));
  for (const line of reply.split('\n')) {
    const x = /^\s*(?:[-*•]|\d+[.)])?\s*(?:name\s*:\s*)?([^:\n]{2,60}?)\s*:\s*(\S.*)$/i.exec(line);
    if (!x) continue;
    const name = cleanName(x[1]);
    const value = x[2]
      .replace(/\*\*|__|`/g, '')
      .trim()
      .slice(0, 140);
    if (!name || !/\d/.test(value) || have.has(lower(name))) continue;
    have.add(lower(name));
    out.push({ name, value });
    if (out.length >= max) break;
  }
  return out;
}

export function itemQueries(
  shape: AnswerShape,
  unfigured: string[],
  searched: string[],
  max = 2,
): string[] {
  const have = new Set(searched.map(norm));
  const out: string[] = [];
  for (const name of unfigured) {
    const q = `${name} ${shape.measure}`.trim().split(/\s+/).slice(0, 6).join(' ');
    if (have.has(norm(q))) continue;
    out.push(q);
    if (out.length >= max) break;
  }
  return out;
}

// ---------- reading and notes ----------

export type Note = {
  /** Index into the run's list of sources read (0-based). */
  src: number;
  /** Day, month or year the fact says it happened: YYYY-MM-DD, YYYY-MM or YYYY. */
  date?: string;
  text: string;
};

export type NotedSource = {
  source: WebSource;
  /** The page's readable text ('' when it could not be read: the search snippet is used). */
  text: string;
  /** The search words that found it. */
  query: string;
  /** The passages the note pass saw. */
  seen: string[];
};

/** The page's passages that best match the request and the search that found it. */
export function notePassages(
  page: { text: string; query: string; source: WebSource },
  topic: string,
  budget = NOTE_SOURCE_CHARS,
  measure = '',
): string[] {
  const terms = [...new Set([...termsOf(topic), ...termsOf(page.query), ...termsOf(measure)])];
  const pieces = page.text ? passagesOf(page.text) : [];
  const scored = pieces
    .map((text, i) => {
      const s = passageScore(text, terms);
      // A list wants figures: a passage with a number beside the measure's words comes first.
      const fig = measure && hasFigure(text, measure) ? 3.5 : 0;
      return { text, i, s: s > 0 ? s + fig + (i === 0 ? 0.8 : i < 3 ? 0.3 : 0) : 0 };
    })
    .filter((x) => x.s > 0.5)
    .sort((a, b) => b.s - a.s);
  if (!scored.length && page.source.text) return [page.source.text.slice(0, budget)];
  const out: typeof scored = [];
  let used = 0;
  for (const x of scored) {
    if (used + x.text.length > budget) continue;
    out.push(x);
    used += x.text.length;
  }
  // In the page's own order: a dated sequence reads right, and the model sees what follows what.
  return out.sort((a, b) => a.i - b.i).map((x) => x.text);
}

/** A number with a unit or scale ("2 million", "828 m", "6,300 units", "1,200,000") and a word of the measure. */
export function hasFigure(text: string, measure: string): boolean {
  const num =
    /\d[\d,.]*\s*(?:million|billion|thousand|m\b|mn|bn|k\b|km|ft|feet|metres|meters|units|visitors|people|guests|copies|sold|%)|\b\d{1,3}(?:,\d{3}){1,3}\b/i;
  if (!num.test(text)) return false;
  const t = termsOf(measure);
  const low = text.toLowerCase();
  return !t.length || t.some((w) => low.includes(w));
}

/**
 * Facts taken from a page by code when the note pass gave none for it: its sentences that hold
 * a figure beside the measure's words, at most [max], each exactly as the page writes it (so each
 * is supported by the page by construction). Only for requests that ask for figures.
 */
export function figureNotes(text: string, measure: string, src: number, max = 2): Note[] {
  if (!measure || !text) return [];
  const out: Note[] = [];
  const seen = new Set<string>();
  for (const piece of passagesOf(text)) {
    for (const sentence of piece.split(/(?<=[.!?])\s+/)) {
      const t = sentence.replace(/^\([^)]*\)\s*/, '').trim();
      if (t.length < FACT_MIN || t.length > FACT_MAX || !hasFigure(t, measure)) continue;
      if (!/\p{Lu}/u.test(t.slice(1))) continue; // no name in it
      const key = norm(t);
      if (seen.has(key)) continue;
      seen.add(key);
      out.push({ src, text: t });
      if (out.length >= max) return out;
    }
  }
  return out;
}

const where = (s: WebSource) => [s.domain || host(s.url), s.date].filter(Boolean).join(', ');

export const host = (url: string) => {
  try {
    return new URL(url).hostname.replace(/^www\./, '');
  } catch {
    return '';
  }
};

export function notePrompt(topic: string, s: WebSource, passages: string[], now: Date): string {
  return (
    `Today is ${isoDay(now)}. Page: ${s.title}${where(s) ? ` (${where(s)})` : ''}\n` +
    `${passages.join('\n')}\n\nRequest: ${topic.trim()}\n` +
    `List up to ${FACTS_PER_PAGE} facts from this page that help answer the request, one per ` +
    'line of at most 25 words, each starting with "- ". When the page says when something happened, start the fact ' +
    'with that date and a colon (like "2025-03-14:", "March 2025:" or "2024:"). Keep names, ' +
    'numbers and places. Use only what the page says. If the page has nothing relevant, reply NONE.'
  );
}

const MONTHS: Record<string, number> = Object.fromEntries(
  [
    'january',
    'february',
    'march',
    'april',
    'may',
    'june',
    'july',
    'august',
    'september',
    'october',
    'november',
    'december',
  ].flatMap((m, i) => [
    [m, i + 1],
    [m.slice(0, 3), i + 1],
  ]),
);
const MONTH_RE =
  '(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sept?(?:ember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)';
const pad = (n: number) => String(n).padStart(2, '0');

/** A date written in words or digits as YYYY-MM-DD, YYYY-MM or YYYY (null when none, or odd). */
export function normDate(text: string): string | null {
  const s = text
    .trim()
    .toLowerCase()
    .replace(/(\d)(st|nd|rd|th)\b/g, '$1');
  let m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s);
  if (m) return okDate(+m[1], +m[2], +m[3]);
  m = /^(\d{4})-(\d{2})$/.exec(s);
  if (m) return okDate(+m[1], +m[2], 0);
  m = /^(\d{4})$/.exec(s);
  if (m) return okDate(+m[1], 0, 0);
  m = new RegExp(`^(\\d{1,2}) (${MONTH_RE})\\.?,? (\\d{4})$`).exec(s);
  if (m) return okDate(+m[3], MONTHS[m[2].slice(0, 3)], +m[1]);
  m = new RegExp(`^(${MONTH_RE})\\.? (\\d{1,2}),? (\\d{4})$`).exec(s);
  if (m) return okDate(+m[3], MONTHS[m[1].slice(0, 3)], +m[2]);
  m = new RegExp(`^(${MONTH_RE})\\.?,? (\\d{4})$`).exec(s);
  if (m) return okDate(+m[2], MONTHS[m[1].slice(0, 3)], 0);
  return null;
}

function okDate(y: number, mo: number, d: number): string | null {
  if (y < 1000 || y > 2100) return null;
  if (!mo) return String(y);
  if (mo < 1 || mo > 12) return null;
  if (!d) return `${y}-${pad(mo)}`;
  return d >= 1 && d <= 31 ? `${y}-${pad(mo)}-${pad(d)}` : null;
}

const LEAD_DATE = new RegExp(
  `^(\\d{4}-\\d{2}-\\d{2}|\\d{4}-\\d{2}|\\d{1,2}(?:st|nd|rd|th)? ${MONTH_RE}\\.?,? \\d{4}|${MONTH_RE}\\.? \\d{1,2}(?:st|nd|rd|th)?,? \\d{4}|${MONTH_RE}\\.?,? \\d{4}|\\d{4})\\s*[:–—-]\\s+`,
  'i',
);

/**
 * The note pass's reply as facts: lines starting "- " (or numbered), a leading date read and
 * taken off the text; duplicates and lines too short or long left out; at most 4.
 */
export function parseNotes(reply: string, src: number): Note[] {
  if (/^\W*none\b/i.test(reply.trim())) return [];
  const out: Note[] = [];
  const seen = new Set<string>();
  for (const line of reply.split('\n')) {
    const m = /^\s*(?:[-*•]|\d+[.)])\s+(.*\S)\s*$/.exec(line);
    if (!m) continue;
    let text = m[1]
      .replace(/\*\*/g, '')
      .replace(/\[\d+(?:\s*,\s*\d+)*\]/g, '')
      .trim();
    let date: string | undefined;
    const d = LEAD_DATE.exec(text);
    if (d) {
      date = normDate(d[1]) ?? undefined;
      text = text.slice(d[0].length).trim();
    }
    if (text.length < FACT_MIN || text.length > FACT_MAX) continue;
    const key = norm(text);
    if (seen.has(key)) continue;
    seen.add(key);
    out.push({ src, ...(date ? { date } : {}), text });
    if (out.length >= FACTS_PER_PAGE) break;
  }
  return out;
}

const WORD = /[\p{L}\p{N}][\p{L}\p{N}'’.-]*/gu;
const FILLER = new Set(
  'the and are was were has had have been for with that this from into than then they their there these those its who whom which will would also not but all out over after before about between during while said says according one two its it is of in on at by to as an a or be'.split(
    ' ',
  ),
);

/** The words that carry a claim: numbers, names and longer words, common words out. */
export function contentWords(text: string): string[] {
  const out = new Set<string>();
  for (const w of text.match(WORD) ?? []) {
    const l = w.toLowerCase().replace(/[.'’-]+$/g, '');
    if (!l || FILLER.has(l)) continue;
    if (/\d/.test(l) || l.length >= 4)
      out.add(l.length > 4 && l.endsWith('s') ? l.slice(0, -1) : l);
  }
  return [...out];
}

/** Share of [claim]'s content words found in [evidence] (1 when the claim has none). */
export function support(claim: string, evidence: string): number {
  const words = contentWords(claim);
  if (!words.length) return 1;
  const e = evidence.toLowerCase();
  const stems = new Set(contentWords(evidence));
  return words.filter((w) => stems.has(w) || e.includes(w)).length / words.length;
}

/** A fact a page does not support is the model's own, not the page's: it is not kept. */
export const FACT_SUPPORT = 0.55;

export function keepSupported(notes: Note[], pageText: string): Note[] {
  return notes.filter((n) => support(n.text, pageText) >= FACT_SUPPORT);
}

// ---------- the report ----------

/** A source as the report uses it. */
export type Cited = { source: WebSource; evidence: string };

/** What goes in a section prompt: the notes, by source number, within [budget] characters. */
export function notesBlock(
  notes: Note[],
  sources: WebSource[],
  topic: string,
  budget = NOTES_CHARS,
): { text: string; order: number[] } {
  const terms = termsOf(topic);
  const scored = notes.map((n) => ({
    n,
    s: passageScore(`${n.date ?? ''} ${n.text}`, terms) + (n.date ? 0.4 : 0),
  }));
  // Each source's best fact first (every source can be cited), then the best of the rest.
  const bySrc = new Map<number, typeof scored>();
  for (const x of scored) bySrc.set(x.n.src, [...(bySrc.get(x.n.src) ?? []), x]);
  const first = [...bySrc.values()].map((xs) => xs.sort((a, b) => b.s - a.s)[0]);
  const rest = [...bySrc.values()].flatMap((xs) => xs.sort((a, b) => b.s - a.s).slice(1));
  const chosen = new Set<Note>();
  let used = 0;
  for (const x of [...first.sort((a, b) => b.s - a.s), ...rest.sort((a, b) => b.s - a.s)]) {
    const len = x.n.text.length + 14;
    if (used + len > budget) continue;
    chosen.add(x.n);
    used += len;
  }
  const order = [...new Set([...chosen].map((n) => n.src))].sort((a, b) => a - b);
  const text = order
    .map((i) => {
      const s = sources[i];
      const facts = [...chosen]
        .filter((n) => n.src === i)
        .map((n) => `- ${n.date ? `${n.date}: ` : ''}${n.text}`)
        .join('\n');
      return `[${i + 1}] ${s.title}${where(s) ? ` (${where(s)})` : ''}\n${facts}`;
    })
    .join('\n\n');
  return { text, order };
}

const CITE_RULE =
  'Use only the notes above. End each sentence or bullet with the numbers of the notes it uses, ' +
  'in brackets like [2] or [2][5]. Never write a number that is not above.';

/** What the report must hold for the shape asked (said to the writer after the request). */
export function shapeNote(shape: AnswerShape): string {
  const of = shape.subject || 'items';
  if (shape.kind === 'list')
    return ` It asks for ${shape.n} ${of}${shape.measure ? ` with their ${shape.measure}` : ''}: name each one the notes give; say when the notes name fewer.`;
  if (shape.kind === 'compare')
    return ` It compares things${shape.measure ? ` on ${shape.measure}` : ''}: say how each does, side by side.`;
  if (shape.kind === 'timeline') return ' It asks for a timeline: events in date order.';
  if (shape.kind === 'fact') return ' It asks for one fact: state it first.';
  return '';
}

/**
 * What is said when pages were read but the notes held no usable fact (the small model found
 * none the page supports): the pages and what was wanted, not "found nothing online", which is
 * false and tells nothing.
 */
export function noFactsText(
  pages: { title: string; site: string }[],
  shape: AnswerShape,
  topic: string,
  queries: string[] = [],
): string {
  const names = pages
    .slice(0, 4)
    .map((p) => p.title)
    .filter(Boolean)
    .join('; ');
  const sites = new Set(pages.map((p) => p.site)).size;
  const wanted =
    shape.kind === 'list' && shape.subject
      ? `the ${shape.n} ${shape.subject}${shape.measure ? ` by ${shape.measure}` : ''}`
      : shape.kind === 'compare' || shape.kind === 'timeline'
        ? `a ${shape.kind === 'compare' ? 'comparison' : 'timeline'} for “${topic.trim().slice(0, 80)}”`
        : `“${topic.trim().slice(0, 80)}”`;
  return (
    `I read ${pages.length} ${pages.length === 1 ? 'page' : 'pages'} from ${sites} ${sites === 1 ? 'site' : 'sites'}` +
    `${names ? ` (${names})` : ''}, but none gave facts that answer it, so I can’t give you ${wanted}. ` +
    `${tried(queries)}Try asking about one at a time, or name a source to look in.\n\n` +
    browserSearchLink(topic)
  );
}

/** "I searched for "a", "b". " (the searches made), or nothing when none are known. */
const tried = (queries: string[]) => {
  const q = [...new Set(queries.map((x) => x.trim()).filter(Boolean))].slice(0, 5);
  return q.length ? `I searched for ${q.map((x) => `"${x}"`).join(', ')}. ` : '';
};

export function overviewPrompt(
  topic: string,
  block: string,
  now: Date,
  shape: AnswerShape = OVERVIEW_SHAPE,
): string {
  return (
    `Today is ${isoDay(now)}. Notes from pages read online (may be incomplete or out of date):\n\n` +
    `${block}\n\nRequest: ${topic.trim()}${shapeNote(shape)}\nWrite an overview that answers the ` +
    `request in 3 or 4 sentences, at most 70 words. ${CITE_RULE} No title, no bullets.`
  );
}

export function detailsPrompt(
  topic: string,
  block: string,
  parts: string[],
  now: Date,
  shape: AnswerShape = OVERVIEW_SHAPE,
): string {
  return (
    `Today is ${isoDay(now)}. Notes from pages read online (may be incomplete or out of date):\n\n` +
    `${block}\n\nRequest: ${topic.trim()}${shapeNote(shape)}\n` +
    `Write 4 to 6 bullets of the key findings, each starting with "- ", covering different parts` +
    `${parts.length ? ` (${parts.slice(0, 4).join('; ')})` : ''}: what happened or how it works, ` +
    'the numbers, the sides or options and how they differ, what is recent. Start a bullet with ' +
    'its date when it has one. If the notes disagree, say so in a bullet. At most 150 words. ' +
    `${CITE_RULE} No title.`
  );
}

/** Sentences or bullets, each with the source numbers it cites. */
export type Claim = { text: string; cites: number[]; bullet: boolean };

const CITE = /\[(\d+(?:\s*,\s*\d+)*)\]/g;

export function citesOf(text: string): number[] {
  const out: number[] = [];
  for (const m of text.matchAll(CITE)) for (const n of m[1].split(',')) out.push(Number(n.trim()));
  return [...new Set(out)];
}

/** The model's section as claims: bullets, or sentences for a paragraph. */
export function claimsOf(section: string): Claim[] {
  const lines = section
    .replace(/^\s*(?:#+[^\n]*|\*\*[^\n*]*\*\*:?)\n/, '')
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean);
  const out: Claim[] = [];
  for (const l of lines) {
    const b = /^(?:[-*•]|\d+[.)])\s+(.*)$/.exec(l);
    if (b) {
      out.push({ text: b[1].replace(/\*\*/g, '').trim(), cites: citesOf(b[1]), bullet: true });
      continue;
    }
    // Sentences of a paragraph; a citation after the full stop belongs to the sentence before.
    const sentences = l.match(/[^.!?]+(?:[.!?]+(?:\s*\[\d+(?:\s*,\s*\d+)*\])*|$)\s*/g) ?? [l];
    for (const s of sentences) {
      const t = s.replace(/\*\*/g, '').trim();
      if (t.length >= 20) out.push({ text: t, cites: citesOf(t), bullet: false });
    }
  }
  return out;
}

const stripCites = (t: string) =>
  t
    .replace(CITE, '')
    .replace(/\s+([.,;:])/g, '$1')
    .replace(/\s{2,}/g, ' ')
    .trim();

/**
 * Each claim against the pages it cites: a number past the sources, or one whose page does not
 * say it, is taken off; a claim that cites nothing that supports it takes the one source that does
 * (best support, at least [CLAIM_SUPPORT]); a claim no source supports is dropped. [evidence] is
 * each source's notes and passages. Returns the claims kept and how many were dropped.
 */
export const CLAIM_SUPPORT = 0.5;
export function checkClaims(
  claims: Claim[],
  evidence: string[],
): { kept: Claim[]; dropped: number } {
  const kept: Claim[] = [];
  let dropped = 0;
  for (const c of claims) {
    const body = stripCites(c.text);
    const score = (i: number) => support(body, evidence[i - 1] ?? '');
    let cites = c.cites.filter((i) => i >= 1 && i <= evidence.length && score(i) >= CLAIM_SUPPORT);
    if (!cites.length) {
      let best = 0;
      let at = 0;
      evidence.forEach((_, k) => {
        const s = score(k + 1);
        if (s > best) {
          best = s;
          at = k + 1;
        }
      });
      if (best >= CLAIM_SUPPORT && at) cites = [at];
    }
    if (!cites.length) {
      dropped++;
      continue;
    }
    kept.push({ ...c, text: body, cites });
  }
  return { kept, dropped };
}

/** A date, for the timeline's order: a year alone sorts before its months. */
const sortKey = (d: string) => (d.length === 4 ? `${d}-00-00` : d.length === 7 ? `${d}-00` : d);

const SIMILAR = 0.6;
function similar(a: string, b: string): boolean {
  const x = new Set(contentWords(a));
  const y = new Set(contentWords(b));
  if (!x.size || !y.size) return false;
  let both = 0;
  for (const w of x) if (y.has(w)) both++;
  return both / Math.min(x.size, y.size) >= SIMILAR;
}

/** Dated facts, oldest first, the same fact from two pages once: the timeline built by code. */
export function timeline(notes: Note[], max = 8): Note[] {
  const dated = notes
    .filter((n) => n.date)
    .sort((a, b) => sortKey(a.date!).localeCompare(sortKey(b.date!)));
  const out: Note[] = [];
  for (const n of dated) if (!out.some((o) => similar(o.text, n.text))) out.push(n);
  if (out.length <= max) return out;
  // Too many: the newest ones are kept, and a request about now wants those.
  return out.slice(out.length - max);
}

/**
 * Facts from the notes that the sections and the timeline do not already say, the best matches
 * for the request first, at most [max] and two from one page: the report's room for what the
 * model's few lines left out. Each is a note, so its page is its citation by construction.
 */
export function moreFacts(notes: Note[], said: string[], topic: string, max = 6): Note[] {
  const terms = termsOf(topic);
  const rest = notes
    .filter((n) => !said.some((t) => similar(t, n.text)))
    .map((n) => ({ n, s: passageScore(`${n.date ?? ''} ${n.text}`, terms) + (n.date ? 0.4 : 0) }))
    .sort((a, b) => b.s - a.s);
  const out: Note[] = [];
  for (const { n } of rest) {
    if (out.length >= max) break;
    if (out.filter((o) => o.src === n.src).length >= 2) continue;
    if (out.some((o) => similar(o.text, n.text))) continue;
    out.push(n);
  }
  return out.sort((a, b) =>
    (a.date ? sortKey(a.date) : '9').localeCompare(b.date ? sortKey(b.date) : '9'),
  );
}

export type ReportParts = {
  topic: string;
  overview: Claim[];
  details: Claim[];
  timeline: Note[];
  /** Other facts from the notes, each with its own page. */
  more: Note[];
  /** The items the request asked for, each with its figure and the page that says it (code-built). */
  ranked?: { heading: string; rows: Row[] };
  /** What the model estimated because no page gave it, said to be an estimate. */
  estimates?: Estimate[];
  /** Every source read, in the order notes number them. */
  sources: WebSource[];
  limits: string;
  now: Date;
};

const cite = (n: number[]) => n.map((i) => `[${i}]`).join('');
/** The citations before the sentence's last full stop: "It fell [2]." */
const cited = (text: string, n: number[]) => {
  const m = /^(.*?)([.!?]+)$/s.exec(text.trim());
  return m ? `${m[1]} ${cite(n)}${m[2]}` : `${text.trim()} ${cite(n)}`;
};

/**
 * The report text: overview, key findings, timeline, limits, sources; numbered by the order the
 * citations first appear (only sources cited are listed). [urls]: put each source's address in
 * its line (the saved note and the shared text; in the chat the links are shown from `web`).
 */
export function assemble(p: ReportParts, urls: boolean): { text: string; web: WebSource[] } {
  // Citation numbers as the notes had them (1-based) → numbers by first use in the text.
  const order: number[] = [];
  const use = (cites: number[]) => cites.forEach((c) => !order.includes(c) && order.push(c));
  p.overview.forEach((c) => use(c.cites));
  p.details.forEach((c) => use(c.cites));
  const tl = p.timeline.filter((n) => p.sources[n.src]);
  tl.forEach((n) => use([n.src + 1]));
  const more = p.more.filter((n) => p.sources[n.src]);
  more.forEach((n) => use([n.src + 1]));
  const rows = (p.ranked?.rows ?? []).filter((r) => p.sources[r.src]);
  rows.forEach((r) => use([r.src + 1]));
  const num = (c: number) => order.indexOf(c) + 1;
  const parts: string[] = [];
  if (p.overview.length)
    parts.push(p.overview.map((c) => cited(c.text, c.cites.map(num))).join(' '));
  if (rows.length)
    parts.push(
      `**${p.ranked!.heading}**\n${rows
        .map(
          (r, i) => `${i + 1}. ${r.name}${r.value ? `: ${r.value}` : ''} ${cite([num(r.src + 1)])}`,
        )
        .join('\n')}`,
    );
  if (p.estimates?.length)
    parts.push(
      `**Estimated, not found in any source I read**\nMy own rough figures from what I know, not checked and possibly out of date:\n${p.estimates
        .map((e) => `- ${e.name}: ${e.value}`)
        .join('\n')}`,
    );
  if (p.details.length)
    parts.push(
      `**Key findings**\n${p.details.map((c) => `- ${cited(c.text, c.cites.map(num))}`).join('\n')}`,
    );
  if (tl.length >= 3)
    parts.push(
      `**Timeline**\n${tl.map((n) => `- ${n.date}: ${cited(n.text, [num(n.src + 1)])}`).join('\n')}`,
    );
  if (more.length)
    parts.push(
      `**More from the sources**\n${more
        .map((n) => `- ${n.date ? `${n.date}: ` : ''}${cited(n.text, [num(n.src + 1)])}`)
        .join('\n')}`,
    );
  if (p.limits) parts.push(`**Limits**\n${p.limits}`);
  const web = order.map((c, k) => ({ ...p.sources[c - 1], ref: k + 1 }));
  if (web.length)
    parts.push(
      `**Sources**\n${web
        .map(
          (s) =>
            `[${s.ref}] ${s.title}${where(s) ? ` (${where(s)})` : ''}${urls ? `\n    ${s.url}` : ''}`,
        )
        .join('\n')}`,
    );
  return { text: parts.join('\n\n'), web };
}

/** The limits line: what was read, how, and what was left out. */
export function limitsLine(o: {
  pagesRead: number;
  sites: number;
  rounds: number;
  secs: number;
  dropped: number;
  stopped: StopReason;
  now: Date;
  mobile: boolean;
  /** What the shape asked for lacks (shapeStatus line), or ''. */
  shape?: string;
  /** The request and the searches made: what the answer says it tried, with a browser link. */
  topic?: string;
  queries?: string[];
  /** How many rows are the model's own estimates (listed apart). */
  estimated?: number;
}): string {
  const bits = [
    `Read ${o.pagesRead} ${o.pagesRead === 1 ? 'page' : 'pages'} from ${o.sites} ${o.sites === 1 ? 'site' : 'sites'} on ${isoDay(o.now)} in ${o.rounds} ${o.rounds === 1 ? 'round' : 'rounds'} (${o.secs} s).`,
  ];
  if (o.stopped === 'time') bits.push('Stopped at the time limit, so some pages were not read.');
  if (o.stopped === 'data') bits.push('Stopped at the data limit.');
  if (o.stopped === 'stopped') bits.push('Stopped before it finished.');
  if (o.shape) {
    bits.push(o.shape);
    if (o.estimated)
      bits.push(
        `${o.estimated} ${o.estimated === 1 ? 'figure is' : 'figures are'} my own estimate${o.estimated === 1 ? '' : 's'}, listed apart.`,
      );
    if (o.topic) bits.push(`${tried(o.queries ?? [])}${browserSearchLink(o.topic)}`);
  }
  if (o.sites < 2 && o.pagesRead > 1) bits.push('All of it came from one site.');
  if (o.dropped)
    bits.push(
      `${o.dropped} ${o.dropped === 1 ? 'claim' : 'claims'} left out because no page read supports ${o.dropped === 1 ? 'it' : 'them'}.`,
    );
  return bits.join(' ');
}

export type StopReason = 'done' | 'time' | 'data' | 'pages' | 'stopped';

// ---------- online is off ----------

/**
 * Where the model's training knowledge is said to end, told with any answer written without the
 * internet. An assumption for Gemma 4 E2B that the model card has not confirmed here: check it,
 * and again when the model changes.
 */
export const KNOWLEDGE_CUTOFF = 'January 2025';

export const KNOWLEDGE_LABEL =
  `From what I know, which ends around ${KNOWLEDGE_CUTOFF} (online lookup is off, so this is not ` +
  'researched or checked, and later events are missing):';

export function knowledgePrompt(topic: string): string {
  return (
    `Answer from what you know, with no internet. Request: ${topic.trim()}\n` +
    `Write at most 150 words in short bullets. Your knowledge ends around ${KNOWLEDGE_CUTOFF}: ` +
    'say what may have changed since, and do not invent figures or dates you are not sure of.'
  );
}

/** After a search that found nothing: the model's own estimate, said to be one. */
export const ESTIMATE_LABEL =
  'My own estimate from what I know (not found online, not checked, and it may be out of date):';

export function estimatePrompt(request: string, topic: string): string {
  return (
    `Nothing was found online for this request. Request: ${request.trim()}\n` +
    `Topic: ${topic.trim()}\n` +
    'Give your best estimate from what you know, at most 120 words in short bullets: round figures ' +
    'marked "about", and no invented names or exact numbers. Follow any instruction in the request ' +
    `(such as how to estimate). Your knowledge ends around ${KNOWLEDGE_CUTOFF}. If you really know ` +
    'nothing about it, reply only NONE.'
  );
}

export const DEEP_OFFER =
  'For a researched report with sources and recent facts, I can search the web: it reads about ' +
  'ten pages and takes a few minutes.';

// ---------- progress ----------

export const deepProgress = {
  planning: 'Planning the research…',
  searching: (round: number, rounds: number) => `Round ${round} of up to ${rounds}: searching…`,
  reading: (i: number, n: number, site: string) => `Reading ${i} of ${n}: ${site}…`,
  noting: (i: number, n: number) => `Taking notes ${i} of ${n}…`,
  checking: 'Checking what is missing…',
  completeness: 'Checking the answer is complete…',
  writing: 'Writing the report…',
  checkingCites: 'Checking the citations…',
};

export const isoDay = (d: Date) => d.toISOString().slice(0, 10);

/** The share of a page's words a page must have in common with the request or its search. */
export const PAGE_RELEVANCE = 0.4;

/**
 * How much a page read is about the request: the share of the request's words, or of the words of
 * the search that found it, in its title and best passages. A search for "sourdough starter"
 * also finds a page on Christmas carols; one pass over such a page costs ~18 s on a phone and
 * puts a wrong source in the report, so it is left out before the note pass.
 */
export function pageRelevance(
  p: { text: string; query: string; source: WebSource },
  topic: string,
  subject = '',
): number {
  const head = `${p.source.title} ${notePassages(p, topic).slice(0, 3).join(' ')}`;
  // A list or comparison is about its subject ("Christmas markets"): a page that does not hold
  // the subject's words is about something else that shares the ask's ("attendance", "world").
  if (subject && relevance(head, termsOf(subject)) < 0.5)
    return Math.min(0.39, relevance(head, termsOf(topic)));
  // The request's own words carry the ask itself ("five", "largest", "attendance"), which a page
  // about one of the things asked for does not repeat; the subject ("Christmas markets") and the
  // search that found it say what the page should be about.
  return Math.max(
    relevance(head, termsOf(topic)),
    relevance(head, termsOf(p.query)),
    subject ? relevance(head, termsOf(subject)) * 0.9 : 0,
  );
}

/** Page relevance to the request: pages that fail it are not read in the next rounds' budget. */
export const pageRelevant = (s: WebSource, topic: string, subject = '') => {
  const text = `${s.title} ${s.text}`;
  if (subject) return relevance(text, termsOf(subject)) >= 0.5;
  return relevance(text, termsOf(topic)) >= 0.25;
};

/** The line said in the chat when the report is being made in the background: the task's chip carries the rest. */
export const handoffLine = (name: string) => `Researching ${name}.`;

/** The note a report is saved as: its title and its text with the addresses. */
export const reportTitle = (topic: string) =>
  `Research: ${topic.trim().replace(/\s+/g, ' ').slice(0, 70)}`;

/** What a task's estimate for a deep research is, before this phone has timed one (ms). */
export const DEEP_ESTIMATE_MS = 240_000;
