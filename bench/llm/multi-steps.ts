/**
 * Several requests in one sentence, the way the app enters them (assistant.ts), not only the
 * split that multi.ts scores: the sorter, then the plan, one step at a time (agent.ts), for parts
 * that may use each other's results, or the split (multi.ts) for parts that can't
 * (agent-logic.ts partsMayChain). The plan's steps are run as a task runs them, each step seeing
 * what the steps before it gave (the case's `said`, or "Done."). A case is right when it ends with
 * as many parts as it asks for, none lost, none done twice.
 *
 * Two designs from the same replies: "plan first" (main before 15 Dec: the plan for every
 * request with several words, the split only when no plan could be read) and "app" (this
 * checkout). On the multi cases (bench/llm/multi-cases.ts, the compound ones); by name only in
 * model-benches.yml.
 */
import { CHARS_PER_TOKEN } from '@/engine/conversation';
import { decideRequest } from '@/engine/decide';
import { continueSteps, firstStep } from '@/engine/agent';
import { guessedTools, partsMayChain, type PlanStep } from '@/engine/agent-logic';
import { askLlm } from '@/engine/llm';
import { splitRequest } from '@/engine/multi';

import { MULTI_CASES } from './multi-cases';
import { frac, Replay } from './replay';

jest.mock('@/engine/llm', () => ({
  askLlm: jest.fn(),
  sidePromptCold: () => false,
  sidePromptState: () => null,
}));

/** Pixel 5 (docs/BENCH.md): tokens read and written a second. */
const READ_TPS = 58;
const WRITE_TPS = 6;
const tokens = (chars: number) => Math.ceil(chars / CHARS_PER_TOKEN);

type Row = {
  want: number;
  sorter: string;
  several: boolean;
  chain: boolean;
  steps: string[];
  split: string[];
  /** Pixel 5 estimate of the passes before the first part runs, seconds: plan, split. */
  planSecs: number;
  splitSecs: number;
};

test('multi-steps', async () => {
  const rp = new Replay();
  let current = '';
  let spent = 0;
  jest.mocked(askLlm).mockImplementation(async (prompt, _image, _onText, opts) => {
    const text = await rp.ask(current)(prompt, opts?.system ?? '', opts?.maxTokens ?? 0);
    spent += tokens(prompt.length) / READ_TPS + tokens(text.length) / WRITE_TPS;
    return { text } as Awaited<ReturnType<typeof askLlm>>;
  });
  const rows: Record<string, Row> = {};
  for (const c of MULTI_CASES.filter((x) => x.parts.length > 1)) {
    current = `s:${c.id}`;
    const d = await decideRequest(c.q);
    if (!rp.done(current)) continue;
    const guess = d.several ? guessedTools(d.reply) : [];
    const row: Row = {
      want: c.parts.length,
      sorter: d.reply,
      several: d.several,
      chain: partsMayChain(d.reply),
      steps: [],
      split: [c.q],
      planSecs: 0,
      splitSecs: 0,
    };
    if (!d.several) {
      rows[c.id] = row;
      continue;
    }
    current = `f:${c.id}`;
    spent = 0;
    const first = await firstStep(c.q, null, guess);
    if (!rp.done(current)) continue;
    row.planSecs = spent;
    const steps: PlanStep[] = first.plan ?? [];
    let stuck = false;
    for (let k = 1; first.plan && k < 6; k++) {
      current = `n:${c.id}:${k}`;
      const r = await continueSteps(
        c.q,
        null,
        guess,
        steps.map((s, i) => ({
          step: s,
          text: c.parts[i]?.said ?? 'Done.',
          items: [],
          state: 'done',
        })),
      );
      if (!rp.done(current)) stuck = true;
      if (stuck || !r.step) break;
      steps.push(r.step);
    }
    if (stuck) continue;
    row.steps = steps.map((s) => `${s.tool}: ${s.do}`);
    current = `p:${c.id}`;
    spent = 0;
    const sp = await splitRequest(c.q);
    if (!rp.done(current)) continue;
    row.split = sp.parts;
    row.splitSecs = spent;
    rows[c.id] = row;
  }
  rp.finish(() => {
    const all = Object.values(rows);
    // What each design ends with: plan steps when it planned, else the split's parts.
    const planFirst = (r: Row) =>
      !r.several ? 1 : r.steps.length ? r.steps.length : r.split.length;
    const app = (r: Row) =>
      !r.several ? 1 : !r.chain ? r.split.length : r.steps.length || r.split.length;
    const right = (f: (r: Row) => number) => all.filter((r) => f(r) === r.want).length;
    const secs = (f: (r: Row) => number) => {
      const xs = all
        .filter((r) => r.several)
        .map(f)
        .sort((a, b) => a - b);
      return xs.length ? Math.round(xs[Math.floor(xs.length / 2)]) : 0;
    };
    const independent = all.filter((r) => r.several && !r.chain).length;
    return {
      line:
        `multi-steps: ${all.length} compound requests, parts counted right: plan first ` +
        `${frac(right(planFirst), all.length)}, app ${frac(right(app), all.length)}; ` +
        `${frac(independent, all.length)} sent straight to the split; first pass before the ` +
        `parts (Pixel 5 estimate, median) plan ${secs((r) => r.planSecs)} s, split ${secs((r) => r.splitSecs)} s`,
      result: rows,
    };
  });
});
