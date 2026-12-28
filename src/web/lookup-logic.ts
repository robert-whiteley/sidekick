/**
 * Online lookup, pure parts: when to look something up, what to send, and how to read the replies.
 * Only the user's question text is ever sent (with known people's names taken out); never memory,
 * photos, location or anything else. See PRIVACY.md and docs/decisions/0005-mvp-choices.md.
 */

/** A short piece of outside text put in the prompt, and shown as a link under the answer. */
export type WebSource = {
  /** "Wikipedia", "DuckDuckGo", or the SearXNG result's site. */
  name: string;
  title: string;
  url: string;
  text: string;
  /** Licence note shown with the link (Wikipedia text is CC BY-SA 4.0). */
  licence?: string;
  /**
   * News items: the publisher's site and the day (YYYY-MM-DD). A current Wikipedia page
   * (current-logic.ts): the day its newest part was last edited.
   */
  domain?: string;
  date?: string;
  /**
   * A news question's current Wikipedia page (current-logic.ts): shown beside the other sources,
   * not in the place of one.
   */
  current?: boolean;
  /** A research report's source number ("[2]" in the text). */
  ref?: number;
  /**
   * An open-data record (Open Food Facts, openFDA: reference-logic.ts): kept whole and first in
   * the answer's sources, never cut into passages with the pages read (lookup.ts readPages).
   */
  record?: boolean;
};

/** The sources as kept with a saved answer: what the list under it draws, without the pages' text. */
export const savedWeb = (web: readonly WebSource[]): WebSource[] =>
  web.map((s) => ({ ...s, text: '' }));

export const LOOKUP_TIMEOUT_MS = 4000;
/**
 * GDELT gets the normal limit: in Nov 2026 tests (UK) it took 9–11 s and then only replied 429
 * "busy" on every try, so waiting longer added ~5 s to each news question for nothing.
 */
export const NEWS_TIMEOUT_MS = LOOKUP_TIMEOUT_MS;
/**
 * Names the app only: no URL, email or username, so nothing points at a person. Wikimedia counts
 * such a client as unidentified (10 requests a minute per IP, 2026 limits); every Wikimedia
 * request goes through one per-minute window that keeps under that (rate-limit.ts).
 */
export const USER_AGENT = 'SidekickApp/1.0 (on-device assistant app)';
/** Each source's text in the prompt; every prompt token delays the first word on a phone. */
export const SOURCE_CHARS = 360;
export const MAX_SOURCES = 3;
/**
 * Wikipedia pages read per lookup. With one, a search that ranked a list page first gave the
 * answer nothing else to go on (phone check, 29 Nov: "most recent Formula 1 race" read only
 * "List of Formula One drivers").
 */
export const WIKI_RESULTS = 2;
/**
 * Wikipedia full-text hits looked at for a quick lookup: each comes with the passage that matched
 * (list=search snippets), and they are reranked on the phone by how well that passage and the
 * title match the question (rankCandidates), so a niche fact's page wins over the topic's
 * best-known page ("Belmira" over "Antioquia Department").
 */
export const WIKI_CANDIDATES = 8;
const QUERY_CHARS = 120;

const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** Takes known people's names (and their possessive) out of the text sent online. */
export function stripNames(text: string, names: string[]): string {
  let out = text;
  for (const n of names.map((x) => x.trim()).filter((x) => x.length > 1)) {
    out = out.replace(new RegExp(`\\b${escapeRe(n)}('s|s')?(?!\\w)`, 'gi'), ' ');
  }
  return out.replace(/\s+/g, ' ').trim();
}

const LEAD =
  /^(hey sidekick,?\s*|please\s+|can you\s+|could you\s+|would you\s+|quickly\s+|(look up|search (the )?(web|internet|online) for|search for|google|find out|tell me about|tell me|define)\s+)+/i;
const QUESTION_WORDS =
  /^(who|what|when|where|which|why|how)('s| (is|are|was|were|did|does|do|has|have|many|much|old|tall|big|far|long|deep|high|large))*\s+/i;
const TRAIL =
  /\s*(\bon (wikipedia|the (web|internet))|\bonline|\bplease|\bfor me|\bnow)?\s*[?.!]*\s*$/i;

/**
 * The search words: the question with names stripped, polite/question lead-ins and the trailing
 * "online?" removed. Falls back to the stripped question when nothing would be left.
 */
export function buildQuery(question: string, knownNames: string[]): string {
  const stripped = stripNames(question, knownNames);
  let q = stripped;
  for (let i = 0; i < 3; i++) q = q.replace(LEAD, '').replace(TRAIL, '').trim();
  q = q.replace(QUESTION_WORDS, '').replace(/^(the|a|an)\s+/i, '');
  q = q.replace(TRAIL, '').trim();
  if (q.length < 2) q = stripped.replace(/[?.!]+$/, '').trim();
  return q.slice(0, QUERY_CHARS);
}

export function wikipediaUrl(query: string, lang = 'en'): string {
  const p = new URLSearchParams({
    action: 'query',
    format: 'json',
    formatversion: '2',
    generator: 'search',
    gsrsearch: query,
    gsrlimit: String(WIKI_RESULTS),
    prop: 'extracts|info',
    exintro: '1',
    exlimit: String(WIKI_RESULTS),
    explaintext: '1',
    exsentences: '3',
    inprop: 'url',
    redirects: '1',
  });
  return `https://${lang}.wikipedia.org/w/api.php?${p.toString()}`;
}

/**
 * The words as DuckDuckGo should read them. Its operators stay (quotes, -word, +word, site:,
 * -site:, filetype: of the types it supports, intitle:, inurl:); what would leave the search is
 * dropped: !bang shortcuts and the backslash "first result" jump (both send the user's search to
 * another site or straight to a page), and a filetype it does not support.
 */
export function ddgWords(q: string): string {
  return q
    .replace(/(^|\s)!\S+/g, ' ')
    .replace(/(^|\s)\\/g, '$1')
    .replace(/(^|\s)filetype:(\S*)/gi, (m, sp: string, t: string) =>
      /^(pdf|docx?|xlsx?|pptx?|html)$/i.test(t) ? m : sp,
    )
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * The Instant Answer API address. Parameters (duckduckgo.com/api): q the words (bangs and the
 * backslash jump taken out, so nothing redirects); format json; no_html 1 (plain text); no_redirect
 * 1 (a !bang gives its Redirect field instead of leaving, and the field is never followed);
 * skip_disambig 0 (ambiguous words give their meanings, read as a "may mean" line); t names the
 * app for DuckDuckGo's own counts (its help page asks apps to send one). Not used: callback and
 * pretty (for web pages and people), xml (json is lighter).
 */
export function duckDuckGoUrl(query: string): string {
  const p = new URLSearchParams({
    q: ddgWords(query),
    format: 'json',
    no_html: '1',
    no_redirect: '1',
    skip_disambig: '0',
    t: 'sidekickapp',
  });
  return `https://api.duckduckgo.com/?${p.toString()}`;
}

/** A user-given SearXNG base URL, normalised; null when it isn't a plain https URL. */
export function normaliseSearxUrl(raw: string): string | null {
  const s = raw.trim();
  if (!s) return null;
  let u: URL;
  try {
    u = new URL(s);
  } catch {
    return null;
  }
  if (u.protocol !== 'https:' || u.username || u.password) return null;
  return `${u.origin}${u.pathname.replace(/\/(search)?\/?$/, '')}`;
}

export function searxUrl(base: string, query: string): string {
  return `${base}/search?${new URLSearchParams({ q: query, format: 'json', safesearch: '1' })}`;
}

export function clipText(text: string, max = SOURCE_CHARS): string {
  const t = text.replace(/\s+/g, ' ').trim();
  if (t.length <= max) return t;
  const cut = t.slice(0, max);
  const end = cut.lastIndexOf('. ');
  return end >= max * 0.4 ? cut.slice(0, end + 1) : `${cut.replace(/\s+\S*$/, '')}…`;
}

export const WIKI_LICENCE = 'CC BY-SA 4.0';
const str = (v: unknown) => (typeof v === 'string' ? v : '');
type Json = Record<string, unknown>;
const obj = (v: unknown): Json => (v && typeof v === 'object' ? (v as Json) : {});

/** The search's pages in its own order (best match first), those with some text. */
export function parseWikipediaPages(json: unknown, max = WIKI_RESULTS): WebSource[] {
  const pages = obj(obj(json).query).pages;
  if (!Array.isArray(pages)) return [];
  const out: WebSource[] = [];
  const ranked = [...pages].map(obj).sort((a, b) => Number(a.index ?? 0) - Number(b.index ?? 0));
  for (const page of ranked) {
    const text = clipText(str(page.extract));
    const title = str(page.title);
    if (!text || !title) continue;
    const url = str(page.fullurl) || `https://en.wikipedia.org/wiki/${encodeURIComponent(title)}`;
    out.push({ name: 'Wikipedia', title, url, text, licence: WIKI_LICENCE });
  }
  return out.slice(0, max);
}

/** The search's best page, or null. */
export const parseWikipedia = (json: unknown): WebSource | null =>
  parseWikipediaPages(json, 1)[0] ?? null;

export function parseDuckDuckGo(json: unknown): WebSource | null {
  const j = obj(json);
  const answer = str(j.Answer);
  if (answer) {
    const kind = str(j.AnswerType);
    return {
      name: kind ? `DuckDuckGo / ${kind.replace(/_/g, ' ')}` : 'DuckDuckGo',
      title: str(j.Heading) || 'Answer',
      url: 'https://duckduckgo.com/',
      text: clipText(answer),
    };
  }
  const abstract = str(j.AbstractText) || str(j.Definition);
  if (!abstract) return null;
  const via = str(j.AbstractSource) || str(j.DefinitionSource);
  return {
    name: via ? `DuckDuckGo / ${via}` : 'DuckDuckGo',
    title: str(j.Heading) || via || 'DuckDuckGo',
    url: str(j.AbstractURL) || str(j.DefinitionURL) || 'https://duckduckgo.com/',
    text: clipText(abstract),
    licence: /wikipedia/i.test(via) ? WIKI_LICENCE : undefined,
  };
}

/**
 * The rest of an Instant Answer reply: the infobox facts (founded, population, release date...),
 * the official site (Results), and, for an ambiguous word (type D), the few meanings it lists, so
 * the report can say which one it read. Each is one short source.
 */
export function parseDuckDuckGoMore(json: unknown): WebSource[] {
  const j = obj(json);
  const out: WebSource[] = [];
  const heading = str(j.Heading) || 'DuckDuckGo';
  const content = obj(j.Infobox).content;
  const kind = [
    str(j.Entity),
    ...(Array.isArray(content) ? content.map(obj) : [])
      .filter((c) => str(c.data_type) === 'wd_description')
      .map((c) => str(c.value)),
  ].find(Boolean);
  if (Array.isArray(content)) {
    const facts = content
      .map(obj)
      .filter((c) => str(c.data_type) === 'string' && str(c.label) && str(c.value))
      .slice(0, 10)
      .map((c) => `${str(c.label)}: ${str(c.value)}`);
    if (facts.length)
      out.push({
        name: 'DuckDuckGo / facts',
        title: `${heading}: facts`,
        url: str(j.AbstractURL) || 'https://duckduckgo.com/',
        text: clipText(`${kind ? `${heading} (${kind}). ` : ''}${facts.join('; ')}`),
      });
  }
  // The official site: the Results entry, else the infobox's OfficialWebsite.
  const site = Array.isArray(j.Results) ? obj(j.Results[0]) : {};
  const siteUrl = /^https:\/\//.test(str(site.FirstURL))
    ? str(site.FirstURL)
    : str(j.OfficialWebsite);
  if (/^https:\/\//.test(siteUrl))
    out.push({
      name: 'DuckDuckGo / official site',
      title: heading,
      url: siteUrl,
      text: clipText(str(site.Text) || `${heading}: the official site`),
    });
  const topics = Array.isArray(j.RelatedTopics) ? j.RelatedTopics.map(obj) : [];
  if (str(j.Type) === 'D' || str(j.Type) === 'C') {
    // Meanings: the flat ones with their text, then the named groups ("Companies (13)").
    const flat = topics
      .filter((t) => str(t.Text))
      .slice(0, 4)
      .map((t) => str(t.Text));
    const groups = topics
      .filter((t) => str(t.Name) && Array.isArray(t.Topics))
      .slice(0, 6)
      .map((t) => `${str(t.Name)} (${(t.Topics as unknown[]).length})`);
    const parts = [...flat, ...(groups.length ? [`Also: ${groups.join(', ')}`] : [])];
    if (parts.length)
      out.push({
        name: 'DuckDuckGo / meanings',
        title: `${heading} may mean`,
        url: 'https://duckduckgo.com/',
        text: clipText(parts.join(' | ')),
      });
  } else if (str(j.Type) === 'A') {
    // An article's related topics: "see also" names for a follow-up search.
    const see = topics
      .filter((t) => str(t.Text))
      .slice(0, 3)
      .map((t) => str(t.Text));
    if (see.length)
      out.push({
        name: 'DuckDuckGo / related',
        title: `${heading}: related`,
        url: str(j.AbstractURL) || 'https://duckduckgo.com/',
        text: clipText(see.join(' | ')),
      });
  }
  return out;
}

/**
 * The Wikidata item the infobox names (wikidata_id, "Q832700"), so its figures can be read by id
 * instead of by a title search. Null when there is none.
 */
export function wikidataIdOf(json: unknown): string | null {
  const content = obj(obj(json).Infobox).content;
  if (!Array.isArray(content)) return null;
  const id = content.map(obj).find((c) => str(c.data_type) === 'wikidata_id');
  const v = str(id?.value);
  return /^Q\d+$/.test(v) ? v : null;
}

export function parseSearx(json: unknown, max = 2): WebSource[] {
  const j = obj(json);
  const out: WebSource[] = [];
  const answers = Array.isArray(j.answers) ? j.answers : [];
  for (const a of answers) {
    const text = typeof a === 'string' ? a : str(obj(a).answer);
    if (text)
      out.push({ name: 'SearXNG', title: 'Answer', url: str(obj(a).url), text: clipText(text) });
  }
  const results = Array.isArray(j.results) ? j.results.map(obj) : [];
  for (const r of results) {
    const url = str(r.url);
    const text = str(r.content);
    if (!/^https?:\/\//.test(url) || !text) continue;
    let host = 'web';
    try {
      host = new URL(url).hostname.replace(/^www\./, '');
    } catch {}
    out.push({ name: host, title: str(r.title) || host, url, text: clipText(text, 240) });
  }
  return out.slice(0, max);
}

/** Wikipedia first; a DuckDuckGo copy of the same Wikipedia page is dropped. */
export function mergeSources(
  lists: (WebSource | WebSource[] | null)[],
  max = MAX_SOURCES,
): WebSource[] {
  const all = lists.flatMap((x) => (x ? (Array.isArray(x) ? x : [x]) : []));
  const seen = new Set<string>();
  const out: WebSource[] = [];
  for (const s of all) {
    const key = s.url.replace(/^https?:\/\/(\w+\.)?(m\.)?/, '').toLowerCase();
    if (s.url && seen.has(key)) continue;
    seen.add(key);
    out.push(s);
  }
  return out.slice(0, max);
}

/**
 * Room for the sources' text in the answer prompt. Pages read in full give their best passages
 * (lookup.ts readPages); every prompt token delays the first word on a phone, so this is about
 * half again what three clipped snippets took (3 x SOURCE_CHARS).
 */
export const ANSWER_SOURCE_CHARS = 1600;
/** Wikipedia articles read in full for a quick lookup (the search's best two). */
export const FULL_READS = 2;

/** One numbered source: its title, where and when (news), and its text (a headline once). */
const sourceLine = (s: WebSource, i: number) => {
  const where = [s.domain, s.date].filter(Boolean).join(', ') || (s.name !== s.title ? s.name : '');
  const head = `[${i + 1}] ${s.title}${where ? ` (${where})` : ''}`;
  return s.text === s.title ? head : `${head}: ${s.text}`;
};

/**
 * The prompt part, before the memory notes: the sources numbered, to cite as [n]. [again]: the
 * model may ask for one more search when these point to what it needs (a second step of a
 * question, "the college he went to"), by replying SEARCH and the words (searchAgainWords).
 */
export function webContext(sources: WebSource[], today: Date, again = false): string {
  if (!sources.length) return '';
  // The search ran, whatever it found: with sources that did not hold the answer, the model
  // fell back to "I do not have real-time access…" under "Searched the web" (phone check, 29 Nov).
  return (
    `Today is ${today.toISOString().slice(0, 10)}. A web search for this question just ran and ` +
    `found these sources (they may be incomplete or out of date):\n${sources.map(sourceLine).join('\n')}\n` +
    'Answer from these sources only, and put the number of each source you use in brackets, ' +
    'like [1]. Use only what they say about the very thing asked, not about something else ' +
    'with a similar name, nor an older year when it asks about now. ' +
    'If they disagree, say so and give the newest. ' +
    'If the question takes for granted something the sources or plain facts show is not so ' +
    '(a thing that never happened, the wrong person, place or event), say plainly first that ' +
    'it is not so, and what is. ' +
    (again
      ? 'If they do not hold the answer but show what to search for next, reply with only ' +
        'SEARCH and the words. '
      : '') +
    'If they do not hold the answer, say the search did not find it and what it found ' +
    'instead; never guess. The internet was reached, so never say you have no access to it.\n'
  );
}

/** Whether [text] cites at least one of [count] numbered sources ("[2]", "[1, 3]"). */
export function citesSources(text: string, count: number): boolean {
  for (const m of text.matchAll(/\[(\d+(?:\s*,\s*\d+)*)\]/g))
    if (m[1].split(',').some((n) => Number(n) >= 1 && Number(n) <= count)) return true;
  return false;
}

/**
 * Said with the news sources when the first answer used none of them: they were found just now
 * for this question, so the answer comes from them.
 */
export const NEWS_FROM_SOURCES =
  'These sources are news reports found online just now for this question. Answer from them, ' +
  'with the number of each source you use in brackets. Never say you cannot get the news or ' +
  'have no access to it: the news is above.\n';

/**
 * The news found, as the answer to a request for the news with no topic when the model would
 * not answer from it: each headline with its source number, in the headlines' own words (no
 * sentence of the app's around them).
 */
export function headlineList(sources: WebSource[]): string {
  return sources.map((s, i) => `- ${s.title} [${i + 1}]`).join('\n');
}

/** The model's "one more search" reply (webContext with again): its words, or null. */
export function searchAgainWords(text: string, knownNames: string[]): string | null {
  // The small model often writes a sentence first ("I do not have it. SEARCH Kanji 2021"): the
  // capital word asks for the search wherever it is, and its line holds the words.
  const m = /(?:^|[^\p{L}])SEARCH(?!\p{L})[:\s]*([^\n]*)/u.exec(text);
  const words = m?.[1].replace(/\s*\[[\d,\s]*\]/g, '').trim();
  return words ? cleanModelQuery(words, knownNames) : null;
}

/**
 * [text] up to the first of [words] written in capitals (LOOKUP, SEARCH: a request for the app,
 * never shown), and without a capital word at its end that could still become one of them.
 */
export function beforeWords(text: string, words: string[]): string {
  let out = text;
  for (const w of words) {
    const m = new RegExp(`(^|[^\\p{L}])${w}(?!\\p{Ll})`, 'u').exec(out);
    if (m) out = out.slice(0, m.index + m[1].length);
  }
  const tail = /(^|[^\p{L}])(\p{Lu}+)$/u.exec(out);
  if (tail && words.some((w) => w.startsWith(tail[2])))
    out = out.slice(0, tail.index + tail[1].length);
  return out.trimEnd();
}

/**
 * With the sorter's plain answer, the model may still ask for a lookup when it is not sure of a
 * fact the request needs (a niche or recent one): one sentence in the answer prompt, and the
 * reply LOOKUP. With Online off the app then says it can't check and how to go online
 * (LOOKUP_OFF_REPLY) in place of a guess.
 */
export const LOOKUP_HINT =
  'If you are not sure of a fact this needs (a name, date, number or anything recent), reply ' +
  'with only the word LOOKUP. Ideas, suggestions, writing, opinions and advice need no ' +
  'looking up: answer those yourself.\n';

/**
 * LOOKUP_HINT with Online on. A fact the model is sure of can have changed since it was trained:
 * asked only whether it was sure, it named an earlier Pope, a former film lead and a past winner
 * (emulator and docs/BENCH.md "Facts that can have changed", 27 Dec). So it is told which kinds of
 * fact are out of date, and which stay the same and are answered at once. One line of the
 * answer's own prompt, no pass more. With Online off LOOKUP_HINT stands: there is nothing to check
 * a fact in. "In full sentences": without it many settled answers were one word, and more of those
 * were wrong (a country's largest city given as its capital).
 */
export const LOOKUP_NOW_HINT =
  'Reply with only the word LOOKUP if the question asks who or what is something now, or the ' +
  'last or latest (an office, a company’s head, a film role, a champion, a product, a record, a ' +
  'table, a price): what you know of it is out of date. Also if you are not sure of a fact it ' +
  'needs (a name, date or number). What happened in a named year, who made or was first at ' +
  'something, science, ideas, suggestions, writing, opinions and advice need no looking up: ' +
  'answer those yourself, in full sentences.\n';

/**
 * Said instead of LOOKUP_HINT when the model asked for a lookup with Online lookup off and nothing
 * on the phone to look in: it answers what it can from what it knows, and asks for the lookup
 * again only for a fact it can't give. A gift idea came back as "That needs the internet" with
 * Online off (phone, 20 Dec).
 */
export const LOOKUP_OFF_HINT =
  'Online lookup is off, so nothing can be looked up now. Ideas, suggestions, writing, opinions, ' +
  'advice and facts that stay the same: answer them yourself. Only if it needs a fact that ' +
  'changes (a price, a score, the news, the weather or a forecast) or one you do not know, reply ' +
  'with only the word LOOKUP.\n';

/**
 * The words in capitals an answer prompt lets the model reply with to ask the app for something
 * (LOOKUP_HINT, LOOKUP_NOW_HINT, webContext's SEARCH): requests for the app, never part of an
 * answer. Every answer
 * that may hold one is shown and returned without it (withoutControlWords), whatever pass wrote
 * it: a reply of only "LOOKUP" was once the whole answer to a medicine question (Pixel 5, 20 Dec).
 */
export const CONTROL_WORDS = ['LOOKUP', 'SEARCH'];

/** [text] as shown: up to the first control word, without a capital tail that could become one. */
export const withoutControlWords = (text: string): string => beforeWords(text, CONTROL_WORDS);

/** The model asked for a lookup (LOOKUP_HINT): the whole reply, or the word in capitals in it. */
export const requestsLookup = (text: string) =>
  /^\W*LOOKUP\W*$/i.test(text.trim()) || /(?:^|[^\p{L}])LOOKUP(?!\p{Ll})/u.test(text);

/**
 * What is shown and spoken while the model writes: held back while the reply so far could
 * still be one of [words] (LOOKUP, SEARCH ...), so a request for a search is never shown.
 */
export function holdBack(onText: (full: string) => void, words: string[]) {
  let open = false;
  return (full: string) => {
    if (!open) {
      // Case as written: the model writes the word in capitals; "Search results show…" opens.
      const t = full.trim().replace(/^\W+/, '');
      if (
        words.some(
          (w) => w.startsWith(t) || (t.startsWith(w) && !/^\p{Ll}/u.test(t.slice(w.length))),
        )
      )
        return;
      open = true;
    }
    // A sentence and then the word ("I am not sure. SEARCH …"): only the sentence is shown.
    const shown = beforeWords(full, words);
    if (shown) onText(shown);
  };
}

/**
 * The answer as shown: citations that point past the source list are taken out (the small
 * model sometimes invents a [5]).
 */
export function cleanCitations(text: string, sourceCount: number): string {
  return text.replace(/\s?\[(\d+(?:\s*,\s*\d+)*)\]/g, (all, nums: string) => {
    const ok = nums
      .split(',')
      .map((n) => Number(n.trim()))
      .filter((n) => n >= 1 && n <= sourceCount);
    return ok.length ? `${all.startsWith(' ') ? ' ' : ''}[${ok.join(', ')}]` : '';
  });
}

/**
 * The sources within [budget] characters of text, in order: each is clipped to the room left,
 * and none is added once less than 120 characters are left. A news question's current page has
 * room of its own (current-logic.ts currentRoom) and takes none of the others'.
 */
export function fitSources(sources: WebSource[], budget = ANSWER_SOURCE_CHARS): WebSource[] {
  const out: WebSource[] = [];
  let used = 0;
  for (const s of sources) {
    if (s.current) {
      out.push(s);
      continue;
    }
    const room = budget - used;
    if (room < 120) break;
    const text = clipText(s.text, room);
    out.push({ ...s, text });
    used += text.length;
  }
  return out;
}

/**
 * What may still be said when nothing could be checked: a fact that can have changed is not given
 * from memory as if it were so today; one that stays the same is, with that it was not checked.
 */
const UNCHECKED =
  'If that can have changed (who or what is something now, the latest, a record, a table, a ' +
  'price), say you could not check it and give none from memory; else answer from what you know ' +
  'and say it is not checked.';

/** The search ran and came back empty. [query]: the words searched for, named in the answer. */
export function lookupFailedNote(query?: string): string {
  const q = query?.trim();
  return (
    `An online search for this question just ran${q ? ` (searched for: ${q})` : ''} and found ` +
    `nothing. Say that the search found nothing. ${UNCHECKED} The internet was reached: never say ` +
    'you have no access.\n'
  );
}

/**
 * The model chose a web lookup with Online off: said in code, in one sentence, instead of an
 * offline answer that claimed it couldn't search at all (owner's phone, 30 Nov).
 */
/** With the Approve card under it (online-access.ts): what the card is for, said once. */
export const LOOKUP_OFF_REPLY_CARD = 'That needs the internet, and Online lookup is off.';
export const LOOKUP_OFF_REPLY =
  "I'm offline, so tap Offline above the chat to go Online and I'll search the web.";

/** No search could run (no connection, or the requests reached no server). */
export const LOOKUP_OFFLINE_NOTE =
  'The online lookup could not run: the internet could not be reached just now. Say so. ' +
  `${UNCHECKED}\n`;

/** Gemma writes the search words; a fresh, memory-free chat sees only this and the question. */
export const MODEL_QUERY_BUDGET_MS = 1500;
/**
 * The same with an exchange just before: the rules can't tell what "its" is, so the model gets
 * longer to write the words (Pixel 5: reading the earlier exchange took past 1.5 s).
 */
export const MODEL_QUERY_FOLLOWUP_BUDGET_MS = 5000;
/** The exchange just before a question, for a follow-up's search words. */
export type Earlier = { q: string; a?: string };
/** How much of the earlier answer the search words see. */
const EARLIER_ANSWER_CHARS = 200;
export const MODEL_QUERY_MAX_TOKENS = 28;
/**
 * Words kept of the model's search line. It is asked for 8 at most and sometimes writes the
 * question out instead; cut at 8, that lost its last words, often the very thing asked for ("…at
 * the top of the" without "standings"; the league's table in German: lookup bench, 27 Dec).
 */
const MODEL_QUERY_WORDS = 14;

/**
 * The model's search plan: the words, and where to look. news: it read the question as one about
 * something recent, so news reports are searched too; undefined: it didn't say. word: it read the
 * question as asking about one word (its meaning, sound or origin) and query is that word.
 */
export type ModelQuery = { query: string; news?: boolean; word?: boolean };

/**
 * The model writes the words and says where to look (NEWS or FACTS), for any wording: whether a
 * question is about something recent is its reading, not a word list. (A food's or medicine's
 * label is the sorter's "product" word: labels here made this pass ~1.3 s slower on a Pixel 5.)
 * It is told today's date so it can name the current season or year, which is what finds this year's page and not a list.
 */
export function modelQueryPrompt(
  question: string,
  previous?: Earlier | string,
  today?: Date,
  /** A dictionary is on the phone: the model may say the question is about one word. */
  withWord = false,
): string {
  const e = typeof previous === 'string' ? { q: previous } : previous;
  const q = e?.q.trim();
  const a = e?.a?.replace(/\s+/g, ' ').trim().slice(0, EARLIER_ANSWER_CHARS);
  return (
    `Write a web search for the question below. Reply with one line only: NEWS or FACTS${withWord ? ' or WORD' : ''}, then ` +
    (withWord
      ? 'a short search query (at most 8 words; for WORD, the one word); no quotes, no explanation.\n'
      : 'a short search query (at most 8 words); no quotes, no explanation.\n') +
    'NEWS: the answer is something that happened lately or keeps changing, so news reports are ' +
    'needed. FACTS: an encyclopedia article answers it.\n' +
    (withWord
      ? 'WORD: the question asks what one word means, how it is said or where it comes from.\n'
      : '') +
    'Name the exact thing asked about' +
    (today
      ? ` (today is ${today.toISOString().slice(0, 10)}: give the year for a current event or season)`
      : '') +
    '.\n' +
    (q
      ? `Earlier question (use it only if this one refers to it): ${q}\n` +
        (a ? `Earlier answer: ${a}\n` : '')
      : '') +
    `Question: ${question.trim()}`
  );
}

/**
 * The same instructions as a fixed prompt the phone keeps read in, one for each of the two
 * forms: [modelQueryPrompt] has the model read them again with every lookup, about 100 tokens
 * and 1.7 s on a Pixel 5 in front of the search (docs/perf/pass-budget-1223.md). With these the
 * pass reads only [modelQueryRequest]. The words are [modelQueryPrompt]'s; what changes with
 * the day or the chat (the date, the exchange before) is in the request.
 */
const querySystem = (withWord: boolean) =>
  'You write web searches for a phone assistant. ' +
  `Reply with one line only: NEWS or FACTS${withWord ? ' or WORD' : ''}, then ` +
  (withWord
    ? 'a short search query (at most 8 words; for WORD, the one word); no quotes, no explanation.\n'
    : 'a short search query (at most 8 words); no quotes, no explanation.\n') +
  'NEWS: the answer is something that happened lately or keeps changing, so news reports are ' +
  'needed. FACTS: an encyclopedia article answers it.\n' +
  (withWord
    ? 'WORD: the question asks what one word means, how it is said or where it comes from.\n'
    : '') +
  'Name the exact thing asked about (with today’s date given: give the year for a current ' +
  'event or season).\n' +
  'An earlier question, when one is given, is used only if this one refers to it.';
export const QUERY_KEPT_SYSTEM = querySystem(false);
export const QUERY_WORD_KEPT_SYSTEM = querySystem(true);
export const modelQuerySystem = (withWord = false) =>
  withWord ? QUERY_WORD_KEPT_SYSTEM : QUERY_KEPT_SYSTEM;

/** What the search-words pass reads with [modelQuerySystem]: the date, the exchange before, the question. */
export function modelQueryRequest(question: string, previous?: Earlier | string, today?: Date) {
  const e = typeof previous === 'string' ? { q: previous } : previous;
  const q = e?.q.trim();
  const a = e?.a?.replace(/\s+/g, ' ').trim().slice(0, EARLIER_ANSWER_CHARS);
  return (
    (today ? `Today: ${today.toISOString().slice(0, 10)}\n` : '') +
    (q ? `Earlier question: ${q}\n` + (a ? `Earlier answer: ${a}\n` : '') : '') +
    `Question: ${question.trim()}`
  );
}

/**
 * Search words without the model (it was late or busy) for a request the sorter read as a reply
 * to the exchange before: the earlier question's words go first, so "and what is its
 * population?" after "Capital of Peru?" still searches about Peru. Plain text joining, no rules
 * about which words refer back.
 */
export function followUpQuery(question: string, knownNames: string[], earlier?: Earlier | string) {
  const q = buildQuery(question, knownNames);
  const e = typeof earlier === 'string' ? earlier : earlier?.q;
  const before = e ? buildQuery(e, knownNames) : '';
  return before ? `${before} ${q}`.slice(0, QUERY_CHARS).trim() : q;
}

/**
 * The model's line as a search plan: its NEWS or FACTS word first (if it gave one), then the
 * words, cleaned as in [cleanModelQuery]. Null when no usable words are left.
 */
export function parseModelQuery(
  text: string,
  knownNames: string[],
  /** WORD is a label only when it was offered (a query that starts with the word "word"). */
  withWord = false,
): ModelQuery | null {
  const line =
    text
      .split('\n')
      .map((l) => l.trim())
      .find(Boolean) ?? '';
  const m = (
    withWord
      ? /^[^\p{L}]*(NEWS|FACTS|WORD)\b[^\p{L}\p{N}]*/iu
      : /^[^\p{L}]*(NEWS|FACTS)\b[^\p{L}\p{N}]*/iu
  ).exec(line);
  const query = cleanModelQuery(m ? line.slice(m[0].length) : line, knownNames);
  if (!query) return null;
  if (m?.[1].toUpperCase() === 'WORD') return { query, word: true };
  return m ? { query, news: m[1].toUpperCase() === 'NEWS' } : { query };
}

/**
 * Gemma's reply as search words: first line, no quotes, labels or markdown, known names taken
 * out, at most MODEL_QUERY_WORDS words. Null when nothing usable is left (then the rule-based query is used).
 */
export function cleanModelQuery(text: string, knownNames: string[]): string | null {
  const line =
    text
      .split('\n')
      .map((l) => l.trim())
      .find(Boolean) ?? '';
  if (!line || /\b(sorry|i can(no|')t|as an ai)\b/i.test(line)) return null;
  const words = stripNames(
    line
      .replace(/^(search( query)?|query|keywords?)\s*:\s*/i, '')
      .replace(/[`*_#"“”‘’<>]|^'|'$/g, ' ')
      .replace(/[?.!,;:]+$/g, ''),
    knownNames,
  )
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, MODEL_QUERY_WORDS);
  const q = words.join(' ').replace(/[?.!,;:]+$/g, '');
  return q.length >= 2 ? q.slice(0, QUERY_CHARS) : null;
}

/**
 * Online lookup off and the model answered from what it knows: did that answer give what was
 * asked? The model decides in a short throwaway check; only a factual question it could not
 * answer gets the "Search the web in your browser" link (never a joke, a recipe or the user's
 * own life, where a web search wouldn't help).
 */
// A third word, ME, for questions about the user: with only WEB or NO, Gemma said WEB for every
// "what did I do..." answer that couldn't say (0 of 8 made-up cases right; 8 of 8 with ME). NO
// comes first: with ME first, an answered "Why is the sky blue?" still got WEB. Questions the
// sorter already put in memory skip the check (webOfferCheckWanted). Made-up cases through the
// sorter and the check, laptop: 16/16, 10/13 and 12/15 (was 16/16, 9/13, 12/15).
export const WEB_OFFER_SYSTEM =
  'You check an answer from an offline assistant. Reply with one word only: NO if the answer ' +
  'gives what was asked; ME if the question is about the user or people they know (what they ' +
  'did, said, have, planned or saved); WEB if it does not give the public facts asked for and a ' +
  'web search could find them.';

export const WEB_OFFER_MAX_TOKENS = 3;

/**
 * Whether the check runs after an answer: the sorter didn't already want a lookup (that answer
 * shows the link, or was looked up) or say the answer is in the owner's memories (no web search
 * knows their life), no photo, nothing queued for later, not a routine, not stopped, and some
 * answer to check. With lookup off the browser link is offered. With it on, the in-app search
 * window opens by itself on the question (docs/decisions/0018): the model's "I don't know" is
 * never the end. [lookedUp]: an online lookup ran for this answer (Online on); the check then
 * runs too, so an answer the open sources could not give also opens the window.
 */
export function webOfferCheckWanted(s: {
  lookupOn: boolean;
  lookupWanted: boolean;
  /** An online lookup ran for the answer (Online on, searched): checked whatever the sorter said. */
  lookedUp?: boolean;
  memoryWanted?: boolean;
  photo: boolean;
  queuedOffline: boolean;
  routine: boolean;
  stopped: boolean;
  text: string;
}): boolean {
  return (
    (!s.lookupWanted || (!!s.lookedUp && s.lookupOn)) &&
    !s.memoryWanted &&
    !s.photo &&
    !s.queuedOffline &&
    !s.routine &&
    !s.stopped &&
    !!s.text.trim()
  );
}

export function webOfferPrompt(question: string, answer: string): string {
  return `Question: ${question.trim().slice(0, 400)}\nAnswer: ${answer.trim().slice(0, 600)}\n\nNO, ME or WEB:`;
}

/** The check's reply: only WEB (any case, possibly with punctuation) offers the link; ME and NO don't. */
export const wantsWebOffer = (reply: string) => /^\W*WEB\b/i.test(reply.trim());
