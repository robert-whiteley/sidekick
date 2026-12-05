/**
 * A link that opens a video at a second, and the time a spoken answer names. YouTube's short
 * form takes `?t=`; a direct media file or Vimeo takes a fragment; any other page is opened as
 * it is (a page's own player has no address for a time Sidekick can know).
 */

const YT_HOSTS = new Set(['youtube.com', 'www.youtube.com', 'm.youtube.com', 'music.youtube.com']);
const ID = /^[A-Za-z0-9_-]{11}$/;
const MEDIA_FILE = /\.(mp4|m4v|mov|webm|mkv|ogv|mp3|m4a|ogg|wav)$/i;

/** The video id of a YouTube address (watch, short link, shorts, embed, live), or null. */
export function youtubeId(url: string): string | null {
  let u: URL;
  try {
    u = new URL(url);
  } catch {
    return null;
  }
  const host = u.hostname.toLowerCase();
  let id: string | null = null;
  if (host === 'youtu.be') id = u.pathname.split('/')[1] ?? null;
  else if (YT_HOSTS.has(host)) {
    if (u.pathname === '/watch') id = u.searchParams.get('v');
    else {
      const m = /^\/(?:shorts|embed|live|v)\/([^/?#]+)/.exec(u.pathname);
      id = m?.[1] ?? null;
    }
  }
  return id && ID.test(id) ? id : null;
}

/** The address that opens [url]'s video at [sec] seconds, or the page itself when no time fits. */
export function linkAt(url: string, sec: number): string {
  const t = Math.max(0, Math.floor(sec));
  const id = youtubeId(url);
  if (id) return t ? `https://youtu.be/${id}?t=${t}` : `https://youtu.be/${id}`;
  let u: URL;
  try {
    u = new URL(url);
  } catch {
    return url;
  }
  const host = u.hostname.toLowerCase();
  if (u.protocol !== 'https:' && u.protocol !== 'http:') return url;
  if (MEDIA_FILE.test(u.pathname) || host === 'vimeo.com' || host.endsWith('.vimeo.com')) {
    u.hash = host.includes('vimeo') ? `t=${t}s` : `t=${t}`;
    return u.toString();
  }
  return url;
}

/**
 * The first time an answer names as "[12:40]" or "12:40" (or "1:02:03"), in seconds, or null.
 * The model is given the saved video's passages with these marks, so the time it names is the
 * one the passage starts at.
 */
export function timeNamed(answer: string): number | null {
  const m = /(?<![\d:])(?:(\d{1,2}):)?([0-5]?\d):([0-5]\d)(?![\d:])/.exec(answer);
  if (!m) return null;
  return Number(m[1] ?? 0) * 3600 + Number(m[2]) * 60 + Number(m[3]);
}

/** The "Open at 12:40" link for an answer about the video at [url]; null when it names no time. */
export function openAtLink(
  answer: string,
  url: string,
  label = (t: string) => `Open at ${t}`,
): { label: string; href: string } | null {
  const sec = timeNamed(answer);
  if (sec === null) return null;
  const href = linkAt(url, sec);
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const s = String(sec % 60).padStart(2, '0');
  return { label: label(h ? `${h}:${String(m).padStart(2, '0')}:${s}` : `${m}:${s}`), href };
}
