/**
 * Reads one link the user shared or pasted (Online on only). Only that address is fetched (and,
 * for a video page, the captions it points at): no search, no cookies, nothing about the user
 * sent with it (net.ts). Redirects are followed by hand so each address is checked like the
 * first (never one on the home network). What comes back is read by what it is: a web page, a
 * feed, JSON or text here; a PDF, document, spreadsheet, picture, recording or video is saved to
 * the cache for the file readers. A page with next to no text is tried once more as a browser
 * would show it, where the phone can ([LinkDeps.render]). Logic: page-logic.ts, link-logic.ts.
 */
import type { FileType } from '@/files/kinds';
import {
  bodyText,
  byteLimit,
  captionsText,
  feedText,
  jsonText,
  LINK_LIMITS,
  type LinkFail,
  linkFileName,
  linkKind,
  NO_CAPTIONS_NOTE,
  botPage,
  pageAccess,
  PAYWALL_NOTE,
  redirectTarget,
  statusProblem,
  videoInfo,
  videoText,
} from './link-logic';
import { type Fetch, privateFetch, readCapped } from './net';
import { extractPage, PAGE_LIMITS, readableUrl } from './page-logic';

export type Page = { url: string; title: string; text: string };

export type PageResult =
  { ok: true; page: Page } | { ok: false; reason: 'offline' | 'unreadable' | 'not-html' | 'empty' };

/** A file being written as it downloads. */
export type FileSink = {
  path: string;
  write(chunk: Uint8Array): void | Promise<void>;
  close(): void;
  /** Closes and removes what was written. */
  discard(): void;
};

/** A page as a browser shows it after its scripts ran (the invisible on-device browser). */
export type Rendered = { url: string; title: string; html: string; text: string };

export type LinkDeps = {
  doFetch?: Fetch;
  /** Opens a new file in the cache for a download called [name]. */
  openFile?: (name: string) => FileSink;
  /** Renders a page that needs JavaScript; null when the phone can't or it failed. */
  render?: (url: string) => Promise<Rendered | null>;
};

export type LinkResult =
  | {
      ok: true;
      kind: 'page';
      page: Page;
      /** Said under the answer: what could not be read (a paywall, no captions). */
      note?: string;
      /** The text came from the on-device browser (the page needed JavaScript). */
      rendered?: boolean;
    }
  | {
      ok: true;
      kind: 'file';
      url: string;
      path: string;
      name: string;
      mime: string;
      type: FileType;
    }
  | { ok: false; reason: LinkFail; megabytes?: number };

const header = (res: Response, name: string) => res.headers?.get?.(name) ?? null;

/** The phone's cache folder for downloads (cleared with the other attached files). */
function cacheFile(name: string): FileSink {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const fs = require('expo-file-system') as typeof import('expo-file-system');
  const dir = new fs.Directory(fs.Paths.cache, 'attached');
  if (!dir.exists) dir.create({ intermediates: true });
  const ext = (/\.([a-z0-9]{1,8})$/i.exec(name)?.[1] ?? '').toLowerCase();
  const stamp = `${Date.now()}${Math.floor(Math.random() * 1000)}`;
  const file = new fs.File(dir, ext ? `link${stamp}.${ext}` : `link${stamp}`);
  file.create();
  const handle = file.open(fs.FileMode.WriteOnly);
  let open = true;
  const close = () => {
    if (!open) return;
    open = false;
    try {
      handle.close();
    } catch {}
  };
  return {
    path: file.uri.replace(/^file:\/\//, ''),
    write: (chunk) => handle.writeBytes(chunk),
    close,
    discard: () => {
      close();
      try {
        if (file.exists) file.delete();
      } catch {}
    },
  };
}

class TooBig extends Error {}

/**
 * Reads [url]. Follows at most LINK_LIMITS.maxRedirects redirects, each to a public address
 * only; the whole read has PAGE_LIMITS.timeoutMs for a page and longer for a file's download.
 */
export async function fetchLink(url: string, deps: LinkDeps = {}): Promise<LinkResult> {
  if (!/^https?:\/\//i.test(url.trim())) return { ok: false, reason: 'unreadable' };
  if (!readableUrl(url)) return { ok: false, reason: 'private' };
  const ctl = new AbortController();
  let timer = setTimeout(() => ctl.abort(), PAGE_LIMITS.timeoutMs);
  const get = (u: string, accept: string) =>
    privateFetch(
      u,
      { signal: ctl.signal, headers: { Accept: accept }, redirect: 'manual' },
      deps.doFetch,
    );
  let sink: FileSink | null = null;
  try {
    let at = url.trim();
    let res: Response;
    for (let hop = 0; ; hop++) {
      try {
        res = await get(at, 'text/html,application/xhtml+xml,*/*;q=0.8');
      } catch {
        return { ok: false, reason: 'offline' };
      }
      const next = redirectTarget(res.status ?? 200, header(res, 'location'), at);
      if (!next) break;
      if (hop >= LINK_LIMITS.maxRedirects) return { ok: false, reason: 'unreadable' };
      if (!readableUrl(next)) return { ok: false, reason: 'private' };
      at = next;
    }
    // Where the phone followed redirects itself (it says so in the reply's address).
    const finalUrl = res.url && readableUrl(res.url) ? res.url : at;
    const status = res.status ?? (res.ok === false ? 500 : 200);
    const problem = statusProblem(status);
    // A page that refuses an app may still open in the on-device browser.
    if (problem === 'blocked' || problem === 'login') {
      const shown = await renderedPage(finalUrl, deps);
      if (shown) return shown;
    }
    if (problem) return { ok: false, reason: problem };

    const contentType = header(res, 'content-type');
    // Read the first bytes, decide what it is, then keep it in memory (text) or in a file.
    const pending: Uint8Array[] = [];
    let pendingSize = 0;
    let what: ReturnType<typeof linkKind> | null = null;
    let limit: number = LINK_LIMITS.mediaBytes;
    let name = '';
    let size = 0;
    const decide = () => {
      const head = new Uint8Array(Math.min(pendingSize, 4096));
      let o = 0;
      for (const p of pending) {
        if (o >= head.length) break;
        head.set(p.subarray(0, head.length - o), o);
        o += p.length;
      }
      const urlName = linkFileName(finalUrl, null, null, 'other');
      what = linkKind(contentType, urlName, head);
      limit = byteLimit(what.kind, what.type);
      if (what.kind !== 'file') return;
      name = linkFileName(finalUrl, header(res, 'content-disposition'), contentType, what.type);
      const declared = Number(header(res, 'content-length') ?? 0);
      if (declared > limit) throw new TooBig();
      // A file's download gets more time than a page (2 minutes on a slow line).
      clearTimeout(timer);
      timer = setTimeout(() => ctl.abort(), 120_000);
      sink = (deps.openFile ?? cacheFile)(name);
    };
    const kept: Uint8Array[] = [];
    let cut = false;
    const onChunk = async (chunk: Uint8Array) => {
      size += chunk.length;
      if (!what) {
        pending.push(chunk);
        pendingSize += chunk.length;
        if (pendingSize < 4096) return true;
        decide();
        chunk = new Uint8Array(0);
      }
      const pieces = pending.length ? pending.splice(0) : [chunk];
      for (const piece of pieces) {
        if (!piece.length) continue;
        if (sink) await sink.write(piece);
        else kept.push(piece);
      }
      if (size <= limit) return true;
      // A file past its limit is not read at all; text is read up to the limit.
      if (sink) throw new TooBig();
      cut = true;
      return false;
    };
    let read: Awaited<ReturnType<typeof readCapped>>;
    try {
      read = await readCapped(res, LINK_LIMITS.mediaBytes + 1, onChunk);
      if (!what) {
        decide();
        await onChunk(new Uint8Array(0));
      }
    } catch (e) {
      if (e instanceof TooBig)
        return { ok: false, reason: 'too-big', megabytes: Math.round(limit / 1_000_000) };
      return { ok: false, reason: size ? 'unreadable' : 'offline' };
    }
    const kind = what as ReturnType<typeof linkKind> | null;
    if (!kind) return { ok: false, reason: 'empty' };
    if (sink) {
      const file = sink as FileSink;
      file.close();
      sink = null;
      if (!size) {
        file.discard();
        return { ok: false, reason: 'empty' };
      }
      return {
        ok: true,
        kind: 'file',
        url: finalUrl,
        path: file.path,
        name,
        mime: (contentType ?? '').split(';')[0].trim(),
        type: kind.type,
      };
    }
    const bytes = new Uint8Array(kept.reduce((n, k) => n + k.length, 0));
    let o = 0;
    for (const k of kept) {
      bytes.set(k.length > bytes.length - o ? k.subarray(0, bytes.length - o) : k, o);
      o += k.length;
    }
    const body = bodyText(bytes, cut || read.truncated).slice(0, PAGE_LIMITS.maxHtmlChars);
    const page = (title: string, text: string, note?: string): LinkResult =>
      text.trim().length < LINK_LIMITS.minText
        ? { ok: false, reason: 'empty' }
        : {
            ok: true,
            kind: 'page',
            page: {
              url: finalUrl,
              title: title || finalUrl,
              text: text.slice(0, PAGE_LIMITS.maxTextChars),
            },
            note,
          };
    if (kind.kind === 'feed') {
      const f = feedText(body);
      return page(f.title, f.text);
    }
    if (kind.kind === 'json') return page('', jsonText(body));
    if (kind.kind === 'text') return page('', body);

    const own = extractPage(body);
    const video = videoInfo(body, finalUrl);
    if (video) {
      const captions = video.captionUrl ? await fetchCaptions(video.captionUrl, get) : '';
      const said = captions || video.transcript;
      const about = videoText(video, captions);
      // A page that is only its video (a player page) is the video; an article with a video in
      // it keeps its own text, with the video's words after.
      const text = own.text.length >= LINK_LIMITS.thinText ? `${own.text}\n\n${about}` : about;
      return page(video.title || own.title, text, said ? undefined : NO_CAPTIONS_NOTE);
    }
    // A bot check is not the page: it is not read, solved or rendered (reason 'blocked').
    if (botPage(body, own.text.length)) return { ok: false, reason: 'blocked' };
    const access = pageAccess(body, own.text.length);
    if (own.text.trim().length < LINK_LIMITS.thinText || access === 'login') {
      const shown = await renderedPage(finalUrl, deps);
      if (shown) return shown;
    }
    if (access === 'login') return { ok: false, reason: 'login' };
    if (access === 'paywall')
      return own.text.trim().length < LINK_LIMITS.thinText
        ? { ok: false, reason: 'paywall' }
        : page(own.title, own.text, PAYWALL_NOTE);
    return page(own.title, own.text);
  } catch {
    return { ok: false, reason: 'unreadable' };
  } finally {
    clearTimeout(timer);
    (sink as FileSink | null)?.discard();
  }
}

/** The captions a video page points at, as text ('' when they can't be had). */
async function fetchCaptions(
  url: string,
  get: (u: string, accept: string) => Promise<Response>,
): Promise<string> {
  try {
    const res = await get(url, 'text/vtt,text/xml,application/json,*/*;q=0.5');
    if ((res.status ?? 200) !== 200) return '';
    const r = await readCapped(res, LINK_LIMITS.captionBytes);
    return captionsText(bodyText(r.bytes, r.truncated));
  } catch {
    return '';
  }
}

/**
 * The page as the on-device browser shows it, when that gives real text; else null (the caller
 * then says what the plain read found).
 */
async function renderedPage(url: string, deps: LinkDeps): Promise<LinkResult | null> {
  if (!deps.render) return null;
  const r = await deps.render(url).catch(() => null);
  if (!r) return null;
  const finalUrl = readableUrl(r.url) ? r.url : url;
  const own = extractPage(r.html.slice(0, PAGE_LIMITS.maxHtmlChars));
  // What the screen would show is the fallback: some pages have no paragraphs in their markup.
  const text = own.text.trim().length >= LINK_LIMITS.thinText ? own.text : r.text.trim();
  if (text.length < LINK_LIMITS.minText) return null;
  const access = pageAccess(r.html, text.length);
  if (access === 'login' || botPage(r.html, text.length)) return null;
  return {
    ok: true,
    kind: 'page',
    page: {
      url: finalUrl,
      title: own.title || r.title || finalUrl,
      text: text.slice(0, PAGE_LIMITS.maxTextChars),
    },
    note: access === 'paywall' ? PAYWALL_NOTE : undefined,
    rendered: true,
  };
}

/** One web page's text (a file behind the link is not read here: see fetchLink). */
export async function fetchPage(url: string, doFetch?: Fetch): Promise<PageResult> {
  const r = await fetchLink(url, {
    doFetch: doFetch as unknown as Fetch | undefined,
    // Nothing is saved: a file reply is dropped as it starts.
    openFile: () => ({ path: '', write: () => {}, close: () => {}, discard: () => {} }),
  });
  if (r.ok)
    return r.kind === 'page' ? { ok: true, page: r.page } : { ok: false, reason: 'not-html' };
  if (r.reason === 'offline' || r.reason === 'empty') return { ok: false, reason: r.reason };
  return { ok: false, reason: 'unreadable' };
}
