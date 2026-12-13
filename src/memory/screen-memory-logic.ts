/**
 * Screen memory: the text seen on screen, kept as moments of kind 'screen' on the one timeline
 * (the same table, search, retention and embedding as everything else; recency is a ranking
 * signal in search, not a second buffer). Pure rules here; the database is memory/screen-memory.ts.
 * Tests: __tests__/screen-memory-test.ts.
 */
import { hash } from './sources-logic';
import { isExcluded, screenForMemory } from '@/engine/screen-service-logic';

export const SCREEN_KIND = 'screen';

/** Kept this many days unless the user chooses another (0 is not allowed: it is never forever). */
export const DEFAULT_RETENTION_DAYS = 7;
export const RETENTION_CHOICES_DAYS = [1, 3, 7, 14, 30] as const;

/** A snapshot as the phone's service hands it over (one JSON line). */
export type ScreenSnapshot = { at: number; pkg: string; app?: string | null; text: string };

/** The same screen seen again within this long is one memory, not many. */
export const SAME_SCREEN_MS = 10 * 60_000;
/** Less text than this is not worth a memory (a lock icon, a clock). */
export const MIN_CHARS = 40;

export const screenKey = (pkg: string, text: string) => `screen:${pkg}:${hash(text)}`;

/** The memory's words: which app, then what was on the screen. */
export function memoryText(s: ScreenSnapshot, text: string): string {
  return `Seen on screen in ${(s.app ?? '').trim() || s.pkg}:\n${text}`;
}

/**
 * What is kept of a snapshot, or null: the app is excluded, there is too little text, or only
 * secrets (codes, card numbers) were left. [userExcluded] is the user's own list.
 */
export function planKeep(
  s: ScreenSnapshot,
  userExcluded: readonly string[],
  retentionDays: number,
  now: number,
): { key: string; text: string; at: number } | null {
  if (isExcluded(s.pkg, userExcluded)) return null;
  if (!Number.isFinite(s.at) || s.at > now + 60_000) return null;
  if (now - s.at > Math.max(1, retentionDays) * 86_400_000) return null;
  const text = screenForMemory(s.text);
  if (text.length < MIN_CHARS) return null;
  return { key: screenKey(s.pkg, text), text: memoryText(s, text), at: s.at };
}

/** The retention to apply: the user's choice when it is a whole number of days in range. */
export const retentionOf = (days: number | undefined): number =>
  Number.isInteger(days) && days! >= 1 && days! <= 365 ? days! : DEFAULT_RETENTION_DAYS;

/** The time before which screen memories are deleted. */
export const retentionCutoff = (days: number | undefined, now: number) =>
  now - retentionOf(days) * 86_400_000;

// --- Recency as a ranking signal ---

/** Kinds whose recency counts when ranking (screen text: "that page I just saw"). */
export const RECENCY_KINDS: readonly string[] = [SCREEN_KIND];
/** A screen memory's recency bonus halves every so long. */
export const RECENCY_HALF_LIFE_MS = 6 * 3_600_000;
/** The most a bonus can add: about a few places up in the fused ranking (scores near 1/60), never past a clearly better match. */
export const RECENCY_WEIGHT = 0.002;

/**
 * Re-ranks fused search results with recency for the kinds that have it: each result keeps its
 * fusion score (1 / (60 + rank)); a recency kind adds a bonus that fades with age. Results of other
 * kinds are not touched by age, so memories of what was said keep their order among themselves.
 */
export function rankWithRecency(
  ids: number[],
  meta: Map<number, { kind: string; at: number }>,
  now: number,
  k = 60,
): number[] {
  const scored = ids.map((id, rank) => {
    const m = meta.get(id);
    const base = 1 / (k + rank + 1);
    const bonus =
      m && RECENCY_KINDS.includes(m.kind)
        ? RECENCY_WEIGHT * Math.pow(0.5, Math.max(0, now - m.at) / RECENCY_HALF_LIFE_MS)
        : 0;
    return { id, rank, score: base + bonus };
  });
  scored.sort((a, b) => b.score - a.score || a.rank - b.rank);
  return scored.map((x) => x.id);
}

/** Whether the saved rows of this kind go into a backup or an export. */
export const keepInBackup = (kind: string, includeScreen: boolean) =>
  kind !== SCREEN_KIND || includeScreen;

type Exec = {
  execute(sql: string, params?: unknown[]): Promise<{ rows: Record<string, unknown>[] }>;
};

/**
 * [ids] (fused search order) re-ranked with recency for screen memories. One small query for the
 * kinds and times of the candidates; nothing changes when none of them is screen text.
 */
export async function withScreenRecency(db: Exec, ids: number[], now: number): Promise<number[]> {
  if (ids.length < 2) return ids;
  const r = await db.execute(
    `SELECT id, kind, at FROM moments WHERE id IN (${ids.map(() => '?').join(',')})`,
    ids,
  );
  const meta = new Map(
    r.rows.map((x) => [x.id as number, { kind: x.kind as string, at: x.at as number }]),
  );
  if (![...meta.values()].some((m) => RECENCY_KINDS.includes(m.kind))) return ids;
  return rankWithRecency(ids, meta, now);
}
