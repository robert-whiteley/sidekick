/**
 * The model's side of a compound request (agent-logic.ts): writes the plan, reads photos or text
 * for an "ask" step, and says whether a step's result makes a condition true. Each is its own
 * throwaway chat on the loaded model (one small context, freed after), so a step over six photos
 * never holds six photos or six replies in one context (docs/BENCH.md, "Sub-tasks").
 */
import { askLlm } from './llm';
import {
  AGENT_MAX_TOKENS,
  AGENT_SYSTEM,
  agentPrompt,
  type Item,
  isYes,
  JUDGE_SYSTEM,
  judgePrompt,
  parsePlan,
  type PlanStep,
} from './agent-logic';
import { SYSTEM_PROMPT } from './prompts';

/** The plan for a request that may hold several steps: null when it is one request. */
export async function planRequest(
  question: string,
  sent: 'photo' | 'file' | null,
  guess: string[] = [],
): Promise<{ plan: PlanStep[] | null; ms: number; reply: string }> {
  const t0 = Date.now();
  const { text } = await askLlm(agentPrompt(question, sent, guess), null, () => {}, {
    system: AGENT_SYSTEM,
    maxTokens: AGENT_MAX_TOKENS,
    scratch: true,
    // Read once and kept like the sorter's and the split's (LlmEngine keeps five prompts).
    cacheSystem: true,
  });
  return { plan: parsePlan(text, undefined, !!sent), ms: Date.now() - t0, reply: text.trim() };
}

/**
 * An "ask" step: the model reads the photos given (the first goes as the image, the others
 * beside it) and the step's own words, in a chat of its own.
 */
export async function askStep(
  request: string,
  photos: Item[],
  onText: (full: string) => void,
): Promise<string> {
  const paths = photos.flatMap((p) => (p.path ? [p.path] : []));
  const { text } = await askLlm(request, paths[0] ?? null, onText, {
    system: SYSTEM_PROMPT,
    maxTokens: 160,
    scratch: true,
    ...(paths.length > 1 ? { images: paths.slice(1) } : {}),
  });
  return text.trim();
}

/** Whether the model says [condition] is true of a step's result (yes or no, three tokens). */
export async function judgeStep(result: string, condition: string): Promise<boolean> {
  const { text } = await askLlm(judgePrompt(result, condition), null, () => {}, {
    system: JUDGE_SYSTEM,
    maxTokens: 3,
    scratch: true,
    cacheSystem: true,
  });
  return isYes(text);
}
