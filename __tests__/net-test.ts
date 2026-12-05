/**
 * The one request wrapper (src/web/net.ts): what every web request carries, and what it never
 * does.
 */
import { encodeUtf8, privateFetch, privateInit, readCapped, USER_AGENT } from '@/web/net';

describe('a private request', () => {
  it('sends no cookies, no referrer, the fixed app name and no language list', () => {
    const init = privateInit({ headers: { Accept: 'text/html' } });
    expect(init.credentials).toBe('omit');
    expect(init.referrer).toBe('');
    expect(init.referrerPolicy).toBe('no-referrer');
    expect(init.headers).toEqual({
      Accept: 'text/html',
      'User-Agent': USER_AGENT,
      'Accept-Language': '*',
    });
  });

  it('names the app only: no version of the phone, no address, no id', () => {
    expect(USER_AGENT).toBe('SidekickApp/1.0 (on-device assistant app)');
    expect(USER_AGENT).not.toMatch(/android|iphone|ios|pixel|build|@|https?:/i);
  });

  it('refuses headers that could carry something about the user', () => {
    for (const h of [
      'Cookie',
      'Referer',
      'X-Device-Id',
      'Authorization',
      'From',
      'X-Forwarded-For',
    ])
      expect(() => privateInit({ headers: { [h]: 'x' } })).toThrow(/not allowed/);
  });

  it("a caller's own User-Agent is replaced by the fixed one", () => {
    const init = privateInit({ headers: { 'user-agent': 'Mozilla/5.0 (Pixel 9)' } });
    expect(init.headers).toEqual({ 'User-Agent': USER_AGENT, 'Accept-Language': '*' });
  });

  it('goes out through the given fetch with those settings', async () => {
    const doFetch = jest.fn(async () => ({ ok: true }) as Response);
    await privateFetch('https://example.org/a', { headers: { Accept: '*/*' } }, doFetch);
    expect(doFetch).toHaveBeenCalledTimes(1);
    const [url, init] = doFetch.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe('https://example.org/a');
    expect(init.credentials).toBe('omit');
  });
});

describe('reading a reply up to a limit', () => {
  const streamOf = (chunks: Uint8Array[]) => {
    let i = 0;
    let cancelled = false;
    return {
      res: {
        body: {
          getReader: () => ({
            read: async () =>
              i < chunks.length ? { done: false, value: chunks[i++] } : { done: true },
            cancel: async () => {
              cancelled = true;
            },
          }),
        },
      } as unknown as Response,
      read: () => i,
      cancelled: () => cancelled,
    };
  };

  it('stops downloading at the limit and says the body was longer', async () => {
    const s = streamOf([new Uint8Array(600), new Uint8Array(600), new Uint8Array(600)]);
    const r = await readCapped(s.res, 1000);
    expect(r.bytes.length).toBe(1000);
    expect(r.truncated).toBe(true);
    expect(s.read()).toBe(2);
    expect(s.cancelled()).toBe(true);
  });

  it('a body within the limit is whole', async () => {
    const s = streamOf([encodeUtf8('héllo '), encodeUtf8('wörld')]);
    const r = await readCapped(s.res, 1000);
    expect(r.truncated).toBe(false);
    expect(Buffer.from(r.bytes).toString('utf8')).toBe('héllo wörld');
  });

  it('a handler that has enough stops the download', async () => {
    const s = streamOf([new Uint8Array(10), new Uint8Array(10), new Uint8Array(10)]);
    const seen: number[] = [];
    await readCapped(s.res, 1000, (c) => {
      seen.push(c.length);
      return false;
    });
    expect(seen).toEqual([10]);
    expect(s.read()).toBe(1);
  });
});
