/**
 * Screen memory (the second switch of "Read the screen text"): text the accessibility service saw
 * becomes moments of kind 'screen' on the one timeline, in the encrypted database, searchable by
 * memory_search and kept for the days the user chose (7 by default). Off, nothing is kept. The
 * rules are in screen-memory-logic.ts; tests in __tests__/screen-memory-test.ts.
 */
import SidekickNative from '../../modules/sidekick-native';
import { getSettings } from '@/engine/settings';
import { errorLabel } from '@/engine/log';
import { hasConsent } from '@/engine/screen-service-logic';
import { getDb } from './db';
import { deleteKind } from './store';
import { planKeep, retentionCutoff, SAME_SCREEN_MS, SCREEN_KIND, type ScreenSnapshot } from './screen-memory-logic';

/** Whether both yeses are given and the switch is on. */
export const screenMemoryOn = () => {
  const s = getSettings();
  return s.screenMemory && hasConsent(s.screenConsent) && hasConsent(s.screenMemoryConsent);
};

/** Moves what the service kept into memory; returns how many new memories. */
export async function ingestScreen(now = Date.now()): Promise<number> {
  const lines = SidekickNative.screenDrain?.() ?? [];
  if (!lines.length) return 0;
  // The switch went off while text was waiting: it is dropped, not kept.
  if (!screenMemoryOn()) return 0;
  const s = getSettings();
  const db = await getDb();
  let added = 0;
  for (const line of lines) {
    let snap: ScreenSnapshot;
    try {
      snap = JSON.parse(line) as ScreenSnapshot;
    } catch {
      continue;
    }
    const keep = planKeep(snap, s.screenExcluded, s.screenRetentionDays, now);
    if (!keep) continue;
    const same = await db.execute('SELECT id, at FROM moments WHERE source_key = ? LIMIT 1', [keep.key]);
    const row = same.rows[0];
    if (row) {
      // Seen again: the one memory moves to the later time (recency), not a copy.
      if (keep.at - (row.at as number) > SAME_SCREEN_MS)
        await db.execute('UPDATE moments SET at = ? WHERE id = ?', [keep.at, row.id]);
      continue;
    }
    await db.execute(
      'INSERT INTO moments (kind, at, text, source_key, source_ver) VALUES (?, ?, ?, ?, ?)',
      [SCREEN_KIND, keep.at, keep.text, keep.key, '1'],
    );
    added++;
  }
  return added;
}

/** Deletes screen memories older than the retention. Cheap; called with the other clean-ups. */
export async function pruneScreen(now = Date.now()): Promise<void> {
  try {
    const db = await getDb();
    const old = await db.execute('SELECT id FROM moments WHERE kind = ? AND at < ? LIMIT 5000', [
      SCREEN_KIND,
      retentionCutoff(getSettings().screenRetentionDays, now),
    ]);
    if (!old.rows.length) return;
    const { deleteMoment } = await import('./store');
    for (const r of old.rows) await deleteMoment(r.id as number);
  } catch (e) {
    console.log(`[screen] prune failed: ${errorLabel(e)}`);
  }
}

export async function countScreenMemories(): Promise<number> {
  const db = await getDb();
  const r = await db.execute('SELECT COUNT(*) AS n FROM moments WHERE kind = ?', [SCREEN_KIND]);
  return (r.rows[0]?.n as number | undefined) ?? 0;
}

/** Everything the screen memory holds, and what was waiting to be saved. */
export async function deleteScreenMemories(): Promise<void> {
  SidekickNative.screenClearPending?.();
  await deleteKind(SCREEN_KIND);
}
