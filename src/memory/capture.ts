/**
 * The capture inbox's store: moments of kind 'capture' (capture-logic.ts), in the same memory
 * table as everything else, so memory_search, the timeline, retention, "Delete", backup and
 * export treat them like any memory and nothing needs a second place to look. Not kept off the
 * record or when the phone's storage is full.
 */
import SidekickNative from '../../modules/sidekick-native';
import { dataDir } from '@/engine/paths';
import { getSettings } from '@/engine/settings';
import { guardWrite, mayGrowMemory } from '@/engine/storage-guard';
import {
  CAPTURE_KIND,
  type CaptureInput,
  captureText,
  hasContent,
  parseCapture,
  type ParsedCapture,
} from './capture-logic';
import { getDb } from './db';
import { afterMomentSaved, deleteMoment } from './store';

export type SavedCapture =
  | { ok: true; id: number; again: boolean }
  | { ok: false; why: 'off-the-record' | 'empty' | 'storage-full' };

export type CaptureItem = ParsedCapture & {
  id: number;
  at: number;
  photoPath: string | null;
};

let listeners: (() => void)[] = [];
/** Called after a capture is added or removed (the inbox reloads). */
export function onCapturesChange(f: () => void): () => void {
  listeners.push(f);
  return () => {
    listeners = listeners.filter((x) => x !== f);
  };
}
const changed = () => listeners.forEach((f) => f());

/**
 * Keeps one capture. A picture is copied into the app's own photos (the user asked for it), its
 * words are read by the photo reader and its place tagged by the capture hooks; dates in the
 * words become suggested reminders later, when the model is free. The same words kept twice in a
 * day are kept once.
 */
export async function saveCapture(c: CaptureInput, at = Date.now()): Promise<SavedCapture> {
  if (getSettings().offTheRecord) return { ok: false, why: 'off-the-record' };
  if (!hasContent(c)) return { ok: false, why: 'empty' };
  if (!mayGrowMemory()) return { ok: false, why: 'storage-full' };
  // Throws StorageFullError (shown to the user) when the phone is out of space for a picture.
  if (c.imagePath) guardWrite('photo');
  const db = await getDb();
  const text = captureText(c);
  if (!c.imagePath) {
    const dup = await db.execute(
      'SELECT id FROM moments WHERE kind = ? AND text = ? AND at > ? LIMIT 1',
      [CAPTURE_KIND, text, at - 86_400_000],
    );
    const id = dup.rows[0]?.id as number | undefined;
    if (id !== undefined) return { ok: true, id, again: true };
  }
  let photoPath: string | null = null;
  if (c.imagePath) {
    photoPath = `${dataDir()}/photos/${at}.jpg`;
    SidekickNative.copyFile(c.imagePath, photoPath);
  }
  const r = await db.execute(
    'INSERT INTO moments (kind, at, text, photo_path) VALUES (?, ?, ?, ?)',
    [CAPTURE_KIND, at, text, photoPath],
  );
  const id = r.insertId!;
  for (const hook of afterMomentSaved) await hook(id).catch(() => {});
  changed();
  return { ok: true, id, again: false };
}

const toItem = (x: Record<string, unknown>): CaptureItem => ({
  ...parseCapture(String(x.text ?? '')),
  id: x.id as number,
  at: x.at as number,
  photoPath: (x.photo_path as string | null) ?? null,
});

/** The newest captures first. */
export async function listCaptures(limit = 100): Promise<CaptureItem[]> {
  const db = await getDb();
  const r = await db.execute(
    'SELECT id, at, text, photo_path FROM moments WHERE kind = ? ORDER BY at DESC LIMIT ?',
    [CAPTURE_KIND, limit],
  );
  return r.rows.map(toItem);
}

/** Removes one capture (and with it its picture, words and search entries). */
export async function deleteCapture(id: number): Promise<void> {
  const db = await getDb();
  const r = await db.execute('SELECT 1 FROM moments WHERE id = ? AND kind = ?', [id, CAPTURE_KIND]);
  if (!r.rows.length) return;
  await deleteMoment(id);
  changed();
}
