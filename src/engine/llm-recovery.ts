/**
 * Recovering a model pass that failed inside the phone's runtime (ERR_LLM, e.g. "Status Code: 13"
 * from the LiteRT compiled-model executor on the GPU). The chat the pass failed in is never
 * continued (its memory is in an unknown state), so:
 *   1. the first failure starts a fresh chat (from the summary and, trimmed, the last turns) and
 *      asks again;
 *   2. a second failure reloads the model on the CPU (or a smaller model) and asks once more;
 *   3. only a third failure reaches the owner, as friendly-error.ts's plain sentence.
 * The technical cause of each failure goes only to the phone's own log. Pure and tested with a
 * fake engine in __tests__/llm-recovery-test.ts.
 */
import { isContextFull } from './conversation';
import { friendlyError, isLlmError } from './friendly-error';

/** One try at the pass. */
export type Attempt = {
  /** 1 as asked; 2 after a fresh chat; 3 after the CPU reload. */
  n: 1 | 2 | 3;
  /** Start a new chat instead of continuing the kept one. */
  fresh: boolean;
  /** Carry fewer earlier turns (the chat may have been near the model's window). */
  trim: boolean;
};

export type RecoveryHooks = {
  /** The chat the pass failed in is lost: the next try starts a fresh one. */
  resetChat(): void;
  /** Reloads the model on the CPU, or a smaller model; false when there is nothing to switch to. */
  switchBackend(): Promise<boolean>;
  /** The owner pressed Stop: a cancelled pass is no failure. */
  stopped(): boolean;
  /** The technical cause, for the local log only: what was done, and the error. */
  log(step: string, cause: unknown): void;
};

/**
 * A pass cancelled that the owner did not cancel (a background pass yielding, a chat closed under
 * it): it showed as a bare "Stopped." on a question nobody stopped (phone, build 32). Callers
 * check [RecoveryHooks.stopped] first, so a real Stop is never retried.
 */
export const strayCancel = (e: unknown): boolean => friendlyError(e).kind === 'stopped';

/** Whether [e] is one that starting over can fix. */
export const recoverable = (e: unknown): boolean =>
  isLlmError(e) || isContextFull(e) || strayCancel(e);

/** The newest turns of [turns] a trimmed retry carries (whole exchanges). */
export const TRIMMED_TURNS = 4;
export const trimTurns = <T>(turns: T[]): T[] => turns.slice(-TRIMMED_TURNS);

export async function withRecovery<T>(
  run: (a: Attempt) => Promise<T>,
  h: RecoveryHooks,
): Promise<T> {
  try {
    return await run({ n: 1, fresh: false, trim: false });
  } catch (e1) {
    if (!recoverable(e1) || h.stopped()) throw e1;
    h.log('pass failed; fresh chat, asking again', e1);
    h.resetChat();
    try {
      return await run({ n: 2, fresh: true, trim: true });
    } catch (e2) {
      if (!recoverable(e2) || h.stopped()) throw e2;
      h.log('failed again; trying the CPU or a smaller model', e2);
      h.resetChat();
      let switched = false;
      try {
        switched = await h.switchBackend();
      } catch (e) {
        h.log('backend switch failed', e);
      }
      if (!switched) throw e2;
      return await run({ n: 3, fresh: true, trim: true });
    }
  }
}
