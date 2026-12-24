/**
 * The one way a web request leaves the phone. Every request is stripped to what it needs: no
 * cookies kept or sent, no referrer, a fixed User-Agent that names only the app (the same on
 * every phone), no language list, and only the few headers on the list below. A header that is
 * not on the list throws, so a new one has to be added here on purpose. Tested in
 * __tests__/net-test.ts.
 */
import { mayGoOut, riskRead, riskShut } from '@/engine/outward-gate';

import { USER_AGENT } from './lookup-logic';
import { trackedFetch } from './reachability';

export { USER_AGENT };

/** Request headers a caller may set (lower case). */
const ALLOWED_HEADERS = new Set([
  'accept',
  // Wikimedia asks API clients to name themselves here too (the same app-only text).
  'api-user-agent',
  // Body type of a request that sends something.
  'content-type',
  // "Only if it changed": the date or tag the same server gave last time.
  'if-modified-since',
  'if-none-match',
  // Part of a file.
  'range',
]);

export type PrivateInit = {
  method?: string;
  headers?: Record<string, string>;
  body?: BodyInit | null;
  signal?: AbortSignal | null;
  /** 'manual': the caller follows redirects itself, checking each address. */
  redirect?: 'follow' | 'manual';
};

export type Fetch = (url: string, init?: RequestInit) => Promise<Response>;

/** [init] as it is sent: credentials and referrer off, the fixed User-Agent, checked headers. */
export function privateInit(init: PrivateInit = {}): RequestInit {
  const headers: Record<string, string> = {};
  for (const [name, value] of Object.entries(init.headers ?? {})) {
    const key = name.toLowerCase();
    // The app's own name is always sent as below; a caller repeating it is fine.
    if (key === 'user-agent') continue;
    if (!ALLOWED_HEADERS.has(key)) throw new Error(`header not allowed: ${name}`);
    headers[name] = value;
  }
  headers['User-Agent'] = USER_AGENT;
  // iPhone adds the phone's language list by itself unless one is given: "any" says nothing.
  headers['Accept-Language'] = '*';
  const out: RequestInit = {
    method: init.method ?? 'GET',
    headers,
    credentials: 'omit',
    referrer: '',
    referrerPolicy: 'no-referrer',
    redirect: init.redirect ?? 'follow',
  };
  if (init.body != null) out.body = init.body;
  if (init.signal) out.signal = init.signal;
  return out;
}

/** [s] with its %-codes read, for the words in it. */
const readable = (s: string) => {
  try {
    return decodeURIComponent(s.replace(/\+/g, ' '));
  } catch {
    return s;
  }
};

/**
 * A request with nothing about the user or the phone on it (see the top of this file). None is sent
 * while the request being answered is a declined one, nor one whose address or body carries a
 * declined person's name (outward-gate.ts).
 */
export function privateFetch(
  url: string,
  init: PrivateInit = {},
  doFetch: Fetch = fetch as unknown as Fetch,
): Promise<Response> {
  // A message is being read for a person at risk: not before that has answered.
  const reading = riskRead();
  if (reading) return reading.then(() => privateFetch(url, init, doFetch));
  const said = [readable(url), typeof init.body === 'string' ? readable(init.body) : ''];
  if (!mayGoOut(...said)) return Promise.reject(new Error('not sent: the request was declined'));
  return trackedFetch(doFetch, url, privateInit(init));
}

/**
 * A request to a service the user signed in to themselves (their Google account, their own
 * smart-home box): the same stripped request, plus their access token, which that service needs
 * to act for them. Not counted in the shared view of whether the internet is reachable (a box on
 * the home network answers without it).
 */
export function signedInFetch(
  url: string,
  token: string,
  init: PrivateInit = {},
  doFetch: Fetch = fetch as unknown as Fetch,
): Promise<Response> {
  const reading = riskRead();
  if (reading) return reading.then(() => signedInFetch(url, token, init, doFetch));
  if (riskShut()) return Promise.reject(new Error('not sent: the message was not read'));
  const sent = privateInit(init);
  return doFetch(url, {
    ...sent,
    headers: { ...(sent.headers as Record<string, string>), Authorization: `Bearer ${token}` },
  });
}

/**
 * A response's body, at most [maxBytes] of it: read as it arrives where the phone can (the rest
 * is never downloaded), each piece handed to [onChunk] when given (then nothing is kept here;
 * answering false stops the download). [truncated] says the body was longer than the limit.
 */
export async function readCapped(
  res: Response,
  maxBytes: number,
  onChunk?: (chunk: Uint8Array) => boolean | void | Promise<boolean | void>,
): Promise<{ bytes: Uint8Array; size: number; truncated: boolean }> {
  const kept: Uint8Array[] = [];
  let size = 0;
  let truncated = false;
  let stopped = false;
  const take = async (chunk: Uint8Array) => {
    const room = maxBytes - size;
    const part = chunk.length > room ? chunk.subarray(0, Math.max(0, room)) : chunk;
    if (part.length < chunk.length) truncated = true;
    if (!part.length) return;
    size += part.length;
    // A handler that answers false has enough: the rest is not downloaded.
    if (onChunk) stopped = (await onChunk(part)) === false;
    else kept.push(part);
  };
  const reader = res.body?.getReader?.();
  if (reader) {
    try {
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        if (value) await take(value);
        if (stopped) break;
        if (truncated || size >= maxBytes) {
          // One more piece says whether there was more (a body of exactly the limit is whole).
          if (!truncated) truncated = !(await reader.read()).done;
          break;
        }
      }
    } finally {
      try {
        await reader.cancel();
      } catch {}
    }
  } else if (typeof res.arrayBuffer === 'function') {
    await take(new Uint8Array(await res.arrayBuffer()));
  } else {
    await take(encodeUtf8(await res.text()));
  }
  const bytes = new Uint8Array(onChunk ? 0 : size);
  let at = 0;
  for (const k of kept) {
    bytes.set(k, at);
    at += k.length;
  }
  return { bytes, size, truncated };
}

/** UTF-8 bytes of [s] (no TextEncoder on every phone engine). */
export function encodeUtf8(s: string): Uint8Array {
  const out: number[] = [];
  for (const ch of s) {
    const c = ch.codePointAt(0)!;
    if (c < 0x80) out.push(c);
    else if (c < 0x800) out.push(0xc0 | (c >> 6), 0x80 | (c & 63));
    else if (c < 0x10000) out.push(0xe0 | (c >> 12), 0x80 | ((c >> 6) & 63), 0x80 | (c & 63));
    else
      out.push(0xf0 | (c >> 18), 0x80 | ((c >> 12) & 63), 0x80 | ((c >> 6) & 63), 0x80 | (c & 63));
  }
  return Uint8Array.from(out);
}
