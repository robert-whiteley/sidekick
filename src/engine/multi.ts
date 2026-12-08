/**
 * The parts of a request that holds several things to do, written out by the model
 * (multi-logic.ts). Asked only when the sorter gave more than one word (decide.ts), so its
 * prompt is not one of the phone's three kept ones: it is read each time.
 */
import { askLlm } from './llm';
import { parseSplit, SPLIT_MAX_TOKENS, SPLIT_SYSTEM, splitPrompt } from './multi-logic';

/** The request's parts, in order: the request itself when it is one thing. */
export async function splitRequest(
  question: string,
): Promise<{ parts: string[]; ms: number; reply: string }> {
  const t0 = Date.now();
  const { text } = await askLlm(splitPrompt(question), null, () => {}, {
    system: SPLIT_SYSTEM,
    maxTokens: SPLIT_MAX_TOKENS,
    scratch: true,
    // Kept read in like the other side prompts (the phone keeps five, LlmEngine MAX_BASES: the
    // chat's, the sorter's, the reply pass's and this): read fresh each time it was ~600 tokens
    // of prefill before the first part (Pixel 5, 7 Dec: the split took 51.9 s).
    cacheSystem: true,
  });
  return { parts: parseSplit(text, question), ms: Date.now() - t0, reply: text.trim() };
}
