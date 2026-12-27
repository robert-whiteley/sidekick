/**
 * An answer held until it has been read: nothing of it is shown, and so nothing is spoken (the
 * voice says what is shown), before every check has seen it. For what must never be said even for
 * a moment: a claim of having done something (done-claim.ts). A check is added before the answer
 * starts, when something known by then calls for it; with none the answer streams as it is
 * written. Pure. Tested in __tests__/answer-hold-test.ts.
 */
/** Reads the finished answer: what is shown in its place, or null when it may stand. */
export type HoldCheck = (text: string) => Promise<string | null>;

export class AnswerHold {
  private checks: HoldCheck[] = [];

  /** Holds the answer for [read] when [when]; called before the answer starts. */
  add(when: boolean, read: HoldCheck) {
    if (when) this.checks.push(read);
  }

  get on(): boolean {
    return this.checks.length > 0;
  }

  /**
   * What is shown. The checks run in the order added; the first that replaces the answer ends it
   * (its words are the app's own). [stopped]: stopped before it was read, so none of it is shown.
   */
  async settle(text: string, stopped: () => boolean): Promise<string> {
    for (const read of this.checks) {
      if (stopped()) return '';
      const to = await read(text);
      if (to !== null) {
        console.log('[ask] a check replaced the held answer');
        return stopped() ? '' : to;
      }
    }
    return stopped() ? '' : text;
  }
}
