/**
 * Runs the parts of a request that holds several things to do (multi-logic.ts), in order, each
 * as its own request: its own sorter and argument step, its own card or confirmation, its own
 * permission prompt. A part that fails or waits for the user never stops the ones after it; only
 * Stop does. Each later part is given the part before it and that part's result as the earlier
 * exchange, so "…and remind me about it at 6" can be read.
 *
 * State only: what happened to a part is told by how it ended (returned, threw, a card was asked
 * for, Stop was pressed), never by reading its reply. Pure; tested in __tests__/multi-test.ts.
 */

export type PartState =
  /** It ran and returned its result. */
  | 'done'
  /** It returned, and asked the user for something on a card first (a permission, an approval). */
  | 'waiting'
  /** It threw: nothing was done for this part. */
  | 'failed'
  /** Stop was pressed before or during it. */
  | 'stopped';

export type PartOutcome<R> = { question: string; state: PartState; result?: R };

export type PartsRun<R> = {
  /** Runs one part; [previous] is the part before it with its result. */
  run: (question: string, index: number, previous?: { q: string; a: string }) => Promise<R>;
  /** A part starts (the chat opens its bubble). */
  begin?: (index: number, of: number, question: string) => void;
  /** A part ended (its bubble shows the result); not called for parts Stop skipped. */
  end?: (index: number, outcome: PartOutcome<R>) => void;
  /** Stop was pressed on the answer. */
  stopped: () => boolean;
  /** How many cards have been asked for so far (continue-request.ts): a rise marks a waiting part. */
  cards?: () => number;
  /** What a part that threw shows. */
  failed: (question: string, error: unknown) => R;
  /** The exchange before the whole request, for its first part. */
  before?: { q: string; a: string };
};

export async function runParts<R extends { text: string }>(
  parts: string[],
  o: PartsRun<R>,
): Promise<PartOutcome<R>[]> {
  const out: PartOutcome<R>[] = [];
  let previous = o.before;
  for (let i = 0; i < parts.length; i++) {
    const question = parts[i];
    if (o.stopped()) {
      out.push({ question, state: 'stopped' });
      continue;
    }
    o.begin?.(i, parts.length, question);
    const cardsBefore = o.cards?.() ?? 0;
    let outcome: PartOutcome<R>;
    try {
      const result = await o.run(question, i, previous);
      const state: PartState = o.stopped()
        ? 'stopped'
        : (o.cards?.() ?? 0) > cardsBefore
          ? 'waiting'
          : 'done';
      outcome = { question, state, result };
    } catch (e) {
      outcome = o.stopped()
        ? { question, state: 'stopped' }
        : { question, state: 'failed', result: o.failed(question, e) };
    }
    out.push(outcome);
    o.end?.(i, outcome);
    const said = outcome.result?.text.trim();
    previous = said && outcome.state !== 'failed' ? { q: question, a: said } : undefined;
  }
  return out;
}

/** What a part that threw says in its place. */
export const partFailedText = (question: string) => `I couldn't do this part: “${question}”.`;

/**
 * The whole reply as one text (spoken answers, routines, notifications): each part's result in
 * order, and plainly which parts were not done because Stop was pressed.
 */
export function partsText<R extends { text: string }>(outcomes: PartOutcome<R>[]): string {
  const lines = outcomes.map((p) => p.result?.text.trim() ?? '').filter(Boolean);
  const skipped = skippedText(outcomes);
  if (skipped) lines.push(skipped);
  return lines.join('\n');
}

/** The parts Stop came before, said plainly ('' when every part ran). */
export function skippedText<R extends { text: string }>(outcomes: PartOutcome<R>[]): string {
  const skipped = outcomes.filter((p) => p.state === 'stopped' && !p.result?.text.trim());
  return skipped.length
    ? `Stopped before: ${skipped.map((p) => `“${p.question}”`).join(', ')}.`
    : '';
}
