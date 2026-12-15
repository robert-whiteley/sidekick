/**
 * Compound tasks (bench/llm/agent-cases.ts): requests that chain tools, where a step needs what
 * an earlier one found, on a made-up phone (agent-world.ts). The model is the app's real model on
 * the app's real prompts; the phone's tools are simulated.
 *
 * Three designs run on every case, from the same sorter replies:
 *  - before: main as it was: the sorter's several words, the split into independent parts (each
 *    sorted and filled with only the part before it, as text), no plan, no photo with several.
 *  - plan: the whole plan written at once (planRequest) when the sorter says several (as the app
 *    enters it), else one request.
 *  - steps: one step at a time (firstStep, then nextStep with what the steps so far gave), the
 *    same gate. The app's choice is AGENT_STEPWISE.
 * Cases marked `held` were written after the prompts were tuned and are scored apart.
 * A case's plan is right when its steps match the wanted tools, loops, attachments, references
 * and conditions (extra "ask" steps allowed, counted); it ends right when what the tools were
 * made to do (effects) is what the task asks for. Step times are estimated for a Pixel 5 from the
 * tokens each pass read and wrote (reads 58 tokens a second, writes 6; docs/BENCH.md).
 */
import { CHARS_PER_TOKEN } from '@/engine/conversation';
import { decideRequest } from '@/engine/decide';
import { decisionLabel } from '@/engine/decide-logic';
import { continueSteps, firstStep, planRequest } from '@/engine/agent';
import {
  ASK_TOOL,
  ERRAND_TOOLS,
  guessedTools,
  requestParts,
  isNone,
  JUDGE_SYSTEM,
  judgePrompt,
  isYes,
  linesAsItems,
  partsMayChain,
  PHOTO_TOOLS,
  type Item,
  type PlanStep,
} from '@/engine/agent-logic';
import { runPlan } from '@/engine/agent-run';
import { askLlm } from '@/engine/llm';
import { splitRequest } from '@/engine/multi';
import { SYSTEM_PROMPT } from '@/engine/prompts';
import { toolByName } from '@/engine/tools-logic';

import { AGENT_CASES, type AgentCase, type PlanWant } from './agent-cases';
import { photoItem, simTool, type Effect, type Sim, WORLD } from './agent-world';
import { fill, median, NOW, part, type Prev } from './multi-lib';
import { frac, Replay } from './replay';

jest.mock('@/engine/llm', () => ({
  askLlm: jest.fn(),
  sidePromptCold: () => false,
  sidePromptState: () => null,
}));

/** Pixel 5 (docs/BENCH.md): tokens read and written a second, and a pass's fixed cost. */
const READ_TPS = 58;
const WRITE_TPS = 6;
const tokens = (chars: number) => Math.ceil(chars / CHARS_PER_TOKEN);

type Call = { stage: string; read: number; wrote: number };
type Flow = {
  effects: Effect[];
  final: string;
  tools: string[];
  plan?: PlanStep[] | null;
  calls: Call[];
  done: boolean;
};

const secs = (calls: Call[]) =>
  calls.reduce((a, c) => a + c.read / READ_TPS + c.wrote / WRITE_TPS, 0);

/** Whether a plan is what the case wants (extra ask steps are allowed). */
export function planRight(want: PlanWant[] | null, plan: PlanStep[] | null): boolean {
  if (!want) return plan === null;
  if (!plan) return false;
  let at = 0;
  for (const s of plan) {
    const w = want[at];
    if (
      w &&
      w.tool.split('|').includes(s.tool) &&
      (!w.each || s.each !== undefined) &&
      (!w.attach || s.attach !== undefined) &&
      (!w.on || s.on !== undefined) &&
      (!w.after || s.after !== undefined) &&
      (!w.uses || /\{\d+\}/.test(s.do))
    )
      at++;
    else if (s.tool !== ASK_TOOL) return false;
  }
  return at === want.length;
}

/** Main's reading: only the order of the tools (it has no loops, references or asks). */
export const toolsRight = (want: PlanWant[] | null, tools: string[]) =>
  want
    ? JSON.stringify(want.filter((w) => w.tool !== ASK_TOOL).map((w) => w.tool)) === '[]'
      ? tools.length <= 1
      : want
          .filter((w) => w.tool !== ASK_TOOL)
          .every((w, i) => tools[i] !== undefined && w.tool.split('|').includes(tools[i])) &&
        tools.length === want.filter((w) => w.tool !== ASK_TOOL).length
    : tools.length <= 1;

/** A plan reply shortened for the log: each step's tool and keys, not its words. */
const brief = (reply: string) =>
  reply
    .split('\n')
    .map((l) =>
      l
        .replace(/"do":"[^"]*"/g, '')
        .replace(/\{"tool":"(\w+)",?/g, '$1 {')
        .slice(0, 70),
    )
    .join(' | ');

test('agent', async () => {
  const rp = new Replay();
  // The model as the flows below ask it, each call counted in the flow's trace (for times).
  const tracedRp = Object.create(rp) as Replay;
  tracedRp.ask = (item: string) => {
    const ask = rp.ask(item);
    return async (prompt, system, maxTokens, history, photo) => {
      const text = await ask(prompt, system, maxTokens, history, photo);
      trace.push({ stage, read: tokens(prompt.length), wrote: tokens(text.length) });
      return text;
    };
  };
  const nextLog: string[] = [];
  let current = '';
  let trace: Call[] = [];
  let stage = '';
  jest.mocked(askLlm).mockImplementation(async (prompt, _image, _onText, opts) => {
    const text = await rp.ask(current)(prompt, opts?.system ?? '', opts?.maxTokens ?? 0);
    trace.push({ stage, read: tokens(prompt.length), wrote: tokens(text.length) });
    if (current.includes(':next') && rp.done(current))
      nextLog.push(
        `next-reply ${current} :: ${JSON.stringify(text)} <= ...${JSON.stringify(prompt.slice(-110))}`,
      );
    return { text } as Awaited<ReturnType<typeof askLlm>>;
  });

  const results: Record<
    string,
    {
      before: Flow;
      plan: Flow;
      steps: Flow;
      sorter: string;
      several: boolean;
      planReply: string;
      stepReplies: string[];
    }
  > = {};

  for (const c of AGENT_CASES) {
    const base = (): Sim => ({
      world: { ...WORLD, weather: c.weather ?? WORLD.weather },
      sent: c.photo ? photoItem(c.photo) : undefined,
      lastFound: [],
      effects: [],
      last: '',
    });
    const mk = (): Flow => ({ effects: [], final: '', tools: [], calls: [], done: true });
    const ids = new Set<string>();
    const mark = (id: string, st: string) => {
      current = id;
      stage = st;
      ids.add(id);
    };
    const ok = () => [...ids].every((i) => rp.done(i));

    // The sorter, once: both designs start from it.
    trace = [];
    mark(`agent:${c.id}:sorter`, 'sorter');
    const d = await decideRequest(c.q, c.photo ? { photo: true } : {});
    const sorterCalls = trace;
    const label = decisionLabel(d.decision);
    // The app enters the loop for several words, or for a photo with an action that is not one of
    // the tools that take the photo themselves (assistant.ts).
    const photoAction =
      !!c.photo &&
      label.startsWith('do:') &&
      toolByName(label.slice(3))?.kind === 'action' &&
      !PHOTO_TOOLS.has(label.slice(3));
    // Errands of one kind the sorter names with one word (assistant.ts): the request's own parts.
    const errand =
      !d.several && !c.photo && label.startsWith('do:') && ERRAND_TOOLS.has(label.slice(3))
        ? requestParts(c.q)
        : 0;
    const several = d.several || errand > 1;
    const sorterGuess = d.several
      ? guessedTools(d.reply)
      : errand > 1
        ? Array<string>(errand).fill(label.slice(3))
        : [];
    const enter = several || photoAction;

    // The plan pass, once.
    trace = [];
    mark(`agent:${c.id}:plan`, 'plan');
    const planned = await planRequest(c.q, c.photo ? 'photo' : null, sorterGuess);
    const planCalls = trace;
    // The first step, for the step-by-step design.
    trace = [];
    mark(`agent:${c.id}:first`, 'plan');
    const guess = sorterGuess;
    const first = await firstStep(c.q, c.photo ? 'photo' : null, guess);
    const firstCalls = trace;
    if (!ok()) continue;

    /** One request, as the app runs it with no plan: the sorter's word, filled, run. */
    const single = async (): Promise<Flow> => {
      const f = mk();
      f.calls = [...sorterCalls];
      if (label.startsWith('do:')) {
        trace = f.calls;
        mark(`agent:${c.id}:single`, 'fill');
        const g = await fill(tracedRp.ask(`agent:${c.id}:single`), c.q, label.slice(3));
        if (!rp.done(`agent:${c.id}:single`)) f.done = false;
        else if (g.args) {
          const s = base();
          simTool(label.slice(3), g.args, s);
          f.effects = s.effects;
        }
        f.tools = [label.slice(3)];
      }
      return f;
    };

    /** Main as it was: the split into parts, each given only the part before it as text. */
    const before = async (): Promise<Flow> => {
      if (!several || c.photo) return single();
      const f = mk();
      f.calls = [...sorterCalls];
      trace = f.calls;
      mark(`agent:${c.id}:split`, 'split');
      const sp = await splitRequest(c.q);
      if (!rp.done(`agent:${c.id}:split`)) return { ...f, done: false };
      if (sp.parts.length < 2) return single();
      const s = base();
      let prev: Prev | undefined;
      for (let i = 0; i < sp.parts.length; i++) {
        const id = `agent:${c.id}:part${i}`;
        ids.add(id);
        trace = f.calls;
        stage = 'part';
        const g = await part(tracedRp, id, sp.parts[i], prev, 'reply', (x) => (current = x));
        if (!rp.done(id)) return { ...f, done: false };
        if (!g.label.startsWith('do:') || !g.args) {
          prev = undefined;
          continue;
        }
        const tool = g.label.slice(3);
        f.tools.push(tool);
        const r = simTool(tool, g.args, s);
        prev = { q: sp.parts[i], a: r.text };
      }
      f.effects = s.effects;
      return f;
    };

    /** The plan, run with the model for each step as the app runs it. */
    const withPlan = async (
      plan: PlanStep[],
      tag: 'plan' | 'steps',
      replies: string[] = [],
    ): Promise<Flow> => {
      const f = mk();
      f.calls = [...sorterCalls, ...(tag === 'plan' ? planCalls : firstCalls)];
      const s = base();
      let stuck = false;
      const texts: string[] = [];
      const model = async (id: string, st: string, prompt: string, system: string, max: number) => {
        ids.add(id);
        trace = f.calls;
        stage = st;
        const reply = await rp.ask(id)(prompt, system, max);
        trace.push({ stage: st, read: tokens(prompt.length), wrote: tokens(reply.length) });
        if (!rp.done(id)) stuck = true;
        return reply;
      };
      let turn = 0;
      const out = await runPlan<null>(plan, {
        sent: s.sent ?? null,
        parts: Math.max(guess.length, requestParts(c.q)),
        stopped: () => stuck,
        next:
          tag === 'steps'
            ? async (done) => {
                trace = f.calls;
                mark(`agent:${c.id}:next${turn++}`, 'plan');
                const r = await continueSteps(
                  c.q,
                  c.photo ? 'photo' : null,
                  guess,
                  done.map((x) => ({
                    step: x.step,
                    text: x.result?.text ?? '',
                    items: x.result?.items ?? [],
                    state: x.state,
                  })),
                );
                if (!rp.done(`agent:${c.id}:next${turn - 1}`)) stuck = true;
                return r.step;
              }
            : undefined,
        judge: async (text, cond) => {
          const r = await model(
            `agent:${c.id}:${tag}:judge:${text.length}`,
            'judge',
            judgePrompt(text, cond),
            JUDGE_SYSTEM,
            3,
          );
          return isYes(r);
        },
        exec: async (step, request, input) => {
          const empty = { result: { text: '', items: [] as Item[] } };
          if (stuck) return empty;
          const key = `${input.n}.${input.at}`;
          if (step.tool === ASK_TOOL) {
            const seen = input.items.map((i) => i.text).join(' | ');
            const prompt = seen ? `${request}\n(The photo shows: ${seen})` : request;
            const reply = (
              await model(`agent:${c.id}:${tag}:ask:${key}`, 'ask', prompt, SYSTEM_PROMPT, 160)
            ).trim();
            return { result: { text: reply, items: step.list ? linesAsItems(reply) : [] } };
          }
          const spec = toolByName(step.tool);
          const g = await (async () => {
            ids.add(`agent:${c.id}:${tag}:fill:${key}`);
            trace = f.calls;
            stage = 'fill';
            const r = await fill(
              tracedRp.ask(`agent:${c.id}:${tag}:fill:${key}`),
              request,
              step.tool,
              input.previous,
            );
            if (!rp.done(`agent:${c.id}:${tag}:fill:${key}`)) stuck = true;
            return r;
          })();
          if (stuck || !g.args) return empty;
          const args = { ...g.args };
          const gathered = input.items.filter((i) => i.path);
          if (gathered.length && spec?.args.attach) args.attach = 'gathered';
          const r = simTool(step.tool, args, s, gathered);
          texts.push(r.text);
          return { result: r };
        },
      });
      f.done = !stuck;
      f.plan = out.map((o) => o.step);
      f.tools = out.filter((o) => o.state !== 'skipped').map((o) => o.step.tool);
      f.effects = s.effects;
      f.final = out.map((o) => o.result?.text ?? '').join('\n');
      return f;
    };

    const beforeFlow = await before();
    const singleFlow = await single();
    const fallback = () =>
      several && !c.photo && !/^\W*(1|done)\b/i.test(planned.reply) ? beforeFlow : singleFlow;
    const planFlow = several && planned.plan ? await withPlan(planned.plan, 'plan') : fallback();
    const stepReplies: string[] = [first.reply];
    // Parts that can't use each other's results go straight to the split, as the app does
    // (assistant.ts, agent-logic.ts partsMayChain): no plan is asked for them.
    const independent = d.several && !c.photo && !partsMayChain(d.reply);
    const stepsFlow = independent
      ? beforeFlow
      : // A photo with one action that reads nothing first is one request (assistant.ts).
        enter && first.plan && (several || first.plan[0].tool === ASK_TOOL)
        ? await withPlan(first.plan, 'steps', stepReplies)
        : several && !c.photo && !/^\W*(1|done)\b/i.test(first.reply)
          ? beforeFlow
          : singleFlow;
    planFlow.plan = several ? (planFlow.plan ?? null) : null;
    stepsFlow.plan = several ? (stepsFlow.plan ?? null) : null;
    if (![beforeFlow, planFlow, stepsFlow].every((f) => f.done) || !ok()) continue;
    results[c.id] = {
      before: beforeFlow,
      plan: planFlow,
      steps: stepsFlow,
      sorter: d.reply,
      several: enter,
      planReply: planned.reply,
      stepReplies,
    };
  }

  rp.finish(() => {
    type K = 'before' | 'plan' | 'steps';
    const all = AGENT_CASES.filter((c) => results[c.id]);
    const e2e = (cs: AgentCase[], k: K) =>
      cs.filter((c) => c.ok(results[c.id][k].effects, results[c.id][k].final)).length;
    const planOk = (cs: AgentCase[], k: 'plan' | 'steps') =>
      cs.filter((c) => planRight(c.plan, results[c.id][k].plan ?? null)).length;
    const toolsOk = (cs: AgentCase[]) =>
      cs.filter((c) => toolsRight(c.plan, results[c.id].before.tools)).length;
    const estimate = (cs: AgentCase[], k: K) =>
      median(cs.map((c) => Math.round(secs(results[c.id][k].calls))));
    const stepSecs = (cs: AgentCase[], st: string) =>
      median(
        cs.flatMap((c) =>
          results[c.id].steps.calls
            .filter((x) => x.stage === st)
            .map((x) => Math.round(x.read / READ_TPS + x.wrote / WRITE_TPS)),
        ),
      );
    const kinds = [...new Set(all.map((c) => c.kind))];
    const byKind = (cs: AgentCase[]) =>
      kinds
        .map((k) => {
          const xs = cs.filter((c) => c.kind === k);
          return xs.length
            ? `${k} ${e2e(xs, 'before')}→${e2e(xs, 'plan')}→${e2e(xs, 'steps')}/${xs.length}`
            : '';
        })
        .filter(Boolean)
        .join(', ');
    const line = (name: string, done: AgentCase[]) => {
      const multi = done.filter((c) => c.plan);
      const single = done.filter((c) => !c.plan);
      return (
        `${name}: ${done.length} cases. End to end (before main → whole plan → step by step): ` +
        `all ${e2e(done, 'before')} → ${e2e(done, 'plan')} → ${e2e(done, 'steps')} of ${done.length}; ` +
        `compound ${e2e(multi, 'before')} → ${e2e(multi, 'plan')} → ${e2e(multi, 'steps')} of ${multi.length}; ` +
        `single ${e2e(single, 'before')} → ${e2e(single, 'plan')} → ${e2e(single, 'steps')} of ${single.length}. ` +
        `Plan right: whole ${frac(planOk(done, 'plan'), done.length)}, step by step ${frac(planOk(done, 'steps'), done.length)}, main's tools in order ${frac(toolsOk(done), done.length)}. ` +
        `Sorter entered the loop for ${frac(multi.filter((c) => results[c.id].several).length, multi.length)} compound and ${frac(single.filter((c) => results[c.id].several).length, single.length)} single. ` +
        `By kind ${byKind(done)}. Pixel 5 estimate median ${estimate(done, 'before')} s before, ${estimate(done, 'plan')} s whole plan, ${estimate(done, 'steps')} s step by step.`
      );
    };
    const tuned = all.filter((c) => !c.held);
    const held = all.filter((c) => c.held);
    const mine = (c: AgentCase) => !c.ok(results[c.id].steps.effects, results[c.id].steps.final);
    return {
      line: `${line('agent', tuned)}\n${line('held out', held)}\nPasses (step by step): plan ${stepSecs(all, 'plan')} s, fill ${stepSecs(all, 'fill')} s, ask ${stepSecs(all, 'ask')} s, judge ${stepSecs(all, 'judge')} s.`,
      result: {
        misses: all.filter(mine).map((c) => ({
          id: c.id,
          held: !!c.held,
          sorter: results[c.id].sorter,
          plan: brief(results[c.id].stepReplies.join('\n')),
          steps: (results[c.id].steps.plan ?? []).map((x) => `${x.tool}${x.each ? ' each' : ''}`),
          effects: results[c.id].steps.effects.map(
            (x) => `${x.tool} ${JSON.stringify(x.args)} [${x.attach}]`,
          ),
          final: results[c.id].steps.final.slice(0, 200),
        })),
        // The travel cases whole in the log: each step, its links and the final answer.
        log: [
          ...nextLog,
          ...all
            .filter((c) => c.kind === 'travel' || c.kind === 'errands')
            .map(
              (c) =>
                `transcript ${c.id} Q: ${c.q} STEPS: ${(results[c.id].steps.plan ?? []).map((x) => x.tool).join(', ')} LINKS: ${results[c.id].steps.effects.map((x) => `${x.tool} ${JSON.stringify(x.args)}`).join(' | ')} FINAL: ${results[c.id].steps.final.replace(/\s+/g, ' ')}`,
            ),
        ],
        wrong: all
          .filter((c) => !planRight(c.plan, results[c.id].steps.plan ?? null))
          .map((c) => ({
            id: c.id,
            whole: brief(results[c.id].planReply),
            steps: brief(results[c.id].stepReplies.join('\n')),
          })),
        perCase: Object.fromEntries(
          all.map((c) => [
            c.id,
            {
              before: c.ok(results[c.id].before.effects, results[c.id].before.final),
              plan: c.ok(results[c.id].plan.effects, results[c.id].plan.final),
              steps: c.ok(results[c.id].steps.effects, results[c.id].steps.final),
              sorterSeveral: results[c.id].several,
              secsSteps: Math.round(secs(results[c.id].steps.calls)),
              secsBefore: Math.round(secs(results[c.id].before.calls)),
            },
          ]),
        ),
      },
    };
  });
  void NOW;
  void isNone;
});
