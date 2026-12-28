/**
 * A correction that comes after the answer was spoken ("I didn't do that"): said too, not only put
 * in the bubble. In voice, hands-free, in the car or with the screen off nobody reads the bubble,
 * so the person heard "done" and never that it was not (code read, 23 Dec). An answer to a message
 * that told Sidekick to act is held back before it is shown or spoken (act-logic.ts); this is for
 * a claim found later in any other.
 * Pure; the voice is given. Tested in __tests__/late-correction-test.ts.
 */
export class LateCorrections {
  private owed: { line: string; of: string }[] = [];

  /**
   * [line] corrects the answer [of], of which something was (or is being) spoken. Said now, or
   * kept while another answer is being given: two voices would talk over each other.
   */
  add(
    line: string,
    o: {
      of: string;
      heard: boolean;
      busy: boolean;
      say: (text: string) => void;
      /** Another answer came since: which one the line is about is said first. */
      before?: string;
    },
  ) {
    if (!o.heard || !line.trim()) return;
    if (o.busy) this.owed.push({ line, of: o.of });
    else o.say(o.before ? `${o.before} ${line}` : line);
  }

  /**
   * What the voice says at the end of the answer [of]: [text], then any correction owed. One that
   * is about an answer before it says so first ([before]), or it would take back this one.
   */
  withOwed(text: string, of: string, before: string): string {
    const all = this.owed;
    this.owed = [];
    return [text, ...all.map((c) => (c.of === of ? c.line : `${before} ${c.line}`))]
      .filter((x) => x.trim())
      .join('\n\n');
  }

  /** What is owed when no answer came to say it after (a failed or stopped one); null: nothing. */
  take(before: string): string | null {
    return this.withOwed('', '', before) || null;
  }
}
