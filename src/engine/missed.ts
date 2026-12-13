/** "What did I miss?": summarises the unread notifications on the phone (missed-logic.ts). */
import type { MessageThread } from '@/integrations/native';
import { askLlm } from './llm';
import {
  groupMissed,
  MISSED_LIMITS,
  MISSED_SYSTEM,
  missedFallback,
  missedPrompt,
  NOTHING_MISSED,
} from './missed-logic';
import { errorLabel } from './log';

export async function summariseMissed(
  threads: MessageThread[],
  /** A catch-up's window: how the list is described, and what is said when it is empty. */
  scope?: { header: string; none: string },
): Promise<string> {
  const groups = groupMissed(threads);
  if (!groups.length) return scope?.none ?? NOTHING_MISSED;
  try {
    const { text } = await askLlm(missedPrompt(groups, scope?.header), null, () => {}, {
      system: MISSED_SYSTEM,
      maxTokens: MISSED_LIMITS.answerTokens,
      scratch: true,
    });
    return text.trim() || missedFallback(groups);
  } catch (e) {
    console.log(`[missed] model failed: ${errorLabel(e)}`);
    return missedFallback(groups);
  }
}
