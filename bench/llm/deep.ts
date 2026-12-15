/**
 * Deep research bench: 21 research requests (bench/research/deep-cases.ts: current events,
 * comparisons, how-tos, product research) answered two ways with the app's own code and prompts,
 * the real web (each address fetched once and kept, web-cache.ts) and the app's model:
 *   lite  the single-pass research (src/web/research.ts): plan, search, read, one report
 *   deep  deep research (src/web/deep-research.ts): sub-questions, rounds, notes per page, a check
 *         for what is missing, sections written from the notes, claims checked against pages
 * Also the routing: does the sorter pick the research tool, and does the argument step set `deep`.
 *
 * Scores per way: coverage (the share of a case's word groups the report holds), citations (each
 * claim that cites a page is judged against that page's text by the same model, a forced choice:
 * A the page says it, B it does not; and the lexical check the app itself uses), recency (for
 * the cases about now: the newest date the report or its sources give is within a year), and
 * time. Time is what the Pixel 5 would take: the model's passes at its measured pace (reads 58
 * tokens a second, writes 6.5: docs/BENCH.md) plus the web as first fetched (three requests at
 * once); deep research runs against that clock, so its time limit cuts it as it would the phone.
 * The runner's own seconds for the model are in the rows.
 *
 * BENCH_DEEP_ONLY=id,id… asks only the cases whose id starts with one of them.
 */
import { decideRequest } from '@/engine/decide';
import { askLlm } from '@/engine/llm';
import { SYSTEM_PROMPT } from '@/engine/prompts';
import { fillAsk, parseFillReply, toolByName, validateCall } from '@/engine/tools-logic';
import { claimsOf, contentWords, host, support, notePassages } from '@/web/deep-research-logic';
import { deepResearch, type DeepDeps } from '@/web/deep-research';
import type { WebSource } from '@/web/lookup-logic';
import { fetchablePage, MAX_PAGE_BYTES, PAGE_TIMEOUT_MS } from '@/web/research-logic';
import { readSource, research, researchSearch, type ResearchDeps } from '@/web/research';
import { existsSync, readFileSync, writeFileSync } from 'fs';

import { coverage, DEEP_CASES, type DeepCase, shapeCheck } from '../research/deep-cases';
import { benchDir, frac, Replay } from './replay';
import { WebCache } from './web-cache';

jest.mock('@/engine/llm', () => ({
  askLlm: jest.fn(),
  askLlmSide: jest.fn(),
  askLlmAside: jest.fn(),
  ensureLlm: async () => {},
  cancelLlm: () => {},
  sidePromptCold: () => false,
  sidePromptState: () => 'kept',
}));
jest.mock('expo-network', () => ({ getNetworkStateAsync: async () => ({ isConnected: true }) }));
jest.mock('@/memory/store', () => ({ listSpeakers: async () => [] }));
jest.mock('../../modules/sidekick-native', () => ({}));
jest.mock('@/engine/settings', () => ({ getSettings: () => ({}) }));

/** The Pixel 5: tokens read and written a second (docs/BENCH.md, "Compound tasks"). */
const READ_TPS = 58;
const WRITE_TPS = 6.5;
/** Page and search requests the app makes at once. */
const WEB_PARALLEL = 3;
const tokens = (s: string) => Math.ceil(s.length / 4);

const GROUNDED =
  'You check one claim from a report against the text of the web page it cites. Reply with one ' +
  'letter only.\nA: the page text says this, or clearly implies it.\n' +
  'B: the page text does not say it, or says something different.';

type Way = 'lite' | 'deep';
type Row = {
  id: string;
  kind: DeepCase['kind'];
  way: Way;
  routed: string;
  deepPicked: boolean | null;
  coverage: number;
  claims: number;
  judged: number;
  supported: number;
  lexical: number;
  newest: string | null;
  recent: boolean | null;
  pixelSecs: number;
  runnerSecs: number;
  webSecs: number;
  pages: number;
  sources: number;
  /** Distinct sites among the sources the report cites. */
  sites: number;
  words: number;
  /** Cases with a shape: the report holds it (N things with figures, or N dated events). */
  shape: boolean | null;
  /** The shape is not held, and the report says what is missing. */
  shapeSaid: boolean | null;
  stopped?: string;
  /** What was searched (the plan's words and the retries). */
  queries?: string[];
  searchLog?: string[];
  text: string;
};

/** The newest month a report or its sources give (YYYY-MM), by the dates and years in it. */
const MONTHS =
  'january february march april may june july august september october november december'.split(
    ' ',
  );
export function newestDate(text: string, sources: WebSource[]): string | null {
  const found: string[] = [];
  for (const s of sources) if (s.date) found.push(s.date.slice(0, 7));
  for (const m of text.matchAll(/\b(20\d\d)-(\d{2})(?:-\d{2})?\b/g)) found.push(`${m[1]}-${m[2]}`);
  for (const m of text.matchAll(
    new RegExp(`\\b(${MONTHS.join('|')})(?: \\d{1,2})?,? (20\\d\\d)\\b`, 'gi'),
  ))
    found.push(`${m[2]}-${String(MONTHS.indexOf(m[1].toLowerCase()) + 1).padStart(2, '0')}`);
  for (const m of text.matchAll(
    /\b\d{1,2} (january|february|march|april|may|june|july|august|september|october|november|december) (20\d\d)\b/gi,
  ))
    found.push(`${m[2]}-${String(MONTHS.indexOf(m[1].toLowerCase()) + 1).padStart(2, '0')}`);
  // A year alone counts as its middle.
  for (const m of text.matchAll(/\b(20\d\d)\b/g)) found.push(`${m[1]}-06`);
  const valid = found.filter((d) => /^20\d\d-(0[1-9]|1[0-2])$/.test(d));
  return valid.sort().pop() ?? null;
}

const monthsBetween = (a: string, b: string) =>
  (Number(b.slice(0, 4)) - Number(a.slice(0, 4))) * 12 + Number(b.slice(5)) - Number(a.slice(5));

test(
  'deep',
  async () => {
    const dir = benchDir();
    const nowFile = `${dir}/now.txt`;
    if (!existsSync(nowFile)) writeFileSync(nowFile, new Date().toISOString());
    const NOW = new Date(readFileSync(nowFile, 'utf8').trim());
    const nowMonth = NOW.toISOString().slice(0, 7);

    const rp = new Replay();
    const web = new WebCache();
    const only: string[] | undefined = process.env.BENCH_DEEP_ONLY?.split(',').filter(Boolean);
    const cases = DEEP_CASES.filter(
      (c) => !only?.length || only.some((o: string) => c.id.startsWith(o)),
    );

    /** One run's clock: the Pixel's seconds so far. */
    class Meter {
      model = 0;
      webMs = 0;
      runner = 0;
      get t() {
        return this.model * 1000 + this.webMs / WEB_PARALLEL;
      }
    }
    const pageText = new Map<string, string>();
    /** What each search asked and found, for the rows (why a report has few sites). */
    let searchLog: string[] = [];

    /** The model for an item: calls counted from the first, timed at the Pixel's pace. */
    const modelFor = (item: string, meter: Meter) => {
      const f = rp.ask(item);
      let n = 0;
      return async (prompt: string, system: string, max: number): Promise<string> => {
        const key = `${item}#${n++}`;
        const text = await f(prompt, system, max);
        if (text) {
          meter.model += tokens(prompt) / READ_TPS + tokens(text) / WRITE_TPS;
          meter.runner += rp.times[key]?.secs ?? 0;
        }
        return text;
      };
    };

    /** The app's search and read, answered from the kept web, each timed as first fetched. */
    const getters = (acc: { ms: number }) => ({
      json: async (url: string) => {
        const k = await web.get(url);
        acc.ms = Math.max(acc.ms, k.ms);
        if (k.status < 200 || k.status >= 300) return null;
        try {
          return JSON.parse(k.body);
        } catch {
          return null;
        }
      },
      text: async (url: string) => {
        const k = await web.get(url, 'application/rss+xml, application/xml, text/xml');
        acc.ms = Math.max(acc.ms, k.ms);
        return k.status >= 200 && k.status < 300 ? k.body : null;
      },
      // DuckDuckGo's result pages, as the app asks for them (HTML, and the lite page).
      html: async (url: string) => {
        const k = await web.get(url, 'text/html', 5000);
        acc.ms = Math.max(acc.ms, k.ms);
        searchLog.push(`${k.status} ${url.slice(0, 90)} (${k.body.length} chars)`);
        return k.status >= 200 && k.status < 300 ? k.body : null;
      },
    });
    const page = async (url: string, acc: { ms: number }): Promise<string | null> => {
      if (!fetchablePage(url)) return null;
      const k = await web.get(url, 'text/html,application/xhtml+xml', PAGE_TIMEOUT_MS);
      acc.ms = Math.max(acc.ms, k.ms);
      return k.status >= 200 && k.status < 300 ? k.body.slice(0, MAX_PAGE_BYTES) : null;
    };

    const depsFor = (ask: ResearchDeps['ask'], meter: Meter): DeepDeps => ({
      enabled: () => true,
      online: async () => true,
      knownNames: async () => [],
      ask,
      search: async (q, opts) => {
        const acc = { ms: 0 };
        const out = await researchSearch(q, opts, getters(acc));
        meter.webMs += acc.ms;
        searchLog.push(
          `"${q}" => ${out.map((x) => `${x.name}:${host(x.url) || x.domain}`).join(', ')}`,
        );
        return out;
      },
      read: async (s) => {
        const acc = { ms: 0 };
        const text = await readSource(s, {
          json: async (u) => getters(acc).json(u),
          page: (u) => page(u, acc),
        });
        meter.webMs += acc.ms;
        if (text) pageText.set(s.url, text);
        return text;
      },
      searxUrl: () => '',
      feeds: () => [],
      now: () => NOW,
      wikiLeft: () => 9,
      wikiWaitMs: () => 0,
      sleep: async () => {},
      // Deep research on the Pixel's clock, on Wi-Fi.
      wifi: async () => true,
      bytes: () => 0,
      clock: () => meter.t,
    });

    const body = (text: string) => text.split(/\n\*\*(?:Sources|Limits)\*\*/)[0];

    let current = '';
    jest.mocked(askLlm).mockImplementation(async (prompt, _image, onText, opts) => {
      const text = await rp.ask(current)(prompt, opts?.system ?? '', opts?.maxTokens ?? 0);
      onText?.(text);
      return { text, stats: { totalMs: 0, ttftMs: 0 } } as Awaited<ReturnType<typeof askLlm>>;
    });

    const rows: Row[] = [];
    const judgeSys = GROUNDED;

    for (const c of cases) {
      // Routing: the sorter, then the argument step for the research tool.
      current = `${c.id}:sort`;
      rp.reset(current);
      const { decision } = await decideRequest(c.q);
      if (!rp.done(current)) continue;
      const routed = decision.kind === 'do' ? `do:${decision.tool}` : decision.kind;
      let deepPicked: boolean | null = null;
      if (routed === 'do:research') {
        const spec = toolByName('research')!;
        const asked = fillAsk(c.q, NOW, spec);
        const reply = await rp.ask(`${c.id}:fill`)(asked.prompt, asked.system, 140);
        if (!rp.done(`${c.id}:fill`)) continue;
        const call = parseFillReply(reply, 'research');
        const v = call ? validateCall(call, [spec]) : null;
        deepPicked = v?.ok ? v.args.deep === true : false;
      }

      for (const way of ['lite', 'deep'] as Way[]) {
        const item = `${c.id}:${way}`;
        rp.reset(item);
        const meter = new Meter();
        const ask = modelFor(item, meter);
        const deps = depsFor((p, max) => ask(p, SYSTEM_PROMPT, max), meter);
        let text = '';
        let src: WebSource[] = [];
        let pages = 0;
        let stopped: string | undefined;
        let queried: string[] | undefined;
        let web0 = 0;
        searchLog = [];
        if (way === 'lite') {
          const r = await research(c.q, () => {}, undefined, deps, c.fresh === true);
          text = r.text;
          src = r.web;
          pages = r.pagesRead;
        } else {
          const r = await deepResearch(c.q, {}, deps, c.fresh === true);
          text = r.text;
          src = r.web;
          pages = r.pagesRead;
          stopped = r.stopped;
          queried = r.queries;
        }
        web0 = meter.webMs / WEB_PARALLEL / 1000;
        if (!rp.done(item) || !text.trim()) {
          // Still waiting for a reply, or nothing found: judged next round, or scored as empty.
          if (!rp.done(item)) continue;
        }
        // Citations: each claim that cites a page, judged against that page's text.
        const claims = claimsOf(body(text)).filter((x) => x.cites.length);
        const judgeable = claims.slice(0, 6);
        let judged = 0;
        let supported = 0;
        let waiting = false;
        for (const [k, claim] of judgeable.entries()) {
          const cite = claim.cites[0];
          const s = src[cite - 1];
          if (!s) continue;
          const ptext = pageText.get(s.url) || s.text;
          const excerpt = notePassages({ text: ptext, query: '', source: s }, claim.text, 900)
            .join('\n')
            .slice(0, 900);
          const key = `${c.id}:${way}:judge${k}`;
          const reply = await rp.ask(key)(
            `Claim: ${claim.text.replace(/\[\d+\]/g, '').trim()}\nPage (${host(s.url)}): ${excerpt || s.text}\nA or B:`,
            judgeSys,
            3,
          );
          if (!rp.done(key)) {
            waiting = true;
            continue;
          }
          const l = /[AB]/.exec(reply.toUpperCase())?.[0];
          if (!l) continue;
          judged++;
          if (l === 'A') supported++;
        }
        if (waiting) continue;
        const lexical = claims.length
          ? claims.filter((x) => {
              const s = src[x.cites[0] - 1];
              return s ? support(x.text, pageText.get(s.url) || s.text) >= 0.5 : false;
            }).length / claims.length
          : 0;
        const newest = newestDate(body(text), src);
        rows.push({
          id: c.id,
          kind: c.kind,
          way,
          routed,
          deepPicked,
          coverage: Math.round(coverage(text, c.expect) * 100) / 100,
          claims: claims.length,
          judged,
          supported,
          lexical: Math.round(lexical * 100) / 100,
          newest,
          recent: c.fresh ? !!newest && monthsBetween(newest, nowMonth) <= 12 : null,
          pixelSecs: Math.round(meter.t / 100) / 10,
          runnerSecs: Math.round(meter.runner * 10) / 10,
          webSecs: Math.round(web0 * 10) / 10,
          pages,
          sources: src.length,
          sites: new Set(src.map((x) => host(x.url))).size,
          words: contentWords(text).length,
          shape: c.shape ? shapeCheck(text, c.shape).ok : null,
          shapeSaid: c.shape ? shapeCheck(text, c.shape).said : null,
          ...(stopped ? { stopped } : {}),
          ...(queried ? { queries: queried } : {}),
          searchLog: searchLog.slice(0, 40),
          text: text.slice(0, 3500),
        });
      }
    }

    rp.finish(() => {
      const median = (xs: number[]) => {
        const s = [...xs].sort((a, b) => a - b);
        return s.length ? s[Math.floor((s.length - 1) / 2)] : 0;
      };
      const mean = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0);
      const pct = (x: number) => `${Math.round(x * 100)}%`;
      const sum: Record<string, Record<string, string | number>> = {};
      for (const way of ['lite', 'deep'] as Way[]) {
        const rs = rows.filter((r) => r.way === way);
        const judged = rs.reduce((a, r) => a + r.judged, 0);
        const ok = rs.reduce((a, r) => a + r.supported, 0);
        const fresh = rs.filter((r) => r.recent !== null);
        sum[way] = {
          cases: rs.length,
          coverage: pct(mean(rs.map((r) => r.coverage))),
          cited: `${ok}/${judged}`,
          citedPct: judged ? pct(ok / judged) : '-',
          lexical: pct(mean(rs.filter((r) => r.claims).map((r) => r.lexical))),
          recent: frac(fresh.filter((r) => r.recent).length, fresh.length),
          medianPixelSecs: median(rs.map((r) => r.pixelSecs)),
          maxPixelSecs: Math.max(0, ...rs.map((r) => r.pixelSecs)),
          medianPages: median(rs.map((r) => r.pages)),
          medianSites: median(rs.map((r) => r.sites)),
          shape: frac(rs.filter((r) => r.shape).length, rs.filter((r) => r.shape !== null).length),
          shapeOrSaid: frac(
            rs.filter((r) => r.shape || r.shapeSaid).length,
            rs.filter((r) => r.shape !== null).length,
          ),
        };
      }
      const once = rows.filter((r) => r.way === 'lite');
      const routing = `routed to research ${frac(once.filter((r) => r.routed === 'do:research').length, once.length)}, deep set ${frac(once.filter((r) => r.deepPicked).length, once.filter((r) => r.routed === 'do:research').length)}`;
      const f = (m: Record<string, string | number>) =>
        `coverage ${m.coverage}, citations ${m.cited} (${m.citedPct}; lexical ${m.lexical}), recent ${m.recent}, Pixel time median ${m.medianPixelSecs} s max ${m.maxPixelSecs} s, pages ${m.medianPages}, sites ${m.medianSites}, answer shape held ${m.shape} (held or said what is missing ${m.shapeOrSaid})`;
      return {
        line: `deep research ${rows.filter((r) => r.way === 'deep').length} cases: lite ${f(sum.lite)} | deep ${f(sum.deep)} | ${routing}`,
        result: {
          summary: sum,
          routing,
          rows,
          log: rows.map(
            (r) =>
              `deep-row ${JSON.stringify({ ...r, text: r.text.slice(0, 900).replace(/\s+/g, ' ') })}`,
          ),
        },
      };
    });
  },
  6 * 3600_000,
);
