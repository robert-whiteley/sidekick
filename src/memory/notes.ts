/**
 * Notes kept in Sidekick: moments of kind 'note', so memory_search finds them with everything
 * else, "Delete notes" in Your data removes them, and the Notes tab in Memory lists them.
 */
import { getDb } from './db';
import { type Note, noteText } from './notes-logic';
import { ftsQuery } from './search-logic';
import { deleteMoment } from './store';

const KIND = 'note';

const toNote = (x: Record<string, unknown>): Note => ({
  id: x.id as number,
  at: x.at as number,
  text: (x.text as string | null) ?? '',
});

let listeners: (() => void)[] = [];
/** Called after a note is added, changed or deleted (the Notes tab reloads). */
export function onNotesChange(f: () => void): () => void {
  listeners.push(f);
  return () => {
    listeners = listeners.filter((x) => x !== f);
  };
}
const changed = () => listeners.forEach((f) => f());

/** Saves a note; its id, or null when it has no words. */
export async function saveNote(
  title: string,
  body: string,
  at = Date.now(),
): Promise<number | null> {
  const text = noteText(title, body);
  if (!text) return null;
  const db = await getDb();
  const r = await db.execute('INSERT INTO moments (kind, at, text) VALUES (?, ?, ?)', [
    KIND,
    at,
    text,
  ]);
  changed();
  return (r.insertId as number | undefined) ?? null;
}

export async function getNote(id: number): Promise<Note | null> {
  const db = await getDb();
  const r = await db.execute('SELECT id, at, text FROM moments WHERE id = ? AND kind = ?', [
    id,
    KIND,
  ]);
  return r.rows[0] ? toNote(r.rows[0]) : null;
}

/** The newest notes first. */
export async function listNotes(limit = 200): Promise<Note[]> {
  const db = await getDb();
  const r = await db.execute(
    'SELECT id, at, text FROM moments WHERE kind = ? ORDER BY at DESC LIMIT ?',
    [KIND, limit],
  );
  return r.rows.map(toNote);
}

/** Notes with any of [words] (exact words), best first; [] when no word can be searched. */
export async function searchNotes(words: string, limit = 30): Promise<Note[]> {
  const q = ftsQuery(words);
  if (!q) return [];
  const db = await getDb();
  const r = await db.execute(
    `SELECT m.id, m.at, m.text FROM moments_fts f JOIN moments m ON m.id = f.rowid
     WHERE moments_fts MATCH ? AND m.kind = ? ORDER BY rank LIMIT ?`,
    [q, KIND, limit],
  );
  return r.rows.map(toNote);
}

/** Replaces a note's text; false when the note is gone. Its vector is made again later. */
export async function updateNote(id: number, text: string): Promise<boolean> {
  const t = text.trim();
  if (!t) return false;
  const db = await getDb();
  const r = await db.execute(
    'UPDATE moments SET text = ?, embedded = 0 WHERE id = ? AND kind = ?',
    [t, id, KIND],
  );
  const ok = (r.rowsAffected ?? 0) > 0;
  if (ok) changed();
  return ok;
}

/** Deletes notes by id; how many were deleted. */
export async function deleteNotes(ids: number[]): Promise<number> {
  let n = 0;
  for (const id of ids) {
    if (!(await getNote(id))) continue;
    await deleteMoment(id);
    n++;
  }
  if (n) changed();
  return n;
}
