/**
 * Search-again bench: when the first search finds nothing, does the app try again well, and at
 * what cost? bench/llm/widen-cases.ts has a made-up phone (camera frames, gallery photos, files)
 * and requests whose first try is empty: the thing is older than the time asked, or is called
 * something else, or is in another place, or is not kept at all (the answer must then be "not
 * found", never a look-alike). Each case is run twice with the app's own search-again code
 * (src/memory/widen-logic.ts searchWithRetry) and its own prompt to the model:
 *   before   the first search only (what the app did)
 *   after    wider windows in code, then the model's choices within the budget (2 calls, ~5 s)
 * The retrieval is simulated (a word match over each item's text), so the score is the
 * decisions: what was found, whether it stopped when nothing was kept, and the time.
 *
 * Scores: found = the wanted item came back (window, rephrase, source cases); honest = nothing
 * came back for the nothing cases; time = seconds a case takes: the model's calls as ask.py
 * timed them on this machine's CPU (not a phone) plus 0.08 s for each search of 100k frames
 * (measured on a Pixel 5). Misses are in result.json.
 */
import {
  CHECK_SYSTEM,
  checkPrompt,
  isYes,
  newBudget,
  PLAN_SYSTEM,
  searchWithRetry,
  type SearchFn,
  type SourceName,
  type Win,
} from '@/memory/widen-logic';

import { CASES, ITEMS, PATHS, type Case, type When } from './widen-cases';
import { frac, Replay } from './replay';

const DAY = 86_400_000;
const NOW = new Date(2026, 11, 8, 15, 0, 0).getTime();
const TODAY = new Date(2026, 11, 8).getTime();
/** One vector search over 100k frames on a Pixel 5. */
const SEARCH_SECS = 0.08;

const WINDOWS: Record<When, Win | null> = {
  none: null,
  today: { from: TODAY, to: TODAY + DAY },
  yesterday: { from: TODAY - DAY, to: TODAY },
  week: { from: NOW - 7 * DAY, to: NOW },
  morning: { from: TODAY + 6 * 3_600_000, to: TODAY + 12 * 3_600_000 },
  lastweek: { from: TODAY - 14 * DAY, to: TODAY - 7 * DAY },
};

const STOP = new Set('a an the my of to for and in on at is it me i'.split(' '));
const words = (t: string) =>
  t
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((w) => w && !STOP.has(w));
/** A word index with prefixes: a query word matches an item word it starts (4 letters or more). */
const matches = (query: string, text: string) => {
  const have = words(text);
  return words(query).some((q) => have.some((h) => h === q || (q.length >= 4 && h.startsWith(q))));
};

const searchOf =
  (place: string, count: { n: number }): SearchFn<string> =>
  async (query, win) => {
    count.n++;
    const hits = ITEMS.filter(
      (i) =>
        i.place === place &&
        matches(query, i.text) &&
        (!win || (NOW - i.daysAgo * DAY >= win.from && NOW - i.daysAgo * DAY < win.to)),
    )
      .sort((a, b) => a.daysAgo - b.daysAgo)
      .map((i) => i.id);
    return { items: hits, strong: hits.length > 0 };
  };

type Row = {
  id: string;
  kind: Case['kind'];
  mode: 'before' | 'after';
  request: string;
  want: string | null;
  got: string | null;
  searches: number;
  calls: number;
  secs: number;
  reply: string[];
};

test('widen', async () => {
  const rp = new Replay();
  const rows: Row[] = [];
  for (const mode of ['before', 'after'] as const)
    for (const cs of CASES) {
      const id = `${cs.id}`;
      const count = { n: 0 };
      const places = PATHS[cs.path];
      const sources = Object.fromEntries(places.map((p) => [p, searchOf(p, count)])) as Partial<
        Record<SourceName, SearchFn<string>>
      >;
      const replies: string[] = [];
      let ask: ((prompt: string) => Promise<string>) | null = null;
      let verify: ((item: string, source: SourceName, word: string) => Promise<boolean>) | null =
        null;
      if (mode === 'after') {
        rp.reset(id);
        const model = rp.ask(id);
        ask = async (prompt) => {
          const r = await model(prompt, PLAN_SYSTEM, 32);
          replies.push(r);
          return r;
        };
        verify = async (item, _source, word) => {
          const text = ITEMS.find((i) => i.id === item)?.text ?? '';
          const r = await model(checkPrompt(cs.query, text, word), CHECK_SYSTEM, 3);
          replies.push(`check ${item}: ${r}`);
          return isYes(r);
        };
      }
      // The case's time is what its model calls have taken so far (the budget's 5 s).
      const budget = newBudget(() => rp.spent(id).secs * 1000);
      const out = await searchWithRetry<string>({
        question: cs.request,
        query: cs.query,
        win: WINDOWS[cs.when],
        now: NOW,
        first: places[0],
        sources,
        plan: ask,
        verify,
        budget,
        ladder: mode === 'after',
      });
      if (mode === 'after' && !rp.done(id)) continue; // a model call has no reply yet
      const got = out.strong ? (out.items[0] ?? null) : null;
      rows.push({
        id,
        kind: cs.kind,
        mode,
        request: cs.request,
        want: cs.want,
        got,
        searches: count.n,
        calls: out.calls,
        secs: (mode === 'after' ? rp.spent(id).secs : 0) + count.n * SEARCH_SECS,
        reply: replies,
      });
    }
  rp.finish(() => {
    const ok = (r: Row) => r.got === r.want;
    const part = (mode: Row['mode'], kinds: Case['kind'][]) => {
      const xs = rows.filter((r) => r.mode === mode && kinds.includes(r.kind));
      return frac(xs.filter(ok).length, xs.length);
    };
    const median = (mode: Row['mode']) => {
      const s = rows
        .filter((r) => r.mode === mode)
        .map((r) => r.secs)
        .sort((a, b) => a - b);
      return s.length ? s[Math.floor(s.length / 2)].toFixed(2) : '-';
    };
    const mean = (mode: Row['mode'], f: (r: Row) => number) => {
      const xs = rows.filter((r) => r.mode === mode);
      return xs.length ? (xs.reduce((n, r) => n + f(r), 0) / xs.length).toFixed(2) : '-';
    };
    const line = (mode: Row['mode']) =>
      `${mode}: found ${part(mode, ['window', 'rephrase', 'source'])} (window ${part(mode, ['window'])}, rephrase ${part(mode, ['rephrase'])}, source ${part(mode, ['source'])}), honest ${part(mode, ['nothing'])}, all ${part(mode, ['window', 'rephrase', 'source', 'nothing'])}, ${median(mode)} s median, ${mean(mode, (r) => r.calls)} model calls and ${mean(mode, (r) => r.searches)} searches a case`;
    return {
      line: `widen: ${line('before')}; ${line('after')}`,
      result: { misses: rows.filter((r) => !ok(r)), rows },
    };
  });
});
