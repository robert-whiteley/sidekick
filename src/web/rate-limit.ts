/**
 * Polite requests without identifying anyone. Wikimedia allows a client that sends no contact
 * details 10 requests a minute per IP (2026 limits); the app's User-Agent names only the app, so
 * every phone keeps under that with one shared per-minute window for all Wikimedia requests
 * (quick lookups and research alike). Any server's "too many requests" (429, or 503 with
 * Retry-After) gets up to MAX_RETRIES waits-and-retries, backing off, while the wait fits the
 * request's time limit. DuckDuckGo has its own windows and a cool-down (below). Tested in
 * __tests__/rate-limit-test.ts.
 */

/** One under Wikimedia's 10 a minute, to leave room for clock drift between phone and server. */
export const WIKIMEDIA_PER_MIN = 9;
export const RATE_WINDOW_MS = 60_000;
/** Wait used after a 429 without a Retry-After header. */
export const DEFAULT_RETRY_MS = 1000;
/** Tries after the first "too many requests" (each only when its wait fits the time limit). */
export const MAX_RETRIES = 2;

/**
 * DuckDuckGo's result pages (html and lite) have no published limit; they answer too many or too
 * fast requests from one address with a 202 page asking to pick the ducks (an "anomaly" check).
 * So: 5 page requests a minute for the whole phone, never two inside 2 s, and after a 202 no
 * more page requests for 10 minutes (the Instant Answer API, a separate host, is unaffected and
 * gets 20 a minute). Nothing else is done about the check: it is never solved or got around.
 */
export const DDG_PAGES_PER_MIN = 5;
export const DDG_API_PER_MIN = 20;
export const DDG_MIN_GAP_MS = 2000;
export const DDG_COOLDOWN_MS = 10 * 60_000;

export function isDuckDuckGoPage(url: string): boolean {
  try {
    return /^(html|lite)\.duckduckgo\.com$/i.test(new URL(url).hostname);
  } catch {
    return false;
  }
}

export function isDuckDuckGoApi(url: string): boolean {
  try {
    return new URL(url).hostname.toLowerCase() === 'api.duckduckgo.com';
  } catch {
    return false;
  }
}

export function isWikimedia(url: string): boolean {
  try {
    const host = new URL(url).hostname.toLowerCase();
    return /(^|\.)(wikipedia|wikimedia|wikidata|mediawiki|wiktionary|wikinews|wikivoyage)\.org$/.test(
      host,
    );
  } catch {
    return false;
  }
}

/** At most [limit] requests in any [windowMs]. */
export class RateWindow {
  private times: number[] = [];
  constructor(
    readonly limit: number,
    readonly windowMs: number,
    private clock: () => number = Date.now,
  ) {}
  private prune() {
    const since = this.clock() - this.windowMs;
    this.times = this.times.filter((t) => t > since);
  }
  /** Requests still allowed right now. */
  left(): number {
    this.prune();
    return Math.max(0, this.limit - this.times.length);
  }
  /** How long until the next request is allowed (0 = now). */
  waitMs(): number {
    this.prune();
    if (this.times.length < this.limit) return 0;
    return Math.max(0, this.times[this.times.length - this.limit] + this.windowMs - this.clock());
  }
  /** How long until [n] requests in a row are allowed (0 = now). */
  waitForMs(n: number): number {
    this.prune();
    const over = this.times.length - Math.max(0, this.limit - n);
    if (over <= 0) return 0;
    return Math.max(0, this.times[over - 1] + this.windowMs - this.clock());
  }
  take() {
    this.times.push(this.clock());
  }
  reset() {
    this.times = [];
    this.coolUntil = 0;
    this.lastAt = 0;
  }
  private coolUntil = 0;
  private lastAt = 0;
  /** No request for [ms] from now (the site asked us to slow down). */
  cool(ms: number) {
    this.coolUntil = Math.max(this.coolUntil, this.clock() + ms);
  }
  /** Whether a cool-down is running. */
  cooling(): boolean {
    return this.clock() < this.coolUntil;
  }
  /** Like waitMs, also keeping [gapMs] since the last taken request and any cool-down. */
  waitWithGapMs(gapMs: number): number {
    const gap = this.lastAt ? this.lastAt + gapMs - this.clock() : 0;
    return Math.max(this.waitMs(), gap, this.coolUntil - this.clock(), 0);
  }
  /** take(), remembering when, for the gap. */
  takeNow() {
    this.take();
    this.lastAt = this.clock();
  }
}

/** The one window every Wikimedia request on this phone goes through. */
export const wikimedia = new RateWindow(WIKIMEDIA_PER_MIN, RATE_WINDOW_MS);
/** DuckDuckGo's result pages, and its Instant Answer API. */
export const duckduckgoPages = new RateWindow(DDG_PAGES_PER_MIN, RATE_WINDOW_MS);
export const duckduckgoApi = new RateWindow(DDG_API_PER_MIN, RATE_WINDOW_MS);

/** Retry-After as milliseconds: seconds ("5") or an HTTP date. Null when missing or unreadable. */
export function retryAfterMs(header: string | null | undefined, now = Date.now()): number | null {
  if (!header) return null;
  const s = header.trim();
  if (/^\d+$/.test(s)) return Number(s) * 1000;
  const t = Date.parse(s);
  return Number.isNaN(t) ? null : Math.max(0, t - now);
}

const realSleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

export type PoliteOptions = {
  /** Give up (null) rather than wait past this time (ms since epoch). */
  deadline: number;
  sleep?: (ms: number) => Promise<void>;
  clock?: () => number;
  window?: RateWindow;
};

/**
 * [doFetch] (the private request of net.ts) with the Wikimedia window and retries (backing off) after "too many requests". Null when the
 * request would have to wait past [deadline] (the caller treats it as no result).
 */
export async function politeFetch<I>(
  doFetch: (url: string, init: I) => Promise<Response>,
  url: string,
  init: I,
  opts: PoliteOptions,
): Promise<Response | null> {
  const sleep = opts.sleep ?? realSleep;
  const clock = opts.clock ?? Date.now;
  const page = isDuckDuckGoPage(url);
  const win = isWikimedia(url)
    ? (opts.window ?? wikimedia)
    : page
      ? (opts.window ?? duckduckgoPages)
      : isDuckDuckGoApi(url)
        ? (opts.window ?? duckduckgoApi)
        : null;
  const turn = async () => {
    if (!win) return true;
    const w = page ? win.waitWithGapMs(DDG_MIN_GAP_MS) : win.waitMs();
    if (clock() + w > opts.deadline) return false;
    if (w) await sleep(w);
    if (page) win.takeNow();
    else win.take();
    return true;
  };
  // Other sites go straight out (no await first, so the caller's timeout covers the request).
  if (win && !(await turn())) return null;
  let res = await doFetch(url, init);
  // The anomaly check: stop asking this host's pages for a while, and use the other sources.
  if (page && win && res.status === 202) {
    win.cool(DDG_COOLDOWN_MS);
    return res;
  }
  // Backs off: Retry-After when the server gives one, else DEFAULT_RETRY_MS doubling each time.
  for (let tries = 0; tries < MAX_RETRIES; tries++) {
    const busy = res.status === 429 || (res.status === 503 && !!res.headers?.get?.('retry-after'));
    if (!busy) return res;
    const wait =
      retryAfterMs(res.headers?.get?.('retry-after'), clock()) ?? DEFAULT_RETRY_MS * 2 ** tries;
    if (clock() + wait > opts.deadline) return res;
    await sleep(wait);
    if (!(await turn())) return res;
    res = await doFetch(url, init);
  }
  return res;
}
