/**
 * Reading any link the user gave: what the reply is (a page, a feed, JSON, text or a file for
 * the file readers), a video page's title, description and captions, the signs that a page is
 * behind a sign-in or a paywall, redirects, and the plain words for what went wrong. Pure;
 * tested in __tests__/link-test.ts. The requests are in page.ts.
 */
import { decodeText, looksBinary } from '@/files/bytes';
import { extForMime, extOf, fileType, type FileType, sniffType } from '@/files/kinds';
import { field, itemLink } from './news-logic';
import { decodeEntities, PAGE_LIMITS, readableUrl } from './page-logic';

export const LINK_LIMITS = {
  /** Links read from one message. */
  maxLinks: 4,
  /** Redirects followed, each checked like the first address. */
  maxRedirects: 5,
  /** Pages, feeds, JSON and text: bytes read (the rest is not downloaded). */
  textBytes: PAGE_LIMITS.maxHtmlChars,
  /** Documents, spreadsheets and pictures. */
  fileBytes: 30_000_000,
  /** Recordings and videos. */
  mediaBytes: 150_000_000,
  /** Captions fetched for a video page. */
  captionBytes: 1_500_000,
  /** Under this much text a page counts as having none. */
  minText: 80,
  /** Under this much text a page is tried again as a browser would show it. */
  thinText: 400,
  /** Characters kept from all the links of one message together. */
  joinedChars: 180_000,
} as const;

const URLS_RE = /\bhttps?:\/\/[^\s<>"'`]+/gi;

/** The web addresses in [text], in order, each once, without trailing punctuation. */
export function urlsIn(text: string, max: number = LINK_LIMITS.maxLinks): string[] {
  const out: string[] = [];
  for (const m of text.matchAll(URLS_RE)) {
    const url = m[0].replace(/[).,;:!?\]]+$/, '');
    if (!out.includes(url)) out.push(url);
    if (out.length >= max) break;
  }
  return out;
}

/** How many addresses [text] holds (to say when more were given than are read). */
export const urlCount = (text: string) => urlsIn(text, 1000).length;

// --- What the reply is ---

export type LinkKind = 'html' | 'feed' | 'json' | 'text' | 'file';

const baseMime = (contentType: string | null | undefined) =>
  (contentType ?? '').toLowerCase().split(';')[0].trim();

/** File types the file readers take whole (not read here as text). */
const READER_TYPES: FileType[] = [
  'pdf',
  'rtf',
  'docx',
  'pptx',
  'odt',
  'odp',
  'xlsx',
  'xls',
  'ods',
  'csv',
  'tsv',
  'epub',
  'image',
  'audio',
  'video',
  'zip',
];

/**
 * What a reply is, from its first bytes (they win), its Content-Type and the address's name.
 * [type] is the file readers' type for a file.
 */
export function linkKind(
  contentType: string | null | undefined,
  name: string,
  head: Uint8Array,
): { kind: LinkKind; type: FileType } {
  const sniffed = sniffType(head);
  if (sniffed) return { kind: 'file', type: sniffed };
  // Old Office files (compound documents): .xls is read, the others are named.
  if (head[0] === 0xd0 && head[1] === 0xcf && head[2] === 0x11 && head[3] === 0xe0)
    return {
      kind: 'file',
      type: extOf(name) === 'xls' || /excel/.test(baseMime(contentType)) ? 'xls' : 'other',
    };
  const mime = baseMime(contentType);
  const start = looksBinary(head)
    ? ''
    : decodeText(head.subarray(0, 2048)).trimStart().toLowerCase();
  if (/<(rss|feed|rdf:rdf)[\s>]/.test(start) || /(rss|atom)\+xml/.test(mime))
    return { kind: 'feed', type: 'text' };
  if (
    mime === 'text/html' ||
    mime === 'application/xhtml+xml' ||
    /^(<!doctype html|<html)/.test(start)
  )
    return { kind: 'html', type: 'html' };
  if (mime === 'application/json' || mime.endsWith('+json')) return { kind: 'json', type: 'text' };
  const byName = fileType(name, mime);
  if (READER_TYPES.includes(byName)) return { kind: 'file', type: byName };
  if (!start && head.length) return { kind: 'file', type: byName };
  if (/^[[{]/.test(start) && extOf(name) === 'json') return { kind: 'json', type: 'text' };
  // A page sent with no type or a wrong one still starts with markup.
  if (!mime && /^<[a-z!?]/.test(start) && /<(head|body|div|p|title)\b/.test(start))
    return { kind: 'html', type: 'html' };
  return { kind: 'text', type: 'text' };
}

/** The most bytes read for a reply of this type. */
export function byteLimit(kind: LinkKind, type: FileType): number {
  if (kind !== 'file') return LINK_LIMITS.textBytes;
  return type === 'audio' || type === 'video' ? LINK_LIMITS.mediaBytes : LINK_LIMITS.fileBytes;
}

/** A name for the file behind a link: the server's, else the address's last part, else its type. */
export function linkFileName(
  url: string,
  contentDisposition: string | null | undefined,
  contentType: string | null | undefined,
  type: FileType,
): string {
  const safe = (s: string) =>
    s
      .replace(/[\\/:*?"<>|\u0000-\u001f]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 120);
  const cd = contentDisposition ?? '';
  const star = /filename\*\s*=\s*[^']*'[^']*'([^;]+)/i.exec(cd)?.[1];
  const plain = /filename\s*=\s*("([^"]*)"|([^;]+))/i.exec(cd);
  let name = '';
  try {
    name = star ? decodeURIComponent(star.trim()) : (plain?.[2] ?? plain?.[3] ?? '').trim();
  } catch {
    name = '';
  }
  if (!name) {
    const path = /^https?:\/\/[^/?#]+([^?#]*)/i.exec(url)?.[1] ?? '';
    const last = path.split('/').filter(Boolean).pop() ?? '';
    try {
      name = decodeURIComponent(last);
    } catch {
      name = last;
    }
  }
  name = safe(name);
  // The type's usual extension, unless the bytes said it is something else (a PDF sent as a page).
  const byMime = extForMime(baseMime(contentType));
  const agrees =
    !!byMime && (type === 'other' || type === 'zip' || fileType(`x.${byMime}`, '') === type);
  const ext = agrees ? byMime : type === 'pdf' ? 'pdf' : '';
  if (!name) return ext ? `Linked file.${ext}` : 'Linked file';
  // The readers pick by name first: a name without its type's extension gets it.
  return extOf(name) || !ext ? name : `${name}.${ext}`;
}

/** Text from downloaded bytes; a body cut at the limit loses its last, broken character. */
export function bodyText(bytes: Uint8Array, truncated: boolean): string {
  let end = bytes.length;
  if (truncated) {
    let back = 0;
    while (back < 4 && end > 0 && (bytes[end - 1] & 0xc0) === 0x80) {
      end--;
      back++;
    }
    if (end > 0 && bytes[end - 1] >= 0xc0) end--;
  }
  return decodeText(end === bytes.length ? bytes : bytes.subarray(0, end));
}

// --- Redirects ---

/**
 * Where a redirect reply points, as a full address; null when it is not a redirect. The caller
 * checks it with readableUrl like the first address (a public page must not lead into the home
 * network).
 */
export function redirectTarget(
  status: number,
  location: string | null | undefined,
  from: string,
): string | null {
  if (![301, 302, 303, 307, 308].includes(status) || !location) return null;
  try {
    return new URL(location.trim(), from).toString();
  } catch {
    return null;
  }
}

// --- Feeds, JSON ---

const oneLine = (s: string) => s.replace(/\s+/g, ' ').trim();

/** An RSS or Atom feed as text: its name, then each entry's title, date, summary and link. */
export function feedText(xml: string, maxItems = 60): { title: string; text: string } {
  const firstItem = xml.search(/<(item|entry)[\s>]/i);
  const head = firstItem >= 0 ? xml.slice(0, firstItem) : xml;
  const title = field(head, ['title']);
  const about = field(head, ['description', 'subtitle']);
  const lines: string[] = [];
  if (about) lines.push(about, '');
  const re = /<(item|entry)(?:\s[^>]*)?>([\s\S]*?)<\/\1>/gi;
  let n = 0;
  for (let m = re.exec(xml); m && n < maxItems; m = re.exec(xml)) {
    const block = m[2];
    const name = field(block, ['title']);
    const body = field(block, ['content:encoded', 'content', 'description', 'summary']);
    if (!name && !body) continue;
    n++;
    const when = field(block, ['pubDate', 'published', 'updated', 'dc:date']);
    const t = Date.parse(when);
    const day = Number.isFinite(t) ? new Date(t).toISOString().slice(0, 10) : '';
    lines.push(`${n}. ${name || '(no title)'}${day ? ` (${day})` : ''}`);
    if (body && body !== name) lines.push(body.slice(0, 1500));
    const link = itemLink(block);
    if (link) lines.push(link);
    lines.push('');
  }
  return { title, text: lines.join('\n').trim() };
}

/** JSON laid out a value a line, so the model reads names with their values. */
export function jsonText(raw: string): string {
  try {
    return JSON.stringify(JSON.parse(raw), null, 1);
  } catch {
    return raw;
  }
}

// --- Structured data in a page (JSON-LD), videos, captions ---

type Json = null | boolean | number | string | Json[] | { [k: string]: Json };
const isObj = (v: unknown): v is { [k: string]: Json } =>
  !!v && typeof v === 'object' && !Array.isArray(v);
const str = (v: unknown) => (typeof v === 'string' ? v : '');

/** Every JSON-LD object in the page (schema.org data the site wrote for search engines). */
export function jsonLd(html: string): { [k: string]: Json }[] {
  const out: { [k: string]: Json }[] = [];
  const add = (v: Json, depth: number) => {
    if (depth > 4 || out.length > 200) return;
    if (Array.isArray(v)) v.forEach((x) => add(x, depth + 1));
    else if (isObj(v)) {
      out.push(v);
      if (v['@graph']) add(v['@graph'], depth + 1);
    }
  };
  const re = /<script\b[^>]*type\s*=\s*["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi;
  for (const m of html.matchAll(re)) {
    try {
      add(JSON.parse(m[1].trim()) as Json, 0);
    } catch {}
  }
  return out;
}

const typesOf = (o: { [k: string]: Json }): string[] => {
  const t = o['@type'];
  return Array.isArray(t) ? t.map(str) : [str(t)];
};

/**
 * The JSON object that starts at [from] (an opening brace) in [s]: braces counted outside
 * strings. Null when it does not close within [max] characters.
 */
export function jsonObjectAt(s: string, from: number, max = 3_000_000): string | null {
  if (s[from] !== '{') return null;
  let depth = 0;
  let inStr = false;
  const end = Math.min(s.length, from + max);
  for (let i = from; i < end; i++) {
    const c = s[i];
    if (inStr) {
      if (c === '\\') i++;
      else if (c === '"') inStr = false;
    } else if (c === '"') inStr = true;
    else if (c === '{') depth++;
    else if (c === '}' && --depth === 0) return s.slice(from, i + 1);
  }
  return null;
}

export type VideoInfo = {
  title: string;
  author?: string;
  description?: string;
  seconds?: number;
  /** Captions the page points at (fetched by page.ts). */
  captionUrl?: string;
  /** A transcript written into the page itself. */
  transcript?: string;
};

/** "PT1H2M3S" → 3723. */
export function isoSeconds(d: string): number | undefined {
  const m = /^P(?:(\d+)D)?T?(?:(\d+)H)?(?:(\d+)M)?(?:(\d+(?:\.\d+)?)S)?$/i.exec(d.trim());
  if (!m || !m.slice(1).some(Boolean)) return undefined;
  return (
    Number(m[1] ?? 0) * 86_400 +
    Number(m[2] ?? 0) * 3600 +
    Number(m[3] ?? 0) * 60 +
    Math.round(Number(m[4] ?? 0))
  );
}

const metaContent = (html: string, key: string) => {
  const tag = new RegExp(`<meta\\b[^>]*(?:property|name)\\s*=\\s*["']${key}["'][^>]*>`, 'i').exec(
    html,
  )?.[0];
  const v = tag ? /\bcontent\s*=\s*("([^"]*)"|'([^']*)')/i.exec(tag) : null;
  return v ? decodeEntities(v[2] ?? v[3] ?? '') : '';
};

/**
 * A video page's own description of its video: the player data some sites write into the page
 * (YouTube's `ytInitialPlayerResponse`: title, description, channel, length, caption tracks),
 * schema.org VideoObject data, or a `<track>` of captions. Null when the page describes no video.
 */
export function videoInfo(html: string, pageUrl: string): VideoInfo | null {
  const abs = (u: string) => {
    try {
      const full = new URL(u, pageUrl).toString();
      return /^https:/i.test(full) && readableUrl(full) ? full : undefined;
    } catch {
      return undefined;
    }
  };
  let info: VideoInfo | null = null;
  const at = html.search(/ytInitialPlayerResponse\s*=\s*\{/);
  if (at >= 0) {
    const raw = jsonObjectAt(html, html.indexOf('{', at));
    try {
      const p = raw ? (JSON.parse(raw) as Json) : null;
      const d = isObj(p) && isObj(p.videoDetails) ? p.videoDetails : null;
      if (d && str(d.title)) {
        info = {
          title: str(d.title),
          author: str(d.author) || undefined,
          description: str(d.shortDescription) || undefined,
          seconds: Number(d.lengthSeconds) || undefined,
        };
        const c = isObj(p) && isObj(p.captions) ? p.captions.playerCaptionsTracklistRenderer : null;
        const tracks =
          isObj(c) && Array.isArray(c.captionTracks) ? c.captionTracks.filter(isObj) : [];
        // Captions someone wrote before the automatic ones.
        const pick = tracks.find((t) => str(t.kind) !== 'asr') ?? tracks[0];
        if (pick && str(pick.baseUrl)) info.captionUrl = abs(str(pick.baseUrl));
      }
    } catch {}
  }
  if (!info) {
    const v = jsonLd(html).find((o) => typesOf(o).includes('VideoObject'));
    if (v && (str(v.name) || str(v.description))) {
      const author = isObj(v.author) ? str(v.author.name) : str(v.author);
      info = {
        title: str(v.name),
        author: author || undefined,
        description: str(v.description) || undefined,
        seconds: isoSeconds(str(v.duration)),
        transcript: str(v.transcript) || undefined,
      };
    }
  }
  const track =
    /<track\b[^>]*\bkind\s*=\s*["']?(?:captions|subtitles)["']?[^>]*>/i.exec(html)?.[0] ??
    /<track\b[^>]*\bsrc\s*=[^>]*\.vtt[^>]*>/i.exec(html)?.[0];
  const src = track ? /\bsrc\s*=\s*("([^"]*)"|'([^']*)')/i.exec(track) : null;
  if (src) {
    const captionUrl = abs(decodeEntities(src[2] ?? src[3] ?? ''));
    if (captionUrl) {
      info ??= {
        title: metaContent(html, 'og:title'),
        description: metaContent(html, 'og:description') || undefined,
      };
      info.captionUrl ??= captionUrl;
    }
  }
  return info;
}

const clock = (sec: number) => {
  const s = Math.max(0, Math.floor(sec));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const ss = String(s % 60).padStart(2, '0');
  return h ? `${h}:${String(m).padStart(2, '0')}:${ss}` : `${m}:${ss}`;
};

const vttSeconds = (t: string) => {
  const p = t.trim().split(':').map(Number);
  return p.reduce((n, x) => n * 60 + (Number.isFinite(x) ? x : 0), 0);
};

/**
 * Captions as plain text with a time mark about every 15 seconds (a minute's mark put "when is Priya mentioned" at 0:02, and the speech's own "5 o'clock" was answered instead): WebVTT, YouTube's caption XML
 * (`<text start>` or `<p t>`) and its JSON form. Lines repeated by rolling captions are kept once.
 */
export function captionsText(raw: string): string {
  const cues: { at: number; text: string }[] = [];
  const body = raw.replace(/^﻿/, '').trimStart();
  if (/^WEBVTT/.test(body)) {
    for (const block of body.split(/\r?\n\s*\r?\n/)) {
      const lines = block.split(/\r?\n/);
      const i = lines.findIndex((l) => l.includes('-->'));
      if (i < 0) continue;
      const text = oneLine(
        decodeEntities(
          lines
            .slice(i + 1)
            .join(' ')
            .replace(/<[^>]*>/g, ' '),
        ),
      );
      if (text) cues.push({ at: vttSeconds(lines[i].split('-->')[0]), text });
    }
  } else if (/^\{/.test(body)) {
    try {
      const j = JSON.parse(body) as Json;
      const events = isObj(j) && Array.isArray(j.events) ? j.events.filter(isObj) : [];
      for (const e of events) {
        const segs = Array.isArray(e.segs) ? e.segs.filter(isObj) : [];
        const text = oneLine(segs.map((s) => str(s.utf8)).join(''));
        if (text) cues.push({ at: Number(e.tStartMs ?? 0) / 1000, text });
      }
    } catch {}
  } else {
    const re = /<(text|p)\b([^>]*)>([\s\S]*?)<\/\1>/gi;
    for (const m of body.matchAll(re)) {
      const start = /\bstart\s*=\s*"([\d.]+)"/.exec(m[2])?.[1];
      const t = /\bt\s*=\s*"(\d+)"/.exec(m[2])?.[1];
      // The XML holds escaped HTML: decoded twice, like a feed's.
      const text = oneLine(decodeEntities(decodeEntities(m[3].replace(/<[^>]*>/g, ' '))));
      if (text) cues.push({ at: start ? Number(start) : t ? Number(t) / 1000 : 0, text });
    }
  }
  const out: string[] = [];
  let last = '';
  let nextMark = 0;
  for (const c of cues) {
    if (c.text === last) continue;
    // Rolling captions repeat the line before with new words added: keep only the new words.
    const text = last && c.text.startsWith(last) ? c.text.slice(last.length).trim() : c.text;
    last = c.text;
    if (!text) continue;
    if (c.at >= nextMark) {
      out.push(`\n[${clock(c.at)}] ${text}`);
      nextMark = (Math.floor(c.at / 15) + 1) * 15;
    } else out.push(text);
  }
  return out.join(' ').replace(/ ?\n/g, '\n').trim();
}

/** Under an answer from a video page whose captions could not be had. */
export const NO_CAPTIONS_NOTE =
  "(I could only read the video's title and description: the page gave me no captions or transcript.)";

/** A video page as text to answer from: what the page says about the video, then what is said in it. */
export function videoText(v: VideoInfo, captions: string): string {
  const lines = [`Video: ${v.title}`];
  if (v.author) lines.push(`By: ${v.author}`);
  if (v.seconds) lines.push(`Length: ${clock(v.seconds)}`);
  if (v.description) lines.push('', 'Description:', v.description.trim());
  const said = captions.trim() || (v.transcript ?? '').trim();
  if (said) lines.push('', 'What is said in the video (its captions):', said);
  return lines.join('\n');
}

// --- Sign-in, paywall, blocked ---

export type LinkFail =
  | 'offline'
  | 'unreadable'
  | 'private'
  | 'empty'
  | 'login'
  | 'paywall'
  | 'blocked'
  | 'gone'
  | 'too-big';

/** What a reply's status says about reading the page; null when it says nothing against it. */
export function statusProblem(status: number): LinkFail | null {
  if (status >= 200 && status < 300) return null;
  if (status === 401 || status === 407) return 'login';
  if (status === 402) return 'paywall';
  if (status === 403 || status === 429 || status === 451 || status === 503) return 'blocked';
  if (status === 404 || status === 410) return 'gone';
  return 'unreadable';
}

/**
 * Signs in the page itself, read from its markup and never from its wording: schema.org's
 * `isAccessibleForFree: false` (how news sites mark paywalled articles), and a password field
 * on a page with next to no text (a sign-in form).
 */
export function pageAccess(html: string, textLength: number): 'login' | 'paywall' | null {
  const locked = (v: Json | undefined) => v === false || /^false$/i.test(str(v));
  const paywalled = jsonLd(html).some(
    (o) =>
      locked(o.isAccessibleForFree) ||
      (Array.isArray(o.hasPart) ? o.hasPart : [o.hasPart]).some(
        (p) => isObj(p) && locked(p.isAccessibleForFree),
      ),
  );
  if (paywalled) return 'paywall';
  if (textLength < 1500 && /<input\b[^>]*\btype\s*=\s*["']?password\b/i.test(html)) return 'login';
  return null;
}

/**
 * A bot check or block page ("Just a moment...", a captcha, "Access denied"), read from its
 * markup: a challenge script or widget or the page's own title, on a page with next to no text.
 * A long article that merely mentions a captcha is not one. Such a page is never read as the
 * answer and never solved or worked around.
 */
export function botPage(html: string, textLength: number): boolean {
  if (textLength >= 1500) return false;
  const title = /<title[^>]*>([\s\S]{0,200}?)<\/title>/i.exec(html)?.[1] ?? '';
  return (
    /^\s*(just a moment|attention required|access denied|are you a (human|robot)|verify you are (a )?human|pardon our interruption|robot check|403 forbidden)/i.test(
      title,
    ) ||
    /challenge-platform|cf-browser-verification|g-recaptcha|h-captcha|px-captcha|captcha-delivery\.com|\/cdn-cgi\/challenge/i.test(
      html,
    )
  );
}

/** Under an answer from a paywalled page: only what it shows without a subscription was read. */
export const PAYWALL_NOTE =
  '(This page is behind a paywall: I could only read the part it shows without a subscription.)';

/** Why a link could not be read, plainly. */
export function linkProblem(reason: LinkFail, megabytes?: number): string {
  switch (reason) {
    case 'login':
      return "That page asks for a sign-in, so I can't read it.";
    case 'paywall':
      return "That page is behind a paywall, so I can't read it.";
    case 'blocked':
      return "That site wouldn't let me read the page: it blocks apps like me, or it is busy.";
    case 'gone':
      return "That page doesn't exist: the site says it wasn't found.";
    case 'private':
      return "I don't open addresses on a home or office network from a link.";
    case 'too-big':
      return megabytes
        ? `That file is too big for me to download (over ${megabytes} MB).`
        : 'That file is too big for me to download.';
    case 'empty':
      return "I couldn't find any text on that page.";
    default:
      return "I couldn't read that page.";
  }
}

// --- Several links in one message ---

export type ReadLink = { url: string; title: string; text: string };

/**
 * The text of several links as one document, each under its own heading. Each link gets an
 * equal share of the room; [clipped] names the ones that were cut to fit.
 */
export function joinLinks(
  links: ReadLink[],
  maxChars: number = LINK_LIMITS.joinedChars,
): { text: string; clipped: string[] } {
  const share = Math.floor(maxChars / Math.max(1, links.length));
  const clipped: string[] = [];
  const text = links
    .map((l, i) => {
      const body = l.text.trim();
      if (body.length > share) clipped.push(l.title || l.url);
      return `Link ${i + 1}: ${l.title} (${l.url})\n${body.slice(0, share)}`;
    })
    .join('\n\n');
  return { text, clipped };
}
