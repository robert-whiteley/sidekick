/**
 * Pictures in answers: the lead picture of the Wikipedia article an answer already read, shown
 * under the answer with its author and licence (as Gemini, ChatGPT and Perplexity show one). Two
 * requests to the article's own Wikipedia (its page image, then that file's author and licence),
 * and the picture itself from Wikimedia's file server. No question words are sent: only the
 * article's title, which the answer's own source already named. Only a freely licensed picture
 * is shown (the page-image API's own "free" filter, and the file's licence read again here); a
 * picture whose author or licence can't be read is not shown, so a credit is never missing.
 *
 * Pure. Tested in __tests__/lead-picture-test.ts.
 */
import { wikipediaTitle } from './research-logic';
import type { WebSource } from './lookup-logic';

/** Wikimedia's file server: the only host a picture is downloaded from. */
export const PICTURE_HOST = 'https://upload.wikimedia.org/';
/** A picture's own page (author, licence), opened only by a tap on its credit. */
const FILE_PAGE_HOSTS = [
  /^https:\/\/commons\.wikimedia\.org\/wiki\//,
  /^https:\/\/[a-z-]{2,12}\.wikipedia\.org\/wiki\//,
];

/** Width asked of the file server: sharp on a phone's chat bubble, about 30–80 KB. */
export const PICTURE_WIDTH = 640;
/** The most a picture may weigh; a bigger one is not shown. */
export const PICTURE_MAX_BYTES = 600_000;

export type LeadPicture = {
  /** The picture in the app's cache. */
  path: string;
  /** The article it belongs to ("Eiffel Tower"). */
  title: string;
  /** Who made it, as the file's page says (tags removed). */
  author: string;
  /** Its licence's short name ("CC BY-SA 4.0", "Public domain"). */
  licence: string;
  /** The picture's own page, opened by a tap on the credit. */
  page: string;
};

/** The first source that is a Wikipedia article: its language and title, or null. */
export function pictureArticle(web: readonly WebSource[]): { lang: string; title: string } | null {
  for (const s of web) {
    const w = wikipediaTitle(s.url);
    if (w) return w;
  }
  return null;
}

const api = (lang: string, p: Record<string, string>) =>
  `https://${lang}.wikipedia.org/w/api.php?${new URLSearchParams({
    action: 'query',
    format: 'json',
    formatversion: '2',
    ...p,
  }).toString()}`;

/** The article's page image, free pictures only (the API's own filter), at [PICTURE_WIDTH]. */
export const pageImageUrl = (lang: string, title: string) =>
  api(lang, {
    prop: 'pageimages',
    piprop: 'thumbnail|name',
    pithumbsize: String(PICTURE_WIDTH),
    pilicense: 'free',
    redirects: '1',
    titles: title,
  });

/** The file's author and licence (its description page's metadata). */
export const fileInfoUrl = (lang: string, file: string) =>
  api(lang, {
    prop: 'imageinfo',
    iiprop: 'extmetadata|url',
    iiextmetadatafilter: 'Artist|Credit|LicenseShortName|UsageTerms|NonFree',
    titles: `File:${file}`,
  });

type Json = Record<string, unknown>;
const obj = (v: unknown): Json => (v && typeof v === 'object' ? (v as Json) : {});
const str = (v: unknown) => (typeof v === 'string' ? v : '');
const firstPage = (json: unknown): Json => {
  const pages = obj(obj(json).query).pages;
  return Array.isArray(pages) ? obj(pages[0]) : {};
};

/** The page image's file name and picture address, or null (none, or not on the file server). */
export function parsePageImage(json: unknown): { file: string; src: string } | null {
  const page = firstPage(json);
  const file = str(page.pageimage);
  const src = str(obj(page.thumbnail).source);
  if (!file || !src.startsWith(PICTURE_HOST)) return null;
  return { file, src };
}

/** Text of an HTML snippet (the metadata's Artist is HTML): tags and entities out, one line. */
export function plainText(html: string): string {
  return html
    .replace(/<[^>]*>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#0?39;|&apos;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/\s+/g, ' ')
    .trim();
}

/** A licence that lets anyone show the picture with a credit (Creative Commons, public domain). */
export const freeLicence = (name: string): boolean =>
  /^(cc[ -]|cc0|public domain|pd\b|attribution)/i.test(name.trim());

/**
 * The file's author, licence and page, or null when any of them is missing, the file is marked
 * non-free, or its page is not on Wikimedia.
 */
export function parseFileInfo(
  json: unknown,
): { author: string; licence: string; page: string } | null {
  const info = obj(
    Array.isArray(firstPage(json).imageinfo) ? (firstPage(json).imageinfo as unknown[])[0] : null,
  );
  const meta = obj(info.extmetadata);
  const field = (k: string) => plainText(str(obj(meta[k]).value));
  if (field('NonFree') && !/^(false|0)$/i.test(field('NonFree'))) return null;
  const licence = field('LicenseShortName') || field('UsageTerms');
  const author = (field('Artist') || field('Credit')).slice(0, 120);
  const page = str(info.descriptionurl);
  if (!licence || !freeLicence(licence) || !author) return null;
  if (!FILE_PAGE_HOSTS.some((h) => h.test(page))) return null;
  return { author, licence, page };
}

/** The credit under the picture: author, licence, and where it is from. */
export const pictureCredit = (p: Pick<LeadPicture, 'author' | 'licence'>) =>
  `${p.author} · ${p.licence} · Wikimedia Commons`;

/** A cache file's name for a picture address (no path parts, its own extension). */
export function pictureFileName(src: string, now: number): string {
  const ext = /\.(png|gif|webp)(?:$|\?)/i.exec(src)?.[1]?.toLowerCase() ?? 'jpg';
  return `lead-${now}.${ext}`;
}

/** Whether a downloaded body is a picture the chat can draw (by its first bytes, not its name). */
export function isPicture(bytes: Uint8Array): boolean {
  const b = bytes;
  if (b.length < 12) return false;
  const jpeg = b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff;
  const png = b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47;
  const gif = b[0] === 0x47 && b[1] === 0x49 && b[2] === 0x46;
  const webp =
    b[0] === 0x52 &&
    b[1] === 0x49 &&
    b[2] === 0x46 &&
    b[3] === 0x46 &&
    b[8] === 0x57 &&
    b[9] === 0x45 &&
    b[10] === 0x42 &&
    b[11] === 0x50;
  return jpeg || png || gif || webp;
}

/** Cache files kept at most: older ones go when a new one is saved. */
export const PICTURES_KEPT = 30;
