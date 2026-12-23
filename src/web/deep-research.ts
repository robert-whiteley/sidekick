/**
 * Deep research: rounds of search and reading, a note pass per page, a check for what is missing,
 * then a report with dated facts and numbered citations (deep-research-logic.ts has the parts and
 * the reasons). Searches and page reads are research.ts's own (its deps), so only its hosts and
 * its Wikimedia rate window are used and no new address is named here. It runs as a background
 * task when the task system is there (deep-handoff.ts), or in the chat when it is not. Bounded in
 * rounds, pages, time and data (a profile for Wi-Fi, a smaller one for mobile data).
 */
import { beginOnlineWork } from '@/engine/online-work';
import {
  fallbackQueries,
  MIN_WIKI_READS,
  progress,
  ReadPlan,
  researchNothing,
  RESEARCH_NO_INTERNET,
  RESEARCH_OFFLINE,
  searchesWithin,
  siteName,
  WIKI_PER_SEARCH,
} from './research-logic';
import { isWikimedia, WIKIMEDIA_PER_MIN, wikimedia } from './rate-limit';
import type { WebSource } from './lookup-logic';
import {
  assemble,
  checkClaims,
  claimsOf,
  DETAILS_MAX_TOKENS,
  detailsPrompt,
  deepProgress,
  gapPrompt,
  GAP_MAX_TOKENS,
  itemQueries,
  keepSupported,
  limitsLine,
  moreFacts,
  candidatesPrompt,
  CANDIDATES_MAX_TOKENS,
  type Estimate,
  noFactsText,
  estimateAsked,
  estimateAskedPrompt,
  estimateRowsPrompt,
  ESTIMATE_ROWS_MAX_TOKENS,
  parseEstimates,
  parseCandidates,
  parseShape,
  parseTally,
  rankRows,
  type Row,
  shapeStatus,
  type ShapeStatus,
  tallyPrompt,
  TALLY_MAX_TOKENS,
  PLAN_TOKENS,
  verifyRows,
  WRITE_RESERVE_MS,
  type Claim,
  type DeepProfile,
  type Note,
  NOTE_MAX_TOKENS,
  NOTES_UNTIL,
  notePassages,
  figureNotes,
  FIGURE_NOTE_CHARS,
  notePrompt,
  notesBlock,
  OVERVIEW_MAX_TOKENS,
  overviewPrompt,
  ownQuery,
  PAGE_RELEVANCE,
  pageRelevance,
  pageRelevant,
  parseGaps,
  parseNotes,
  parseSubQuestions,
  planPrompt,
  profileFor,
  type StopReason,
  timeline,
} from './deep-research-logic';
import { declinedReply } from '@/engine/declined-reply';
import { mayGoOut } from '@/engine/outward-gate';
import { stoppedReply } from '@/engine/query-check';
import { bytesFetched, defaultDeps, type ResearchDeps, stopCount, stopResearch } from './research';

export type DeepDeps = ResearchDeps & {
  /** Wi-Fi or cable (not mobile data): which bounds apply. Not known counts as mobile data. */
  wifi?: () => Promise<boolean>;
  /** Characters of pages read so far (research.ts bytesFetched). */
  bytes?: () => number;
  /** Milliseconds now (a test's clock). */
  clock?: () => number;
  /** The Stop button's count (research.ts stopCount). */
  stops?: () => number;
};

export const deepDeps: DeepDeps = {
  ...defaultDeps,
  wifi: async () => {
    try {
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      const { connection } = require('@/engine/downloads') as typeof import('@/engine/downloads');
      return (await connection()).wifi;
    } catch {
      return false;
    }
  },
  bytes: bytesFetched,
  stops: stopCount,
};

export type DeepHooks = {
  /** The report as far as it is written (set once, when it is). */
  onText?: (full: string) => void;
  onStatus?: (line: string) => void;
  /** A step of the run for a task's checklist: its label, and how far through its items. */
  onStep?: (label: string, at?: number, of?: number) => void;
  /** Bounds other than the connection's (the bench's, a test's). */
  profile?: DeepProfile;
};

export type DeepResult = {
  /** The report as shown in the chat (sources without addresses; the links come from [web]). */
  text: string;
  /** The same with each source's address, for the saved note and for sharing. */
  noteText: string;
  web: WebSource[];
  queries: string[];
  ms: number;
  rounds: number;
  pagesRead: number;
  notes: number;
  dropped: number;
  stopped: StopReason;
  timings: { planMs: number; searchMs: number; readMs: number; noteMs: number; writeMs: number };
  mobile: boolean;
  bytes: number;
  local?: boolean;
  offline?: boolean;
  off?: boolean;
  /** Searched, read nothing usable (the report says what was tried). */
  nothing?: boolean;
};

type Page = { source: WebSource; text: string; query: string };

async function deepResearchRun(
  topic: string,
  hooks: DeepHooks = {},
  deps: DeepDeps = deepDeps,
  news = false,
): Promise<DeepResult> {
  const clock = deps.clock ?? Date.now;
  const t0 = clock();
  const elapsed = () => clock() - t0;
  const timings = { planMs: 0, searchMs: 0, readMs: 0, noteMs: 0, writeMs: 0 };
  const stops0 = deps.stops?.() ?? 0;
  const cancelled = () => (deps.stops?.() ?? 0) !== stops0;
  const status = hooks.onStatus ?? (() => {});
  const step = hooks.onStep ?? (() => {});
  const empty = (text: string, extra: Partial<DeepResult> = {}): DeepResult => {
    hooks.onText?.(text);
    return {
      text,
      noteText: text,
      web: [],
      queries: [],
      ms: elapsed(),
      rounds: 0,
      pagesRead: 0,
      notes: 0,
      dropped: 0,
      stopped: 'done',
      timings,
      mobile: false,
      bytes: 0,
      local: true,
      ...extra,
    };
  };
  // A declined request is never researched, whoever asks for it (outward-gate.ts).
  if (!mayGoOut(topic)) return empty(declinedReply(topic));
  if (!deps.enabled()) return empty(RESEARCH_OFFLINE, { off: true });
  if (!(await deps.online())) return empty(RESEARCH_NO_INTERNET, { offline: true });
  if (deps.mayAsk && !(await deps.mayAsk(topic))) return empty(stoppedReply(topic));
  const profile = hooks.profile ?? profileFor();
  const mobile = false;
  const bytes0 = deps.bytes?.() ?? 0;
  const used = () => (deps.bytes?.() ?? 0) - bytes0;
  const names = await deps.knownNames().catch(() => [] as string[]);
  const now = deps.now();
  const sleep = deps.sleep ?? ((ms: number) => new Promise<void>((r) => setTimeout(r, ms)));
  const wikiLeft = deps.wikiLeft ?? (() => wikimedia.left());
  const waitFor = deps.wikiWaitMs ?? ((n: number) => wikimedia.waitForMs(n));

  // The model's passes are timed, so a round or a page note starts only if it will end in time.
  let passMs = 12_000;
  const ask = async (prompt: string, max: number, onText?: (full: string) => void) => {
    const a = clock();
    const r = await deps.ask(prompt, max, onText).catch(() => '');
    passMs = Math.round((passMs + (clock() - a)) / 2);
    return r;
  };
  const noteTime = () => elapsed() + passMs * 1.3 < profile.ms * NOTES_UNTIL;
  let stopped: StopReason = 'done';

  // 1. Plan the sub-questions; the request's own words are searched while the model plans.
  step('Planning');
  status(deepProgress.planning);
  const own = ownQuery(topic, names) ?? fallbackQueries(topic, names)[0] ?? null;
  const queries: string[] = [];
  const seen = new Set<string>();
  const pages: Page[] = [];
  const found: { source: WebSource; query: string }[] = [];
  const reads = new ReadPlan<{ source: WebSource; query: string }>(profile.pages * 3);
  let reachedAny = false;
  const searchOne = async (q: string, qi: number) => {
    const hits = await deps
      .search(q, { searx: deps.searxUrl(), news, feeds: deps.feeds(), now })
      .catch(() => [] as WebSource[]);
    if (hits.length) reachedAny = true;
    const fresh: { source: WebSource; query: string }[] = [];
    for (const s of hits) {
      const key = (s.url || s.title).replace(/^https?:\/\/(www\.|m\.|en\.m\.)?/, '').toLowerCase();
      if (seen.has(key)) continue;
      seen.add(key);
      fresh.push({ source: s, query: q });
    }
    found.push(...fresh);
    reads.add(fresh, qi, (f) => isWikimedia(f.source.url));
  };
  const earlyOk = own && waitFor(WIKI_PER_SEARCH + MIN_WIKI_READS) <= 0;
  let earlySearch: Promise<void> = Promise.resolve();
  if (earlyOk && own) {
    queries.push(own);
    earlySearch = searchOne(own, 0);
  }
  const planReply = await ask(planPrompt(topic, now), PLAN_TOKENS);
  timings.planMs = elapsed();
  if (cancelled()) return empty('', { stopped: 'stopped' });
  // What the request wants as an answer (a list of N by a measure, a comparison, a timeline, one
  // fact): the plan's reading of it, checked against what was read before the report is written.
  const shape = parseShape(planReply, topic);
  const planned = parseSubQuestions(planReply, names).filter(
    (q) => !queries.some((e) => e.toLowerCase() === q.toLowerCase()),
  );
  // No usable plan: the request's own words, unless they were already searched while planning.
  let todo = planned.length ? planned : earlyOk || !own ? [] : [own];
  await earlySearch;

  // 2. Rounds: search, read, take notes, ask what is missing.
  const notes: Note[] = [];
  let round = 0;
  let noted = 0;
  let wanted = 0;
  /** The items a list or comparison names with a figure a note supports, as of the last round. */
  let tallied: { rows: Row[]; unfigured: string[] } | null = null;
  let shapeNow: ShapeStatus | null = null;
  const sitesRead = new Set<string>();
  // The first round also runs with nothing new to search when the early search found pages.
  while ((todo.length || (round === 0 && found.length)) && round < profile.rounds && !cancelled()) {
    round++;
    step('Search round', round, profile.rounds);
    status(deepProgress.searching(round, profile.rounds));
    const s0 = clock();
    // Wikimedia's minute: wait for it when short (the notes below take a while anyway), else fewer.
    const need = Math.min(WIKIMEDIA_PER_MIN, todo.length * WIKI_PER_SEARCH + MIN_WIKI_READS);
    const wait = waitFor(need);
    if (wait > 0 && wait <= 25_000) {
      status(progress.waiting(Math.ceil(wait / 1000)));
      await sleep(wait);
    }
    const these = todo.length
      ? todo.slice(0, Math.max(1, searchesWithin(todo.length, wikiLeft())))
      : [];
    const base = queries.length;
    queries.push(...these);
    if (news)
      for (let i = 0; i < these.length && !cancelled(); i++) await searchOne(these[i], base + i);
    else await Promise.all(these.map((q, i) => searchOne(q, base + i)));
    timings.searchMs += clock() - s0;
    if (cancelled()) break;
    if (!found.length && round === 1) {
      // Nothing for the plan's words: the request's own words, as plain keywords, once more.
      const again = fallbackQueries(topic, names).filter(
        (q) => !queries.some((e) => e.toLowerCase() === q.toLowerCase()),
      );
      for (const q of again.slice(0, 2)) {
        queries.push(q);
        await searchOne(q, queries.length - 1);
      }
    }
    if (!found.length) {
      if (!reachedAny && deps.unreachable?.() && !pages.length)
        return empty(RESEARCH_NO_INTERNET, { offline: true, queries });
      if (!pages.length) return empty(researchNothing(topic, queries), { queries, nothing: true });
    }

    // Read this round's pages, three at a time.
    const room = Math.min(profile.perRound, profile.pages - pages.length);
    const chosen: { source: WebSource; query: string }[] = [];
    while (chosen.length < room) {
      // Another site first: one site's pages say the same things, and its mistakes with them.
      // Results about the subject first (a reference site's hit on one word of the ask, such as
      // "attendance", is about something else), another site first among those.
      const about = (x: { source: WebSource }) => pageRelevant(x.source, topic, shape.subject);
      const fresher = (x: { source: WebSource }) => !sitesRead.has(siteName(x.source));
      const f = reads.next(room, wikiLeft(), [(x) => about(x) && fresher(x), about, fresher]);
      if (!f) break;
      // A result that is not about the request is not worth a page of the budget.
      if (!pageRelevant(f.source, topic, shape.subject) && chosen.length >= 2) continue;
      sitesRead.add(siteName(f.source));
      chosen.push(f);
    }
    wanted += chosen.length;
    const r0 = clock();
    const fresh: Page[] = [];
    let at = 0;
    let next = 0;
    const reader = async () => {
      while (next < chosen.length && !cancelled()) {
        const f = chosen[next++];
        if (profile.bytes && used() >= profile.bytes) {
          stopped = 'data';
          return;
        }
        step('Read pages', ++at, chosen.length);
        status(progress.reading(at, chosen.length, siteName(f.source)));
        const text = await deps.read(f.source).catch(() => '');
        fresh.push({ source: f.source, text: text || f.source.text || '', query: f.query });
      }
    };
    await Promise.all([reader(), reader(), reader()]);
    timings.readMs += clock() - r0;
    if (cancelled()) break;
    // A page that is not about the request is left out before it costs a note pass; the best
    // one stays when none is (a thin search is better than none).
    const rated = fresh
      .map((f) => ({ f, rel: pageRelevance(f, topic, shape.subject) }))
      .sort((x, y) => y.rel - x.rel);
    const keep = rated.filter((x) => x.rel >= PAGE_RELEVANCE).map((x) => x.f);
    if (!keep.length && !pages.length && rated[0]?.rel >= 0.2) keep.push(rated[0].f);
    pages.push(...fresh.filter((f) => keep.includes(f)));
    fresh.splice(0, fresh.length, ...fresh.filter((f) => keep.includes(f)));

    // One small model pass per page: the facts it gives, kept only if the page says them.
    const n0 = clock();
    let k = 0;
    for (const p of fresh) {
      k++;
      if (!noteTime()) {
        stopped = stopped === 'done' ? 'time' : stopped;
        break;
      }
      if (cancelled()) break;
      const idx = pages.indexOf(p);
      step('Taking notes', k, fresh.length);
      status(deepProgress.noting(k, fresh.length));
      // A list or comparison wants figures: its passages are the ones with a figure beside the
      // measure, and a few more characters of them are read.
      const figures = shape.kind === 'list' || shape.kind === 'compare' ? shape.measure : '';
      const passages = notePassages(p, topic, figures ? FIGURE_NOTE_CHARS : undefined, figures);
      if (!passages.length) continue;
      const reply = await ask(notePrompt(topic, p.source, passages, now), NOTE_MAX_TOKENS);
      let got = keepSupported(parseNotes(reply, idx), p.text || passages.join(' '));
      // The note pass gave nothing for a page that states figures: its own sentences with them.
      if (!got.length && figures) got = figureNotes(p.text, figures, idx);
      if (got.length) {
        notes.push(...got);
      }
      noted++;
    }
    timings.noteMs += clock() - n0;
    if (cancelled()) break;
    // What is missing? Only when another round fits in the time, the pages and the data.
    todo = [];
    const more =
      round < profile.rounds &&
      pages.length < profile.pages &&
      stopped === 'done' &&
      elapsed() + passMs * (2 + profile.perRound) + 20_000 < profile.ms * NOTES_UNTIL &&
      !(profile.bytes && used() >= profile.bytes);
    // A list or a comparison: is every item named, each with its figure? What is missing is
    // searched for by name (more) or said in the report (the limits line).
    let tallyWords: string[] = [];
    if (
      (shape.kind === 'list' || shape.kind === 'compare') &&
      notes.length &&
      stopped === 'done' &&
      elapsed() + passMs * 1.3 < profile.ms - WRITE_RESERVE_MS
    ) {
      step('Checking the answer is complete');
      status(deepProgress.completeness);
      const t = parseTally(
        await ask(tallyPrompt(topic, shape, notes, now), TALLY_MAX_TOKENS),
        names,
      );
      const v = verifyRows(t.items, notes, !!shape.measure);
      tallied = { rows: v.rows, unfigured: v.unfigured };
      shapeNow = shapeStatus(shape, v.rows, v.unfigured, notes);
      const searched = new Set(queries.map((q) => q.toLowerCase().replace(/[^a-z0-9 ]/g, '')));
      tallyWords = [...itemQueries(shape, v.unfigured, queries), ...t.more].filter(
        (q, i, all) =>
          !searched.has(q.toLowerCase().replace(/[^a-z0-9 ]/g, '')) && all.indexOf(q) === i,
      );
    } else if (shape.kind === 'timeline') {
      shapeNow = shapeStatus(shape, [], [], notes);
    } else if (
      (shape.kind === 'list' || shape.kind === 'compare') &&
      !notes.length &&
      more &&
      elapsed() + passMs * 1.3 < profile.ms - WRITE_RESERVE_MS
    ) {
      // The first pages gave no usable fact (they were about the subject, not its ranking): the
      // model's own candidates are searched one by one, each with the measure.
      step('Naming candidates');
      const c = parseCandidates(await ask(candidatesPrompt(topic, shape), CANDIDATES_MAX_TOKENS));
      const searched = new Set(queries.map((q) => q.toLowerCase()));
      tallyWords = c
        .map((name) => `${name} ${shape.measure}`.trim().split(/\s+/).slice(0, 6).join(' '))
        .filter((q) => !searched.has(q.toLowerCase()));
    }
    if (shapeNow?.ok) {
      // Delivered: more rounds would only cost time.
    } else if (tallyWords.length && more) {
      todo = tallyWords.slice(0, profile.searches);
    } else if (more && notes.length) {
      step('Checking what is missing');
      status(deepProgress.checking);
      const g = await ask(
        gapPrompt(
          topic,
          notes,
          pages.map((p) => p.source),
          now,
          shape,
        ),
        GAP_MAX_TOKENS,
      );
      todo = parseGaps(g, names, queries);
    }
  }
  if (cancelled()) return empty('', { stopped: 'stopped', queries, rounds: round });
  if (!notes.length) {
    // Pages without usable notes: no report can be written that cites anything.
    if (!pages.length && !reachedAny && deps.unreachable?.())
      return empty(RESEARCH_NO_INTERNET, { offline: true, queries, rounds: round });
    // Pages were read but gave no usable fact: say what was read and what is missing.
    const read = pages.filter((p) => p.text);
    if (read.length)
      return empty(
        noFactsText(
          read.map((p) => ({ title: p.source.title, site: siteName(p.source) })),
          shape,
          topic,
          queries,
        ),
        {
          queries,
          rounds: round,
          pagesRead: read.length,
          web: read.map((p) => p.source),
          // The answer can still carry the model's labelled estimate (deepAnswer adds it).
          nothing: true,
        },
      );
    return empty(researchNothing(topic, queries), { queries, rounds: round, nothing: true });
  }
  if (stopped === 'done' && wanted > noted && elapsed() > profile.ms * NOTES_UNTIL)
    stopped = 'time';
  if (stopped === 'done' && used() >= profile.bytes) stopped = 'data';

  // 3. Write: an overview and the key findings from the notes, the timeline from the notes
  // directly; each claim checked against the page it cites before it is shown.
  step('Writing the report');
  status(deepProgress.writing);
  const w0 = clock();
  const sources = pages.map((p) => p.source);
  // What a claim is checked against: the notes of the page it cites, which are all the model saw
  // of it (checking against the whole page would let a claim made of common words pass).
  const evidence = pages.map(
    (p, i) =>
      `${p.source.title} ${notes
        .filter((n) => n.src === i)
        .map((n) => `${n.date ?? ''} ${n.text}`)
        .join(' ')}`,
  );
  const { text: block } = notesBlock(notes, sources, topic);
  const left = () => profile.ms - elapsed();
  let overview: Claim[] = [];
  let details: Claim[] = [];
  let dropped = 0;
  const section = async (prompt: string, max: number, needMs: number): Promise<Claim[] | null> => {
    if (left() < needMs || cancelled()) return null;
    const reply = await ask(prompt, max);
    if (!reply.trim()) return null;
    const c = checkClaims(claimsOf(reply), evidence);
    dropped += c.dropped;
    return c.kept;
  };
  overview =
    (await section(overviewPrompt(topic, block, now, shape), OVERVIEW_MAX_TOKENS, passMs * 1.5)) ??
    [];
  details =
    (await section(
      detailsPrompt(topic, block, queries, now, shape),
      DETAILS_MAX_TOKENS,
      passMs * 2,
    )) ?? [];
  if (cancelled()) return empty('', { stopped: 'stopped', queries, rounds: round });
  // The model gave nothing usable (out of time, or only unsupported claims): the notes themselves,
  // each with its own page, are the findings. Citations then right by construction.
  if (!overview.length && !details.length) {
    const own = [...notes].sort((a, b) => a.src - b.src).slice(0, 8);
    details = own.map((n) => ({
      text: `${n.date ? `${n.date}: ` : ''}${n.text}`,
      cites: [n.src + 1],
      bullet: true,
    }));
    if (stopped === 'done') stopped = 'time';
  }
  // The request said to estimate what is not found, and fewer than asked were: the model's
  // rough figures for the rest, shown apart and labelled as estimates (never as found).
  let estimates: Estimate[] = [];
  if (
    (shape.kind === 'list' || shape.kind === 'compare') &&
    shapeNow &&
    !shapeNow.ok &&
    left() > passMs * 3 &&
    !cancelled() &&
    estimateAsked(await ask(estimateAskedPrompt(topic), 4))
  ) {
    step('Estimating what is missing');
    const have = tallied?.rows ?? [];
    estimates = parseEstimates(
      await ask(estimateRowsPrompt(topic, shape, have), ESTIMATE_ROWS_MAX_TOKENS),
      have.map((r) => r.name),
      Math.max(1, shape.n - have.length),
    );
  }
  timings.writeMs = clock() - w0;
  const cited = pages.filter((_, i) => notes.some((n) => n.src === i));
  const limits = limitsLine({
    pagesRead: pages.filter((p) => p.text).length,
    sites: new Set(cited.map((p) => siteName(p.source))).size,
    rounds: round,
    secs: Math.round(elapsed() / 1000),
    dropped,
    stopped,
    now,
    mobile,
    shape: shapeNow?.line ?? '',
    topic,
    queries,
    estimated: estimates.length,
  });
  const line = timeline(notes);
  // The items asked for, with the figure each note supports: built by code from the notes, so
  // every row has its page, and the list is there even when the model's two sections skip it.
  const ranked =
    tallied && tallied.rows.length
      ? {
          heading: shapeNow?.ok
            ? `Top ${shape.n} ${shape.subject}${shape.measure ? ` by ${shape.measure}` : ''}`
            : `${shape.subject || 'Items'} found, with ${shape.measure || 'sources'} (${Math.min(tallied.rows.length, shape.n)} of ${shape.n})`,
          rows: rankRows(tallied.rows, shape.n),
        }
      : undefined;
  const parts = {
    topic,
    overview,
    details,
    timeline: line,
    ranked,
    estimates,
    more: moreFacts(
      notes,
      [...overview, ...details]
        .map((c) => c.text)
        .concat(line.map((n) => n.text))
        .concat((ranked?.rows ?? []).map((r) => `${r.name} ${r.value}`)),
      topic,
    ),
    sources,
    limits,
    now,
  };
  const shown = assemble(parts, false);
  const saved = assemble(parts, true);
  hooks.onText?.(shown.text);
  console.log(
    `[deep] ${round} rounds, ${queries.length} searches, ${pages.length} pages (${noted} noted), ${notes.length} facts, ${shown.web.length} cited, ${dropped} dropped; plan ${timings.planMs} ms, search ${timings.searchMs} ms, read ${timings.readMs} ms, notes ${timings.noteMs} ms, write ${timings.writeMs} ms, total ${elapsed()} ms, ${used()} chars, stopped: ${stopped}`,
  );
  return {
    text: shown.text,
    noteText: saved.text,
    web: shown.web,
    queries,
    ms: elapsed(),
    rounds: round,
    pagesRead: pages.filter((p) => p.text).length,
    notes: notes.length,
    dropped,
    stopped,
    timings,
    mobile,
    bytes: used(),
  };
}

/** Deep research is online work: going offline asks first while it runs (engine/online-work.ts). */
export function deepResearch(
  ...a: Parameters<typeof deepResearchRun>
): ReturnType<typeof deepResearchRun> {
  const end = beginOnlineWork('research', stopResearch);
  return deepResearchRun(...a).finally(end);
}
