/**
 * The in-app browser, the pure part. The person sees the search and the pages. Sidekick never
 * reads a search engine's results page, not even the one on screen: Google's terms forbid
 * automated access that breaks its machine-readable instructions and its robots.txt disallows
 * /search; DuckDuckGo answers automated clients with a bot challenge (docs/decisions/0016). It
 * reads a page the person opened from the results (an ordinary page of another site): at once
 * when they open one, or when they tap "Ask Sidekick about this page". This file decides:
 * - where the browser starts (the search words in the app's search engine, search-engine.ts);
 * - whether an address is an engine's results page, as a class of address (host and path), which
 *   is never read;
 * - which addresses the browser may load (web addresses only);
 * - how the text the browser hands back becomes the page Sidekick reads, within the same limits as
 *   a link the person shares (page-logic.ts), and the question that goes with it.
 * Tested in __tests__/browser-logic-test.ts.
 */
import { extractPage, PAGE_LIMITS, readableUrl, siteOf } from './page-logic';
import { searchUrl } from './search-engine';

/** The browser opens on the engine's results for [query]; only the search words are in the address. */
export const browserStartUrl = (query: string): string => searchUrl(query.trim());

/** Longest address the browser takes as a start (a longer one is not a search it made). */
const MAX_START_URL = 2000;

/**
 * The address the screen opens on: the one it was given when that is an ordinary web address, else
 * the search for [query], else nothing.
 */
export function startAddress(url: string | undefined, query: string | undefined): string | null {
  const u = (url ?? '').trim();
  if (u && u.length <= MAX_START_URL && /^https:\/\//i.test(u) && readableUrl(u)) return u;
  const q = (query ?? '').trim();
  return q ? browserStartUrl(q.slice(0, 300)) : null;
}

/** An address the browser may load: https or http web addresses on public hosts, no others. */
export const browsable = (url: string): boolean => /^https?:\/\//i.test(url) && readableUrl(url);

type Parts = { host: string; path: string; params: URLSearchParams };

function parts(url: string): Parts | null {
  const m = /^https?:\/\/([^/?#]*)([^?#]*)(?:\?([^#]*))?/i.exec(url.trim());
  if (!m) return null;
  const host = m[1].replace(/:\d*$/, '').toLowerCase().replace(/\.$/, '');
  let params: URLSearchParams;
  try {
    params = new URLSearchParams(m[3] ?? '');
  } catch {
    params = new URLSearchParams();
  }
  return { host, path: m[2] || '/', params };
}

const onHost = (host: string, name: string) => host === name || host.endsWith(`.${name}`);

/** Google's own country sites: google.com, google.co.uk, google.de, ... */
const isGoogle = (host: string) => /(^|\.)google\.(com?\.)?[a-z]{2,3}$/.test(host);

export type PageClass =
  /** An engine's list of results: the person opens one, then asks. */
  | 'results'
  /** An engine's "are you a robot", consent or error page: nothing to read. */
  | 'check'
  /** Any other page: can be asked about. */
  | 'page'
  /** Not a web page (blank, a file, an app link). */
  | 'none';

/**
 * What kind of page an address is. A results page is recognised by the engine's results host and
 * path (as a class, not a list of searches): Google /search on any Google country site, DuckDuckGo
 * (its home page with a search, /html and /lite), Bing /search, Brave Search /search, Ecosia
 * /search, Startpage /sp/search, Yahoo /search, Qwant with a q, Kagi /search, Yandex /search.
 */
export function pageClass(url: string): PageClass {
  const p = parts(url);
  if (!p) return 'none';
  const { host, path, params } = p;
  const q = params.has('q') || params.has('p') || params.has('query') || params.has('text');
  if (isGoogle(host)) {
    if (host.startsWith('consent.') || /^\/(sorry|recaptcha)\b/.test(path)) return 'check';
    if (/^\/(url|aclk|imgres)\b/.test(path)) return 'none';
    if (path === '/search' || path === '/search/') return 'results';
    if ((path === '/' || path === '/webhp') && params.has('q')) return 'results';
    return 'page';
  }
  if (onHost(host, 'duckduckgo.com')) {
    if (/^\/(anomaly|captcha)/.test(path)) return 'check';
    if (path.startsWith('/l/')) return 'none';
    if (path === '/html' || path === '/html/' || path === '/lite' || path === '/lite/')
      return 'results';
    if (path === '/' && params.has('q')) return 'results';
    // html. and lite. hosts: their home is the search form, a result list with a query.
    if (/^(html|lite)\./.test(host) && q) return 'results';
    return 'page';
  }
  if (onHost(host, 'bing.com'))
    return path === '/search' || path === '/search/' ? 'results' : 'page';
  if (host === 'search.brave.com') return path.startsWith('/search') ? 'results' : 'page';
  if (onHost(host, 'ecosia.org')) return path.startsWith('/search') ? 'results' : 'page';
  if (onHost(host, 'startpage.com'))
    return /^\/(sp|do)\/search\/?$/.test(path) ? 'results' : 'page';
  if (host === 'search.yahoo.com' || /(^|\.)search\.yahoo\.[a-z.]+$/.test(host))
    return path.startsWith('/search') ? 'results' : 'page';
  if (onHost(host, 'qwant.com')) return params.has('q') ? 'results' : 'page';
  if (onHost(host, 'kagi.com')) return path.startsWith('/search') ? 'results' : 'page';
  if (/(^|\.)yandex\.[a-z.]+$/.test(host)) return path.startsWith('/search') ? 'results' : 'page';
  if (!host) return 'none';
  return 'page';
}

/** Sidekick reads any page that is not a results page, a check page or a redirect. */
export const canAskAbout = (url: string): boolean => pageClass(url) === 'page';

/** What the strip under the browser says for this address (the app puts it through t()). */
export function browserHint(url: string): 'results' | 'check' | null {
  const c = pageClass(url);
  return c === 'results' ? 'results' : c === 'check' ? 'check' : null;
}

/** The most the browser hands over before Sidekick reads it: the same as for a shared link. */
export const BROWSER_LIMITS = {
  /** Characters of the page's HTML taken from the browser (page-logic reads at most this). */
  maxHtmlChars: PAGE_LIMITS.maxHtmlChars,
  /** Characters of text kept, so the model reads what a shared link would give it. */
  maxTextChars: PAGE_LIMITS.maxTextChars,
  /** The question carried over from the chat and one typed here are cut at this. */
  maxQuestionChars: 600,
  /** Shorter than this and the page has nothing to read (a blank or a blocked page). */
  minTextChars: 40,
  /** Time for the page to hand its text over. */
  timeoutMs: 8_000,
} as const;

export type BrowserCapture = { url: string; title?: string; html?: string; body?: string };

export type BrowserPage = { url: string; title: string; text: string; site: string; cut: boolean };

/**
 * The page Sidekick reads from what the browser handed back: the main text through the same
 * reader as a shared link (page-logic.ts extractPage), else the text the page shows. null with a
 * reason when it is a results page, not a web address, or has no text.
 */
export function pageFromBrowser(
  c: BrowserCapture,
): { ok: true; page: BrowserPage } | { ok: false; reason: 'results' | 'address' | 'empty' } {
  if (!browsable(c.url)) return { ok: false, reason: 'address' };
  if (pageClass(c.url) !== 'page') return { ok: false, reason: 'results' };
  const html = (c.html ?? '').slice(0, BROWSER_LIMITS.maxHtmlChars);
  const read = html ? extractPage(html) : { title: '', text: '' };
  let text = read.text.trim();
  if (text.length < BROWSER_LIMITS.minTextChars) {
    text = (c.body ?? '')
      .replace(/[ \t ]+/g, ' ')
      .replace(/\s*\n\s*/g, '\n')
      .trim();
  }
  if (text.length < BROWSER_LIMITS.minTextChars) return { ok: false, reason: 'empty' };
  // The reader stops at the limit, so reaching it means there was more.
  const cut = text.length >= BROWSER_LIMITS.maxTextChars - 1;
  const title = (read.title || (c.title ?? '')).replace(/\s+/g, ' ').trim().slice(0, 200);
  return {
    ok: true,
    page: {
      url: c.url,
      title: title || siteOf(c.url),
      text: cut ? text.slice(0, BROWSER_LIMITS.maxTextChars) : text,
      site: siteOf(c.url),
      cut,
    },
  };
}

/**
 * The question the page is read for: what the person typed on the browser screen, else the
 * question they first asked in the chat, else a plain request for the gist. Cut at a limit.
 */
export function questionForPage(typed: string | undefined, original: string | undefined): string {
  const pick = (typed ?? '').trim() || (original ?? '').trim() || 'What does this page say?';
  return pick.slice(0, BROWSER_LIMITS.maxQuestionChars);
}

/**
 * The script the browser runs once, when the person taps the button: it posts the page's HTML and
 * shown text back to the app with [nonce], so a page can't answer for the app. Nothing is injected
 * before the tap.
 */
export function captureScript(nonce: string): string {
  const max = BROWSER_LIMITS.maxHtmlChars;
  return `(function(){try{var d=document;var h=d.documentElement?d.documentElement.outerHTML:'';
window.ReactNativeWebView.postMessage(JSON.stringify({nonce:${JSON.stringify(nonce)},url:location.href,title:d.title||'',html:h.slice(0,${max}),body:(d.body&&d.body.innerText||'').slice(0,${BROWSER_LIMITS.maxTextChars})}));
}catch(e){window.ReactNativeWebView.postMessage(JSON.stringify({nonce:${JSON.stringify(nonce)},error:true}))}})();true;`;
}

/** The capture a message holds, or null when it is not the answer to the tap just made. */
export function parseCapture(raw: string, nonce: string): BrowserCapture | null {
  try {
    const o = JSON.parse(raw) as Record<string, unknown>;
    if (!o || o.nonce !== nonce || o.error || typeof o.url !== 'string') return null;
    return {
      url: o.url,
      title: typeof o.title === 'string' ? o.title : '',
      html: typeof o.html === 'string' ? o.html : '',
      body: typeof o.body === 'string' ? o.body : '',
    };
  } catch {
    return null;
  }
}

/**
 * Whether moving from [from] to [to] is the person opening a result: the page before was a
 * results page (or the redirect an engine puts between) and the new one is an ordinary page.
 */
export const openedAResult = (fromResults: boolean, to: string): boolean =>
  fromResults && pageClass(to) === 'page';

/** After a result opens, the page gets this long to settle before it is read. */
export const SETTLE_MS = 1500;

// ---------------------------------------------------------------- opening by itself

/**
 * Whether the chat may open the search window by itself now (docs/decisions/0018): the app is
 * on screen, the question was the person's own (not a routine's), no photo, file or screen is
 * being asked about (the web can't see it), the answer was not given up on or stopped, and the
 * window was not opened for this question already. Anything else gets the link under the answer.
 */
export function mayOpenSearchWindow(s: {
  foreground: boolean;
  routine: boolean;
  attachment: boolean;
  gaveUp: boolean;
  stopped: boolean;
  openedAlready: boolean;
}): boolean {
  return s.foreground && !s.routine && !s.attachment && !s.gaveUp && !s.stopped && !s.openedAlready;
}

/**
 * What the chat does when the check after an answer says it needed the web:
 * - Online off: the "Search the web" link (nothing goes online until the person taps it; Online
 *   lookup off is their choice that the app sends nothing by itself);
 * - Online on and the window may open: it opens on the search, and the link stays to open it again;
 * - Online on but it may not open now (in the background, a routine): the link, with the lookup's
 *   words when one ran; else "Look it up online", which asks again with a lookup.
 */
export function webOfferMove(s: {
  online: boolean;
  mayOpen: boolean;
  query?: string;
}): 'open' | 'link' | 'lookup' {
  if (!s.online) return 'link';
  if (s.mayOpen) return 'open';
  return s.query ? 'link' : 'lookup';
}

/**
 * What the strip under the browser shows:
 * - 'reading': a page the person opened from the results while a chat question is waiting is
 *   being read by itself (no button: the opening tap was the person's choice of page);
 * - 'ask': the "Ask Sidekick about this page" button (a page reached any other way, or a page
 *   that could not be read by itself);
 * - 'hint': a results, check or blank page: nothing is read, the person opens a result.
 */
export function dockMode(s: { url: string; autoReading: boolean }): 'reading' | 'ask' | 'hint' {
  if (!canAskAbout(s.url)) return 'hint';
  return s.autoReading ? 'reading' : 'ask';
}
