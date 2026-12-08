/**
 * How many items of an "each" step (agent-run.ts) may be read at the same time: decided from the
 * phone's own state at the moment, never from the request. The default is one: one chat at a
 * time on the loaded model, each in a fresh small context that is freed after (the sub-task
 * design measured in docs/BENCH.md, "Sub-tasks"). More only where all of these hold: the engine
 * can run two chats at once, the phone is in the fast class, has the memory to spare, is cool,
 * is not on low battery or in a power saver; and it backs off to one when the phone warms up or
 * the second chat made each item slower than reading them one after the other would.
 *
 * Pure; tested in __tests__/agent-test.ts. The log line is "[agent] parallel N: reason" (assistant.ts).
 */
import type { SpeedTier } from './device-profile';

/**
 * The engine's native side runs one chat at a time (LlmQueue): flipping this needs a native
 * change and a phone check first (docs/BENCH.md, "Sub-tasks", Pixel 5 to check). The policy below
 * is what it would follow.
 */
export const ENGINE_PARALLEL_CHATS = false;

export type Conditions = {
  engineParallel: boolean;
  tier: SpeedTier;
  ramMb: number;
  /** Free memory now, when the phone says. */
  freeRamMb?: number | null;
  thermal: 'cool' | 'warm' | 'hot';
  /** 0..1, or -1 when unknown. */
  batteryLevel: number;
  charging: boolean;
  lowPower: boolean;
};

/** Memory a second chat needs beside the first (its own context), with room left for the UI. */
export const SECOND_CHAT_MB = 700;
export const MAX_PARALLEL = 2;

export function decideParallel(c: Conditions): { n: number; reason: string } {
  if (!c.engineParallel) return { n: 1, reason: 'the engine runs one chat at a time' };
  if (c.thermal !== 'cool') return { n: 1, reason: `phone is ${c.thermal}` };
  if (c.lowPower) return { n: 1, reason: 'low-power mode' };
  if (c.batteryLevel >= 0 && c.batteryLevel < 0.3 && !c.charging)
    return { n: 1, reason: 'battery low and not charging' };
  if (c.tier !== 'high') return { n: 1, reason: `${c.tier} speed class` };
  if (c.ramMb < 10_000) return { n: 1, reason: `${Math.round(c.ramMb / 1024)} GB of memory` };
  if (c.freeRamMb != null && c.freeRamMb < SECOND_CHAT_MB * 2)
    return { n: 1, reason: `${Math.round(c.freeRamMb)} MB free` };
  return { n: MAX_PARALLEL, reason: 'fast phone, cool, memory free' };
}

/**
 * Keeps the width honest while a step runs: back to one when the phone warms up, or when a wave
 * of two took longer than two items read one after the other did (so the UI is not slowed for
 * nothing). Once backed off it stays at one for the rest of the request.
 */
export class Width {
  private solo: number[] = [];
  private off: string | null = null;
  constructor(
    private readonly now: () => Conditions,
    private readonly log: (width: number, reason: string) => void = () => {},
  ) {}

  /** How many items to start next. */
  next(): number {
    if (this.off) return 1;
    const { n, reason } = decideParallel(this.now());
    // A first item alone sets the speed to beat.
    const width = this.solo.length ? n : 1;
    this.log(width, this.solo.length ? reason : 'first item alone');
    if (n === 1 && this.solo.length) this.off = reason;
    return width;
  }

  /** A wave of [width] items took [ms]. */
  took(width: number, ms: number) {
    if (width === 1) {
      this.solo.push(ms);
      return;
    }
    const alone = this.solo.reduce((a, b) => a + b, 0) / (this.solo.length || 1);
    if (ms > alone * width * 0.9) {
      this.off = 'two at once were not faster';
      this.log(1, this.off);
    }
  }
}
