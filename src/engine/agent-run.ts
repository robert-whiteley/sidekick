/**
 * Runs a plan (agent-logic.ts): the steps in order, each given what the earlier ones found,
 * bounded by [MAX_STEPS], [MAX_ITEMS], [MAX_CALLS] and [MAX_MS], stopped at once by Stop. How a
 * step ends is read from state, never from words: it returned, a card was asked for (a draft
 * waits for the user's yes: nothing is sent here), it threw, it found nothing a later step needs
 * (the run stops there and says so: a message is never drafted from nothing), or Stop was pressed.
 *
 * Pure: the app's tools, the model and the clock are passed in. Tested in __tests__/agent-test.ts.
 */
import {
  type Item,
  isNone,
  ITEM_TOOLS,
  linesAsItems,
  itemRequest,
  fillRequest,
  splitErrand,
  MAX_CALLS,
  MAX_ITEMS,
  MAX_STEPS,
  MAX_MS,
  MISSING_LINE,
  type PlanStep,
  type StepResult,
} from './agent-logic';

export type StepState =
  | 'done'
  /** It returned and asked for the user's OK on a card first. */
  | 'waiting'
  | 'failed'
  | 'stopped'
  /** Its condition was not true, or a step it uses was skipped. */
  | 'skipped'
  /** A step it needs found nothing: it and the rest were not run. */
  | 'blocked';

export type StepOutcome<R> = {
  /** 1-based, as the plan numbers it. */
  n: number;
  step: PlanStep;
  state: StepState;
  result?: StepResult;
  /** What the app's own run of the step returned (the chat's bubble and card). */
  raw?: R[];
};

/** What a step is run with besides its words. */
export type StepInput = {
  /** The one item an "each" step runs for. */
  item?: Item;
  /** The photos and files the step sends (attach) or looks at (on). */
  items: Item[];
  /**
   * What the step before it that gave words said, for a step that names no earlier result with
   * {N} (the argument step reads it as "said just before", as for any follow-up request).
   */
  previous?: { q: string; a: string };
  /** 1-based number of the step and of the item within it. */
  n: number;
  at: number;
  /**
   * Called by the app when the step is now only waiting for the person's tap on its card: the
   * run goes on with the steps that don't use it, and takes its outcome when the tap comes.
   */
  parked?: () => void;
};

export type AgentRun<R> = {
  /** Runs one step (or one item of it) as the app would a request of its own. */
  exec: (
    step: PlanStep,
    request: string,
    input: StepInput,
  ) => Promise<{ result: StepResult; raw?: R }>;
  /** Whether [condition] is true of [text] (the model, asked yes or no). */
  judge: (text: string, condition: string) => Promise<boolean>;
  stopped: () => boolean;
  /** Cards asked for so far (continue-request.ts): a rise marks a waiting step. */
  cards?: () => number;
  now?: () => number;
  /** The photo or file sent with the request, step 0. */
  sent?: Item | null;
  begin?: (n: number, of: number, step: PlanStep, request: string) => void;
  /** An "each" step knows how many items it goes through (before the first one starts). */
  total?: (n: number, of: number) => void;
  /** One item of an "each" step starts (a status line). */
  progress?: (n: number, at: number, of: number) => void;
  end?: (outcome: StepOutcome<R>) => void;
  failed?: (step: PlanStep, e: unknown) => void;
  /** How wide an "each" step may run (agent-concurrency.ts); one item at a time without it. */
  width?: { next: () => number; took: (width: number, ms: number) => void };
  /**
   * One step at a time: asked after the last step of [plan] ran, with what the steps so far gave,
   * for the next step (null: done). The run ends at [MAX_STEPS] whatever it says.
   */
  next?: (done: StepOutcome<R>[], plan: PlanStep[]) => Promise<PlanStep | null>;
  /**
   * How many things the request asks for (the sorter's count, or the request's own words, counted
   * in code): a links step that holds several of one kind runs for each when the plan has fewer
   * steps than that, so every part of the errand runs (agent-logic.ts splitErrand).
   */
  parts?: number;
  /**
   * Steps that already ran (a task resumed after the app closed): their results are taken as they
   * were, in step order, and the run goes on from the first one not here. The plan given holds them.
   */
  prior?: { n: number; state: 'done' | 'waiting' | 'skipped'; result: StepResult }[];
};

const kept = (items: Item[]) => items.filter((i) => i.kind !== 'text');

/** What the planner reads for a step whose card still waits for the person's tap. */
export const PARKED_SAID =
  'its card is on the screen, waiting for my tap: nothing more to do for this step';
const sameStep = (a: PlanStep, b: PlanStep | null) =>
  !!b && a.tool === b.tool && a.do.trim().toLowerCase() === b.do.trim().toLowerCase();

export async function runPlan<R>(first: PlanStep[], o: AgentRun<R>): Promise<StepOutcome<R>[]> {
  const plan = [...first];
  const now = o.now ?? Date.now;
  const t0 = now();
  const results: (StepResult | undefined)[] = [
    o.sent ? { text: '', items: [o.sent] } : { text: '', items: [] },
  ];
  const outcomes: StepOutcome<R>[] = [];
  /** The nearest step before [k] that ran and gave words. */
  const earlier = (k: number) => {
    for (let j = k - 1; j >= 0; j--) {
      const x = outcomes.find((c) => c.n === j + 1);
      if (x && x.state !== 'skipped' && x.state !== 'blocked' && x.result?.text.trim())
        return { q: plan[j].do, a: x.result.text.trim() };
    }
    return undefined;
  };
  const skipped = new Set<number>();
  /**
   * Steps waiting for the person's tap on their card (StepInput.parked), by number: the steps
   * after them that don't use them run meanwhile. A request in three parts waited on the first
   * part's Allow card, and its other two parts (a message, a question) never came while it waited
   * (Pixel 5, 20 and 21 Dec).
   */
  const parked = new Map<number, Promise<void>>();
  const settleParked = async (which: number[] = [...parked.keys()]) => {
    for (const p of which) {
      await parked.get(p);
      parked.delete(p);
    }
  };
  let calls = 0;
  let halted = false;
  for (let k = 0; ; k++) {
    if (k >= plan.length) {
      // The steps given ran out: one at a time, the model says the next, or that it is done.
      if (!o.next || halted || o.stopped() || now() - t0 > MAX_MS || calls >= MAX_CALLS) break;
      if (plan.length >= MAX_STEPS) break;
      // A step waiting on its tap is told to the planner as that, and the next step is asked
      // for now. Waiting for the tap first, a request planned one step at a time showed its
      // first card and nothing else until it was tapped (Pixel 5, 21 Dec: "1 step(s) planned",
      // the timer's card, then no message card and no answer for 105 s).
      const waitingNow = [...parked.keys()].filter((p) => !outcomes.some((x) => x.n === p));
      const seen = (): StepOutcome<R>[] =>
        [
          ...outcomes,
          ...waitingNow
            .filter((p) => !outcomes.some((x) => x.n === p))
            .map((p) => ({
              n: p,
              step: plan[p - 1],
              state: 'waiting' as const,
              result: { text: PARKED_SAID, items: [] },
            })),
        ].sort((x, y) => x.n - y.n);
      let more = await o.next(seen(), plan).catch(() => null);
      // The same step again for one that only waits: asked again once the taps are in.
      if (more && waitingNow.some((p) => sameStep(plan[p - 1], more))) {
        await settleParked();
        if (halted || o.stopped()) break;
        more = await o.next(seen(), plan).catch(() => null);
      }
      if (!more) break;
      plan.push(more);
    }
    const step: PlanStep = { ...plan[k] };
    const n = k + 1;
    // A step that uses one still waiting on a tap waits for that one.
    const waitsOn = usedSteps(step).filter((r) => parked.has(r));
    if (waitsOn.length) await settleParked(waitsOn);
    const before = o.prior?.find((p) => p.n === n);
    if (before) {
      outcomes.push({ n, step, state: before.state, result: before.result });
      results[n] = before.result;
      if (before.state === 'skipped') skipped.add(n);
      continue;
    }
    const out = (state: StepState, result?: StepResult, raw?: R[]) => {
      const x: StepOutcome<R> = { n, step, state, result, raw };
      outcomes.push(x);
      results[n] = result ?? { text: '', items: [] };
      if (state === 'skipped') skipped.add(n);
      o.end?.(x);
      return x;
    };
    if (halted || o.stopped() || now() - t0 > MAX_MS || calls >= MAX_CALLS) {
      outcomes.push({ n, step, state: 'stopped' });
      continue;
    }
    o.begin?.(n, plan.length, step, fillRequest(step, results));
    // A reference to what a step did not give, read as what it did: "attach" to a step that gave
    // only words is {N}; "each" over a step that gave only words runs once for each of its lines.
    const words = (r: number | undefined) =>
      r === undefined ? '' : (results[r]?.text.trim() ?? '');
    const gaveWords = (r: number) => !ITEM_TOOLS.has(plan[r - 1]?.tool ?? '');
    if (
      step.attach !== undefined &&
      gaveWords(step.attach) &&
      !kept(results[step.attach]?.items ?? []).length &&
      words(step.attach)
    ) {
      if (!step.do.includes(`{${step.attach}}`)) step.do = `${step.do} {${step.attach}}`;
      step.attach = undefined;
    }
    if (
      step.each !== undefined &&
      gaveWords(step.each) &&
      !results[step.each]?.items.length &&
      words(step.each)
    )
      results[step.each] = { text: words(step.each), items: linesAsItems(words(step.each)) };
    const refs = [step.each, step.attach, step.on, step.after].filter(
      (r): r is number => r !== undefined,
    );
    const textRefs = [...step.do.matchAll(/\{(\d+)\}/g)].map((m) => Number(m[1]));
    // A step that used a skipped step is skipped too.
    if ([...refs, ...textRefs].some((r) => skipped.has(r))) {
      out('skipped');
      continue;
    }
    if (step.after !== undefined) {
      const said = results[step.after]?.text ?? '';
      const yes = await o.judge(said, step.is ?? '').catch(() => false);
      if (!yes) {
        out('skipped');
        continue;
      }
    }
    // Observe: what this step needs must exist, or nothing after it is drafted from nothing.
    const needs = [step.each, step.attach, step.on].filter((r): r is number => r !== undefined);
    const empty =
      needs.some((r) => !results[r]?.items.length) ||
      textRefs.some((r) => !results[r]?.text.trim() && !results[r]?.items.length);
    if (empty) {
      const src = [...needs, ...textRefs].find(
        (r) => !results[r]?.items.length && !results[r]?.text.trim(),
      );
      const text = MISSING_LINE(plan[(src ?? n) - 1] ?? step);
      outcomes.push({ n, step, state: 'blocked', result: { text, items: [] } });
      o.end?.(outcomes[outcomes.length - 1]);
      halted = true;
      continue;
    }
    // An ask on several photos at once is one ask for each (a chat of its own for each photo: one
    // photo read at a time is read better than several in one context, docs/BENCH.md "Sub-tasks").
    if (
      step.tool === 'ask' &&
      step.each === undefined &&
      step.on !== undefined &&
      step.on > 0 &&
      kept(results[step.on]?.items ?? []).length > 1
    ) {
      step.each = step.on;
      step.on = undefined;
    }
    // The photos a step sends are the ones that were found; where a later step went through them
    // and let some go (a photo that was not of the thing asked), the ones it kept.
    const itemsOf = (r: number): Item[] => {
      for (let j = k; j > r; j--)
        if (plan[j - 1].each === r && plan[j - 1].tool === 'ask' && results[j]?.items.length)
          return results[j]!.items;
      return results[r]?.items ?? [];
    };
    const gathered = step.attach !== undefined ? kept(itemsOf(step.attach)) : [];
    const shown = step.on !== undefined ? kept(results[step.on]?.items ?? []) : gathered;
    const cardsBefore = o.cards?.() ?? 0;
    const waiting = () => (o.cards?.() ?? 0) > cardsBefore;
    try {
      if (step.each !== undefined) {
        const source = (results[step.each]?.items ?? []).slice(0, MAX_ITEMS);
        o.total?.(n, source.length);
        const lines: string[] = [];
        const keep: Item[] = [];
        const raws: R[] = [];
        const one = async (i: number) => {
          o.progress?.(n, i + 1, source.length);
          calls++;
          const item = source[i];
          const r = await o.exec(step, itemRequest(step, results, item), {
            item,
            items: kept([item]),
            n,
            at: i + 1,
            previous: textRefs.length ? undefined : earlier(k),
          });
          return { item, r };
        };
        for (let i = 0; i < source.length;) {
          if (o.stopped() || now() - t0 > MAX_MS || calls >= MAX_CALLS) break;
          const w = Math.max(
            1,
            Math.min(o.width?.next() ?? 1, source.length - i, MAX_CALLS - calls),
          );
          const w0 = now();
          const wave = await Promise.all(Array.from({ length: w }, (_, k) => one(i + k)));
          o.width?.took(w, now() - w0);
          i += w;
          for (const { item, r } of wave) {
            if (r.raw !== undefined) raws.push(r.raw);
            // "NONE": this one does not fit what was asked (a photo of something else).
            if (step.tool === 'ask' && isNone(r.result.text)) continue;
            lines.push(
              `${item.name ?? item.text.slice(0, 40)}: ${r.result.text.trim()}`.replace(/^: /, ''),
            );
            keep.push({ ...item, text: r.result.text.trim() || item.text });
          }
        }
        const result: StepResult = { text: lines.join('\n'), items: keep };
        out(o.stopped() ? 'stopped' : waiting() ? 'waiting' : 'done', result, raws);
        continue;
      }
      calls++;
      const request = fillRequest(step, results);
      const errands =
        step.tool === 'links' && (o.parts ?? 0) > plan.length ? splitErrand(request) : [request];
      const input = (at: number, onParked?: () => void): StepInput => ({
        items: shown,
        n,
        at,
        previous: textRefs.length ? undefined : earlier(k),
        ...(onParked ? { parked: onParked } : {}),
      });
      /** The step's own outcome, from its run ([waited]: a card of its own came up in it). */
      const finish = async (first: { result: StepResult; raw?: R }, waited: () => boolean) => {
        let r = first;
        const raws: R[] = r.raw === undefined ? [] : [r.raw];
        // One step holding several errands of one kind: each runs, their links one after the other.
        for (let e = 1; e < errands.length; e++) {
          if (o.stopped() || now() - t0 > MAX_MS || calls >= MAX_CALLS) break;
          calls++;
          const more = await o.exec({ ...step, do: errands[e] }, errands[e], input(e + 1));
          if (more.raw !== undefined) raws.push(more.raw);
          r = {
            result: {
              text: [r.result.text, more.result.text].filter((t) => t.trim()).join('\n\n'),
              items: [...r.result.items, ...more.result.items],
            },
          };
        }
        const result =
          step.list && step.tool === 'ask'
            ? { text: r.result.text, items: r.result.items }
            : r.result;
        out(o.stopped() ? 'stopped' : waited() ? 'waiting' : 'done', result, raws);
      };
      // Only a step of one errand that no later step uses may wait for its tap on the side.
      const mayPark =
        errands.length === 1 && plan.slice(k + 1).every((s) => !usedSteps(s).includes(n));
      let park = () => {};
      const parkedNow = new Promise<null>((res) => (park = () => res(null)));
      const running = o.exec(step, errands[0], input(1, mayPark ? park : undefined));
      const first = mayPark ? await Promise.race([running, parkedNow]) : await running;
      if (first === null) {
        // Only the person's tap is awaited: its own cards are counted now, as later steps add
        // theirs to the same count.
        const own = waiting();
        parked.set(
          n,
          running
            .then((r) => finish(r, () => own))
            .catch((e) => {
              o.failed?.(step, e);
              out(o.stopped() ? 'stopped' : 'failed');
            }),
        );
        continue;
      }
      await finish(first, waiting);
    } catch (e) {
      o.failed?.(step, e);
      out(o.stopped() ? 'stopped' : 'failed');
    }
  }
  await settleParked();
  // In step order: a step that waited on its tap ends after the ones that ran past it.
  return outcomes.sort((a, b) => a.n - b.n);
}

/** The earlier steps [step] uses: what it goes through, sends, looks at, follows or quotes. */
function usedSteps(step: PlanStep): number[] {
  return [
    step.each,
    step.attach,
    step.on,
    step.after,
    ...[...step.do.matchAll(/\{(\d+)\}/g)].map((m) => Number(m[1])),
  ].filter((r): r is number => r !== undefined);
}

/** Where the plan ended early, said plainly ('' when it ran through). */
export function haltedText<R>(outcomes: StepOutcome<R>[]): string {
  const blocked = outcomes.find((x) => x.state === 'blocked');
  const stopped = outcomes.filter((x) => x.state === 'stopped');
  return [
    blocked?.result?.text ?? '',
    stopped.length ? `Stopped before step ${stopped[0].n} of ${outcomes.length}.` : '',
  ]
    .filter(Boolean)
    .join(' ');
}
