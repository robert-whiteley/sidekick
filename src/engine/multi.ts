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
    // Not kept read in any more: the plan pass (agent.ts) has this prompt's place among the five
    // the phone keeps (LlmEngine MAX_BASES), and this one runs only when a plan could not be read.
  });
  return { parts: parseSplit(text, question), ms: Date.now() - t0, reply: text.trim() };
}
