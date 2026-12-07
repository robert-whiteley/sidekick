/**
 * When each stage of a start was reached, counted from when the app's code began to run, so a
 * phone's log shows where a cold start's time goes:
 *   [start] chat on screen +412 ms
 *   [start] model ready +3120 ms
 *   [start] sorter prompt ready +34980 ms
 *   [start] first answer +36900 ms
 * Each stage is logged once per run of the app (the first time it is reached). The native side
 * logs its own (SidekickLlm "model loaded at start…", "sorter prompt at start…", SidekickSpeech
 * "speech models at start…"). Times and fixed stage names only.
 * Pure but for the clock and the log; tested in __tests__/start-times-test.ts.
 */

/** The stages of a start, in the order a cold start reaches them (some only when used). */
export type StartStage =
  | 'chat on screen'
  | 'root layout'
  | 'home screen'
  | 'database open'
  | 'input ready'
  | 'chat history shown'
  | 'deferred start done'
  | 'model ready'
  | 'sorter prompt ready'
  | 'chat prompt ready'
  | 'first message sent'
  | 'first words heard'
  | 'first answer';

export class StartTimes {
  private seen = new Map<StartStage, number>();

  constructor(
    private now: () => number = Date.now,
    private log: (line: string) => void = console.log,
    private t0 = now(),
  ) {}

  /** [stage] is reached now: logged the first time; its time since the start either way. */
  mark(stage: StartStage): number {
    const had = this.seen.get(stage);
    if (had !== undefined) return had;
    const ms = Math.round(this.now() - this.t0);
    this.seen.set(stage, ms);
    this.log(`[start] ${stage} +${ms} ms`);
    return ms;
  }

  /** When [stage] was reached (ms since the start), or null. */
  at(stage: StartStage): number | null {
    return this.seen.get(stage) ?? null;
  }
}

/**
 * This run of the app. Counted from when the JavaScript runtime began (performance.now() is
 * relative to it in Hermes), not from when this file is first loaded: the modules are loaded when
 * first used, so that would be late and hide what ran before.
 */
export const startTimes = new StartTimes(
  () => (typeof performance !== 'undefined' ? performance.now() : Date.now()),
  console.log,
  typeof performance !== 'undefined' ? 0 : Date.now(),
);

/** The phone's clock once, so a flow can put the marks on its own clock (scripts/android-emu.sh cold_start). */
export function logClock() {
  console.log('[start] clock ' + String(Date.now()));
}
