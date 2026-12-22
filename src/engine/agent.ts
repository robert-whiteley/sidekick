/**
 * The model's side of a compound request (agent-logic.ts): writes the plan, reads photos or text
 * for an "ask" step, and says whether a step's result makes a condition true. Each is its own
 * throwaway chat on the loaded model (one small context, freed after), so a step over six photos
 * never holds six photos or six replies in one context (docs/BENCH.md, "Sub-tasks").
 */
import { languageLine, languageSource } from './written-language';
import { askLlm } from './llm';
import {
  AGENT_MAX_TOKENS,
  AGENT_SYSTEM,
  planPrompt,
  MAX_STEPS,
  requestParts,
  parseNext,
  type Done,
  type Next,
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
 * A reply asked for after a begun one: the model goes on from it ("links",...) or writes the whole
 * step again ({"tool":"links",...}, as the bench's model did for every one: prefixed twice, the step
 * did not parse and a second part of a request was lost, errands 1/4). Either way it is one step.
 */
export const begin = (begun: string, reply: string) =>
  reply.trimStart().startsWith('{') ? reply.trim() : begun + reply;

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
): Promise<{ next: Next; ms: number; reply: string }> {
  const t0 = Date.now();
  const soFar = done.map((d) => d.step);
  const prompt = planPrompt(question, sent, guess, done);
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
    reply = begin(begun, await ask(`${prompt} ${begun}`));
    next = parseNext(reply, soFar, !!sent);
  }
  // The sorter named as many tools as the request has parts ("trip, links"), and the model says
  // DONE before that many steps ran (it saw one step's links ready and called the request done:
  // bench errands 0/4). DONE is then not taken: the reply is begun as a step, so it can only go
  // on, with a line that names what the sorter heard still to do. Once per step, and a reply that
  // is not a step still ends the run, so a request that really is done is not stretched.
  const parts = Math.max(guess.length, requestParts(question));
  if (next.kind === 'done' && done.length < Math.min(parts, MAX_STEPS)) {
    const begun = '{"tool":"';
    const more = `${prompt.replace(/\nStep \d+:$/, '')}\n(The request has ${parts} parts; ${done.length} done.)\nStep ${done.length + 1}: ${begun}`;
    const again = begin(begun, await ask(more));
    const tried = parseNext(again, soFar, !!sent);
    if (tried.kind === 'step') {
      reply = again;
      next = tried;
    }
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
  /** The whole request the step is part of: its language is the answer's (languageSource). */
  whole?: string,
): Promise<string> {
  const paths = photos.flatMap((p) => (p.path ? [p.path] : []));
  const lang = languageLine(languageSource(request, whole));
  const { text } = await askLlm(`${lang}${request}`, paths[0] ?? null, onText, {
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
 * The step after [done], or null when the run is done. A few-token yes/no "is anything the request
 * asked for still not done?" was tried before accepting the model's DONE (and as the only gate):
 * as the only gate it stopped most runs after one step; as a check on DONE it never said yes on
 * the bench, and cost about 5 s a task, so it is not asked (docs/BENCH.md, "Compound tasks").
 */
export async function continueSteps(
  question: string,
  sent: 'photo' | 'file' | null,
  guess: string[],
  done: Done[],
): Promise<{ step: PlanStep | null; ms: number }> {
  const t0 = Date.now();
  const { next } = await nextStep(question, sent, guess, done);
  return { step: next.kind === 'step' ? next.step : null, ms: Date.now() - t0 };
}
