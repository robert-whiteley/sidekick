/**
 * Pure logic for the frame journal, version 2 (the fast-embedder / quality-tag line). Version 1
 * lines (see frames.ts parseFrameLine) keep parsing; v2 only adds fields. No database, no native
 * calls, so it can be tested alone and used before the v2 tables exist.
 */

/** Size of the fast image-text vector. Set when a fast model is chosen; null until then. */
export const FAST_DIMS: number | null = null;

export type FrameQualityTags = { sharp: number; dark: number; motion: number };

export type FrameLineV2 = {
  kind: 'frame';
  v: 2;
  at: number;
  path: string;
  thumb: string | null;
  /** Fast-model vector; null = not embedded yet (model missing or busy), picked up later. */
  vec2: number[] | null;
  /** Vector from the older model, when the camera made one. */
  vector: number[] | null;
  ocrText: string | null;
  ocrNeeded: boolean;
  stillPath: string | null;
  quality: FrameQualityTags;
  lens: string | null;
  src: string | null;
};

const num = (x: unknown, d = 0) => (typeof x === 'number' && Number.isFinite(x) ? x : d);
const str = (x: unknown) => (typeof x === 'string' && x ? x : null);

/**
 * Parses one v2 journal line. Null for anything that is not a usable v2 frame: wrong kind or
 * version, missing time or path, or a vector of the wrong size (unusable, never guessed).
 */
export function parseFrameLineV2(
  line: string,
  fastDims: number | null = FAST_DIMS,
): FrameLineV2 | null {
  try {
    const x = JSON.parse(line) as Record<string, unknown>;
    if (x.kind !== 'frame' || x.v !== 2) return null;
    if (typeof x.at !== 'number' || typeof x.path !== 'string') return null;
    let vec2: number[] | null = null;
    if (x.vec2 != null) {
      if (!Array.isArray(x.vec2) || fastDims == null || x.vec2.length !== fastDims) return null;
      if (!x.vec2.every((n) => typeof n === 'number' && Number.isFinite(n))) return null;
      vec2 = x.vec2 as number[];
    }
    return {
      kind: 'frame',
      v: 2,
      at: x.at,
      path: x.path,
      thumb: str(x.thumb),
      vec2,
      vector: Array.isArray(x.vector) ? (x.vector as number[]) : null,
      ocrText: typeof x.ocrText === 'string' ? normaliseOcr(x.ocrText) : null,
      ocrNeeded: !!x.ocrNeeded,
      stillPath: str(x.stillPath),
      quality: { sharp: num(x.sharp), dark: num(x.dark), motion: num(x.motion) },
      lens: str(x.lens),
      src: str(x.src),
    };
  } catch {
    return null;
  }
}

/** Collapses whitespace so the word index and exact-quote answers see one clean string. */
export function normaliseOcr(text: string): string {
  return text.replace(/\s+/g, ' ').trim();
}

/** What an answer may say about the picture itself; null when it is fine. */
export type PictureProblem = 'dark' | 'blurred' | null;

/** Thresholds match FrameQuality.kt (blur: Laplacian variance on a 160 px grid; dark: 0..1). */
export const BLUR_BELOW = 40;
export const DARK_ABOVE = 0.86;

export function pictureProblem(q: FrameQualityTags): PictureProblem {
  if (q.dark >= DARK_ABOVE) return 'dark';
  if (q.sharp > 0 && q.sharp < BLUR_BELOW) return 'blurred';
  return null;
}

/**
 * When to read text in a frame: only when the cheap text-present gate fired, not more often than
 * `everyMs`, and never on a frame too dark or blurred to read (a better frame is near).
 */
export function shouldRunOcr(args: {
  textPresent: boolean;
  now: number;
  lastOcrAt: number;
  everyMs: number;
  quality: FrameQualityTags;
}): boolean {
  if (!args.textPresent) return false;
  if (args.now - args.lastOcrAt < args.everyMs) return false;
  return pictureProblem(args.quality) === null;
}
