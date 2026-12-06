import SidekickNative from '../../modules/sidekick-native';
import { batteryState } from '@/engine/battery';
import { getDb } from './db';
import { commonPlace } from './timeline';
import { errorLabel } from '@/engine/log';

/**
 * Scenes (episodes): a stretch of live camera frames in one place with similar content, with a
 * key frame, a time span and a place (live-video plan 2.2 #14). Built on the charger from the
 * frames that have no scene yet. Code only: the time gap, the place and how alike two frames
 * look (the cosine of their vectors) decide; no model is used (a caption, when a captioner is
 * given, is written later by the caller's own pass).
 */

/** A pause this long between two frames ends a scene. */
export const SCENE_GAP_MS = 5 * 60_000;
/**
 * Two frames this unlike (cosine of their vectors) end a scene, once it has MIN_FRAMES. Not
 * measured on a phone yet (the plan's spike S1 measures the fast model); EmbeddingGemma's
 * photo vectors give a scene-change signal in the same way.
 */
export const SCENE_MIN_SIMILARITY = 0.35;
export const SCENE_MIN_FRAMES = 3;
/** Frames this recent may still belong to a scene that is going on. */
export const SCENE_SETTLE_MS = SCENE_GAP_MS;

export type SceneFrame = {
  id: number;
  at: number;
  place: string | null;
  lat: number | null;
  lon: number | null;
  /** How sharp the picture is (0..1), when known. */
  sharp: number | null;
  hasText: boolean;
  /** Cosine similarity to the frame before it, when both have a vector. */
  simToPrev: number | null;
};

export type SceneGroup = {
  frames: SceneFrame[];
  startAt: number;
  endAt: number;
  place: string | null;
  lat: number | null;
  lon: number | null;
  keyId: number;
};

/**
 * Frames (any order) into scenes: a new one starts after a gap of [gapMs], when the named place
 * changes (an unnamed frame goes with the scene it is in), or when a frame looks very unlike the
 * one before it once the scene has [minFrames] frames.
 */
export function groupScenes(
  frames: SceneFrame[],
  gapMs = SCENE_GAP_MS,
  minSimilarity = SCENE_MIN_SIMILARITY,
  minFrames = SCENE_MIN_FRAMES,
): SceneGroup[] {
  const sorted = [...frames].sort((a, b) => a.at - b.at);
  const groups: SceneFrame[][] = [];
  let cur: SceneFrame[] = [];
  let place: string | null = null;
  for (const f of sorted) {
    const prev = cur[cur.length - 1];
    const newPlace = !!f.place && !!place && f.place !== place;
    const gap = !!prev && f.at - prev.at > gapMs;
    const unlike = cur.length >= minFrames && f.simToPrev != null && f.simToPrev < minSimilarity;
    if (prev && (gap || newPlace || unlike)) {
      groups.push(cur);
      cur = [];
      place = null;
    }
    cur.push(f);
    place ??= f.place;
  }
  if (cur.length) groups.push(cur);
  return groups.map(toGroup);
}

function toGroup(frames: SceneFrame[]): SceneGroup {
  const withFix = frames.filter((f) => f.lat != null && f.lon != null);
  const mean = (pick: (f: SceneFrame) => number | null) =>
    withFix.length ? withFix.reduce((n, f) => n + pick(f)!, 0) / withFix.length : null;
  // The key frame: the sharpest of those with text (a sign says where it is), else the sharpest.
  const pool = frames.some((f) => f.hasText) ? frames.filter((f) => f.hasText) : frames;
  const key = pool.reduce((best, f) => ((f.sharp ?? 0.5) > (best.sharp ?? 0.5) ? f : best));
  return {
    frames,
    startAt: frames[0].at,
    endAt: frames[frames.length - 1].at,
    place: commonPlace(frames.map((f) => f.place)),
    lat: mean((f) => f.lat),
    lon: mean((f) => f.lon),
    keyId: key.id,
  };
}

/** Groups whose last frame is old enough that no more of it can arrive (the rest wait). */
export function settledGroups(groups: SceneGroup[], now: number): SceneGroup[] {
  return groups.filter((g) => now - g.endAt > SCENE_SETTLE_MS);
}

// --- The pass ---

const FRAMES_PER_PASS = 3000;

const cosine = (a: Float32Array, b: Float32Array) => {
  let dot = 0;
  let na = 0;
  let nb = 0;
  for (let i = 0; i < a.length; i++) {
    dot += a[i] * b[i];
    na += a[i] * a[i];
    nb += b[i] * b[i];
  }
  return na && nb ? dot / Math.sqrt(na * nb) : 0;
};

/** A vector read back from the database (a blob of floats). */
export function floatsOf(raw: unknown): Float32Array | null {
  if (raw instanceof ArrayBuffer) return new Float32Array(raw.slice(0));
  if (ArrayBuffer.isView(raw)) {
    const v = raw as Uint8Array;
    return new Float32Array(v.buffer.slice(v.byteOffset, v.byteOffset + v.byteLength));
  }
  return null;
}

export type SceneDeps = {
  /** Writes a one-line caption of a scene from its key frame's picture (the charger pass). */
  caption?: (keyPath: string) => Promise<string | null>;
};

/**
 * Makes scenes of the live frames that have none, oldest first. Only scenes that are over
 * (no frame for [SCENE_GAP_MS]) are made, so one still going on is not split. Returns the number
 * of scenes made.
 */
export async function consolidateScenes(now = Date.now(), deps: SceneDeps = {}): Promise<number> {
  const db = await getDb();
  const r = await db.execute(
    `SELECT m.id, m.at, m.place, m.lat, m.lon, m.photo_path, f.sharp,
            (f.ocr_text IS NOT NULL AND f.ocr_text != '') AS has_text, v.embedding
     FROM frame_meta f JOIN moments m ON m.id = f.moment_id
     LEFT JOIN photos_vec v ON v.id = m.id
     WHERE f.scene_id IS NULL AND f.video_source IS NULL AND m.kind = 'frame' AND m.at < ?
     ORDER BY m.at LIMIT ?`,
    [now - SCENE_SETTLE_MS, FRAMES_PER_PASS],
  );
  if (!r.rows.length) return 0;
  let prevVec: Float32Array | null = null;
  const paths = new Map<number, string | null>();
  const frames: SceneFrame[] = r.rows.map((x) => {
    const vec = floatsOf(x.embedding);
    const sim = vec && prevVec && vec.length === prevVec.length ? cosine(vec, prevVec) : null;
    prevVec = vec ?? prevVec;
    paths.set(x.id as number, (x.photo_path as string | null) ?? null);
    return {
      id: x.id as number,
      at: x.at as number,
      place: (x.place as string | null) ?? null,
      lat: (x.lat as number | null) ?? null,
      lon: (x.lon as number | null) ?? null,
      sharp: (x.sharp as number | null) ?? null,
      hasText: !!x.has_text,
      simToPrev: sim,
    };
  });
  // A full page may end inside a scene: the last group waits for the next pass (unless it is
  // all there is: a scene of a whole page is made in parts).
  const groups = groupScenes(frames);
  const full = r.rows.length === FRAMES_PER_PASS && groups.length > 1;
  const done = (full ? groups.slice(0, -1) : groups).filter((g) => now - g.endAt > SCENE_SETTLE_MS);
  let made = 0;
  for (const g of done) {
    let caption: string | null = null;
    const keyPath = paths.get(g.keyId);
    if (deps.caption && keyPath) {
      try {
        caption = await deps.caption(keyPath);
      } catch (e) {
        console.log(`[scenes] caption failed: ${errorLabel(e)}`);
      }
    }
    await db.transaction(async (tx) => {
      const s = await tx.execute(
        `INSERT INTO scenes (start_at, end_at, place, lat, lon, key_moment_id, n_frames, caption, kind)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'live')`,
        [g.startAt, g.endAt, g.place, g.lat, g.lon, g.keyId, g.frames.length, caption],
      );
      const ids = g.frames.map((f) => f.id);
      for (let i = 0; i < ids.length; i += 400) {
        const part = ids.slice(i, i + 400);
        await tx.execute(
          `UPDATE frame_meta SET scene_id = ? WHERE moment_id IN (${part.map(() => '?').join(',')})`,
          [s.insertId!, ...part],
        );
      }
    });
    made++;
  }
  if (made) console.log(`[scenes] ${made} made from ${r.rows.length} frames`);
  return made;
}

/**
 * The scene pass when the phone is on the charger and not warm (the plan puts every pass that is
 * not needed to answer on the charger). Returns how many scenes were made.
 */
export async function consolidateWhenCharging(deps: SceneDeps = {}): Promise<number> {
  const { charging, lowPowerMode } = await batteryState();
  if (!charging || lowPowerMode) return 0;
  let thermal = 0;
  try {
    thermal = SidekickNative.deviceState().thermalStatus;
  } catch {
    // Not available on this platform: treat as cool.
  }
  // Moderate heat or worse (the status the frame captions stop at too).
  if (thermal >= 2) return 0;
  return consolidateScenes(Date.now(), deps);
}
