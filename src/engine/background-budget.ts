import { AppState } from 'react-native';

import SidekickNative from '../../modules/sidekick-native';

/**
 * A CPU budget for the model's background passes (facts, follow-ups, names, translations,
 * conversation notes) that Listen sets off as lines are heard.
 *
 * Why: in the vc18 battery test (Pixel 5, Listen on, 60 min of mostly background talk, 201 lines)
 * the chat model's six CPU worker threads were pinned the whole hour (~60 s of CPU per thread per
 * minute) — a names pass on every line, and the fact, follow-up, translation and note passes on
 * every 30 s memory tick, back to back. The phone drew ~350 mA, overheated and dropped off USB.
 * Each pass is a fresh scratch chat, so it reads its whole prompt in again: a few hundred tokens
 * of prefill on six threads, every time.
 *
 * So passes that can wait now share a duty budget: over any [BUDGET_WINDOW_MS], they may keep the
 * model busy for at most [BUDGET_SHARE] of the time (less when the phone is warm, none when hot),
 * with at least [MIN_GAP_MS] between them. Nothing is lost: each pass works from its own "not yet
 * read" marker, so a pass held back reads the lines it missed next time.
 *
 * A pass starts only if what is left of the share covers how long that kind of pass is expected
 * to take (the longest of its last [RECENT_PASSES] measured times, [DEFAULT_ESTIMATE_MS] until
 * one is measured). Before vc22 a pass could start with a second of budget left and run past it:
 * the vc21 hour (Pixel 5, Listen with talk playing) reached 117 of 90 s and averaged 1.62 cores.
 * In vc23 the estimate was a running average and the check ran only when a pass was queued, so
 * passes queued together ran back to back and a long names pass ran past its average: 9 windows
 * over 90 s in an hour, the most 104. Each pass is now checked again as it reaches the model
 * (llm.ts askLlm), against the time used so far plus its kind's longest recent time.
 */

/** The window the share is measured over. */
export const BUDGET_WINDOW_MS = 10 * 60_000;

/** How hot the phone is (SidekickNative.thermalLevel; "cool" where the phone can't say). */
export type ThermalLevel = 'cool' | 'warm' | 'hot';

/**
 * The share of [BUDGET_WINDOW_MS] background passes may take. Cool: 15% (90 s per 10 min; at
 * ~6 cores while a pass runs, about 0.9 of a core on average instead of all six). Warm: half.
 * Hot (thermal status severe or worse): none until it cools.
 */
export const BUDGET_SHARE: Record<ThermalLevel, number> = { cool: 0.15, warm: 0.075, hot: 0 };

/** The least time between the end of one budgeted pass and the start of the next. */
export const MIN_GAP_MS = 20_000;

/**
 * The kinds of pass that can wait (those Listen sets off, and photo captions). 'checks': the short
 * private-topic and not-a-fact checks that follow a facts pass.
 */
export type BackgroundKind =
  'facts' | 'followups' | 'names' | 'translate' | 'notes' | 'kind' | 'photos' | 'checks';

/**
 * Kinds of pass that only build memory nobody is waiting for (facts and their checks, follow-up
 * suggestions, saved photos' descriptions): they run only while the phone charges and Sidekick is
 * not on the screen ([memoryWorkAllowed], llm.ts askLlmInBackground), never on the battery and
 * never while the app sits open. On a Pixel 5 a facts pass whose check was held back read the
 * same lines again every ~35 s while the app sat idle (336 tokens, 5.8 s each, phone 15 Dec), and
 * a request that came meanwhile waited for it; on the charger with the app open, ten idle minutes
 * still ran four such passes (phone, 21 Dec). Their lines and photos keep their "not yet read"
 * markers, so nothing is lost: the work is done the next time the phone charges put away.
 */
export const DEFERRABLE_KINDS: ReadonlySet<BackgroundKind> = new Set<BackgroundKind>([
  'facts',
  'checks',
  'followups',
  'photos',
]);

/**
 * Sidekick's screen is in front (the app is open on the phone's screen). False where it can't be
 * told: work that waits for the app to be put away then waits for the charger alone.
 */
export function appInFront(): boolean {
  try {
    return AppState.currentState === 'active';
  } catch {
    return false;
  }
}

/**
 * Whether memory work nobody waits for ([DEFERRABLE_KINDS], the chat's idle summary) may use the
 * model now: on the charger, with the app not in front. With the app open and no request, no
 * model pass runs at all.
 */
export const memoryWorkAllowed = (charging: boolean): boolean => charging && !appInFront();

/**
 * Kinds that are a later step of a job already allowed to start (the checks after a facts pass):
 * not held back for the gap or the share, only for heat. Held back after the gap, the job's first
 * pass was thrown away and read the same lines again at the next tick, for ever.
 */
export const FOLLOW_ON_KINDS: ReadonlySet<BackgroundKind> = new Set<BackgroundKind>(['checks']);

/**
 * The time a kind of pass is expected to take before one has been measured: on the long side
 * (the vc21 hour's longest follow-ups pass took 12.8 s), so a first pass doesn't overshoot.
 */
export const DEFAULT_ESTIMATE_MS = 15_000;

/**
 * How many of a kind's latest measured times its estimate looks at; it takes the longest. A
 * running average ran low: vc23 names passes took 4.6–17.8 s while the average stayed near 11 s,
 * so a pass started at 73 s used ended at 91 of 90 s.
 */
export const RECENT_PASSES = 5;

type Pass = { start: number; end: number };

/** The pure bookkeeping: what ran when, and whether another pass may start now. */
export class BackgroundBudget {
  private passes: Pass[] = [];
  private lastEnd = -Infinity;
  private recent = new Map<string, number[]>();

  constructor(
    private readonly windowMs = BUDGET_WINDOW_MS,
    private readonly share = BUDGET_SHARE,
    private readonly gapMs = MIN_GAP_MS,
    private readonly defaultEstimateMs = DEFAULT_ESTIMATE_MS,
  ) {}

  /**
   * A pass kept the model busy from [start] to [end] (ms). With its [kind], the time is also one
   * of that kind's recent times (a pass cut short by an error is not a fair measure: no kind).
   */
  record(start: number, end: number, kind?: string) {
    if (!(end > start)) return;
    this.passes.push({ start, end });
    this.lastEnd = Math.max(this.lastEnd, end);
    this.prune(end);
    if (kind) {
      const times = [...(this.recent.get(kind) ?? []), end - start].slice(-RECENT_PASSES);
      this.recent.set(kind, times);
    }
  }

  /**
   * How long a pass of [kind] is expected to keep the model busy, ms: the longest of its recent
   * times, so a pass that runs long once is planned for until it has stopped doing so.
   */
  estimate(kind?: string): number {
    const times = kind ? this.recent.get(kind) : undefined;
    return times?.length ? Math.max(...times) : this.defaultEstimateMs;
  }

  /** Model time used by passes in the window ending at [now], ms. */
  used(now: number): number {
    this.prune(now);
    const from = now - this.windowMs;
    let ms = 0;
    for (const p of this.passes) ms += Math.max(0, Math.min(p.end, now) - Math.max(p.start, from));
    return ms;
  }

  /** The time background passes may take per window at [level], ms. */
  limit(level: ThermalLevel): number {
    return this.windowMs * this.share[level];
  }

  /**
   * Whether a pass of [kind] that can wait may start at [now]. Null if it may; otherwise why not
   * (for the log): too hot, too soon after the last one, or what is left of the window's share
   * doesn't cover the time the pass is expected to take.
   */
  refusal(now: number, level: ThermalLevel, kind?: string): string | null {
    const limit = this.limit(level);
    if (limit <= 0) return `phone ${level}`;
    // A step of a job already under way: the job was checked as it started.
    if (kind && FOLLOW_ON_KINDS.has(kind as BackgroundKind)) return null;
    if (now - this.lastEnd < this.gapMs) return 'just ran';
    const used = this.used(now);
    const expected = this.estimate(kind);
    // A kind expected to take more than the whole share would never run: it may still start in a
    // window with nothing else in it (once per window at most).
    if (used + expected > limit && !(used === 0 && expected > limit)) {
      const s = (ms: number) => Math.round(ms / 1000);
      return `budget used (${s(used)} of ${s(limit)} s in ${Math.round(this.windowMs / 60_000)} min; ${kind ?? 'pass'} needs ~${(expected / 1000).toFixed(1)} s)`;
    }
    return null;
  }

  reset() {
    this.passes = [];
    this.lastEnd = -Infinity;
    this.recent.clear();
  }

  private prune(now: number) {
    const from = now - this.windowMs;
    while (this.passes.length && this.passes[0].end <= from) this.passes.shift();
  }
}

// The app's one budget, and the phone's thermal level.

const budget = new BackgroundBudget();
/** The last reason a pass was held back (logged once per change, not every tick). */
let lastRefusal: string | null = null;

/**
 * How hot the phone is now. Android builds after vc18 also read the thermal headroom (warns
 * before the status climbs); elsewhere from the thermal status alone (THERMAL_STATUS_*: 2
 * moderate, 3 severe). "cool" where the phone can't say.
 */
export function thermalLevel(): ThermalLevel {
  try {
    const level = SidekickNative.thermalLevel?.();
    if (level) return level;
    return levelFromStatus(SidekickNative.deviceState().thermalStatus);
  } catch {
    return 'cool';
  }
}

/** PowerManager.THERMAL_STATUS_* (0 none … 6 shutdown) as a level (ThermalPolicy.kt). */
export function levelFromStatus(status: number | null | undefined): ThermalLevel {
  if (status == null || !(status >= 0)) return 'cool';
  return status >= 3 ? 'hot' : status >= 2 ? 'warm' : 'cool';
}

/**
 * Whether a background pass of [kind] that can wait may start now. Each caller asks before it
 * starts (and returns when told no; its lines wait for a later tick).
 */
export function backgroundPassAllowed(kind: BackgroundKind, now = Date.now()): boolean {
  const why = budget.refusal(now, thermalLevel(), kind);
  const category = why?.replace(/ \(.*$/, '') ?? null;
  // The short gap after each pass is routine: not logged.
  if (category !== lastRefusal && category !== 'just ran') {
    lastRefusal = category;
    if (why) console.log(`[bg] ${kind} pass held back: ${why}`);
    else console.log('[bg] background passes may run again');
  }
  return why == null;
}

/**
 * A background pass kept the model from [start] to [end]: counted against the budget and logged
 * with its size, so a phone log shows what the model did while Listen was on.
 */
export function backgroundPassRan(
  kind: BackgroundKind | 'other',
  start: number,
  end: number,
  tokens?: { prefill: number; decode: number },
  measured = true,
) {
  // Only a pass that ran to its end is a fair measure of how long that kind takes.
  budget.record(start, end, measured && kind !== 'other' ? kind : undefined);
  const level = thermalLevel();
  const used = Math.round(budget.used(end) / 1000);
  const limit = Math.round(budget.limit(level) / 1000);
  const size = tokens ? `, ${tokens.prefill} tokens read, ${tokens.decode} written` : '';
  const secs = ((end - start) / 1000).toFixed(1);
  const windowMin = BUDGET_WINDOW_MS / 60_000;
  console.log(
    `[bg] ${kind} pass ${secs} s${size}; ${used} of ${limit} s used in ${windowMin} min (${level})`,
  );
}

/**
 * Whether [e] is a background pass that was held back or dropped (llm.ts BackgroundCancelled or
 * BackgroundDeferred), not a failure: its caller tries again later, nothing to log.
 */
export function heldBack(e: unknown): boolean {
  const name = (e as { name?: unknown } | null)?.name;
  return name === 'BackgroundCancelled' || name === 'BackgroundDeferred';
}

/** For tests: forget every pass. */
export function resetBackgroundBudget() {
  budget.reset();
  lastRefusal = null;
}
