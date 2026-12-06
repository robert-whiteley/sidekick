/**
 * Go/no-go rules for the two frame-understanding spikes (live video plan, sections 4.2 and 4.4),
 * as pure functions so the measured numbers decide, not opinion. Nothing here runs a model.
 */

/** One candidate's measurements on the test phone and the fixture queries. */
export type EmbedderResult = {
  name: string;
  /** Frames per second sustained on a cool phone. */
  fpsCool: number;
  msP50: number;
  /** Per-frame time when hot, 95th percentile. */
  msP95Hot: number;
  recallAt5: number;
  /** The reference model's recall@5 on the same fixtures (EmbeddingGemma). */
  baselineRecallAt5: number;
  modelMb: number;
};

export const S1_RULE = { minFps: 3, maxMsP50: 300, maxMsP95Hot: 800, recallMargin: 0.1 };

/** Why a candidate fails the S1 rule (empty = passes). */
export function embedderFailures(r: EmbedderResult): string[] {
  const out: string[] = [];
  if (r.fpsCool < S1_RULE.minFps) out.push(`${r.fpsCool} frames/s cool, needs ${S1_RULE.minFps}`);
  if (r.msP50 > S1_RULE.maxMsP50) out.push(`${r.msP50} ms median, needs ${S1_RULE.maxMsP50}`);
  if (r.msP95Hot > S1_RULE.maxMsP95Hot)
    out.push(`${r.msP95Hot} ms hot p95, needs ${S1_RULE.maxMsP95Hot}`);
  if (r.recallAt5 < r.baselineRecallAt5 - S1_RULE.recallMargin)
    out.push(`recall@5 ${r.recallAt5} is more than 10 points under ${r.baselineRecallAt5}`);
  return out;
}

/** The passing candidate with the best recall (smaller model on a tie); null when none passes. */
export function pickEmbedder(rs: EmbedderResult[]): EmbedderResult | null {
  const ok = rs.filter((r) => embedderFailures(r).length === 0);
  ok.sort((a, b) => b.recallAt5 - a.recallAt5 || a.modelMb - b.modelMb);
  return ok[0] ?? null;
}

/** Detector spike (S2) measurements against the embedding-only counting layers. */
export type DetectorResult = {
  /** Count accuracy (0..1) on COCO-class counting fixtures, with and without the detector. */
  accuracyWith: number;
  accuracyWithout: number;
  /** Extra battery use, percent of the battery per hour. */
  extraBatteryPerHour: number;
};

export const S2_RULE = { minGain: 0.15, maxExtraBatteryPerHour: 3 };

/** The detector is built only if it earns at least 15 points of count accuracy at under +3 %/h. */
export function detectorGo(r: DetectorResult): boolean {
  return (
    r.accuracyWith - r.accuracyWithout >= S2_RULE.minGain - 1e-9 &&
    r.extraBatteryPerHour <= S2_RULE.maxExtraBatteryPerHour
  );
}

/** Scales a unit-length float vector to int8 for compact storage; cosine order is preserved. */
export function quantiseInt8(v: number[]): Int8Array {
  const norm = Math.hypot(...v) || 1;
  return Int8Array.from(v, (x) => Math.max(-127, Math.min(127, Math.round((x / norm) * 127))));
}

/** Cosine similarity of two int8 vectors from quantiseInt8 (0 for a zero vector). */
export function cosineInt8(a: Int8Array, b: Int8Array): number {
  let dot = 0;
  let na = 0;
  let nb = 0;
  for (let i = 0; i < a.length; i++) {
    dot += a[i] * b[i];
    na += a[i] * a[i];
    nb += b[i] * b[i];
  }
  return na && nb ? dot / Math.sqrt(na * nb) : 0;
}
