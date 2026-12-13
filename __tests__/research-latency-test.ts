/**
 * How soon research starts writing its report: the searches and page reads no longer wait for
 * each other or for the model's plan (phone, 1 Dec: 28-38 s before a research answer was spoken).
 * Delays are the phone's, scaled down 50 times (a plan pass ~6 s, a search ~1.5 s, a page ~2.5 s).
 * The clock is jest's fake one, so a loaded CI runner can't reorder them (PR #423: the third early
 * read started after the plan was in).
 */
import { EARLY_READS, plannedWithin, ReadPlan, searchesWithin } from '@/web/research-logic';
import type { WebSource } from '@/web/lookup-logic';

jest.mock('expo-network', () => ({ getNetworkStateAsync: jest.fn() }));
jest.mock('@/memory/store', () => ({ listSpeakers: jest.fn() }));
jest.mock('@/engine/settings', () => ({ getSettings: jest.fn() }));
jest.mock('@/engine/prompts', () => ({ SYSTEM_PROMPT: 'sys' }));
jest.mock('@/engine/llm', () => ({ askLlm: jest.fn(), ensureLlm: jest.fn() }));

// eslint-disable-next-line import/first
import { research, type ResearchDeps } from '@/web/research';

const SCALE = 50;
const PLAN_MS = 6000;
const SEARCH_MS = 1500;
const READ_MS = 2500;
const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms / SCALE));
const src = (url: string): WebSource => ({ name: 'Web', title: url, url, text: `snippet ${url}` });

function phoneDeps(news = false) {
  const t0 = Date.now();
  const events: { what: string; at: number; q?: string }[] = [];
  let searching = 0;
  let mostAtOnce = 0;
  const mark = (what: string, q?: string) =>
    events.push({ what, at: (Date.now() - t0) * SCALE, q });
  const deps: ResearchDeps = {
    enabled: () => true,
    online: async () => true,
    knownNames: async () => [],
    ask: async (prompt, _max, onText) => {
      if (prompt.includes('Plan web research')) {
        mark('plan start');
        await sleep(PLAN_MS);
        mark('plan end');
        return '{"queries":["moon base plans","moon base water ice","moon base launch costs"]}';
      }
      mark('write start');
      onText?.('Report [1].');
      return 'Report [1] [2].';
    },
    search: async (q) => {
      mark('search start', q);
      mostAtOnce = Math.max(mostAtOnce, ++searching);
      await sleep(SEARCH_MS);
      searching--;
      mark('search end', q);
      const slug = q.replace(/\W+/g, '-');
      return [0, 1, 2].map((k) => src(`https://site${k}.example/${slug}`));
    },
    read: async (s) => {
      mark('read start', s.url);
      await sleep(READ_MS);
      return `Moon base ${s.url} plans water ice launch costs and the crew.`;
    },
    searxUrl: () => '',
    feeds: () => [],
    now: () => new Date('2026-12-07T10:00:00Z'),
    wikiLeft: () => 9,
    wikiWaitMs: () => 0,
  };
  return { deps, events, mostAtOnce: () => mostAtOnce, news };
}

/** Runs research on the fake clock, a scaled millisecond at a time, until it settles. */
async function onFakeClock<T>(run: Promise<T>): Promise<T> {
  let done = false;
  const out = run.finally(() => {
    done = true;
  });
  for (let n = 0; !done; n++) {
    if (n > 100_000) throw new Error('research never settled on the fake clock');
    await jest.advanceTimersByTimeAsync(1);
  }
  return out;
}

const at = (events: { what: string; at: number }[], what: string) =>
  events.find((e) => e.what === what)?.at ?? NaN;

beforeEach(() => jest.useFakeTimers());
afterEach(() => jest.useRealTimers());

test('the request is searched and its pages read while the model plans', async () => {
  const p = phoneDeps();
  await onFakeClock(research('Research moon base', () => {}, undefined, p.deps));
  const planEnd = at(p.events, 'plan end');
  const before = p.events.filter((e) => e.at < planEnd);
  expect(before.filter((e) => e.what === 'search start').map((e) => e.q)).toEqual(['moon base']);
  // Its first pages are being read before the plan is in, at most EARLY_READS of them.
  expect(before.filter((e) => e.what === 'read start')).toHaveLength(EARLY_READS);
});

test("the plan's searches run at once, and their pages are read as each one answers", async () => {
  const p = phoneDeps();
  const r = await onFakeClock(research('Research moon base', () => {}, undefined, p.deps));
  expect(r.queries).toHaveLength(4);
  expect(p.mostAtOnce()).toBe(3);
  // Six pages in all, every search read.
  const reads = p.events.filter((e) => e.what === 'read start');
  expect(reads).toHaveLength(6);
  const slugs = reads.map((e) => e.q?.split('/').pop());
  for (const q of r.queries) expect(slugs).toContain(q.replace(/\W+/g, '-'));
  // The report starts after the plan, one search and one round of reads (main: the plan, 3
  // searches one after another, then two rounds of reads: about 16 s on these delays).
  const write = at(p.events, 'write start');
  expect(write).toBeLessThan(PLAN_MS + SEARCH_MS + READ_MS + 1500);
  console.log(`[research-latency] report pass starts ${Math.round(write)} ms (phone delays)`);
});

test('news searches still go one after another (GDELT: one request per 5 s)', async () => {
  const p = phoneDeps(true);
  await onFakeClock(research('Research moon base news', () => {}, undefined, p.deps, true));
  expect(p.mostAtOnce()).toBe(1);
});

describe('ReadPlan', () => {
  it('tries a list of wishes best first and falls back to any result', () => {
    const plan = new ReadPlan<string>(6);
    plan.add(['wiki-off', 'site-on', 'wiki-on'], 0, () => false);
    const on = (x: string) => x.endsWith('-on');
    const site = (x: string) => x.startsWith('site');
    expect(plan.next(9, 9, [(x) => on(x) && site(x), on])).toBe('site-on');
    expect(plan.next(9, 9, [(x) => on(x) && site(x), on])).toBe('wiki-on');
    expect(plan.next(9, 9, [on])).toBe('wiki-off');
  });

  const isWiki = (x: string) => x.startsWith('w');
  test('the order reads waited for: first results of each search, then the second', () => {
    const plan = new ReadPlan<string>(6);
    plan.add(['a1', 'a2', 'a3'], 0, isWiki);
    plan.add(['b1', 'b2'], 1, isWiki);
    const got: string[] = [];
    for (let x = plan.next(9, 9); x; x = plan.next(9, 9)) got.push(x);
    expect(got).toEqual(['a1', 'b1', 'a2', 'b2', 'a3']);
  });
  test('a cap per search while the plan is out, Wikipedia only within the budget', () => {
    const plan = new ReadPlan<string>(6);
    plan.add(['w1', 'a2', 'a3'], 0, isWiki);
    expect(plan.next(2, 0)).toBe('a2');
    expect(plan.next(2, 0)).toBe('a3');
    expect(plan.next(2, 5)).toBe(null); // capped at 2 for search 0
    expect(plan.next(3, 5)).toBe('w1');
    expect(plan.wikiReads).toBe(1);
    expect(plan.left()).toEqual([]);
  });
  test('at most max pages; the rest is left for snippets', () => {
    const plan = new ReadPlan<string>(1);
    plan.add(['a1', 'a2'], 0, isWiki);
    expect(plan.next(9, 9)).toBe('a1');
    expect(plan.next(9, 9)).toBe(null);
    expect(plan.left()).toEqual(['a2']);
  });
});

test('Wikipedia pages read early count towards the room kept for reads', () => {
  // 9 a minute: the early search (2) and its three Wikipedia reads (3) leave 4; the plan still gets
  // two searches (with nothing searched early it got three, 6 + 3 reads).
  expect(plannedWithin(4, 4, 3)).toBe(2);
  expect(searchesWithin(4, 9)).toBe(3);
});
