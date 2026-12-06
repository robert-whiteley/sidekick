import SidekickNative from '../../modules/sidekick-native';
import { getDb } from './db';
import { keptFile } from './media-files';
import { errorLabel } from '@/engine/log';

/**
 * What outlives the video (live-video plan 5.2): the 640 px keyframes go after their keep period
 * (the camera recorder does that), then only the 320 px thumbnails are left; those are thinned to
 * about one every 30 seconds once the keyframe is gone, keeping the ones with text and the key
 * frame of each scene, and end after their own period ("Keep small pictures for"). A memory never
 * loses its words or vectors by this: only the picture goes, and `photo_path` / `thumb_path`
 * stop pointing at it.
 */

const DAY = 86_400_000;
export const FOREVER = 36_500;
/** After the keyframe is gone, one thumbnail in this long is kept (plus text and scene keys). */
export const THIN_GAP_MS = 30_000;

export type ThumbRow = {
  id: number;
  at: number;
  /** Text was read from the frame. */
  hasText: boolean;
  /** The key frame of a scene. */
  isKey: boolean;
};

/**
 * Which thumbnails to delete. [rows] are frames that still have one, any order.
 * - older than [thumbDays]: all of them;
 * - older than [stillsDays] (the keyframe is gone): all but one per [THIN_GAP_MS], always keeping
 *   frames with text and scene key frames.
 * Idempotent: running it again on what is left deletes nothing more. [carry] holds the time of
 * the last thumbnail kept, to go on across pages of rows (oldest first).
 */
export function thumbsToDelete(
  rows: ThumbRow[],
  now: number,
  stillsDays: number,
  thumbDays: number,
  gapMs = THIN_GAP_MS,
  carry: { lastKept: number } = { lastKept: -Infinity },
): number[] {
  const forever = (d: number) => d <= 0 || d >= FOREVER;
  const drop: number[] = [];
  for (const r of [...rows].sort((a, b) => a.at - b.at)) {
    if (!forever(thumbDays) && now - r.at > thumbDays * DAY) {
      drop.push(r.id);
      continue;
    }
    if (forever(stillsDays) || now - r.at <= stillsDays * DAY) continue;
    if (r.hasText || r.isKey || r.at - carry.lastKept >= gapMs) carry.lastKept = r.at;
    else drop.push(r.id);
  }
  return drop;
}

const PAGE = 3000;
const MAX_PAGES = 40;

/**
 * Applies the small-picture rules to the thumbnails older than the earliest limit, a page at a
 * time (the kept ones stay in the way of a plain LIMIT, so it pages by time). Returns how many
 * thumbnails were deleted. Run it with the other storage checks (storage-monitor.ts).
 */
export async function applySmallPictureRetention(
  stillsDays: number,
  thumbDays: number,
  now = Date.now(),
): Promise<number> {
  const limit = Math.min(
    stillsDays <= 0 || stillsDays >= FOREVER ? Infinity : stillsDays,
    thumbDays <= 0 || thumbDays >= FOREVER ? Infinity : thumbDays,
  );
  if (!Number.isFinite(limit)) return 0;
  const db = await getDb();
  const carry = { lastKept: -Infinity };
  let after = -Infinity;
  let deleted = 0;
  for (let page = 0; page < MAX_PAGES; page++) {
    const r = await db.execute(
      `SELECT f.moment_id AS id, m.at AS at, f.thumb_path AS thumb,
              (f.ocr_text IS NOT NULL AND f.ocr_text != '') AS has_text,
              EXISTS (SELECT 1 FROM scenes s WHERE s.key_moment_id = f.moment_id) AS is_key
       FROM frame_meta f JOIN moments m ON m.id = f.moment_id
       WHERE f.thumb_path IS NOT NULL AND f.video_source IS NULL AND m.at < ? AND m.at > ?
       ORDER BY m.at LIMIT ?`,
      [now - limit * DAY, after, PAGE],
    );
    if (!r.rows.length) break;
    const paths = new Map(r.rows.map((x) => [x.id as number, x.thumb as string]));
    const drop = thumbsToDelete(
      r.rows.map((x) => ({
        id: x.id as number,
        at: x.at as number,
        hasText: !!x.has_text,
        isKey: !!x.is_key,
      })),
      now,
      stillsDays,
      thumbDays,
      THIN_GAP_MS,
      carry,
    );
    for (const id of drop) {
      try {
        SidekickNative.deleteFile(paths.get(id)!);
      } catch (e) {
        console.log(`[retention] could not delete a small picture: ${errorLabel(e)}`);
      }
      await db.execute('UPDATE frame_meta SET thumb_path = NULL WHERE moment_id = ?', [id]);
      deleted++;
    }
    after = r.rows[r.rows.length - 1].at as number;
    if (r.rows.length < PAGE) break;
  }
  if (deleted) console.log(`[retention] ${deleted} small pictures deleted`);
  return deleted;
}

/**
 * Clears thumb_path on frames whose thumbnail file is gone (deleted by hand, or by the phone),
 * oldest first, like pruneMissingMedia does for photos. Returns how many were cleared.
 */
export async function pruneMissingThumbs(
  exists: (p: string) => boolean = (p) => keptFile(p) !== null,
): Promise<number> {
  const db = await getDb();
  let cleared = 0;
  let after = -1;
  for (;;) {
    const r = await db.execute(
      'SELECT moment_id AS id, thumb_path FROM frame_meta WHERE thumb_path IS NOT NULL AND moment_id > ? ORDER BY moment_id LIMIT 500',
      [after],
    );
    if (!r.rows.length) break;
    let gone = 0;
    for (const x of r.rows) {
      after = x.id as number;
      if (exists(x.thumb_path as string)) continue;
      gone++;
      await db.execute('UPDATE frame_meta SET thumb_path = NULL WHERE moment_id = ?', [x.id]);
      cleared++;
    }
    if (gone === 0 || r.rows.length < 500) break;
  }
  return cleared;
}
