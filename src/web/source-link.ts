/**
 * Which addresses may be shown as a tappable source. A source link must open a page a person can
 * read in a browser; the address of a data service does not (the weather source pointed at
 * api.met.no, MET Norway's service host, which answers a browser with 403 Forbidden). So a link
 * is shown only for a human page; for anything else the source is named with no link. Pure;
 * tested in __tests__/source-link-test.ts, which also runs every tool's sources through it.
 */

/** Hosts that serve data to programs, never pages: api.met.no, api.duckduckgo.com, … */
const SERVICE_HOST = /(^|\.)(api|apis|rest|graphql|gateway|cdn|static)\d*\./i;
/** Paths of data endpoints: /w/api.php, /api/…, /rest_v1/…, /v1/…, /graphql, *.json. */
const SERVICE_PATH =
  /(^|\/)(api|api\.php|rest|rest\.php|rest_v\d+|graphql|weatherapi|v\d{1,2}|oembed|feed|feeds)(\/|$)|\.(json|xml|rss|atom|csv|ya?ml)$/i;
/** Query strings that ask a service for data. */
const SERVICE_QUERY =
  /(^|&)(format|output|alt)=(json|xml|jsonp|csv)(&|$)|(^|&)action=(query|parse)(&|$)/i;

/** The address when it opens a human-readable web page, else null (show the source, no link). */
export function humanSourceUrl(url: string | undefined | null): string | null {
  if (!url) return null;
  let u: URL;
  try {
    u = new URL(url.trim());
  } catch {
    return null;
  }
  if (u.protocol !== 'https:' && u.protocol !== 'http:') return null;
  if (u.username || u.password || !u.hostname.includes('.')) return null;
  if (SERVICE_HOST.test(u.hostname)) return null;
  if (SERVICE_PATH.test(u.pathname)) return null;
  if (SERVICE_QUERY.test(u.search.replace(/^\?/, ''))) return null;
  return u.toString();
}

/** A source with its address blanked when that is not a page a person can open. */
export function linkableSource<T extends { url: string }>(s: T): T {
  return humanSourceUrl(s.url) ? s : { ...s, url: '' };
}
