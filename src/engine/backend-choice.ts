import type { LlmBackend, LlmCandidate, LlmStats } from '../../modules/sidekick-native';

/**
 * One real request is two passes: the request sorter (about 3,000 tokens read, about 5 written)
 * and the chat answer (about 300 read, about 80 written). Chips are ranked by the time of both
 * together, so a chip that reads many times faster wins even if it writes slower, and one that
 * writes fast but reads slowly (the sorter's long read) does not win on writing alone.
 */
export const SORTER_READ_TOKENS = 3000;
export const SORTER_WRITE_TOKENS = 5;
export const CHAT_READ_TOKENS = 300;
export const CHAT_WRITE_TOKENS = 80;

/** Fixed calibration prompt: long enough to measure reading speed, short answer to save time. */
export const CALIBRATION_PROMPT =
  'Here is a short note. The train to Leeds leaves from platform four at 14:32. Bring the blue ' +
  'folder, the charger and the umbrella, because rain is forecast after three o clock. Call Sam ' +
  'when you arrive and check the hotel booking for Thursday and Friday night. Lunch is at the ' +
  'cafe near the station. The meeting moved to room 12 on the second floor. Remember to buy ' +
  'milk on the way home. Summarise the note in one short sentence.';
export const CALIBRATION_MAX_TOKENS = 24;

export type Measurement = { candidate: LlmCandidate; stats: LlmStats };

/** Estimated milliseconds for a sorter pass plus a chat answer, or Infinity if the stats are unusable. */
export function typicalMs(s: LlmStats): number {
  if (!(s.prefillTokensPerSec > 0) || !(s.decodeTokensPerSec > 0)) return Infinity;
  const pass = (read: number, write: number) =>
    (read / s.prefillTokensPerSec + write / s.decodeTokensPerSec) * 1000;
  return pass(SORTER_READ_TOKENS, SORTER_WRITE_TOKENS) + pass(CHAT_READ_TOKENS, CHAT_WRITE_TOKENS);
}

/** The measured-fastest candidate, or null if none produced usable numbers. */
export function pickFastest(results: Measurement[]): Measurement | null {
  let best: Measurement | null = null;
  for (const r of results) {
    if (typicalMs(r.stats) === Infinity) continue;
    if (!best || typicalMs(r.stats) < typicalMs(best.stats)) best = r;
  }
  return best;
}

/** Puts the remembered backend first; keeps the rest as fallbacks in their original order. */
export function orderBySaved(cands: LlmCandidate[], saved: LlmBackend | null): LlmCandidate[] {
  if (!saved) return cands;
  const first = cands.filter((c) => c.backend === saved);
  return [...first, ...cands.filter((c) => c.backend !== saved)];
}

/**
 * What this phone measured, kept so the next start loads the winner without testing again. It
 * carries the chip and model it was measured with: a record made for another phone (a restored
 * backup) or another model file is ignored and the chips are timed again.
 */
export type SavedChoice = {
  backend: LlmBackend;
  soc: string;
  model: string;
  /** Estimated ms for the typical question on the winner, and every tested chip's speeds. */
  typicalMs: number;
  tried: { backend: LlmBackend; read: number; write: number }[];
  at: number;
};

export function choiceFrom(
  results: Measurement[],
  best: Measurement,
  soc: string,
  now: number,
): SavedChoice {
  return {
    backend: best.candidate.backend,
    soc,
    model: best.candidate.modelPath.split('/').pop() ?? '',
    typicalMs: Math.round(typicalMs(best.stats)),
    tried: results.map((r) => ({
      backend: r.candidate.backend,
      read: Math.round(r.stats.prefillTokensPerSec),
      write: Math.round(r.stats.decodeTokensPerSec * 10) / 10,
    })),
    at: now,
  };
}

/** The saved choice if it is a valid record made on this chip with a model file in [cands]. */
export function parseChoice(
  raw: string | null,
  soc: string,
  cands: LlmCandidate[],
): SavedChoice | null {
  if (!raw) return null;
  try {
    const c = JSON.parse(raw) as SavedChoice;
    if (typeof c.backend !== 'string' || c.soc !== soc) return null;
    const files = new Set(cands.map((x) => x.modelPath.split('/').pop()));
    if (!files.has(c.model)) return null;
    return c;
  } catch {
    return null;
  }
}
