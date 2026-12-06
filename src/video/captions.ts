/**
 * Captions with their times: WebVTT, SRT, YouTube's JSON3 and its caption XML become cues
 * (start, end, text), rolling-caption repeats are removed, and the cues are cut into chunks of
 * about half a minute that are saved to memory with a `[m:ss]` mark, so a question about a video
 * can be answered with the time the passage starts. Pure: no network, no phone.
 */

export type Cue = { startMs: number; endMs: number; text: string };
export type Chunk = { startMs: number; endMs: number; text: string };

/** Inside a chunk, a cue that starts this long after the last mark gets its own "[m:ss]". */
const INNER_MARK_MS = 10_000;

const ENTITIES: Record<string, string> = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
  nbsp: ' ',
};

function decode(s: string): string {
  return s.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, e: string) => {
    if (e[0] === '#') {
      const n = e[1] === 'x' || e[1] === 'X' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
      return Number.isFinite(n) && n > 0 && n < 0x110000 ? String.fromCodePoint(n) : m;
    }
    return ENTITIES[e.toLowerCase()] ?? m;
  });
}

const oneLine = (s: string) => s.replace(/\s+/g, ' ').trim();
const plain = (s: string) => oneLine(decode(s.replace(/<[^>]*>/g, ' ')));

/** "01:02:03.500", "02:03,500" or "3.5" → ms. */
export function timestampMs(t: string): number {
  const parts = t.trim().replace(',', '.').split(':');
  if (!parts.length || parts.length > 3) return 0;
  const secs = parts.reduce((n, x) => n * 60 + (Number.isFinite(Number(x)) ? Number(x) : 0), 0);
  return Math.round(secs * 1000);
}

/** "12:40", or "1:02:03" from an hour on. */
export function clockMs(ms: number): string {
  const s = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const ss = String(s % 60).padStart(2, '0');
  return h ? `${h}:${String(m).padStart(2, '0')}:${ss}` : `${m}:${ss}`;
}

function fromTimedBlocks(body: string): Cue[] {
  const cues: Cue[] = [];
  for (const block of body.split(/\r?\n\s*\r?\n/)) {
    const lines = block.split(/\r?\n/);
    const i = lines.findIndex((l) => l.includes('-->'));
    if (i < 0) continue;
    const [a, b] = lines[i].split('-->');
    const text = plain(lines.slice(i + 1).join(' '));
    if (!text) continue;
    const startMs = timestampMs(a);
    // Cue settings ("align:start") follow the end time.
    const endMs = timestampMs((b ?? '').trim().split(/\s+/)[0] ?? '');
    cues.push({ startMs, endMs: Math.max(endMs, startMs), text });
  }
  return cues;
}

type Json = Record<string, unknown>;
const isObj = (v: unknown): v is Json => !!v && typeof v === 'object' && !Array.isArray(v);

function fromJson3(body: string): Cue[] {
  const cues: Cue[] = [];
  try {
    const j = JSON.parse(body) as unknown;
    const events = isObj(j) && Array.isArray(j.events) ? j.events.filter(isObj) : [];
    for (const e of events) {
      const segs = Array.isArray(e.segs) ? e.segs.filter(isObj) : [];
      const text = oneLine(segs.map((s) => (typeof s.utf8 === 'string' ? s.utf8 : '')).join(''));
      if (!text) continue;
      const startMs = Number(e.tStartMs ?? 0);
      cues.push({ startMs, endMs: startMs + Number(e.dDurationMs ?? 0), text });
    }
  } catch {
    // Not JSON: no cues.
  }
  return cues;
}

function fromXml(body: string): Cue[] {
  const cues: Cue[] = [];
  for (const m of body.matchAll(/<(text|p)\b([^>]*)>([\s\S]*?)<\/\1>/gi)) {
    const attr = (re: RegExp) => re.exec(m[2])?.[1];
    const start = attr(/\bstart\s*=\s*"([\d.]+)"/);
    const dur = attr(/\bdur\s*=\s*"([\d.]+)"/);
    const t = attr(/\bt\s*=\s*"(\d+)"/);
    const d = attr(/\bd\s*=\s*"(\d+)"/);
    // The XML holds escaped HTML: decoded twice.
    const text = oneLine(decode(decode(m[3].replace(/<[^>]*>/g, ' '))));
    if (!text) continue;
    const startMs = start ? Math.round(Number(start) * 1000) : t ? Number(t) : 0;
    const len = dur ? Math.round(Number(dur) * 1000) : d ? Number(d) : 0;
    cues.push({ startMs, endMs: startMs + len, text });
  }
  return cues;
}

/**
 * Rolling captions repeat the line before with new words added: keep only the new words. Cues
 * come back in time order.
 */
export function dedupeCues(cues: Cue[]): Cue[] {
  const sorted = [...cues].sort((a, b) => a.startMs - b.startMs);
  const out: Cue[] = [];
  let last = '';
  for (const c of sorted) {
    if (c.text === last) continue;
    const text = last && c.text.startsWith(last) ? c.text.slice(last.length).trim() : c.text;
    last = c.text;
    if (text) out.push({ ...c, text });
  }
  return out;
}

/** Any caption file's text as cues. Empty when nothing in it is a caption. */
export function parseCues(raw: string): Cue[] {
  const body = raw.replace(/^﻿/, '').trimStart();
  if (!body) return [];
  let cues: Cue[];
  if (body.startsWith('{')) cues = fromJson3(body);
  else if (/^WEBVTT/.test(body) || /-->/.test(body)) cues = fromTimedBlocks(body);
  else cues = fromXml(body);
  return dedupeCues(cues);
}

export const CHUNK_MS = 30_000;
export const CHUNK_CHARS = 360;

/** Cues cut into chunks of about [spanMs] (and never more than [maxChars] of words). */
export function chunkCues(cues: Cue[], spanMs = CHUNK_MS, maxChars = CHUNK_CHARS): Chunk[] {
  const out: Chunk[] = [];
  let cur: Chunk | null = null;
  let lastMark = 0;
  for (const c of cues) {
    if (cur && (c.startMs - cur.startMs >= spanMs || cur.text.length + c.text.length >= maxChars)) {
      out.push(cur);
      cur = null;
    }
    if (cur) {
      // A time a question may ask about stays within seconds of its mark.
      const mark = c.startMs - lastMark >= INNER_MARK_MS;
      if (mark) lastMark = c.startMs;
      cur.text = `${cur.text} ${mark ? `[${clockMs(c.startMs)}] ` : ''}${c.text}`;
      cur.endMs = Math.max(cur.endMs, c.endMs);
    } else {
      cur = { startMs: c.startMs, endMs: c.endMs, text: c.text };
      lastMark = c.startMs;
    }
  }
  if (cur) out.push(cur);
  return out;
}

/** One chunk per line, "[12:40] what was said": what is saved to memory and read by the model. */
export function chunksText(chunks: Chunk[]): string {
  return chunks.map((c) => `[${clockMs(c.startMs)}] ${c.text}`).join('\n');
}

/** Chunks from the text [chunksText] wrote (a saved video read back). */
export function chunksFromText(text: string): Chunk[] {
  const out: Chunk[] = [];
  for (const line of text.split('\n')) {
    const m = /^\[(\d+(?::\d{2}){1,2})\]\s*(.+)$/.exec(line.trim());
    if (m) out.push({ startMs: timestampMs(m[1]), endMs: timestampMs(m[1]), text: m[2] });
  }
  return out;
}
