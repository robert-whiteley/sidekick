/**
 * Questions over what the camera kept, in general: how long, when, how many times, did it change,
 * is it still so. The pieces are the same for all of them: a time range (search-logic timeWindow),
 * frames that match a thing (the picture models rank, Gemma says yes or no, as recall does),
 * stretches of presence built from the yes frames, change points between neighbouring frames, and
 * arrive or leave events for a watch. Pure; the phone's run is ambient.ts. Tested in
 * __tests__/ambient-test.ts.
 */
import { cosine } from './recall-logic';

/** The camera's `measure` choices: what is asked of the frames (the model sets it on `look`). */
export const MEASURES = ['duration', 'times', 'when', 'state', 'changes'] as const;
export type Measure = (typeof MEASURES)[number];

/** A kept frame: when, and its vector for change detection (optional). */
export type TimedFrame = { id: number; at: number; v?: number[] };

/** The smallest gap that ever splits one stretch (ms). */
export const MIN_GAP_MS = 20_000;
/** A gap of this many frame spacings with no yes frame ends a stretch. */
export const GAP_FRAMES = 3;

/** The usual spacing between neighbouring frames (median of the differences, ms); 0 for under 2. */
export function frameSpacing(times: number[]): number {
  const t = [...times].sort((a, b) => a - b);
  const d: number[] = [];
  for (let i = 1; i < t.length; i++) if (t[i] > t[i - 1]) d.push(t[i] - t[i - 1]);
  if (!d.length) return 0;
  d.sort((a, b) => a - b);
  return d[Math.floor(d.length / 2)];
}

/** The gap between yes frames that ends a stretch: derived from the frame spacing, not fixed. */
export const gapFor = (spacingMs: number) => Math.max(MIN_GAP_MS, GAP_FRAMES * spacingMs);

export type Stretch = {
  /** First and last yes frame. */
  from: number;
  to: number;
  /** How long: first to last plus one frame spacing (a single frame is one spacing). */
  ms: number;
  /** Yes frames in it. */
  n: number;
};

/** Yes-frame times grouped into stretches: neighbours within [gapMs] are one. */
export function stretches(
  yesTimes: number[],
  spacingMs: number,
  gapMs = gapFor(spacingMs),
): Stretch[] {
  const t = [...new Set(yesTimes)].sort((a, b) => a - b);
  const out: Stretch[] = [];
  for (const at of t) {
    const last = out[out.length - 1];
    if (last && at - last.to <= gapMs) {
      last.to = at;
      last.n++;
      last.ms = at - last.from + spacingMs;
    } else out.push({ from: at, to: at, ms: spacingMs, n: 1 });
  }
  return out;
}

export type Verdicts = Map<number, boolean>;

/**
 * The frames to look at next: just outside each stretch (the frame before its start and after its
 * end, when not yet asked), so a stretch grows until a "no" or the frames run out. Frames between
 * two yes frames within the gap are not asked: the stretch already covers them.
 */
export function nextChecks(frames: TimedFrame[], verdicts: Verdicts, spacingMs: number): number[] {
  const sorted = [...frames].sort((a, b) => a.at - b.at);
  const idx = new Map(sorted.map((f, i) => [f.id, i]));
  const yes = sorted.filter((f) => verdicts.get(f.id) === true).map((f) => f.at);
  const out: number[] = [];
  for (const s of stretches(yes, spacingMs)) {
    const a = sorted.findIndex((f) => f.at === s.from);
    const b = sorted.findIndex((f) => f.at === s.to);
    for (const i of [a - 1, b + 1]) {
      const f = sorted[i];
      if (f && !verdicts.has(f.id) && idx.has(f.id) && !out.includes(f.id)) out.push(f.id);
    }
  }
  return out;
}

/** A change point: the frame at which the view moved away from the one before. */
export type ChangePoint = { at: number; prevAt: number; score: number };

/**
 * Where the view changed: the distance (1 minus likeness) between neighbouring frames' vectors,
 * those above the median plus 3 robust deviations (the bar recall uses for matches, here over
 * distances). Fewer than 4 frames give none.
 */
export function changePoints(frames: TimedFrame[], k = 3): ChangePoint[] {
  const f = frames.filter((x) => x.v?.length).sort((a, b) => a.at - b.at);
  if (f.length < 4) return [];
  const d = f.slice(1).map((x, i) => 1 - cosine(f[i].v!, x.v!));
  const s = [...d].sort((a, b) => a - b);
  const med = s[Math.floor(s.length / 2)];
  const mad =
    s.map((x) => Math.abs(x - med)).sort((a, b) => a - b)[Math.floor(s.length / 2)] || 0.01;
  const bar = med + k * 1.4826 * mad;
  return d.flatMap((x, i) => (x >= bar ? [{ at: f[i + 1].at, prevAt: f[i].at, score: x }] : []));
}

export type WatchEvent = { kind: 'arrived' | 'left'; at: number };

/**
 * Arrive and leave events from verdicts in time order: the frame a thing first shows in, and the
 * first "no" after it (the time it left is that frame's). A watch alerts on the newest event.
 */
export function watchEvents(series: { at: number; yes: boolean }[]): WatchEvent[] {
  const out: WatchEvent[] = [];
  let present = false;
  for (const p of [...series].sort((a, b) => a.at - b.at)) {
    if (p.yes && !present) out.push({ kind: 'arrived', at: p.at });
    if (!p.yes && present) out.push({ kind: 'left', at: p.at });
    present = p.yes;
  }
  return out;
}

/** The change a watch should alert on given the last verdict before and the one now, or null. */
export const watchTransition = (before: boolean, now: boolean): 'arrived' | 'left' | null =>
  before === now ? null : now ? 'arrived' : 'left';

export const clock = (at: number) => {
  const d = new Date(at);
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
};

/** "1 h 12 min", "35 min", "40 s": a duration as a person says it. */
export function spoken(ms: number): string {
  const s = Math.round(ms / 1000);
  if (s < 90) return `${Math.max(1, s)} s`;
  const m = Math.round(s / 60);
  if (m < 60) return `${m} min`;
  const h = Math.floor(m / 60);
  return m % 60 ? `${h} h ${m % 60} min` : `${h} h`;
}

export type AmbientFacts = {
  measure: Measure;
  thing: string;
  /** The range asked, in words ("today"), or ''. */
  range: string;
  stretches: Stretch[];
  /** Frames the camera kept in the range, and how many were looked at. */
  kept: number;
  looked: number;
  spacingMs: number;
  /** The look budget ran out while a stretch was still growing, so times are "at least". */
  cutShort: boolean;
  /** The range's last kept frame (for "is it still there"). */
  lastFrameAt: number | null;
  changes: ChangePoint[];
};

/**
 * The answer, written by code from the numbers (never by the model, which would round, guess and
 * smooth over holes). Says what it could not know: no frames, an early stop, the spacing.
 */
export function ambientText(f: AmbientFacts): string {
  const where = f.range ? ` ${f.range}` : '';
  if (f.measure === 'changes') {
    if (f.kept < 4)
      return `The camera kept only ${f.kept} frame${f.kept === 1 ? '' : 's'}${where}, too few to see a change.`;
    if (!f.changes.length) return `The view did not change much${where} (${f.kept} frames).`;
    const list = f.changes
      .slice(0, 8)
      .map((c) => clock(c.at))
      .join(', ');
    return `The view changed ${f.changes.length} time${f.changes.length === 1 ? '' : 's'}${where}: at ${list}${f.changes.length > 8 ? ' and later' : ''}. Checked ${f.kept} frames, about one every ${spoken(f.spacingMs)}.`;
  }
  if (!f.kept) return `The camera kept no frames${where}, so I can't tell.`;
  const s = f.stretches;
  const tail = ` I looked at ${f.looked} of ${f.kept} kept frames (about one every ${spoken(f.spacingMs)}), so times are accurate to about that.${f.cutShort ? ' I stopped early, so this is at least the time shown.' : ''}`;
  if (!s.length)
    return `I did not find ${f.thing}${where} in the ${f.kept} frames the camera kept. It may have been out of view or while the camera was off.${tail}`;
  const first = s[0];
  const last = s[s.length - 1];
  const list = s.map((x) => `${clock(x.from)} to ${clock(x.to)} (${spoken(x.ms)})`).join(', ');
  const total = s.reduce((a, x) => a + x.ms, 0);
  const atLeast = f.cutShort ? 'at least ' : '';
  switch (f.measure) {
    case 'duration':
      return `${cap(f.thing)} was seen${where} for ${atLeast}${spoken(total)} in ${s.length} stretch${s.length === 1 ? '' : 'es'}: ${list}.${tail}`;
    case 'times':
      return `${cap(f.thing)} appeared ${s.length} time${s.length === 1 ? '' : 's'}${where}: ${list}.${tail}`;
    case 'state': {
      const still = f.lastFrameAt != null && last.to >= f.lastFrameAt - 2 * f.spacingMs;
      return `${still ? `${cap(f.thing)} was there at the last frame (${clock(last.to)}), since ${clock(last.from)}.` : `${cap(f.thing)} was last seen at ${clock(last.to)}, not in the frames after.`}${tail}`;
    }
    default:
      return `${cap(f.thing)} first seen ${clock(first.from)}, last seen ${clock(last.to)}${where}; ${s.length} stretch${s.length === 1 ? '' : 'es'}: ${list}.${tail}`;
  }
}

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
