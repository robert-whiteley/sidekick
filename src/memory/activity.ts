/**
 * The table behind "What Sidekick did" (engine/activity-logic.ts): one row per action, in the
 * encrypted memory database. Kept as long as memories are (Settings → Memory → Keep memories
 * for), deleted with a deleted time span and with "Delete everything" (store.ts).
 */
import type { ActivityEntry, ActivityRow } from '@/engine/activity-logic';
import { getDb } from './db';

type Scalar = string | number | null;

const toRow = (x: Record<string, unknown>): ActivityRow => ({
  id: x.id as number,
  at: x.at as number,
  tool: x.tool as string,
  kind: x.kind as ActivityRow['kind'],
  app: x.app as string,
  item: x.item as string,
  open: (x.open as string | null) ?? null,
  status: x.status as ActivityRow['status'],
  note: x.note as string,
  by: x.by as ActivityRow['by'],
});

export async function addActivity(e: ActivityEntry): Promise<void> {
  const db = await getDb();
  await db.execute(
    'INSERT INTO activity (at, tool, kind, app, item, open, status, note, by) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
    [e.at, e.tool, e.kind, e.app, e.item, e.open, e.status, e.note, e.by],
  );
}

export type ActivityQuery = {
  from?: number;
  to?: number;
  kind?: string;
  /** Part of the app's name. */
  app?: string;
  /** Part of the item (a title, a name). */
  about?: string;
  limit?: number;
  offset?: number;
};

/** The WHERE clause for a query (exported for its test). */
export function activityWhere(q: ActivityQuery): { sql: string; params: Scalar[] } {
  const parts: string[] = [];
  const params: Scalar[] = [];
  const like = (v: string) => `%${v.trim().replace(/[\\%_]/g, (c) => `\\${c}`)}%`;
  if (q.from !== undefined) {
    parts.push('at >= ?');
    params.push(q.from);
  }
  if (q.to !== undefined) {
    parts.push('at < ?');
    params.push(q.to);
  }
  if (q.kind) {
    parts.push('kind = ?');
    params.push(q.kind);
  }
  if (q.app?.trim()) {
    parts.push("app LIKE ? ESCAPE '\\'");
    params.push(like(q.app));
  }
  if (q.about?.trim()) {
    parts.push("(item LIKE ? ESCAPE '\\' OR note LIKE ? ESCAPE '\\')");
    params.push(like(q.about), like(q.about));
  }
  return { sql: parts.length ? `WHERE ${parts.join(' AND ')}` : '', params };
}

/** Rows that match, newest first, and how many match in all. */
export async function searchActivity(
  q: ActivityQuery = {},
): Promise<{ rows: ActivityRow[]; total: number }> {
  const db = await getDb();
  const w = activityWhere(q);
  const rows = await db.execute(
    `SELECT id, at, tool, kind, app, item, open, status, note, by FROM activity ${w.sql} ORDER BY at DESC, id DESC LIMIT ? OFFSET ?`,
    [...w.params, q.limit ?? 50, q.offset ?? 0],
  );
  const n = await db.execute(`SELECT COUNT(*) AS n FROM activity ${w.sql}`, w.params);
  return { rows: rows.rows.map(toRow), total: (n.rows[0]?.n as number | undefined) ?? 0 };
}

export async function countActivity(from = 0, to = Number.MAX_SAFE_INTEGER): Promise<number> {
  const db = await getDb();
  const n = await db.execute('SELECT COUNT(*) AS n FROM activity WHERE at >= ? AND at < ?', [
    from,
    to,
  ]);
  return (n.rows[0]?.n as number | undefined) ?? 0;
}

/** Rows from [from, to) go (a deleted time span; everything: 0 to the far future). */
export async function deleteActivity(from = 0, to = Number.MAX_SAFE_INTEGER): Promise<void> {
  const db = await getDb();
  await db.execute('DELETE FROM activity WHERE at >= ? AND at < ?', [from, to]);
}

export async function deleteActivityRow(id: number): Promise<void> {
  const db = await getDb();
  await db.execute('DELETE FROM activity WHERE id = ?', [id]);
}
