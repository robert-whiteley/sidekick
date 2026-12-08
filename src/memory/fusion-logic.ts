/**
 * Search over several kinds of evidence at once, without a fixed bar. A question is compared with
 * each frame in each space the phone has (the fast picture model, EmbeddingGemma's picture vector,
 * a written description when one exists, the words read in the frame); every space ranks the frames
 * on its own, the ranks are fused (reciprocal rank fusion), and a frame counts as found when some
 * space puts it far above the crowd of that space's other frames: a robust z-score (median and
 * median absolute deviation of the space's similarities, measured for this question), so the bar
 * moves with the question and with the space instead of one number for all. A frame the
 * neighbouring frames also match is supported by them (the thing is in view for several seconds, the
 * picture model sees it in some of them). Pure; bench/memory/hybrid_eval.py runs the same rules.
 */
import type { Candidate } from './recall-logic';

/** A frame this many robust deviations above its space's median is sure; the app's old rule's 3. */
export const Z_SURE = 3;
/** What an exact word match counts as in z (above any similarity). */
export const Z_WORD = 9;
/** Frames this close in time (ms) lend each other half their evidence. */
export const SUPPORT_MS = 4_000;
const RRF_K = 60;

export type Space<T extends Candidate> = {
  name: string;
  /** Every frame the space scored for this question (the crowd the bar is measured on), any order. */
  hits: T[];
  /** An exact match (the word index): its frames are sure and carry no similarity to measure. */
  exact?: boolean;
  weight?: number;
};

export type Fused<T extends Candidate> = T & {
  /** Fused rank score (higher is better). */
  score: number;
  /** The most any space put this frame above its crowd, in robust deviations. */
  z: number;
  /** How many spaces found it (z at least [Z_SURE]). */
  votes: number;
  /** Found by an exact-match space (the words read in the frame). */
  exact: boolean;
};

/** Robust z-score of each value against the others: (x - median) / (1.4826 × MAD), MAD at least 0.01. */
export function robustZ(values: number[]): number[] {
  if (!values.length) return [];
  const s = [...values].sort((a, b) => a - b);
  const med = s[Math.floor(s.length / 2)];
  const dev = s.map((x) => Math.abs(x - med)).sort((a, b) => a - b);
  const mad = dev[Math.floor(dev.length / 2)] || 0.01;
  return values.map((x) => (x - med) / (1.4826 * mad));
}

/**
 * The frames of all [spaces] fused, best first. `confident` are those some space is sure of
 * (z at least [Z_SURE]); `all` is everything seen, for a weak "nearest" fallback.
 */
export function fuse<T extends Candidate>(
  spaces: Space<T>[],
  supportMs = SUPPORT_MS,
): { all: Fused<T>[]; confident: Fused<T>[] } {
  const byId = new Map<number, Fused<T>>();
  for (const sp of spaces) {
    if (!sp.hits.length) continue;
    const ordered = [...sp.hits].sort((a, b) => b.sim - a.sim);
    const z = sp.exact ? ordered.map(() => Z_WORD) : robustZ(ordered.map((h) => h.sim));
    const w = sp.weight ?? 1;
    ordered.forEach((h, rank) => {
      const f = byId.get(h.id) ?? { ...h, score: 0, z: -Infinity, votes: 0, exact: false };
      f.score += w / (RRF_K + rank + 1);
      f.z = Math.max(f.z, z[rank]);
      if (z[rank] >= Z_SURE) f.votes++;
      if (sp.exact) f.exact = true;
      f.sim = Math.max(f.sim, h.sim);
      byId.set(h.id, f);
    });
  }
  const all = [...byId.values()];
  if (supportMs > 0 && all.length > 1) {
    const byTime = [...all].sort((a, b) => a.at - b.at);
    const base = new Map(byTime.map((f) => [f.id, f.score]));
    byTime.forEach((f, i) => {
      let near = 0;
      for (const j of [i - 1, i + 1]) {
        const n = byTime[j];
        // Only a neighbour some space is sure of lends support: in a crowd of alike frames the
        // neighbours of every frame score nearly the same, and lending would just shuffle them.
        if (n && n.z >= Z_SURE && Math.abs(n.at - f.at) <= supportMs)
          near = Math.max(near, base.get(n.id) ?? 0);
      }
      f.score = (base.get(f.id) ?? 0) + 0.5 * near;
    });
  }
  all.sort((a, b) => b.score - a.score);
  return { all, confident: all.filter((f) => f.z >= Z_SURE) };
}

/**
 * How many were seen from Gemma's count in each looked-at frame (oldest first): frames of one
 * stretch of looking (no more than [gapMs] between them) add only what is more than the frame
 * before showed (the ones still in view are the same ones); a longer gap starts afresh. A flock held in
 * view counts once; things passing one after another add up as they enter. Null: no number.
 */
export function countAcrossFrames(
  looks: { at: number; n: number | null }[],
  gapMs = 8_000,
): number | null {
  const seen = looks.filter((l) => l.n != null).sort((a, b) => a.at - b.at);
  if (!seen.length) return null;
  let total = 0;
  let prev = 0;
  let prevAt = -Infinity;
  for (const l of seen) {
    if (l.at - prevAt > gapMs) prev = 0;
    total += Math.max(0, l.n! - prev);
    prev = l.n!;
    prevAt = l.at;
  }
  return total;
}
