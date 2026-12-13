import { chooseReads, searchesWithin } from '@/web/research-logic';
import {
  isWikimedia,
  politeFetch,
  RateWindow,
  retryAfterMs,
  WIKIMEDIA_PER_MIN,
} from '@/web/rate-limit';

function fakeClock(start = 1_000_000) {
  let t = start;
  return {
    now: () => t,
    sleep: jest.fn(async (ms: number) => {
      t += ms;
    }),
  };
}
const ok = (status = 200, headers: Record<string, string> = {}) =>
  ({
    status,
    ok: status < 300,
    headers: { get: (k: string) => headers[k.toLowerCase()] ?? null },
  }) as unknown as Response;

test('Wikimedia hosts', () => {
  expect(isWikimedia('https://en.wikipedia.org/w/api.php?x')).toBe(true);
  expect(isWikimedia('https://commons.wikimedia.org/x')).toBe(true);
  expect(isWikimedia('https://api.duckduckgo.com/?q=x')).toBe(false);
  expect(isWikimedia('https://notwikipedia.org.evil.com/')).toBe(false);
  expect(isWikimedia('not a url')).toBe(false);
});

test('the window allows the limit per minute, then says how long to wait', () => {
  const c = fakeClock();
  const w = new RateWindow(3, 60_000, c.now);
  for (let i = 0; i < 3; i++) {
    expect(w.waitMs()).toBe(0);
    w.take();
    c.sleep(1000);
  }
  expect(w.left()).toBe(0);
  expect(w.waitMs()).toBe(57_000); // the first request ages out 60 s after it was made
  c.sleep(57_000);
  expect(w.left()).toBe(1);
});

test('how long until several requests in a row are allowed', () => {
  const c = fakeClock();
  const w = new RateWindow(3, 60_000, c.now);
  expect(w.waitForMs(3)).toBe(0);
  w.take(); // at 0 s
  c.sleep(10_000);
  w.take(); // at 10 s
  c.sleep(10_000);
  expect(w.waitForMs(1)).toBe(0);
  expect(w.waitForMs(2)).toBe(40_000); // the first ages out at 60 s
  expect(w.waitForMs(3)).toBe(50_000); // both at 70 s
});

test('Wikimedia limit stays under the 10 a minute allowed without contact details', () => {
  expect(WIKIMEDIA_PER_MIN).toBeLessThan(10);
});

test('Retry-After: seconds or a date', () => {
  expect(retryAfterMs('5')).toBe(5000);
  expect(
    retryAfterMs('Thu, 26 Nov 2026 10:00:10 GMT', Date.parse('Thu, 26 Nov 2026 10:00:00 GMT')),
  ).toBe(10_000);
  expect(retryAfterMs(null)).toBeNull();
  expect(retryAfterMs('soon')).toBeNull();
});

describe('politeFetch', () => {
  const W = 'https://en.wikipedia.org/w/api.php?q=x';
  test('waits for a Wikimedia slot when it fits the deadline, else gives up without sending', async () => {
    const c = fakeClock();
    const win = new RateWindow(2, 60_000, c.now);
    const f = jest.fn(async () => ok());
    const opts = { clock: c.now, sleep: c.sleep, window: win };
    await politeFetch(f as unknown as typeof fetch, W, {}, { ...opts, deadline: c.now() + 5000 });
    await politeFetch(f as unknown as typeof fetch, W, {}, { ...opts, deadline: c.now() + 5000 });
    // Third within the minute: 60 s to wait, more than the 5 s allowed → null, nothing sent.
    expect(
      await politeFetch(f as unknown as typeof fetch, W, {}, { ...opts, deadline: c.now() + 5000 }),
    ).toBeNull();
    expect(f).toHaveBeenCalledTimes(2);
    // With time to spare it waits, then sends.
    const r = await politeFetch(
      f as unknown as typeof fetch,
      W,
      {},
      {
        ...opts,
        deadline: c.now() + 120_000,
      },
    );
    expect(r?.status).toBe(200);
    expect(c.sleep).toHaveBeenCalledWith(60_000);
    expect(f).toHaveBeenCalledTimes(3);
  });

  test('other sites are not limited', async () => {
    const c = fakeClock();
    const win = new RateWindow(1, 60_000, c.now);
    const f = jest.fn(async () => ok());
    for (let i = 0; i < 5; i++)
      await politeFetch(
        f as unknown as typeof fetch,
        'https://example.org/',
        {},
        {
          clock: c.now,
          sleep: c.sleep,
          window: win,
          deadline: c.now() + 1000,
        },
      );
    expect(f).toHaveBeenCalledTimes(5);
    expect(win.left()).toBe(1);
  });

  test('429 with Retry-After: waits and retries, at most MAX_RETRIES', async () => {
    const c = fakeClock();
    const win = new RateWindow(9, 60_000, c.now);
    const f = jest
      .fn()
      .mockResolvedValueOnce(ok(429, { 'retry-after': '2' }))
      .mockResolvedValueOnce(ok(429, { 'retry-after': '2' }))
      .mockResolvedValueOnce(ok(429, { 'retry-after': '2' }));
    const r = await politeFetch(
      f as unknown as typeof fetch,
      W,
      {},
      {
        clock: c.now,
        sleep: c.sleep,
        window: win,
        deadline: c.now() + 10_000,
      },
    );
    expect(c.sleep).toHaveBeenCalledWith(2000);
    expect(f).toHaveBeenCalledTimes(3); // MAX_RETRIES (2), then no more
    expect(r?.status).toBe(429);
    expect(win.left()).toBe(6); // every try counted
  });

  test('a wait longer than the deadline is not taken', async () => {
    const c = fakeClock();
    const f = jest.fn(async () => ok(429, { 'retry-after': '30' }));
    const r = await politeFetch(
      f as unknown as typeof fetch,
      'https://example.org/',
      {},
      {
        clock: c.now,
        sleep: c.sleep,
        deadline: c.now() + 4000,
      },
    );
    expect(r?.status).toBe(429);
    expect(f).toHaveBeenCalledTimes(1);
    expect(c.sleep).not.toHaveBeenCalled();
  });

  test('503 without Retry-After is not retried; 429 without it backs off from 1 s', async () => {
    const c = fakeClock();
    const f = jest.fn().mockResolvedValueOnce(ok(503)).mockResolvedValue(ok());
    await politeFetch(
      f as unknown as typeof fetch,
      'https://example.org/',
      {},
      {
        clock: c.now,
        sleep: c.sleep,
        deadline: c.now() + 9000,
      },
    );
    expect(f).toHaveBeenCalledTimes(1);
    const g = jest.fn().mockResolvedValueOnce(ok(429)).mockResolvedValue(ok());
    const r = await politeFetch(
      g as unknown as typeof fetch,
      'https://example.org/',
      {},
      {
        clock: c.now,
        sleep: c.sleep,
        deadline: c.now() + 9000,
      },
    );
    expect(c.sleep).toHaveBeenCalledWith(1000);
    expect(r?.status).toBe(200);
    const h = jest
      .fn()
      .mockResolvedValueOnce(ok(429))
      .mockResolvedValueOnce(ok(429))
      .mockResolvedValue(ok());
    c.sleep.mockClear();
    const r2 = await politeFetch(
      h as unknown as typeof fetch,
      'https://example.org/',
      {},
      { clock: c.now, sleep: c.sleep, deadline: c.now() + 9000 },
    );
    expect(c.sleep.mock.calls.map((x: number[]) => x[0])).toEqual([1000, 2000]);
    expect(r2?.status).toBe(200);
  });
});

describe('research fits the Wikimedia budget', () => {
  test('searches are trimmed to leave room for reading articles', () => {
    expect(searchesWithin(4, 9)).toBe(3); // 3 searches × 2 + 3 articles = 9
    expect(searchesWithin(4, 20)).toBe(4);
    expect(searchesWithin(4, 2)).toBe(1); // always at least one (other sources still answer)
  });
  test('reads take Wikipedia pages only while the budget lasts', () => {
    const order = ['w1', 'w2', 'x1', 'w3', 'x2', 'w4', 'x3', 'x4'];
    const isWiki = (s: string) => s.startsWith('w');
    expect(chooseReads(order, 6, 2, isWiki)).toEqual(['w1', 'w2', 'x1', 'x2', 'x3', 'x4']);
    expect(chooseReads(order, 6, 9, isWiki)).toEqual(['w1', 'w2', 'x1', 'w3', 'x2', 'w4']);
    expect(chooseReads(order, 6, 0, isWiki)).toEqual(['x1', 'x2', 'x3', 'x4']);
  });
});

describe('DuckDuckGo result pages', () => {
  const { isDuckDuckGoPage, duckduckgoPages } = jest.requireActual('@/web/rate-limit');
  it('recognises the page hosts, not the Instant Answer API', () => {
    expect(isDuckDuckGoPage('https://html.duckduckgo.com/html/?q=x')).toBe(true);
    expect(isDuckDuckGoPage('https://lite.duckduckgo.com/lite/')).toBe(true);
    expect(isDuckDuckGoPage('https://api.duckduckgo.com/?q=x')).toBe(false);
  });
  it('keeps 2 s between pages, and stops for 10 minutes after the check page (202)', async () => {
    duckduckgoPages.reset();
    const c = fakeClock();
    const win = new RateWindow(5, 60_000, c.now);
    const doFetch = jest
      .fn()
      .mockResolvedValueOnce(ok(200))
      .mockResolvedValueOnce(ok(202))
      .mockResolvedValue(ok(200));
    const opts = { deadline: c.now() + 60_000, sleep: c.sleep, clock: c.now, window: win };
    await politeFetch(doFetch, 'https://html.duckduckgo.com/html/?q=a', {}, opts);
    await politeFetch(doFetch, 'https://html.duckduckgo.com/html/?q=b', {}, opts);
    expect(c.sleep).toHaveBeenCalledWith(2000);
    // cooling: the next page request would wait 10 minutes, past the deadline: nothing is sent
    const r = await politeFetch(doFetch, 'https://html.duckduckgo.com/html/?q=c', {}, opts);
    expect(r).toBeNull();
    expect(doFetch).toHaveBeenCalledTimes(2);
  });
});
