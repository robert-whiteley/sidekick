/**
 * The main text of one web page (a shared or pasted link), readability-style: drop scripts,
 * menus, headers, footers and link lists, keep headings, paragraphs and list items from the
 * article (or main part) of the page. Own code (Apache-2.0, no library). Pure; tested in
 * __tests__/page-test.ts.
 */

export const PAGE_LIMITS = {
  /** Bigger pages are cut here before reading (a long article is ~200–500 KB of HTML). */
  maxHtmlChars: 3_000_000,
  /** Text kept from a page (DOC_LIMITS cuts it into parts for the model). */
  maxTextChars: 120_000,
  timeoutMs: 12_000,
} as const;

const NAMED: Record<string, string> = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
  nbsp: ' ',
  ndash: '–',
  mdash: '—',
  hellip: '…',
  lsquo: '‘',
  rsquo: '’',
  ldquo: '“',
  rdquo: '”',
  copy: '©',
  reg: '®',
  deg: '°',
  eacute: 'é',
  egrave: 'è',
  aacute: 'á',
  agrave: 'à',
  ouml: 'ö',
  uuml: 'ü',
  auml: 'ä',
  szlig: 'ß',
  ccedil: 'ç',
  times: '×',
  middot: '·',
  bull: '•',
  euro: '€',
  pound: '£',
};

export function decodeEntities(s: string): string {
  return s.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (all, e: string) => {
    if (e[0] === '#') {
      const n = e[1] === 'x' || e[1] === 'X' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
      return Number.isFinite(n) && n > 0 && n < 0x110000 ? String.fromCodePoint(n) : all;
    }
    return NAMED[e.toLowerCase()] ?? all;
  });
}

const clean = (s: string) =>
  decodeEntities(s.replace(/<[^>]*>/g, ' '))
    .replace(/\s+/g, ' ')
    .trim();

/** Elements that are never the page's text. */
const JUNK = [
  'script',
  'style',
  'noscript',
  'template',
  'svg',
  'iframe',
  'form',
  'button',
  'select',
  'nav',
  'header',
  'footer',
  'aside',
  'menu',
  'figure',
];

function stripJunk(html: string): string {
  let h = html.replace(/<!--[\s\S]*?-->/g, ' ');
  for (const t of JUNK) h = h.replace(new RegExp(`<${t}\\b[\\s\\S]*?<\\/${t}>`, 'gi'), ' ');
  // Footnote marks ("[12]") and "[edit]" links on wikis; hidden parts.
  h = h.replace(/<sup\b[^>]*class="[^"]*reference[^"]*"[\s\S]*?<\/sup>/gi, ' ');
  h = h.replace(/<span\b[^>]*class="[^"]*editsection[^"]*"[\s\S]*?<\/span>\s*<\/span>/gi, ' ');
  h = h.replace(
    /<(div|span|section)\b[^>]*(aria-hidden="true"|\bhidden\b|display:\s*none)[^>]*>[\s\S]*?<\/\1>/gi,
    ' ',
  );
  return h;
}

function inner(html: string, tag: string): string | null {
  const m = new RegExp(`<${tag}\\b[^>]*>([\\s\\S]*)<\\/${tag}>`, 'i').exec(html);
  return m ? m[1] : null;
}

const BLOCK = /<(h[1-6]|p|li|blockquote|pre|dd|dt|figcaption|td|th|qrow)\b[^>]*>([\s\S]*?)<\/\1>/gi;

const esc = (t: string) => t.replace(/&/g, '&amp;').replace(/</g, '&lt;');

/**
 * Table rows as one line each ("Burj Khalifa | Dubai | 828 m | 2010"): the cells of a ranking or
 * a table of figures only mean something side by side, and a name that is a link would otherwise
 * be dropped as a menu entry. A row with fewer than two cells is left as it is.
 */
function tableRows(region: string): string {
  return region.replace(/<tr\b[^>]*>([\s\S]*?)<\/tr>/gi, (whole, row: string) => {
    const cells = [...row.matchAll(/<(td|th)\b[^>]*>([\s\S]*?)<\/\1>/gi)]
      .map((c) => clean(c[2]))
      .filter(Boolean);
    return cells.length >= 2 ? `<qrow>${esc(cells.join(' | '))}</qrow>` : whole;
  });
}

function blocks(region: string): string[] {
  const out: string[] = [];
  for (const m of tableRows(region).matchAll(BLOCK)) {
    const tag = m[1].toLowerCase();
    const body = m[2];
    const text = clean(body);
    if (!text) continue;
    const heading = tag[0] === 'h' && tag.length === 2;
    const linked = [...body.matchAll(/<a\b[^>]*>([\s\S]*?)<\/a>/gi)].reduce(
      (n, a) => n + clean(a[1]).length,
      0,
    );
    const density = tag === 'qrow' ? 0 : linked / text.length;
    // Menus and link lists: mostly link text, or a few words that are all a link.
    if (density > 0.6 || (!heading && text.length < 25 && density > 0.3)) continue;
    if (!heading && text.length < 3) continue;
    out.push(heading ? `\n${text}` : text);
  }
  return out;
}

const textLength = (bs: string[]) => bs.reduce((n, b) => n + b.length, 0);

/** The page title and main text (empty text when nothing readable was found). */
export function extractPage(html: string): { title: string; text: string } {
  const h = html.slice(0, PAGE_LIMITS.maxHtmlChars);
  const og = /<meta\b[^>]*property="og:title"[^>]*content="([^"]*)"/i.exec(h)?.[1];
  const title = clean(og ?? inner(h, 'title') ?? '').slice(0, 200);
  const body = stripJunk(inner(h, 'body') ?? h);
  // The article, else the main part, else the whole page: the first with real text in it.
  let best: string[] = [];
  for (const tag of ['article', 'main', 'body']) {
    const region = tag === 'body' ? body : inner(body, tag);
    if (!region) continue;
    const bs = blocks(region);
    if (textLength(bs) >= 400 || tag === 'body') {
      best = textLength(bs) >= textLength(best) * 0.5 ? bs : best;
      if (textLength(best) >= 400) break;
    }
  }
  let text = best.join('\n').trim();
  if (text.length < 200) text = clean(body);
  return { title, text: text.slice(0, PAGE_LIMITS.maxTextChars) };
}

/**
 * Only ordinary web addresses are read: no local files, no internal names, no address on a home
 * or office network (written any way: with a user name in front, as one number, in hex or
 * octal, or as IPv6), so a link can't reach into the network the phone is on.
 */
export function readableUrl(url: string): boolean {
  const m = /^https?:\/\/([^/?#]*)/i.exec(url.trim());
  if (!m) return false;
  // "user@host": what is fetched is the part after the @, which the eye skips.
  if (m[1].includes('@')) return false;
  const host = m[1].replace(/:\d*$/, '').toLowerCase().replace(/\.$/, '');
  // IPv6 in brackets, escapes, and anything else that is not a plain name.
  if (!host || /[\s[\]%\\,;()]/.test(host)) return false;
  if (host === 'localhost' || /\.(local|internal|localhost|lan|home|corp|intranet)$/.test(host))
    return false;
  const parts = host.split('.');
  if (parts.length < 2 || parts.some((p) => !p)) return false;
  // A host whose last part is a number is an IP address: only a plain public dotted quad passes.
  if (/^(\d+|0x[0-9a-f]+)$/.test(parts[parts.length - 1])) {
    if (parts.length !== 4 || !parts.every((p) => /^(0|[1-9]\d{0,2})$/.test(p))) return false;
    const [a, b] = parts.map(Number);
    if (parts.some((p) => Number(p) > 255)) return false;
    if (a === 0 || a === 10 || a === 127 || a >= 224) return false;
    if (a === 192 && b === 168) return false;
    if (a === 169 && b === 254) return false;
    if (a === 172 && b >= 16 && b <= 31) return false;
    // Carrier-grade NAT (also Tailscale and similar private networks).
    if (a === 100 && b >= 64 && b <= 127) return false;
  }
  return true;
}

/** The site name shown with the answer ("en.wikipedia.org"). */
export function siteOf(url: string): string {
  return /^https?:\/\/([^/:?#]+)/i.exec(url)?.[1].replace(/^www\./, '') ?? url;
}
