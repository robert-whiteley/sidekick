/**
 * The task system's seam for camera scans (engine/ambient.ts), set in assistant.ts as
 * deep-handoff.ts is for research. Kept apart so assistant.ts does not load the scan's database code.
 */
/** The task system's seam (set in assistant.ts, as deep-handoff.ts is for research). */
export type AmbientHandoff = {
  inTask: () => boolean;
  start: (question: string) => Promise<{ id: string; name: string; estimateMs: number } | null>;
  step: (label: string, at?: number, of?: number) => void;
};
let handoff: AmbientHandoff | null = null;
export const ambientHandoff = () => handoff;
export const setAmbientHandoff = (h: AmbientHandoff | null) => {
  handoff = h;
};
