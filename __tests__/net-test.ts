/**
 * The one request wrapper (src/web/net.ts): what every web request carries, and what it never
 * does.
 */
import {
  encodeUtf8,
  privateFetch,
  privateInit,
  readCapped,
  signedInFetch,
  USER_AGENT,
} from '@/web/net';

declare const __dirname: string;
const fs = jest.requireActual<{ readFileSync: (p: string, e: string) => string }>('fs');
const read = (p: string) => fs.readFileSync(`${__dirname}/../${p}`, 'utf8');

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

describe('a signed-in request', () => {
  it('adds only the access token to the same stripped request', async () => {
    const seen: RequestInit[] = [];
    const doFetch = async (_u: string, init?: RequestInit) => {
      seen.push(init!);
      return { ok: true, status: 200 } as Response;
    };
    await signedInFetch('https://tasks.googleapis.com/x', 'tok', {}, doFetch);
    expect(seen[0].credentials).toBe('omit');
    expect(seen[0].referrerPolicy).toBe('no-referrer');
    expect(seen[0].headers).toEqual({
      'User-Agent': USER_AGENT,
      'Accept-Language': '*',
      Authorization: 'Bearer tok',
    });
  });
});

describe('requests made outside JavaScript', () => {
  it('Android model downloads name the app only, not the phone', () => {
    const kt = read(
      'modules/sidekick-native/android/src/main/java/dev/sidekick/engine/Downloads.kt',
    );
    expect(kt).toContain(`const val DOWNLOAD_USER_AGENT = "${USER_AGENT}"`);
    expect(kt).toContain('.addRequestHeader("User-Agent", DOWNLOAD_USER_AGENT)');
    expect(kt).toContain('conn.setRequestProperty("User-Agent", DOWNLOAD_USER_AGENT)');
  });

  it('quick fixes send no install id, no crash text and the app-only name', () => {
    const app = JSON.parse(read('app.json'));
    expect(app.expo.updates.requestHeaders).toEqual({
      'EAS-Client-ID': '00000000-0000-0000-0000-000000000000',
      'Expo-Fatal-Error': '',
      'User-Agent': USER_AGENT,
      'Accept-Language': '*',
    });
  });

  it("Expo's library still applies those headers after its own", () => {
    // If a new version of the library changes the order, the install id would be sent again.
    const order = (src: string, own: string, ours: string) => {
      const a = src.lastIndexOf(own);
      expect(a).toBeGreaterThan(-1);
      expect(src.indexOf(ours, a)).toBeGreaterThan(a);
    };
    order(
      read(
        'node_modules/expo-updates/android/src/main/java/expo/modules/updates/loader/FileDownloader.kt',
      ),
      '"Expo-Fatal-Error"',
      'configuration.requestHeaders',
    );
    order(
      read('node_modules/expo-updates/ios/EXUpdates/AppLoader/FileDownloader.swift'),
      'forHTTPHeaderField: "Expo-Fatal-Error"',
      'config.requestHeaders',
    );
  });
});
