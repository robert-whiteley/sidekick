/**
 * A question the app itself asked in the chat for a tool it was running ("Which language does
 * the other person speak?"), kept for a short while: the next request goes back to that tool
 * with the reply as the missing argument, instead of being sorted afresh. Sorted afresh, the
 * reply "Japanese" went to the text translator ("Please provide the text…"; phone, vc16, 1 Dec).
 *
 * State only, no phrases: what is kept is the tool, the arguments it already had, the one
 * argument the reply fills, and a reader for that argument (a parse in code, e.g. a language
 * name). A reply the reader can't use (the user asked something else instead) drops the question
 * and is sorted as usual. One question at a time; dropped when answered, when another replaces
 * it, at a new chat, or when the window has passed. Never saved to disk.
 * Pure; tested in __tests__/pending-question-test.ts. Wired in assistant.ts.
 */

/** How long after the app's question a reply still answers it. */
export const QUESTION_WINDOW_MS = 5 * 60_000;

export type PendingQuestion = {
  /** The tool that asked (tools-logic.ts), run again with the reply. */
  tool: string;
  /** The arguments it already had. */
  args: Record<string, unknown>;
  /** The argument the reply fills. */
  arg: string;
  /** Whether the reply answers the question (a parse, no word lists). */
  answers: (reply: string) => boolean;
  at: number;
};

export class PendingQuestions {
  private q: PendingQuestion | null = null;

  /** The app has just asked for [arg] of [tool]. */
  ask(p: Omit<PendingQuestion, 'at'>, now = Date.now()) {
    this.q = { ...p, at: now };
  }

  /**
   * [reply] to the question waiting: the tool and its arguments with the reply in place, or null
   * (none waiting, too late, or the reply doesn't answer it). The question is dropped either way.
   */
  take(reply: string, now = Date.now()): { tool: string; args: Record<string, unknown> } | null {
    const q = this.q;
    this.q = null;
    const r = reply.trim();
    if (!q || !r || now - q.at > QUESTION_WINDOW_MS || !q.answers(r)) return null;
    return { tool: q.tool, args: { ...q.args, [q.arg]: r } };
  }

  waiting(now = Date.now()): boolean {
    return !!this.q && now - this.q.at <= QUESTION_WINDOW_MS;
  }

  clear() {
    this.q = null;
  }
}

/** The one for this app session. */
export const pendingQuestions = new PendingQuestions();
