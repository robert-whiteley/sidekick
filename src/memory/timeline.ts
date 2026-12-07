import SidekickNative from '../../modules/sidekick-native';
import { type VecType, getDb, vecParam, vecTableSql } from './db';
import { appendRead } from './photo-text';
import { OCR_FOUND, OCR_NO_TEXT, OCR_PENDING } from './photo-ocr';
import { keptFile } from './media-files';
import { errorLabel } from '@/engine/log';
import type {
  EpisodeBundle,
  FrameInput,
  FrameRef,
  SceneRow,
  SpeechLine,
  VideoCaptions,
  VideoKind,
  VideoSegmentInput,
  VideoSourceRow,
  VideoState,
} from './video-contract';

/**
 * The timeline: frames, link-video text and scenes on the one clock of `moments.at` (contract in
 * video-contract.ts, tables in db.ts). Everything that reads or writes the new tables goes through
 * here, so the capture side, recall and the video side never meet in SQL.
 */

type Row = Record<string, unknown>;
type Exec = {
  execute(sql: string, params?: unknown[]): Promise<{ rows: Row[]; insertId?: number }>;
};

export const FRAMES_VEC2 = 'frames_vec2';
const SHAPE_KEY = 'frames_vec2_shape';

const num = (v: unknown): number | null => (v == null ? null : Number(v));
const str = (v: unknown): string | null => (v == null ? null : String(v));

// --- The fast frame vectors (frames_vec2) ---

/** The `type:dims` of the fast-vector table, or null when it has not been made. */
export async function framesVec2Shape(db?: Exec): Promise<string | null> {
  const d = db ?? (await getDb());
  const r = await d.execute('SELECT value FROM meta WHERE key = ?', [SHAPE_KEY]);
  return (r.rows[0]?.value as string | undefined) ?? null;
}

/**
 * Makes the fast-vector table for a model of [dims] numbers (once the model is known). Another
 * model's vectors mean nothing in this one, so a different size or type starts it empty:
 * the result says 'reset' and the frames are embedded again (the re-embed job).
 */
export async function ensureFramesVec2(
  dims: number,
  type: VecType = 'float',
): Promise<'ready' | 'created' | 'reset'> {
  const db = await getDb();
  const want = `${type}:${dims}`;
  const have = await framesVec2Shape(db);
  if (have === want) return 'ready';
  if (have) await db.execute(`DROP TABLE IF EXISTS ${FRAMES_VEC2}`);
  await db.execute(vecTableSql(FRAMES_VEC2, dims, type));
  await db.execute('INSERT OR REPLACE INTO meta (key, value) VALUES (?, ?)', [SHAPE_KEY, want]);
  return have ? 'reset' : 'created';
}

/**
 * The SQL for a fast vector parameter. sqlite-vec reads a plain blob as float32; an int8 table
 * only takes vec_int8(blob), for the rows put in and for the question matched against them (a
 * plain blob there fails with "expected to be of type int8, but a float32 vector was provided",
 * so no frame with a fast vector was stored and no question could search them).
 */
export const vec2Sql = (shape: string | null): string =>
  shape?.startsWith('int8:') ? 'vec_int8(?)' : '?';

/** A fast vector in the form its table stores: int8 tables take the rounded numbers. */
export function vec2Param(v: number[], shape: string | null): Float32Array | Int8Array {
  return shape?.startsWith('int8:')
    ? Int8Array.from(v, (x) => Math.max(-128, Math.min(127, Math.round(x))))
    : vecParam(v);
}

// --- Frames ---

/** The OCR state a frame starts in, from what the capture side already read. */
function ocrState(f: FrameInput): number {
  if (f.ocrText === undefined || f.ocrText === null) return f.path ? OCR_PENDING : OCR_NO_TEXT;
  return f.ocrText ? OCR_FOUND : OCR_NO_TEXT;
}

async function insertFrameIn(tx: Exec, f: FrameInput, shape: string | null): Promise<number> {
  const text = f.ocrText ? appendRead('', f.ocrText) : '';
  const state = ocrState(f);
  const r = await tx.execute(
    'INSERT INTO moments (kind, at, text, photo_path, image_embedded, photo_ocr, lat, lon, place) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
    [
      'frame',
      f.at,
      text,
      f.path,
      f.vector ? 1 : 0,
      state,
      f.lat ?? null,
      f.lon ?? null,
      f.place ?? null,
    ],
  );
  const id = r.insertId!;
  await tx.execute(
    `INSERT INTO frame_meta (moment_id, src, lens, w, h, thumb_path, sharp, dark, motion,
       ocr_text, ocr_boxes, objects, caption, video_source, video_ms)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      id,
      f.src,
      f.lens ?? null,
      f.w ?? null,
      f.h ?? null,
      f.thumb ?? null,
      f.sharp ?? null,
      f.dark ?? null,
      f.motion ?? null,
      f.ocrText ?? null,
      f.ocrBoxes ?? null,
      f.objects ?? null,
      f.caption ?? null,
      f.videoSource ?? null,
      f.videoMs ?? null,
    ],
  );
  if (f.vector)
    await tx.execute('INSERT INTO photos_vec (id, embedding) VALUES (?, ?)', [
      id,
      vecParam(f.vector),
    ]);
  if (f.vec2 && shape)
    await tx.execute(`INSERT INTO ${FRAMES_VEC2} (id, embedding) VALUES (?, ${vec2Sql(shape)})`, [
      id,
      vec2Param(f.vec2, shape),
    ]);
  return id;
}

/**
 * Stores frames (one moment, one frame_meta row, and the vectors that exist) in one go; returns
 * their moment ids in order. A fast vector with no table yet (the model is not set up) is left
 * out and the frame is embedded later.
 */
export async function insertFrames(frames: FrameInput[]): Promise<number[]> {
  if (!frames.length) return [];
  const db = await getDb();
  const shape = await framesVec2Shape(db);
  const ids: number[] = [];
  await db.transaction(async (tx) => {
    for (const f of frames) ids.push(await insertFrameIn(tx as Exec, f, shape));
  });
  return ids;
}

export async function insertFrame(f: FrameInput): Promise<number> {
  return (await insertFrames([f]))[0];
}

// --- Link and file videos ---

const sourceOf = (r: Row): VideoSourceRow => ({
  id: r.id as number,
  kind: r.kind as VideoKind,
  url: str(r.url),
  title: str(r.title),
  channel: str(r.channel),
  durationMs: num(r.duration_ms),
  ingestedAt: r.ingested_at as number,
  captions: r.captions as VideoCaptions,
  state: r.state as VideoState,
  framesDone: (r.frames_done as number) ?? 0,
  error: str(r.error),
});

export async function insertVideoSource(
  v: Partial<Omit<VideoSourceRow, 'id'>> & { kind: VideoKind },
): Promise<number> {
  const db = await getDb();
  const r = await db.execute(
    `INSERT INTO video_sources (kind, url, title, channel, duration_ms, ingested_at, captions, state, frames_done, error)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      v.kind,
      v.url ?? null,
      v.title ?? null,
      v.channel ?? null,
      v.durationMs ?? null,
      v.ingestedAt ?? Date.now(),
      v.captions ?? 'none',
      v.state ?? 'new',
      v.framesDone ?? 0,
      v.error ?? null,
    ],
  );
  return r.insertId!;
}

const SOURCE_COLUMNS: Record<string, string> = {
  title: 'title',
  channel: 'channel',
  durationMs: 'duration_ms',
  captions: 'captions',
  state: 'state',
  framesDone: 'frames_done',
  error: 'error',
};

/** Changes the named fields of a source (state, captions, progress, title…). */
export async function updateVideoSource(
  id: number,
  patch: Partial<Omit<VideoSourceRow, 'id' | 'kind' | 'url' | 'ingestedAt'>>,
) {
  const keys = Object.keys(patch).filter((k) => k in SOURCE_COLUMNS);
  if (!keys.length) return;
  const db = await getDb();
  await db.execute(
    `UPDATE video_sources SET ${keys.map((k) => `${SOURCE_COLUMNS[k]} = ?`).join(', ')} WHERE id = ?`,
    [
      ...keys.map((k) => (patch as Record<string, string | number | null | undefined>)[k] ?? null),
      id,
    ],
  );
}

export async function getVideoSource(id: number): Promise<VideoSourceRow | null> {
  const db = await getDb();
  const r = await db.execute('SELECT * FROM video_sources WHERE id = ?', [id]);
  return r.rows[0] ? sourceOf(r.rows[0]) : null;
}

/** The ingested videos, newest first. */
export async function listVideoSources(limit = 50): Promise<VideoSourceRow[]> {
  const db = await getDb();
  const r = await db.execute(
    'SELECT * FROM video_sources ORDER BY ingested_at DESC, id DESC LIMIT ?',
    [limit],
  );
  return r.rows.map(sourceOf);
}

/** The video already read from this address, if any (a link is not read twice). */
export async function videoSourceByUrl(url: string): Promise<VideoSourceRow | null> {
  const db = await getDb();
  const r = await db.execute('SELECT * FROM video_sources WHERE url = ? ORDER BY id DESC LIMIT 1', [
    url,
  ]);
  return r.rows[0] ? sourceOf(r.rows[0]) : null;
}

/**
 * A caption or speech chunk of a video: a moment of kind 'video_text' (so the word index and the
 * text embedder find it like anything said) and its place in the video. Returns the moment id.
 */
export async function insertVideoSegment(s: VideoSegmentInput): Promise<number> {
  return (await insertVideoSegments([s]))[0];
}

export async function insertVideoSegments(list: VideoSegmentInput[]): Promise<number[]> {
  if (!list.length) return [];
  const db = await getDb();
  const ids: number[] = [];
  await db.transaction(async (tx) => {
    for (const s of list) {
      const r = await tx.execute('INSERT INTO moments (kind, at, text) VALUES (?, ?, ?)', [
        'video_text',
        s.at ?? Date.now(),
        s.text,
      ]);
      const id = r.insertId!;
      await tx.execute(
        'INSERT INTO video_segments (moment_id, source_id, t_start_ms, t_end_ms) VALUES (?, ?, ?, ?)',
        [id, s.sourceId, s.tStartMs, s.tEndMs],
      );
      ids.push(id);
    }
  });
  return ids;
}

export type VideoPassage = {
  momentId: number;
  sourceId: number;
  tStartMs: number;
  tEndMs: number;
  text: string;
};

/** The text chunks of a video that overlap [fromMs, toMs] of its time, in order. */
export async function videoPassages(
  sourceId: number,
  fromMs = 0,
  toMs = Number.MAX_SAFE_INTEGER,
): Promise<VideoPassage[]> {
  const db = await getDb();
  const r = await db.execute(
    `SELECT s.moment_id, s.source_id, s.t_start_ms, s.t_end_ms, m.text FROM video_segments s
     JOIN moments m ON m.id = s.moment_id
     WHERE s.source_id = ? AND s.t_end_ms >= ? AND s.t_start_ms <= ? ORDER BY s.t_start_ms`,
    [sourceId, fromMs, toMs],
  );
  return r.rows.map((x) => ({
    momentId: x.moment_id as number,
    sourceId: x.source_id as number,
    tStartMs: x.t_start_ms as number,
    tEndMs: x.t_end_ms as number,
    text: x.text as string,
  }));
}

// --- Scenes ---

const sceneOf = (r: Row): SceneRow => ({
  id: r.id as number,
  startAt: r.start_at as number,
  endAt: r.end_at as number,
  place: str(r.place),
  lat: num(r.lat),
  lon: num(r.lon),
  keyMomentId: num(r.key_moment_id),
  nFrames: (r.n_frames as number) ?? 0,
  caption: str(r.caption),
  kind: (r.kind as 'live' | 'video') ?? 'live',
});

/** The scenes that overlap [from, to), oldest first. */
export async function scenesBetween(from: number, to: number): Promise<SceneRow[]> {
  const db = await getDb();
  const r = await db.execute(
    'SELECT * FROM scenes WHERE start_at < ? AND end_at >= ? ORDER BY start_at',
    [to, from],
  );
  return r.rows.map(sceneOf);
}

// --- Frames in a window, and the bundle a recall answer is built from ---

const refOf = (r: Row): FrameRef => ({
  momentId: r.id as number,
  at: r.at as number,
  path: keptFile(str(r.photo_path)),
  thumb: keptFile(str(r.thumb_path)),
  ocrText: r.ocr_text ? (r.ocr_text as string) : undefined,
  caption: r.caption ? (r.caption as string) : undefined,
  source: r.video_source != null ? 'video' : 'live',
  videoMs: r.video_ms != null ? (r.video_ms as number) : undefined,
});

const FRAME_COLUMNS = `m.id, m.at, m.photo_path, f.thumb_path, f.ocr_text, f.caption, f.video_source, f.video_ms`;

/** Frames of the live camera in [from, to), oldest first (link-video frames are not "seen"). */
export async function liveFramesBetween(
  from: number,
  to: number,
  limit = 500,
): Promise<FrameRef[]> {
  const db = await getDb();
  const r = await db.execute(
    `SELECT ${FRAME_COLUMNS} FROM moments m LEFT JOIN frame_meta f ON f.moment_id = m.id
     WHERE m.kind = 'frame' AND f.video_source IS NULL AND m.at >= ? AND m.at < ? ORDER BY m.at LIMIT ?`,
    [from, to, limit],
  );
  return r.rows.map(refOf);
}

/** At most [n] of [items], spread evenly across them (first and last included). */
export function spread<T>(items: T[], n: number): T[] {
  if (n <= 0) return [];
  if (items.length <= n) return items;
  if (n === 1) return [items[Math.floor(items.length / 2)]];
  const out: T[] = [];
  for (let i = 0; i < n; i++) out.push(items[Math.round((i * (items.length - 1)) / (n - 1))]);
  return out;
}

/** The place named most among [places] (null when none is named). */
export function commonPlace(places: (string | null | undefined)[]): string | null {
  const count = new Map<string, number>();
  for (const p of places) if (p) count.set(p, (count.get(p) ?? 0) + 1);
  let best: string | null = null;
  let n = 0;
  for (const [p, c] of count) if (c > n) [best, n] = [p, c];
  return best;
}

export type BundleOptions = {
  /** Frames to hand over, spread across the window (the answer pass takes 2 or 3 images). */
  maxFrames?: number;
  /** Speech lines to hand over; the nearest to the window's middle when there are more. */
  maxLines?: number;
  /** Whether rolling video still covers the window (the camera recorder knows). */
  hasVideo?: (from: number, to: number) => boolean | Promise<boolean>;
};

/**
 * What was seen and heard in [from, to): live frames, the speech lines of the same time (who
 * said them), the place and whether video is still kept. By time only, never by words. Frames
 * whose picture was deleted come back with `path` null (the thumbnail may remain).
 */
export async function bundleWindow(
  from: number,
  to: number,
  opts: BundleOptions = {},
): Promise<EpisodeBundle> {
  const db = await getDb();
  const maxFrames = opts.maxFrames ?? 6;
  const maxLines = opts.maxLines ?? 40;
  const all = await liveFramesBetween(from, to);
  const placeRows = await db.execute(
    "SELECT place FROM moments WHERE at >= ? AND at < ? AND place IS NOT NULL AND kind IN ('frame', 'speech')",
    [from, to],
  );
  const lineRows = await db.execute(
    `SELECT m.at, m.text, s.name, s.is_owner, s.label_no FROM moments m LEFT JOIN speakers s ON s.id = m.speaker_id
     WHERE m.kind = 'speech' AND m.at >= ? AND m.at < ? ORDER BY m.at`,
    [from, to],
  );
  let lines: SpeechLine[] = lineRows.rows.map((x) => ({
    at: x.at as number,
    speaker: x.is_owner
      ? 'you'
      : ((x.name as string | null) ??
        (x.label_no != null ? `Person ${x.label_no as number}` : null)),
    text: x.text as string,
  }));
  if (lines.length > maxLines) {
    const mid = (from + to) / 2;
    lines = lines
      .sort((a, b) => Math.abs(a.at - mid) - Math.abs(b.at - mid))
      .slice(0, maxLines)
      .sort((a, b) => a.at - b.at);
  }
  let hasVideo = false;
  try {
    hasVideo = (await opts.hasVideo?.(from, to)) ?? false;
  } catch (e) {
    console.log(`[timeline] video lookup failed: ${errorLabel(e)}`);
  }
  return {
    window: { from, to },
    frames: spread(all, maxFrames),
    lines,
    place: commonPlace(placeRows.rows.map((x) => x.place as string)),
    hasVideo,
    ...(hasVideo ? { clip: { from, to } } : {}),
  };
}

// --- Forgetting ---

/**
 * What goes with moments being deleted (called by store.ts deleteMoments before the moments are
 * removed, so the rows are still there to find): the thumbnails, the fast vectors. frame_meta and
 * video_segments rows go with their moment by the foreign keys. [where] is a condition on `moments`.
 */
export async function beforeMomentsDeleted(where: string, params: (number | string)[]) {
  const db = await getDb();
  const thumbs = await db.execute(
    `SELECT thumb_path FROM frame_meta WHERE thumb_path IS NOT NULL AND moment_id IN (SELECT id FROM moments WHERE ${where})`,
    params,
  );
  for (const x of thumbs.rows) {
    try {
      SidekickNative.deleteFile(x.thumb_path as string);
    } catch (e) {
      console.log(`[timeline] could not delete a picture: ${errorLabel(e)}`);
    }
  }
  if (await framesVec2Shape(db))
    await db.execute(
      `DELETE FROM ${FRAMES_VEC2} WHERE id IN (SELECT id FROM moments WHERE ${where})`,
      params,
    );
}

/**
 * After moments were deleted: scenes with no frames left go, the others are recounted, and a
 * finished video with nothing left in memory stops being listed.
 */
export async function afterMomentsDeleted() {
  const db = await getDb();
  await db.execute(
    'DELETE FROM scenes WHERE NOT EXISTS (SELECT 1 FROM frame_meta f WHERE f.scene_id = scenes.id)',
  );
  await db.execute(
    'UPDATE scenes SET n_frames = (SELECT COUNT(*) FROM frame_meta f WHERE f.scene_id = scenes.id)',
  );
  await db.execute(
    `DELETE FROM video_sources WHERE state IN ('done', 'failed', 'cancelled')
     AND id NOT IN (SELECT source_id FROM video_segments)
     AND id NOT IN (SELECT video_source FROM frame_meta WHERE video_source IS NOT NULL)`,
  );
}

/** Everything the timeline holds, for "Delete everything" (the moments go separately). */
export async function clearTimeline() {
  const db = await getDb();
  await db.execute('DELETE FROM scenes');
  await db.execute('DELETE FROM video_sources');
  if (await framesVec2Shape(db)) await db.execute(`DELETE FROM ${FRAMES_VEC2}`);
}

/** How many frames and video text chunks are in [from, to) (for the delete confirmation). */
export async function countTimeline(
  from: number,
  to: number,
): Promise<{ frames: number; videoText: number }> {
  const db = await getDb();
  const r = await db.execute(
    "SELECT SUM(kind = 'frame') AS frames, SUM(kind = 'video_text') AS text FROM moments WHERE at >= ? AND at < ?",
    [from, to],
  );
  return {
    frames: (r.rows[0]?.frames as number | null) ?? 0,
    videoText: (r.rows[0]?.text as number | null) ?? 0,
  };
}

/** The moment ids of everything read from one video: its text chunks and its frames. */
export async function videoMomentIds(sourceId: number): Promise<number[]> {
  const db = await getDb();
  const r = await db.execute(
    `SELECT moment_id AS id FROM video_segments WHERE source_id = ?
     UNION SELECT moment_id AS id FROM frame_meta WHERE video_source = ?`,
    [sourceId, sourceId],
  );
  return r.rows.map((x) => x.id as number);
}

/** What is kept of one video, for "Forget this video": text chunks and frames. */
export async function countVideo(sourceId: number): Promise<{ text: number; frames: number }> {
  const db = await getDb();
  const t = await db.execute('SELECT COUNT(*) AS n FROM video_segments WHERE source_id = ?', [
    sourceId,
  ]);
  const f = await db.execute('SELECT COUNT(*) AS n FROM frame_meta WHERE video_source = ?', [
    sourceId,
  ]);
  return { text: (t.rows[0]?.n as number) ?? 0, frames: (f.rows[0]?.n as number) ?? 0 };
}
