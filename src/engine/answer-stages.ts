/**
 * Where a camera answer's time goes, as one log line at its end:
 *   [stages] sorter 7200 · args 14100 · frames 42 · text read 900 · answer 14800 (first word 6100) · total 39000 ms
 * Live and recall answers took 39 to 53 s on the Pixel 5 against a 28 s target (7 Dec 2026), and
 * the log gave only some of the steps. Fixed stage names and times only. Pure but for the clock.
 */
export type AnswerStage = 'sorter' | 'args' | 'frames' | 'text read' | 'answer';

export class AnswerStages {
  private last: number;
  private readonly t0: number;
  private times: [AnswerStage, number][] = [];

  constructor(private now: () => number = Date.now) {
    this.t0 = now();
    this.last = this.t0;
  }

  /** [stage] ended now; it took the time since the stage before it. */
  mark(stage: AnswerStage): void {
    const t = this.now();
    this.times.push([stage, t - this.last]);
    this.last = t;
  }

  /** The stages and their times, with the answer's first word when known. */
  text(firstWordMs = 0): string {
    const parts = this.times.map(([s, ms]) =>
      s === 'answer' && firstWordMs > 0 ? `${s} ${ms} (first word ${firstWordMs})` : `${s} ${ms}`,
    );
    return `${[...parts, `total ${this.last - this.t0}`].join(' · ')} ms`;
  }
}
