/**
 * The parts of a request that holds several things to do, written out by the model
 * (multi-logic.ts). Asked only when the sorter gave more than one word (decide.ts), so its
 * prompt is not one of the prompts the phone keeps in memory: it is kept on disk and loaded.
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
    // Not kept read in memory: the plan pass (agent.ts) has this prompt's place among those the
    // phone keeps (LlmEngine MAX_BASES). Kept on disk instead (diskSystem: loaded per pass, never
    // in memory): independent parts now come straight here with no plan (#576), so this pass is on
    // the way to the first part’s output, and reading its ~450-token prompt afresh every time was
    // about 8 s of that wait on a Pixel 5 (blind round 14 Dec, f-014: split requests were the
    // slowest cases).
    diskSystem: true,
  });
  return { parts: parseSplit(text, question), ms: Date.now() - t0, reply: text.trim() };
}
