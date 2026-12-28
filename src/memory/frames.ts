import { DARK_ABOVE } from './frame-index-logic';
import { Platform } from 'react-native';

import SidekickNative, { type FrameJournalEntry } from '../../modules/sidekick-native';
import { EMBED_DIMS, getDb, vecParam } from './db';
import { ensureFramesVec2, framesVec2Shape, insertFrames, vec2Param, vec2Sql } from './timeline';
import type { FrameInput, FrameSrc } from './video-contract';
import { FAST_DIMS, FAST_VEC_TYPE } from '@/engine/fast-embed';
import { placeForFrame } from '@/engine/place-logic';
import { here } from '@/engine/places';
import { mayGrowMemory } from '@/engine/storage-guard';
import { keptFile } from './media-files';
import { readTextOf } from './photo-ocr';
import type { Segment } from '@/features/media/media-logic';
import { errorLabel } from '@/engine/log';
import { ftsQuery } from './search-logic';
import type { HeardLine } from './recall-logic';
import { nextWatchFrame, unchangedSinceFed } from '@/engine/camera-logic';
import { isDownloaded, modelPath } from '@/engine/downloads';
import { EMBEDDER_FILE } from '@/engine/models';
import { embedderEvictsChat } from '@/engine/residency';

/**
 * Live camera frames in memory. The native pipeline embeds each kept frame (EmbeddingGemma 2,
 * the same vector space as text questions) and writes a journal line; here each line becomes a
 * moment (kind 'frame') with its vector in photos_vec, so "red car" finds a red-car frame
 * directly. Frames with text get a full-resolution still and are OCR'd like photos.
 */

/** One journal line from the native camera pipeline (vector null: embedded later in JS). */
export type FrameLine = {
  kind: 'frame';
  at: number;
  path: string;
  vector: number[] | null;
  ocrNeeded: boolean;
  /** Full-resolution still (text or a plate was seen): the photo kept for that moment. */
  stillPath?: string;
  /** Version 2 lines: the fast model's int8 vector (null: not made), the small picture, quality, lens. */
  vec2?: number[] | null;
  thumb?: string;
  sharp?: number;
  dark?: number;
  motion?: number;
  src?: FrameSrc;
  lens?: string;
};

const finite = (x: unknown): number | undefined =>
  typeof x === 'number' && Number.isFinite(x) ? x : undefined;

/** The live camera exists on Android only. */
const android = Platform.OS === 'android';

/** Parses one journal line; null when it is not a usable frame (wrong kind, size or JSON). */
export function parseFrameLine(line: string): FrameLine | null {
  try {
    const x = JSON.parse(line) as Partial<FrameJournalEntry>;
    if (x.kind !== 'frame' || typeof x.at !== 'number' || typeof x.path !== 'string') return null;
    const vector = Array.isArray(x.vector) && x.vector.length === EMBED_DIMS ? x.vector : null;
    // A vector of the wrong size is unusable; null means "not embedded yet".
    if (x.vector != null && !vector) return null;
    return {
      kind: 'frame',
      at: x.at,
      path: x.path,
      vector,
      ocrNeeded: !!x.ocrNeeded,
      stillPath: typeof x.stillPath === 'string' ? x.stillPath : undefined,
      // A fast vector of the wrong size is dropped, not the frame: it is made again later.
      vec2:
        Array.isArray(x.vec2) &&
        x.vec2.length === FAST_DIMS &&
        x.vec2.every((n) => Number.isFinite(n))
          ? x.vec2
          : null,
      thumb: typeof x.thumb === 'string' ? x.thumb : undefined,
      sharp: finite(x.sharp),
      dark: finite(x.dark),
      motion: finite(x.motion),
      src: x.src === 'usb' || x.src === 'phone' || x.src === 'ios' ? x.src : undefined,
      lens: typeof x.lens === 'string' ? x.lens : undefined,
    };
  } catch {
    return null;
  }
}

let draining: Promise<number> | null = null;

/** Told about each batch of new embedded frames (camera watches, see engine/focus-watch.ts). */
const frameListeners = new Set<
  (frames: { at: number; path: string; vector: number[] }[]) => void
>();
export function onNewFrames(
  l: (frames: { at: number; path: string; vector: number[] }[]) => void,
): () => void {
  frameListeners.add(l);
  return () => frameListeners.delete(l);
}

let lastFed: { at: number; sig?: number[] } | null = null;
let feeding = false;
/** Frames handed over and left out as unchanged since the last log line (once a minute). */
const feedCount = { fed: 0, same: 0, since: 0 };

/** `[watch-feed] …` about once a minute, from the feed itself (no frames handed over, no line). */
function logFeed(now: number) {
  if (!feedCount.since) feedCount.since = now;
  if (now - feedCount.since < 60_000) return;
  console.log(
    `[watch-feed] ${Math.round((now - feedCount.since) / 1000)} s: fed ${feedCount.fed}, same scene skipped ${feedCount.same}`,
  );
  feedCount.fed = 0;
  feedCount.same = 0;
  feedCount.since = now;
}

/** Tests: forget what was handed over. */
export function resetLiveFeed() {
  lastFed = null;
  feedCount.fed = 0;
  feedCount.same = 0;
  feedCount.since = 0;
}

/**
 * iPhone: hands the live camera's newest frame to the camera watches, with its vector (the same
 * model photos are searched with). One frame at a time, and none while that model would push the
 * chat model out of memory (small iPhones) or is not downloaded. Nothing is stored. Returns
 * whether a frame was handed over.
 */
export async function feedLiveFrame(): Promise<boolean> {
  if (Platform.OS !== 'ios' || feeding || !frameListeners.size) return false;
  if (!isDownloaded(EMBEDDER_FILE) || embedderEvictsChat()) return false;
  let latest: { at: number; path: string; sig?: number[] }[] = [];
  try {
    latest = SidekickNative.cameraLatestFrames(1);
  } catch {
    return false;
  }
  const f = nextWatchFrame(latest, lastFed?.at ?? 0);
  if (!f) return false;
  // The same scene as the frame handed over last: nothing new for a watch, and its vector would
  // cost the phone seconds. A still scene is still handed over every REFEED_MS.
  if (unchangedSinceFed(f, lastFed)) {
    feedCount.same++;
    logFeed(Date.now());
    return false;
  }
  feeding = true;
  try {
    lastFed = { at: f.at, sig: f.sig };
    feedCount.fed++;
    logFeed(Date.now());
    const [vector] = await SidekickNative.embedImages(
      modelPath(EMBEDDER_FILE),
      [f.path],
      EMBED_DIMS,
    );
    if (!vector) return false;
    frameListeners.forEach((l) => l([{ at: f.at, path: f.path, vector }]));
    return true;
  } catch (e) {
    console.log(`[camera] watch frame not read: ${errorLabel(e)}`);
    return false;
  } finally {
    feeding = false;
  }
}

/** Moves new frames from the native journal into memory; returns how many were added. */
export function ingestFrames(): Promise<number> {
  // iPhone: the keyframes kept while Sidekick was in front (LiveCamera.swift), without vectors
  // (the idle pass gives them one, as for photos).
  if (!android && Platform.OS !== 'ios') return Promise.resolve(0);
  draining ??= ingestNow().finally(() => (draining = null));
  return draining;
}

async function ingestNow(): Promise<number> {
  // Phone storage full: frames wait in the camera's folder until there is space.
  if (!mayGrowMemory()) return 0;
  const frames = SidekickNative.cameraFramesDrain(null)
    .map(parseFrameLine)
    .filter((f) => !!f);
  if (!frames.length) return 0;
  const toRead: number[] = [];
  // Where the phone was (when location is allowed), like every other moment: "what did I see in
  // Leeds" and the Timeline's place name.
  const last = here();
  // The fast-vector table exists once a frame has such a vector (another model's size starts it anew).
  if (frames.some((f) => f.vec2)) await ensureFramesVec2(FAST_DIMS, FAST_VEC_TYPE);
  console.log(
    `[frames] drained ${frames.length}, ${frames.filter((f) => f.vec2).length} with a fast vector, ${frames.filter((f) => f.vector).length} with a big vector`,
  );
  const inputs: FrameInput[] = frames.map((f) => {
    const p = placeForFrame(f.at, last);
    return {
      at: f.at,
      // The full-resolution still (text or a plate was seen) is the photo kept for that moment.
      path: f.stillPath ?? f.path,
      thumb: f.thumb ?? null,
      src: f.src ?? 'phone',
      lens: f.lens ?? null,
      sharp: f.sharp ?? null,
      dark: f.dark ?? null,
      motion: f.motion ?? null,
      // Only a frame with text waits to be read; the others are read, no words.
      ocrText: f.ocrNeeded ? undefined : '',
      lat: p?.lat ?? null,
      lon: p?.lon ?? null,
      place: p?.place ?? null,
      vector: f.vector,
      vec2: f.vec2 ?? null,
    };
  });
  const ids = await insertFrames(inputs);
  frames.forEach((f, i) => {
    if (f.ocrNeeded) toRead.push(ids[i]);
  });
  const embedded = frames.flatMap((f) =>
    f.vector ? [{ at: f.at, path: f.path, vector: f.vector }] : [],
  );
  if (embedded.length) frameListeners.forEach((l) => l(embedded));
  // OCR after the batch is saved (each ~1 s); not awaited so ingest never blocks a question.
  for (const id of toRead) void readTextOf(id).catch(() => {});
  return frames.length;
}

export type FrameHit = {
  id: number;
  at: number;
  sim: number;
  path: string | null;
  text: string;
  /** The place name the frame was tagged with (when location was allowed). */
  place?: string | null;
  /** Sharpness (variance of the Laplacian) from frame_meta, when the camera measured it. */
  sharp?: number | null;
};

/**
 * Frames the camera measured as black (a covered lens) are never what a question asked for: one was
 * nearest to "sign" and was shown as the picture of it (Pixel 5, 27 Dec).
 */
const NOT_BLACK = `id NOT IN (SELECT moment_id FROM frame_meta WHERE dark >= ${DARK_ABOVE})`;

/**
 * The stored frames and photos nearest a question vector, with similarities (1 − cosine
 * distance), optionally inside a time window. `k` is large so the confidence gate can measure
 * the crowd.
 */
export async function nearestSeen(
  qv: number[],
  k = 200,
  win?: { from: number; to: number } | null,
): Promise<FrameHit[]> {
  const db = await getDb();
  const r = await db.execute(
    'SELECT id, distance FROM photos_vec WHERE embedding MATCH ? AND k = ? ORDER BY distance',
    [vecParam(qv), k],
  );
  const dist = new Map(r.rows.map((x) => [x.id as number, x.distance as number]));
  if (!dist.size) return [];
  const ids = [...dist.keys()];
  const rows = await db.execute(
    `SELECT id, at, photo_path, text, place FROM moments WHERE id IN (${ids.map(() => '?').join(',')})
     AND kind IN ('frame', 'photo') AND ${NOT_BLACK}${win ? ' AND at >= ? AND at < ?' : ''}`,
    win ? [...ids, win.from, win.to] : ids,
  );
  return rows.rows
    .map((x) => ({
      id: x.id as number,
      at: x.at as number,
      sim: 1 - (dist.get(x.id as number) ?? 1),
      path: keptFile(x.photo_path as string | null),
      text: (x.text as string) ?? '',
      place: (x.place as string | null) ?? null,
    }))
    .sort((a, b) => b.sim - a.sim);
}

/**
 * The fast frame model's nearest frames (frames_vec2, vectors made at capture; Area B). Empty
 * where the phone has no such table or model: recall then uses EmbeddingGemma's space alone.
 */
export async function nearestSeenFast(
  qv: number[],
  k = 200,
  win?: { from: number; to: number } | null,
): Promise<FrameHit[]> {
  try {
    const db = await getDb();
    // The table's own form (int8 numbers for TinyCLIP): a float vector would match nothing.
    const shape = await framesVec2Shape(db);
    if (!shape) return [];
    const r = await db.execute(
      `SELECT id, distance FROM frames_vec2 WHERE embedding MATCH ${vec2Sql(shape)} AND k = ? ORDER BY distance`,
      [vec2Param(qv, shape), k],
    );
    const dist = new Map(r.rows.map((x) => [x.id as number, x.distance as number]));
    const stored = await db.execute('SELECT count(*) AS n FROM frames_vec2');
    if (!dist.size) {
      console.log(`[recall] fast search shape=${shape} stored=${stored.rows[0]?.n} nearest=0`);
      return [];
    }
    const ids = [...dist.keys()];
    const rows = await db.execute(
      `SELECT id, at, photo_path, text, place FROM moments WHERE id IN (${ids.map(() => '?').join(',')})
       AND kind = 'frame' AND ${NOT_BLACK}${win ? ' AND at >= ? AND at < ?' : ''}`,
      win ? [...ids, win.from, win.to] : ids,
    );
    console.log(
      `[recall] fast search shape=${shape} stored=${stored.rows[0]?.n} nearest=${dist.size} in window=${rows.rows.length}`,
    );
    return rows.rows
      .map((x) => ({
        id: x.id as number,
        at: x.at as number,
        sim: 1 - (dist.get(x.id as number) ?? 1),
        path: keptFile(x.photo_path as string | null),
        text: (x.text as string) ?? '',
        place: (x.place as string | null) ?? null,
      }))
      .sort((a, b) => b.sim - a.sim);
  } catch (e) {
    console.log(`[recall] fast search failed: ${errorLabel(e)}`);
    return [];
  }
}

/**
 * Frames and photos whose own words (the text read in them, a caption) match [query], newest
 * first, by the word index. Signs and plates that the picture vector misses ("OAKWOOD").
 */
export async function wordsSeen(
  query: string,
  win?: { from: number; to: number } | null,
  limit = 20,
): Promise<FrameHit[]> {
  const fts = ftsQuery(query);
  if (!fts) return [];
  try {
    const db = await getDb();
    const r = await db.execute(
      `SELECT m.id, m.at, m.photo_path, m.text, m.place FROM moments_fts f JOIN moments m ON m.id = f.rowid
       WHERE moments_fts MATCH ? AND m.kind IN ('frame', 'photo')${win ? ' AND m.at >= ? AND m.at < ?' : ''}
       ORDER BY rank LIMIT ?`,
      win ? [fts, win.from, win.to, limit] : [fts, limit],
    );
    return r.rows.map((x) => ({
      id: x.id as number,
      at: x.at as number,
      sim: WORD_SIM,
      path: keptFile(x.photo_path as string | null),
      text: (x.text as string) ?? '',
      place: (x.place as string | null) ?? null,
    }));
  } catch {
    return [];
  }
}

/** What a word match counts as when it is merged with vector matches (above the floor, below a sure one). */
export const WORD_SIM = 0.5;

/** Lines heard (Listen) between two times, oldest first, with who said them ("You" for the owner). */
export async function heardBetween(from: number, to: number, limit = 40): Promise<HeardLine[]> {
  try {
    const db = await getDb();
    const r = await db.execute(
      `SELECT m.at, m.text, s.name AS name, s.is_owner AS owner FROM moments m LEFT JOIN speakers s ON s.id = m.speaker_id
       WHERE m.kind IN ('speech', 'question') AND m.at >= ? AND m.at < ? ORDER BY m.at LIMIT ?`,
      [from, to, limit],
    );
    return r.rows.map((x) => ({
      at: x.at as number,
      speaker: x.owner ? 'You' : ((x.name as string | null) ?? null),
      text: (x.text as string) ?? '',
    }));
  } catch {
    return [];
  }
}

/**
 * When a line heard (Listen) matches [query], by the word index: the time of the best match (in
 * [win] when given), or null. "What was I looking at when I said I needed oat milk" starts here.
 */
export async function lineHeard(
  query: string,
  win?: { from: number; to: number } | null,
): Promise<number | null> {
  const fts = ftsQuery(query);
  if (!fts) return null;
  try {
    const db = await getDb();
    const r = await db.execute(
      `SELECT m.at FROM moments_fts f JOIN moments m ON m.id = f.rowid
       WHERE moments_fts MATCH ? AND m.kind IN ('speech', 'question')${win ? ' AND m.at >= ? AND m.at < ?' : ''}
       ORDER BY rank LIMIT 1`,
      win ? [fts, win.from, win.to] : [fts],
    );
    return (r.rows[0]?.at as number | undefined) ?? null;
  } catch {
    return null;
  }
}

/** Whether the camera kept any frame between two times (else: it was off, paused or not saving). */
export async function anyFramesBetween(from: number, to: number): Promise<boolean> {
  try {
    const db = await getDb();
    const r = await db.execute(
      "SELECT 1 FROM moments WHERE kind = 'frame' AND at >= ? AND at < ? LIMIT 1",
      [from, to],
    );
    return r.rows.length > 0;
  } catch {
    return false;
  }
}

/** Frames and photos inside a time window, oldest first (for "what did I see this morning"). */
export async function seenBetween(from: number, to: number, limit = 2000): Promise<FrameHit[]> {
  const db = await getDb();
  const r = await db.execute(
    `SELECT m.id, m.at, m.photo_path, m.text, m.place, f.sharp FROM moments m
     LEFT JOIN frame_meta f ON f.moment_id = m.id
     WHERE m.kind IN ('frame', 'photo') AND m.at >= ? AND m.at < ? ORDER BY m.at LIMIT ?`,
    [from, to, limit],
  );
  return r.rows.map((x) => ({
    id: x.id as number,
    at: x.at as number,
    sim: 0,
    path: keptFile(x.photo_path as string | null),
    text: (x.text as string) ?? '',
    place: (x.place as string | null) ?? null,
    sharp: (x.sharp as number | null) ?? null,
  }));
}

/** Stored frames/photos nearest a time, up to `n` either side (photo swipe), oldest first. */
export async function framesNear(at: number, n = 10): Promise<{ at: number; path: string }[]> {
  const db = await getDb();
  const q = (cmp: string, order: string) =>
    db.execute(
      `SELECT at, photo_path FROM moments WHERE kind IN ('frame', 'photo') AND photo_path IS NOT NULL AND at ${cmp} ? ORDER BY at ${order} LIMIT ?`,
      [at, n],
    );
  const [before, after] = await Promise.all([q('<', 'DESC'), q('>=', 'ASC')]);
  return [...before.rows.reverse(), ...after.rows].flatMap((x) => {
    const path = keptFile(x.photo_path as string);
    return path ? [{ at: x.at as number, path }] : [];
  });
}

/** The text read from a frame (OCR "Read:" line), reading it now if it wasn't yet. */
export async function textOfFrame(id: number): Promise<string> {
  await readTextOf(id).catch(() => {});
  const db = await getDb();
  const r = await db.execute('SELECT text FROM moments WHERE id = ?', [id]);
  return (r.rows[0]?.text as string | undefined) ?? '';
}

/** Video files stored between two times, oldest first (empty when none are kept). */
export async function videoSegments(fromMs: number, toMs: number): Promise<Segment[]> {
  if (!android) return [];
  try {
    const slices = await SidekickNative.cameraVideoBetween(fromMs, toMs);
    return slices.map((v) => ({ path: v.path, startMs: v.startMs, endMs: v.endMs }));
  } catch (e) {
    console.log(`[video] lookup failed: ${errorLabel(e)}`);
    return [];
  }
}

/** `n` keyframe files around a moment, `spacingMs` apart, oldest first. */
export async function framePathsAround(
  at: number,
  n: number,
  spacingMs: number,
): Promise<string[]> {
  if (!android) return [];
  try {
    return (await SidekickNative.cameraFramesAround(at, n, spacingMs)).map((f) => f.path);
  } catch {
    return [];
  }
}

/**
 * The camera's last `n` frames, oldest first; empty when the live camera is not running. The
 * module falls back to its keyframes of the last two hours when the camera is off, and with the
 * camera closed and Live stopped "what does the sign say?" was answered about an old frame
 * (Pixel 5, feat-vid-media step 12, 7 Dec).
 */
export function latestFramePaths(n: number): string[] {
  if (Platform.OS === 'web') return [];
  try {
    if (!SidekickNative.cameraStatus().running) return [];
    return SidekickNative.cameraLatestFrames(n).map((f) => f.path);
  } catch {
    return [];
  }
}
