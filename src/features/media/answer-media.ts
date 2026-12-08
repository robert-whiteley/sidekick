/**
 * What an answer shows of a moment, and how: a photo, a clip, a strip of pictures, or a point in a
 * link video. Pure (no React, no native); the cards in features/ask draw it. Tested in
 * __tests__/answer-media-test.ts.
 *
 * `AnswerMedia` is the shape the recall side hands over (live-video plan, 9.0). Everything here
 * maps it to what the chat keeps (`ChatMedia`) and decides how it plays: a clip needs the stored
 * video to still be there, else the card falls back to the stored pictures and says so.
 */

import type { Segment } from './media-logic';

/** One stored picture of a moment (a live-camera keyframe, a photo, or a frame of a link video). */
export type FrameRef = {
  momentId: number;
  at: number;
  path: string | null;
  thumb: string | null;
  sim?: number;
  ocrText?: string;
  caption?: string;
  source: 'live' | 'video';
  videoMs?: number;
};

/** What the recall answer attaches. */
export type AnswerMedia = {
  kind: 'photo' | 'clip' | 'strip';
  at: number;
  endAt?: number;
  frames: FrameRef[];
  /** A link video: the page, and the second the passage starts. */
  sourceUrl?: string;
  tSec?: number;
};

/** A passage of a link video: where it is and what it says (shown on the video card). */
export type LinkMoment = {
  url: string;
  title?: string;
  channel?: string;
  /** Second the passage starts at. */
  tSec: number;
  /** What is said there (or read from the frame). */
  passage?: string;
  thumb?: string | null;
  /** Reading the rest of the video is still going: 0 to 1, absent when done. */
  progress?: number;
  /** The video has no captions: the card says so plainly. */
  captions?: 'official' | 'auto' | 'none' | 'speech';
  /** The video's own record, so "Forget this video" knows what to remove. */
  sourceId?: number;
};

/** A picture in a strip or a swipe: when, and where it is stored. */
export type StripFrame = { at: number; path: string };

/** A stored moment shown in the chat. 'video' is a clip of the camera's stored video. */
export type ChatMedia = {
  momentAt: number;
  kind: 'video' | 'photo' | 'audio' | 'strip' | 'link';
  path?: string;
  /** A clip: where it starts and stops (wall-clock ms). The player opens at `startAt`. */
  startAt?: number;
  endAt?: number;
  /** A strip: the pictures, oldest first. */
  frames?: StripFrame[];
  /** The place name for the label ("Kitchen"). */
  place?: string | null;
  /** The moment's own id, so "Delete this moment" knows which. */
  momentId?: number;
  /** "Not this one": the next candidates, best first. */
  alternates?: ChatMedia[];
  /** A link video's passage. */
  link?: LinkMoment;
};

/** Seconds of video kept before the moment, and after its end, when a clip is cut. */
export const CLIP_PAD_BEFORE_MS = 3_000;
export const CLIP_PAD_AFTER_MS = 3_000;
/** A clip is never shorter than this, so a single instant still plays. */
export const CLIP_MIN_MS = 6_000;

/** The span a clip covers: a few seconds before the moment, through its end. */
export function clipWindow(at: number, endAt?: number): { from: number; to: number } {
  const from = at - CLIP_PAD_BEFORE_MS;
  const to = Math.max((endAt ?? at) + CLIP_PAD_AFTER_MS, from + CLIP_MIN_MS);
  return { from, to };
}

/** How much of [from, to) the stored video segments cover (0 to 1). */
export function videoCoverage(segs: Segment[], from: number, to: number): number {
  const span = to - from;
  if (span <= 0) return 0;
  let covered = 0;
  for (const s of segs) {
    const a = Math.max(s.startMs, from);
    const b = Math.min(s.endMs, to);
    if (b > a) covered += b - a;
  }
  return Math.min(1, covered / span);
}

/**
 * How a clip is shown: 'clip' (the video is stored), 'partial' (some of it is gone: it plays and
 * says so), 'frames' (the video has expired: the stored pictures are shown instead).
 */
export function clipMode(segs: Segment[], from: number, to: number): 'clip' | 'partial' | 'frames' {
  const c = videoCoverage(segs, from, to);
  if (c <= 0) return 'frames';
  return c >= 0.95 ? 'clip' : 'partial';
}

/** The plain words under a card whose video is gone. */
export const NOTES = {
  expired: 'The video is no longer kept. These are the pictures saved from then.',
  noVideoOnIphone: 'The iPhone does not record video. These are the pictures saved from then.',
  expiredNoPictures: 'The video and its pictures are no longer kept. This is what I wrote down.',
  partial: 'Part of the video is no longer kept.',
  gone: 'This picture is no longer kept.',
} as const;

function clockOf(at: number): string {
  const d = new Date(at);
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** "14:32", "Yesterday 14:32" or "Mon 2 Dec 14:32", then ", Kitchen" when the place is known. */
export function timeLabel(at: number, place?: string | null, now: number = Date.now()): string {
  const d = new Date(at);
  const n = new Date(now);
  const dayStart = (x: Date) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
  const daysAgo = Math.round((dayStart(n) - dayStart(d)) / 86_400_000);
  let when = clockOf(at);
  if (daysAgo === 1) when = `Yesterday ${when}`;
  else if (daysAgo !== 0)
    when = `${DAYS[d.getDay()]} ${d.getDate()} ${MONTHS[d.getMonth()]} ${when}`;
  const p = place?.trim();
  return p ? `${when}, ${p}` : when;
}

/** "12:40" or "1:02:03": a position in a video. */
export function mmss(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const r = s % 60;
  const two = (n: number) => String(n).padStart(2, '0');
  return h ? `${h}:${two(m)}:${two(r)}` : `${m}:${two(r)}`;
}

const YT_HOSTS = /^(www\.|m\.|music\.)?youtube\.com$/;
const MEDIA_FILE = /\.(mp4|m4v|webm|mov|ogv)$/i;

/** The video's id on YouTube from a watch, short, embed, shorts or live link; null for others. */
export function youtubeId(url: string): string | null {
  try {
    const u = new URL(url);
    const ok = (id: string | null | undefined) => (id && /^[\w-]{11}$/.test(id) ? id : null);
    if (u.hostname === 'youtu.be') return ok(u.pathname.split('/')[1]);
    if (!YT_HOSTS.test(u.hostname)) return null;
    if (u.pathname === '/watch') return ok(u.searchParams.get('v'));
    const m = /^\/(embed|shorts|live|v)\/([\w-]{11})/.exec(u.pathname);
    return m ? m[2] : null;
  } catch {
    return null;
  }
}

/**
 * A link that opens the video at a second: YouTube as youtu.be/ID?t=N, a direct video file or a
 * Vimeo page with a #t= fragment, any other page unchanged (the page itself, since it is not
 * known how that site takes a time).
 */
export function linkAtTime(url: string, tSec: number): string {
  const t = Math.max(0, Math.floor(tSec));
  const id = youtubeId(url);
  if (id) return t ? `https://youtu.be/${id}?t=${t}` : `https://youtu.be/${id}`;
  try {
    const u = new URL(url);
    if (!t) return url;
    if (u.hostname.endsWith('vimeo.com')) return `${u.origin}${u.pathname}${u.search}#t=${t}s`;
    if (MEDIA_FILE.test(u.pathname)) return `${u.origin}${u.pathname}${u.search}#t=${t}`;
  } catch {
    // Not a URL: hand it back as it came.
  }
  return url;
}

/** The text under a link card's time: what is said there, trimmed to fit a card. */
export function passageLine(passage: string | undefined, max = 220): string {
  const p = (passage ?? '').replace(/\s+/g, ' ').trim();
  if (p.length <= max) return p;
  const cut = p.slice(0, max);
  return `${cut.slice(0, Math.max(cut.lastIndexOf(' '), max - 30))}…`;
}

/** What the card says when the video was read without its spoken words. */
export function captionsNote(c: LinkMoment['captions']): string | null {
  if (c === 'none') return 'This video has no captions, so this is from its pictures only.';
  if (c === 'auto') return 'From the video’s automatic captions, so some words may be off.';
  if (c === 'speech') return 'From the speech heard in the video, so some words may be off.';
  return null;
}

/** Progress line for a video still being read ("Reading the video… 40%"), null when done. */
export function readingLine(progress: number | undefined): string | null {
  if (progress == null || progress >= 1) return null;
  return `Reading the video… ${Math.round(Math.max(0, progress) * 100)}%`;
}

/** Turns what recall hands over into what the chat keeps. */
export function toChatMedia(
  am: AnswerMedia,
  extra: { place?: string | null; alternates?: ChatMedia[]; link?: Partial<LinkMoment> } = {},
): ChatMedia {
  const first = am.frames[0];
  const stored = (f: FrameRef | undefined) => f?.path ?? f?.thumb ?? undefined;
  const base = {
    momentAt: am.at,
    // A glance (negative id, a small picture kept an hour) is no stored moment to delete.
    momentId: first && first.momentId >= 0 ? first.momentId : undefined,
    place: extra.place ?? null,
    alternates: extra.alternates?.length ? extra.alternates : undefined,
  };
  if (am.sourceUrl) {
    return {
      ...base,
      kind: 'link',
      path: stored(first),
      link: {
        url: am.sourceUrl,
        tSec: am.tSec ?? Math.round((first?.videoMs ?? 0) / 1000),
        passage: first?.caption ?? first?.ocrText,
        thumb: first?.thumb ?? first?.path ?? null,
        ...extra.link,
      },
    };
  }
  if (am.kind === 'clip') {
    const w = clipWindow(am.at, am.endAt);
    return { ...base, kind: 'video', path: stored(first), startAt: w.from, endAt: w.to };
  }
  if (am.kind === 'strip') {
    const frames = am.frames.flatMap((f) => {
      const p = stored(f);
      return p ? [{ at: f.at, path: p }] : [];
    });
    return { ...base, kind: 'strip', frames: frames.sort((a, b) => a.at - b.at) };
  }
  return { ...base, kind: 'photo', path: stored(first) };
}

/** "Not this one": the next candidate, which keeps the rest; null when there is none. */
export function anotherOne(m: ChatMedia): ChatMedia | null {
  const [next, ...rest] = m.alternates ?? [];
  if (!next) return null;
  return { ...next, alternates: rest.length ? rest : undefined, place: next.place ?? m.place };
}

/** The strip's one-line description ("5 pictures, 12:01 to 12:09"). */
export function stripCaption(frames: StripFrame[]): string {
  if (!frames.length) return '';
  const n = frames.length;
  const noun = n === 1 ? 'picture' : 'pictures';
  const a = clockOf(frames[0].at);
  const b = clockOf(frames[n - 1].at);
  return n === 1 || a === b ? `${n} ${noun}, ${a}` : `${n} ${noun}, ${a} to ${b}`;
}

/** The screen-reader sentence for a card. */
export function mediaLabel(m: ChatMedia, now: number = Date.now()): string {
  if (m.kind === 'link' && m.link) {
    const where = m.link.title ? `${m.link.title}, ` : '';
    return `Video passage, ${where}at ${mmss(m.link.tSec)}`;
  }
  if (m.kind === 'strip') return `Pictures from ${stripCaption(m.frames ?? [])}`;
  const what = m.kind === 'video' ? 'Clip' : m.kind === 'audio' ? 'Recording' : 'Photo';
  return `${what} from ${timeLabel(m.momentAt, m.place, now)}`;
}

/**
 * Pictures near a time for the expired-video fallback: those inside [from, to), or the nearest
 * few when none fall inside (the camera keeps one in a while in a quiet scene). Oldest first.
 */
export function framesForWindow(
  stored: StripFrame[],
  from: number,
  to: number,
  max = 8,
): StripFrame[] {
  const inside = stored.filter((f) => f.at >= from && f.at < to);
  const mid = (from + to) / 2;
  const pool = inside.length
    ? inside
    : [...stored].sort((a, b) => Math.abs(a.at - mid) - Math.abs(b.at - mid)).slice(0, 3);
  if (pool.length <= max) return [...pool].sort((a, b) => a.at - b.at);
  // Thin evenly, keeping the first and last.
  const out: StripFrame[] = [];
  for (let i = 0; i < max; i++) out.push(pool[Math.round((i * (pool.length - 1)) / (max - 1))]);
  return out;
}

/** A strip with more pictures than this is drawn as a grid, newest first. */
export const STRIP_ROW_MAX = 8;
/** A grid shows this many at first, with "Show more" for the rest. */
export const GRID_PAGE = 12;

/**
 * How a set of pictures is laid out: a few are a row, oldest first (evidence in order, like the
 * frames under a count); many are a grid, newest first (a list of what was found), shown a page
 * at a time.
 */
export function stripLayout(
  frames: StripFrame[],
  pages = 1,
): { layout: 'row' | 'grid'; shown: StripFrame[]; more: number } {
  if (frames.length <= STRIP_ROW_MAX)
    return {
      layout: 'row',
      shown: [...frames].sort((a, b) => a.at - b.at),
      more: 0,
    };
  const newest = [...frames].sort((a, b) => b.at - a.at);
  const shown = newest.slice(0, GRID_PAGE * Math.max(1, pages));
  return { layout: 'grid', shown, more: newest.length - shown.length };
}
