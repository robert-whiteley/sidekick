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
  planPrompt,
  parseNext,
  type Done,
  type Next,
  type Item,
  isYes,
  leftPrompt,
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
  const { text } = await askLlm(planPrompt(question, sent, guess), null, () => {}, {
    system: AGENT_SYSTEM,
    maxTokens: AGENT_MAX_TOKENS,
    scratch: true,
    // Read once and kept like the sorter's and the split's (LlmEngine keeps five prompts).
    cacheSystem: true,
  });
  return { plan: parsePlan(text, undefined, !!sent), ms: Date.now() - t0, reply: text.trim() };
}

/**
 * The next single step of a request, given what the steps so far gave (none: the first step; the
 * reply "1" is then a request of one step). A reply that is no step is asked once more, with
 * what was wrong; two bad replies end the run ("done"), never a half-made step. Each choice is a
 * small one for the model to make, and "DONE" is always one of them.
 */
export async function nextStep(
  question: string,
  sent: 'photo' | 'file' | null,
  guess: string[],
  done: Done[],
  again = false,
): Promise<{ next: Next; ms: number; reply: string }> {
  const t0 = Date.now();
  const soFar = done.map((d) => d.step);
  const prompt = again
    ? planPrompt(question, sent, guess, done).replace(
        /\nStep (\d+):$/,
        '\n(Something the request asked for is not done yet.)\nStep $1:',
      )
    : planPrompt(question, sent, guess, done);
  const ask = async (p: string) =>
    (
      await askLlm(p, null, () => {}, {
        system: AGENT_SYSTEM,
        maxTokens: 90,
        scratch: true,
        cacheSystem: true,
      })
    ).text.trim();
  let reply = await ask(prompt);
  let next = parseNext(reply, soFar, !!sent);
  if (next.kind === 'bad') {
    // Once more, with the reply begun for it: it can only go on as a step, so it cannot come
    // back as a placeholder or a sentence (the next best thing to a grammar-constrained reply).
    const begun = '{"tool":"';
    reply = begun + (await ask(`${prompt} ${begun}`));
    next = parseNext(reply, soFar, !!sent);
  }
  return { next, ms: Date.now() - t0, reply };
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

/** The first step of a request, one step at a time (null: it is one request, or no step came). */
export async function firstStep(
  question: string,
  sent: 'photo' | 'file' | null,
  guess: string[] = [],
): Promise<{ plan: PlanStep[] | null; ms: number; reply: string }> {
  const { next, ms, reply } = await nextStep(question, sent, guess, []);
  return { plan: next.kind === 'step' ? [next.step] : null, ms, reply };
}

/**
 * After a step: whether anything the request asked for is still not done (a few tokens over the
 * request and the trace, no worked plans), so a run is not called done after its first action
 * ("remind me and text him") and, when it is done, the longer next-step pass is not read at all.
 */
export async function anythingLeft(question: string, done: Done[]): Promise<boolean> {
  const { text } = await askLlm(leftPrompt(question, done), null, () => {}, {
    system: JUDGE_SYSTEM,
    maxTokens: 3,
    scratch: true,
    cacheSystem: true,
  });
  return isYes(text);
}

/**
 * The step after [done], or null when the run is done. The model says DONE in its own pass; before
 * that is accepted, a few-token yes/no over the request and the trace asks whether anything the
 * request asked for is still not done, and a yes sends it back for the step (asked as the first
 * pass of a trace: "remind me and text him" is not done after the reminder). Asked first, as the
 * only gate, the yes/no stopped most runs after one step (bench, 8 Dec).
 */
export async function continueSteps(
  question: string,
  sent: 'photo' | 'file' | null,
  guess: string[],
  done: Done[],
): Promise<{ step: PlanStep | null; ms: number }> {
  const t0 = Date.now();
  const first = (await nextStep(question, sent, guess, done)).next;
  if (first.kind === 'step') return { step: first.step, ms: Date.now() - t0 };
  if (!(await anythingLeft(question, done).catch(() => false)))
    return { step: null, ms: Date.now() - t0 };
  const again = (await nextStep(question, sent, guess, done, true)).next;
  return { step: again.kind === 'step' ? again.step : null, ms: Date.now() - t0 };
}
