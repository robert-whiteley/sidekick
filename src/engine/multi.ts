/**
 * Whether a request holds several things to do, asked of the model (multi-logic.ts).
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
    cacheSystem: true,
  });
  return { parts: parseSplit(text, question), ms: Date.now() - t0, reply: text.trim() };
}
