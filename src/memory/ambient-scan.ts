/**
 * The scan behind `look` with a `measure`: frames in a time range, the ones that look like the
 * thing, Gemma's yes or no on a bounded number of them, edge walking out from each yes, then
 * stretches (ambient-logic.ts). Dependencies are passed in so it is tested without a phone
 * (__tests__/ambient-test.ts); the phone's are in engine/ambient.ts.
 */
import { fuse } from './fusion-logic';
import {
  ambientText,
  changePoints,
  frameSpacing,
  gapFor,
  nextChecks,
  stretches,
  type ChangePoint,
  type Measure,
  type Stretch,
  type TimedFrame,
  type Verdicts,
} from './ambient-logic';

export type ScanFrame = { id: number; at: number; path: string | null; thumb?: string | null };
type Hit = { id: number; at: number; sim: number; path: string | null; text: string };

export type ScanDeps = {
  frames: (from: number, to: number) => Promise<ScanFrame[]>;
  /** Frames nearest the thing by the picture models (any may be missing on a phone). */
  nearest: (thing: string, win: { from: number; to: number }) => Promise<Hit[][]>;
  /** Gemma: does the picture show the thing (a yes or no word). */
  look: (path: string, thing: string) => Promise<string>;
  /** Vectors by frame id, for change detection (frames with none are left out). */
  vectors?: (ids: number[]) => Promise<Map<number, number[]>>;
  now: () => number;
};

/** Gemma looks at this many pictures at most for one question (about 3 s each on a Pixel 5). */
export const LOOK_BUDGET = 40;
/** The first looks go to this many moments spread through the range. */
export const SEEDS = 8;

export type ScanResult = {
  text: string;
  stretches: Stretch[];
  changes: ChangePoint[];
  kept: number;
  looked: number;
  cutShort: boolean;
  /** The first and last yes frames, for the thumbnails. */
  first: ScanFrame | null;
  last: ScanFrame | null;
};

const yes = (t: string) => /^\W*yes\b/i.test(t);

export async function scan(
  req: { measure: Measure; thing: string; range: string; win: { from: number; to: number } },
  deps: ScanDeps,
  onProgress: (looked: number, of: number) => void = () => {},
  budget = LOOK_BUDGET,
): Promise<ScanResult> {
  const frames = (await deps.frames(req.win.from, req.win.to)).filter((f) => f.path);
  const byId = new Map(frames.map((f) => [f.id, f]));
  const spacing = frameSpacing(frames.map((f) => f.at));
  const base = {
    measure: req.measure,
    thing: req.thing,
    range: req.range,
    kept: frames.length,
    spacingMs: spacing,
    lastFrameAt: frames.length ? frames[frames.length - 1].at : null,
  };
  if (req.measure === 'changes') {
    const vs = (await deps.vectors?.(frames.map((f) => f.id)).catch(() => null)) ?? new Map();
    const timed: TimedFrame[] = frames.map((f) => ({ id: f.id, at: f.at, v: vs.get(f.id) }));
    const changes = changePoints(timed);
    const facts = { ...base, stretches: [], looked: 0, cutShort: false, changes };
    return {
      text: ambientText(facts),
      stretches: [],
      changes,
      kept: frames.length,
      looked: 0,
      cutShort: false,
      first: null,
      last: null,
    };
  }

  const verdicts: Verdicts = new Map();
  let looked = 0;
  const ask = async (id: number) => {
    const f = byId.get(id);
    if (!f?.path || verdicts.has(id) || looked >= budget) return;
    looked++;
    onProgress(looked, budget);
    verdicts.set(id, yes(await deps.look(f.path, req.thing).catch(() => '')));
  };

  if (frames.length <= budget) {
    // Few enough to look at every one: no ranking to be wrong.
    for (const f of frames) await ask(f.id);
  } else {
    const spaces = (await deps.nearest(req.thing, req.win).catch(() => [])).map((hits, i) => ({
      name: `s${i}`,
      hits: hits.filter((h) => byId.has(h.id)),
    }));
    const ranked = fuse<Hit>(spaces).all;
    // Seeds: the best frames, one per stretch of time (a dog in view for an hour is one seed).
    const gap = gapFor(spacing);
    const seeds: Hit[] = [];
    for (const h of ranked) {
      if (seeds.length >= SEEDS) break;
      if (seeds.every((s) => Math.abs(s.at - h.at) > gap)) seeds.push(h);
    }
    for (const s of seeds) await ask(s.id);
    // Edge walking: out from each yes until a no, the budget, or no frame is left to ask.
    for (let guard = 0; guard < budget && looked < budget; guard++) {
      const next = nextChecks(frames, verdicts, spacing);
      if (!next.length) break;
      for (const id of next) await ask(id);
    }
  }
  const yesTimes = frames.filter((f) => verdicts.get(f.id) === true).map((f) => f.at);
  const st = stretches(yesTimes, spacing || 15_000);
  // Cut short: the budget ran out while a stretch still had an unasked neighbour.
  const cutShort = looked >= budget && nextChecks(frames, verdicts, spacing).length > 0;
  const yesFrames = frames.filter((f) => verdicts.get(f.id) === true);
  const facts = { ...base, stretches: st, looked, cutShort, changes: [] as ChangePoint[] };
  return {
    text: ambientText(facts),
    stretches: st,
    changes: [],
    kept: frames.length,
    looked,
    cutShort,
    first: yesFrames[0] ?? null,
    last: yesFrames[yesFrames.length - 1] ?? null,
  };
}
