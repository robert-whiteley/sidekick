import type { PlanStep } from '@/engine/agent-logic';
import {
  resetChatPriority,
  chatEntry,
  chatEnd,
  stepAcquire,
  stepEnd,
  onChatWait,
  SHOW_WAIT_MS,
  stepRunning,
  setStepBlockedProbe,
} from '@/engine/chat-priority';
import { setTaskContext, taskContext, taskTagged } from '@/engine/task-context';
import {
  addTiming,
  afterRestart,
  cleanName,
  DEFAULT_PLAN_MS,
  DEFAULT_STEP_MS,
  estimateMs,
  groupOf,
  median,
  PLAN_KIND,
  statusLine,
  stepKind,
  stepText,
  trimTasks,
  endingOf,
  openCount,
  tasksProgress,
  wantsNotify,
  type Task,
  type Timings,
} from '@/engine/tasks-logic';
import {
  anyActive,
  drained,
  namesWritten,
  onTaskPost,
  removeTask,
  resetTasksForTest,
  resumeTask,
  settleWaiting,
  setPreempt,
  setTaskHost,
  startTask,
  stopTask,
  taskById,
  tasks,
  timings,
  type TaskHost,
  type TaskPost,
} from '@/engine/tasks';
import { saveTimings, setTasksStore } from '@/engine/tasks-store';
import { notifyTask, setNotifyDeps } from '@/engine/tasks-notify';

jest.mock('@/engine/tasks-hold', () => ({ holdForTasks: () => true, releaseTasks: () => {} }));

const mem = () => {
  const m = new Map<string, string>();
  return { get: (k: string) => m.get(k) ?? null, set: (k: string, v: string) => void m.set(k, v) };
};

const step = (tool: string, doo = 'do it', extra: Partial<PlanStep> = {}): PlanStep => ({
  tool,
  do: doo,
  ...extra,
});

describe('timings and the estimate', () => {
  it('keeps a rolling window and takes the median', () => {
    let t: Timings = {};
    for (const ms of [10, 30, 20, 40, 50, 60, 70, 80, 90, 100, 110]) t = addTiming(t, 'ask', ms);
    expect(t.ask).toHaveLength(9);
    expect(t.ask[0]).toBe(20);
    expect(median([5, 1, 3])).toBe(3);
    expect(median([1, 2, 3, 4])).toBe(3);
    expect(median([])).toBeNull();
    expect(addTiming({}, 'x', NaN)).toEqual({});
  });

  it("guesses before it has measured, then uses this phone's medians", () => {
    const plan = [step('find_on_phone'), step('email')];
    // Two planned steps at the default, the typical third still to be written.
    expect(estimateMs(plan, {})).toBe(3 * (DEFAULT_STEP_MS + DEFAULT_PLAN_MS));
    let t: Timings = {};
    for (const ms of [4000, 6000, 5000]) t = addTiming(t, 'find_on_phone', ms);
    for (const ms of [9000, 9000, 9000]) t = addTiming(t, 'email', ms);
    for (const ms of [3000, 3000, 3000]) t = addTiming(t, PLAN_KIND, ms);
    for (const n of [2, 2, 2]) t = addTiming(t, '_steps', n);
    expect(estimateMs(plan, t)).toBe(5000 + 3000 + 9000 + 3000);
  });

  it('counts an each-step for several items', () => {
    const t = ['ask', 'ask', 'ask'].reduce((a) => addTiming(a, 'ask', 3000), {} as Timings);
    const a = estimateMs([step('ask', 'x', { each: 1 })], { ...t, _steps: [1, 1, 1] });
    expect(a).toBe(3 * 3000 + DEFAULT_PLAN_MS);
  });

  it('one slow kind does not stand in the steps not written yet', () => {
    const t: Timings = {
      find: [6000, 6000, 6000],
      calc: [5000, 5000, 5000],
      research: [150_000, 150_000, 150_000],
      [PLAN_KIND]: [4000, 4000, 4000],
    };
    // The step planned, and the two more a task usually has, each at the middle kind.
    expect(estimateMs([step('calc')], t)).toBe(5000 + 4000 + 2 * (6000 + 4000));
  });

  it('a task with every step given counts those steps only, and one long job is its own kind', () => {
    const t: Timings = { calc: [5000, 5000, 5000], [PLAN_KIND]: [4000, 4000, 4000] };
    expect(estimateMs([step('calc'), step('calc')], t, true)).toBe(10_000);
    expect(stepKind('research', { single: true, plan: [step('research')] })).toBe('_one:research');
    expect(stepKind('calc', { single: true, plan: [step('calc'), step('calc')] })).toBe('calc');
    expect(stepKind('calc', { plan: [step('calc')] })).toBe('calc');
    const long: Timings = { ...t, '_one:research': [90_000, 90_000, 90_000] };
    expect(estimateMs([step('research')], long, true)).toBe(90_000);
    expect(estimateMs([step('calc')], long, true)).toBe(5000);
  });
});

describe('what a task says', () => {
  const base: Task = {
    id: 't1',
    name: 'Send valve serials',
    request: 'r',
    sent: null,
    photo: null,
    guess: [],
    offRecord: false,
    createdAt: 0,
    state: 'running',
    startedAt: 1000,
    estimateMs: 40_000,
    plan: [step('find_on_phone'), step('ask', 'read', { each: 1 })],
    steps: [
      { n: 1, tool: 'find_on_phone', state: 'done', ms: 5000 },
      { n: 2, tool: 'ask', state: 'doing', at: 3, of: 17 },
    ],
    kept: [],
  };

  it('shows the step and its quantity, and the seconds', () => {
    expect(stepText(base.steps[1])).toBe('Reading (3/17)');
    expect(stepText(base.steps[0])).toBe('Finding it on your phone');
    expect(
      stepText({ n: 1, tool: 'research', state: 'doing', label: 'Read pages', at: 3, of: 8 }),
    ).toBe('Read pages (3/8)');
    expect(statusLine(base, 24_000)).toBe('Reading (3/17) – 23 s');
    expect(statusLine({ ...base, state: 'queued' }, 5)).toBe('Waiting for its turn');
    expect(statusLine({ ...base, state: 'waiting', needs: 'Send the email' }, 5)).toBe(
      'Send the email',
    );
    expect(statusLine({ ...base, state: 'interrupted' }, 5)).toBe('Stopped when the app closed');
  });

  it('puts every state in one of four groups', () => {
    expect(
      ['queued', 'running', 'waiting', 'done', 'failed', 'interrupted'].map((s) =>
        groupOf(s as Task['state']),
      ),
    ).toEqual(['running', 'running', 'waiting', 'done', 'failed', 'failed']);
  });

  it("tidies the model's name, and never falls back to the request's own words", () => {
    expect(cleanName('Name: "Send valve serials to manager."\nmore')).toBe(
      'Send valve serials to manager',
    );
    // No usable name: empty, so the chat's element says just "Task" (not the request, cut short).
    expect(cleanName('')).toBe('');
    expect(cleanName('ok')).toBe('');
  });

  it('marks what was running when the app closed as interrupted, and keeps the rest', () => {
    const r = afterRestart(base);
    expect(r.state).toBe('interrupted');
    expect(r.steps[1].state).toBe('todo');
    expect(afterRestart({ ...base, state: 'done' }).state).toBe('done');
    expect(afterRestart({ ...base, state: 'waiting' }).state).toBe('done');
  });

  it('drops the oldest finished ones past the limit, never an active one', () => {
    const mk = (i: number, state: Task['state']): Task => ({
      ...base,
      id: `t${i}`,
      state,
      createdAt: i,
      endedAt: i,
    });
    const list = [mk(1, 'done'), mk(2, 'running'), mk(3, 'done'), mk(4, 'failed')];
    expect(trimTasks(list, 3).map((x) => x.id)).toEqual(['t2', 't3', 't4']);
  });
});

describe('the chat comes first', () => {
  beforeEach(() => {
    jest.useFakeTimers();
    resetChatPriority();
  });
  afterEach(() => {
    jest.useRealTimers();
    resetChatPriority();
  });

  it('lets a chat answer wait for the running step, and says so only after a second', async () => {
    const heard: boolean[] = [];
    onChatWait((w) => heard.push(w));
    await stepAcquire();
    expect(stepRunning()).toBe(true);
    let started = false;
    const p = chatEntry().then(() => (started = true));
    await jest.advanceTimersByTimeAsync(SHOW_WAIT_MS - 100);
    expect(heard).toEqual([]);
    await jest.advanceTimersByTimeAsync(200);
    expect(heard).toEqual([true]);
    expect(started).toBe(false);
    stepEnd();
    await jest.advanceTimersByTimeAsync(300);
    await p;
    expect(started).toBe(true);
    expect(heard).toEqual([true, false]);
    chatEnd();
  });

  it('says nothing when no step is running', async () => {
    const heard: boolean[] = [];
    onChatWait((w) => heard.push(w));
    await chatEntry();
    expect(heard).toEqual([]);
    chatEnd();
  });

  it('holds a task step while a chat answer is written, and lets it go after', async () => {
    await chatEntry();
    let got = false;
    const p = stepAcquire().then(() => (got = true));
    await jest.advanceTimersByTimeAsync(1000);
    expect(got).toBe(false);
    chatEnd();
    await jest.advanceTimersByTimeAsync(300);
    await p;
    expect(got).toBe(true);
    stepEnd();
  });

  it("does not make the chat wait for a step that only waits for the user's tap", async () => {
    setStepBlockedProbe(() => true);
    await stepAcquire();
    expect(stepRunning()).toBe(false);
    await chatEntry();
    chatEnd();
    stepEnd();
  });
});

describe('the task context', () => {
  it('names the task on what it asks for, and nothing outside it', () => {
    expect(taskTagged('Allow the calendar?')).toBe('Allow the calendar?');
    setTaskContext({ id: 'a', name: 'Send serials' });
    expect(taskTagged('Allow the calendar?')).toBe('Send serials: Allow the calendar?');
    expect(taskContext()?.id).toBe('a');
    setTaskContext(null);
  });
});

describe('running tasks', () => {
  const calls: string[] = [];
  let open = new Set<string>();
  let width = 1;
  let nextSteps: (PlanStep | null)[] = [];
  const answers = (tool: string, input: { at: number }) => `${tool}${input.at}`;

  const makeHost = (over: Partial<TaskHost> = {}): TaskHost => ({
    runStep: async (s, _r, input) => {
      calls.push(`${s.tool}:${input.n}.${input.at}`);
      await Promise.resolve();
      if (s.tool === 'boom') throw new Error('x');
      const items =
        s.tool === 'find'
          ? [
              { kind: 'photo' as const, text: 'a', path: '/a' },
              { kind: 'photo' as const, text: 'b', path: '/b' },
            ]
          : [];
      if (s.tool === 'email') {
        open.add('d1');
        return {
          result: { text: 'Email to Dave', items: [] },
          raw: { draftId: 'd1', text: 'Email to Dave' },
        };
      }
      return { result: { text: answers(s.tool, input), items }, raw: { text: s.tool } };
    },
    next: async () => nextSteps.shift() ?? null,
    judge: async () => true,
    name: async () => 'Valve serials',
    width: () => width,
    cards: () => (open.size ? 1 : 0),
    draftOpen: (id) => open.has(id),
    ...over,
  });

  beforeEach(() => {
    resetTasksForTest();
    resetChatPriority();
    setTasksStore(mem());
    calls.length = 0;
    open = new Set();
    width = 1;
    nextSteps = [];
  });

  const posts = () => {
    const out: TaskPost[] = [];
    onTaskPost((p) => out.push(p));
    return out;
  };

  it('runs a planned task, step by step, and posts the result with its name', async () => {
    setTaskHost(makeHost());
    const out = posts();
    nextSteps = [step('calc'), null];
    const x = await startTask({
      request: 'find and read',
      plan: [step('find'), step('ask', 'read', { each: 1 })],
    });
    // The name is written by a pass of its own, after the handoff (it never holds it up).
    expect(x.name).toBe('');
    await namesWritten();
    expect(taskById(x.id)!.name).toBe('Valve serials');
    expect(x.state).toBe('queued');
    await drained();
    const done = taskById(x.id)!;
    expect(done.state).toBe('done');
    expect(done.steps.map((s) => s.state)).toEqual(['done', 'done', 'done']);
    expect(calls).toEqual(['find:1.1', 'ask:2.1', 'ask:2.2', 'calc:3.1']);
    // The count appears once the find step returned its two photos, and ends complete.
    expect([done.steps[1].at, done.steps[1].of]).toEqual([2, 2]);
    expect(out.map((p) => [p.kind, p.name])).toEqual([['result', 'Valve serials']]);
    // The last step gave words (not an action): they are the answer under the compact line.
    expect(out[0].text).toBe('calc1');
    expect(out[0].line).toBe('Done');
    expect(anyActive()).toBe(false);
  });

  it('measures each step kind and the planner, for the next estimate', async () => {
    setTaskHost(makeHost());
    nextSteps = [null];
    await startTask({ request: 'r', plan: [step('find')] });
    await drained();
    const t = timings();
    expect(t.find).toHaveLength(1);
    expect(t[PLAN_KIND]).toHaveLength(1);
    expect(t._steps).toEqual([1]);
  });

  it('one long job is measured apart, and says nothing of how many steps a task has', async () => {
    setTaskHost(makeHost());
    await startTask({ request: 'r', plan: [step('research')], single: true });
    await drained();
    expect(Object.keys(timings())).toEqual(['_one:research']);
  });

  it('runs tasks one after another at width 1 and two at a time when the phone allows', async () => {
    let live = 0;
    let peak = 0;
    const host = makeHost({
      runStep: async (s) => {
        live++;
        peak = Math.max(peak, live);
        await new Promise((r) => setTimeout(r, 5));
        live--;
        return { result: { text: s.tool, items: [] } };
      },
      next: async () => null,
    });
    // The engine serialises steps either way (chat-priority); the width is how many tasks are in flight.
    setTaskHost(host);
    await startTask({ request: 'a', plan: [step('x')] });
    await startTask({ request: 'b', plan: [step('y')] });
    await startTask({ request: 'c', plan: [step('z')] });
    await drained();
    expect(tasks().map((x) => x.state)).toEqual(['done', 'done', 'done']);
    expect(peak).toBe(1);
    width = 2;
    resetTasksForTest();
    setTasksStore(mem());
    setTaskHost({ ...host, width: () => 2 });
    live = 0;
    peak = 0;
    await startTask({ request: 'a', plan: [step('x')] });
    await startTask({ request: 'b', plan: [step('y')] });
    await drained();
    // Two tasks in flight, and two steps on the model: the engine can do both (not today).
    expect(peak).toBe(2);
    expect(tasks().every((x) => x.state === 'done')).toBe(true);
  });

  // Pixel 5, 22 Dec: a routine's card in the chat was headed with an earlier task's name.
  it("a step waiting for a tap on its card leaves the chat's cards without its name", async () => {
    let tapped = () => {};
    let cards = 0;
    let named = '';
    const host = makeHost({
      runStep: async (s) => {
        named = taskTagged('Allow?');
        cards++;
        await new Promise<void>((r) => (tapped = r));
        return { result: { text: s.tool, items: [] } };
      },
      next: async () => null,
    });
    setTaskHost({ ...host, approvals: () => cards, waitingOnTap: () => true });
    await startTask({ request: 'a', plan: [step('x')] });
    await new Promise((r) => setTimeout(r, 700));
    expect(named).toMatch(/: Allow\?$/);
    expect(taskContext()).toBeNull();
    expect(taskTagged('Set up this routine?')).toBe('Set up this routine?');
    tapped();
    await drained();
    expect(tasks()[0].state).toBe('done');
  });

  it('waits for a chat answer between steps and goes on after it', async () => {
    setPreempt(false);
    const order: string[] = [];
    const nap = (ms: number) => new Promise((r) => setTimeout(r, ms));
    setTaskHost(
      makeHost({
        runStep: async (s) => {
          order.push(`${s.tool}:start`);
          await nap(40);
          order.push(`${s.tool}:end`);
          return { result: { text: s.tool, items: [] }, raw: { text: s.tool } };
        },
        next: async () => null,
      }),
    );
    await startTask({ request: 'r', plan: [step('one'), step('two')] });
    await nap(10);
    // The user asks while step one runs: it ends first, then the chat, then step two.
    await chatEntry();
    order.push('chat:start');
    await nap(20);
    order.push('chat:end');
    chatEnd();
    await drained();
    expect(order).toEqual([
      'one:start',
      'one:end',
      'chat:start',
      'chat:end',
      'two:start',
      'two:end',
    ]);
  });

  it('stops a running step for a chat answer, answers first, then runs the step again', async () => {
    const order: string[] = [];
    const nap = (ms: number) => new Promise((r) => setTimeout(r, ms));
    let cancelled = false;
    let runs = 0;
    setTaskHost(
      makeHost({
        cancel: () => {
          cancelled = true;
        },
        runStep: async (s) => {
          const n = ++runs;
          order.push(`${s.tool}:start${n}`);
          cancelled = false;
          for (let i = 0; i < 20 && !cancelled; i++) await nap(10);
          order.push(`${s.tool}:end${n}`);
          return { result: { text: s.tool, items: [] }, raw: { text: s.tool } };
        },
        next: async () => null,
      }),
    );
    await startTask({ request: 'r', plan: [step('one')] });
    await nap(30);
    await chatEntry();
    order.push('chat:start');
    chatEnd();
    await drained();
    expect(order).toEqual(['one:start1', 'one:end1', 'chat:start', 'one:start2', 'one:end2']);
  });

  it('still stops a step whose usual time is only a tool timed alone, a few ms', async () => {
    saveTimings({ one: [5, 5, 5, 5, 5] });
    const nap = (ms: number) => new Promise((r) => setTimeout(r, ms));
    const cancel = jest.fn();
    let runs = 0;
    setTaskHost(
      makeHost({
        cancel,
        runStep: async (s) => {
          runs++;
          if (runs === 1) await nap(80);
          return { result: { text: s.tool, items: [] }, raw: { text: s.tool } };
        },
        next: async () => null,
      }),
    );
    await startTask({ request: 'r', plan: [step('one')] });
    await nap(20);
    await chatEntry();
    chatEnd();
    await drained();
    expect(cancel).toHaveBeenCalled();
    expect(runs).toBe(2);
  });

  it('lets an action step finish before the chat answers (its effect may have started)', async () => {
    const order: string[] = [];
    const nap = (ms: number) => new Promise((r) => setTimeout(r, ms));
    const cancel = jest.fn();
    setTaskHost(
      makeHost({
        cancel,
        runStep: async (s) => {
          order.push(`${s.tool}:start`);
          await nap(60);
          order.push(`${s.tool}:end`);
          return { result: { text: s.tool, items: [] }, raw: { text: s.tool } };
        },
        next: async () => null,
      }),
    );
    await startTask({ request: 'r', plan: [step('message')] });
    await nap(20);
    await chatEntry();
    order.push('chat:start');
    chatEnd();
    await drained();
    expect(cancel).not.toHaveBeenCalled();
    expect(order).toEqual(['message:start', 'message:end', 'chat:start']);
  });

  it('hands off at once while the name is still being written, and never names it from the request', async () => {
    let say: (n: string) => void = () => {};
    setTaskHost(
      makeHost({
        runStep: () => new Promise(() => {}),
        name: () => new Promise<string>((r) => (say = r)),
      }),
    );
    const x = await startTask({
      request: 'plan christmas markets in Germany',
      plan: [step('one')],
    });
    // Handed off before any name exists: "Task", never the request's first words.
    expect(taskById(x.id)!.name).toBe('');
    say('Christmas markets');
    await namesWritten();
    expect(taskById(x.id)!.name).toBe('Christmas markets');
    // A name pass that fails leaves the task unnamed, not named after the request.
    setTaskHost(makeHost({ runStep: () => new Promise(() => {}), name: async () => 'ok' }));
    const y = await startTask({ request: 'weather and a note please', plan: [step('one')] });
    await namesWritten();
    expect(taskById(y.id)!.name).toBe('');
  });

  it('puts a draft in the chat with the task name and keeps the task waiting until it is dealt with', async () => {
    setTaskHost(makeHost());
    const out = posts();
    const x = await startTask({ request: 'email', plan: [step('email')], single: true });
    await namesWritten();
    await drained();
    expect(taskById(x.id)!.state).toBe('waiting');
    // One compact line for the draft; the card itself is drawn from its id, so no second line.
    expect(out.map((p) => p.kind)).toEqual(['needs']);
    expect(out[0].line).toBe('Draft ready');
    expect(out[0].name).toBe('Valve serials');
    expect((out[0].answer as { draftId: string }).draftId).toBe('d1');
    open.delete('d1');
    settleWaiting();
    expect(taskById(x.id)!.state).toBe('done');
  });

  it('marks a task whose last step failed, and can run it again from the step that failed', async () => {
    let fail = true;
    setTaskHost(
      makeHost({
        runStep: async (s) => {
          calls.push(s.tool);
          if (s.tool === 'two' && fail) throw new Error('nope');
          return { result: { text: s.tool, items: [] } };
        },
        next: async () => null,
      }),
    );
    const x = await startTask({ request: 'r', plan: [step('one'), step('two')] });
    await drained();
    expect(taskById(x.id)!.state).toBe('failed');
    expect(taskById(x.id)!.steps.map((s) => s.state)).toEqual(['done', 'failed']);
    fail = false;
    resumeTask(x.id);
    await drained();
    expect(taskById(x.id)!.state).toBe('done');
    // Step one was kept: it did not run a second time.
    expect(calls).toEqual(['one', 'two', 'two']);
  });

  it('stops a running task at the next step', async () => {
    let id = '';
    setTaskHost(
      makeHost({
        runStep: async (s) => {
          if (s.tool === 'one') stopTask(id);
          calls.push(s.tool);
          return { result: { text: s.tool, items: [] } };
        },
        next: async () => null,
      }),
    );
    const x = await startTask({ request: 'r', plan: [step('one'), step('two')] });
    id = x.id;
    await drained();
    expect(calls).toEqual(['one']);
    expect(taskById(x.id)!.state).toBe('failed');
    removeTask(x.id);
    expect(tasks()).toHaveLength(0);
  });

  it('keeps tasks across a restart and marks the one that was running as interrupted', async () => {
    const store = mem();
    setTasksStore(store);
    setTaskHost(makeHost({ width: () => (0 > 1 ? 1 : 1) }));
    // A task that is still queued when the app closes.
    setTaskHost(makeHost({ runStep: () => new Promise(() => {}) }));
    const x = await startTask({ request: 'r', plan: [step('one')] });
    await new Promise((r) => setTimeout(r, 10));
    await namesWritten();
    expect(taskById(x.id)!.state).toBe('running');
    resetTasksForTest();
    setTasksStore(store);
    expect(tasks().map((y) => y.state)).toEqual(['interrupted']);
    expect(tasks()[0].name).toBe('Valve serials');
  });
});

describe('the Tasks button, the chat line and notifications', () => {
  const mk = (state: Task['state'], done: number, planned = 3, notify?: boolean): Task => ({
    id: `x${state}${done}`,
    name: 'Send valve serials',
    request: 'r',
    sent: null,
    photo: null,
    guess: [],
    offRecord: false,
    createdAt: 0,
    state,
    estimateMs: 1,
    plan: Array.from({ length: planned }, () => step('ask')),
    steps: Array.from({ length: planned }, (_, i) => ({
      n: i + 1,
      tool: 'ask',
      state: i < done ? ('done' as const) : ('todo' as const),
    })),
    kept: [],
    ...(notify ? { notify } : {}),
  });

  it('counts the open tasks and how far along they are', () => {
    const list = [mk('running', 1), mk('queued', 0), mk('done', 3), mk('waiting', 3)];
    expect(openCount(list)).toBe(3);
    expect(tasksProgress(list)).toBeCloseTo(4 / 9);
    expect(tasksProgress([mk('done', 3)])).toBe(0);
  });

  it("says what the chat line is: an action's own words, or the answer under a plain line", () => {
    const act = (tool: string) => tool === 'email' || tool === 'alarm';
    expect(endingOf({ tool: 'alarm', text: 'Alarm set for 7:00.\nUndo' }, act, false)).toEqual({
      line: 'Alarm set for 7:00.',
      content: '',
    });
    expect(endingOf({ tool: 'research', text: 'Long report…' }, act, false)).toEqual({
      line: 'Done',
      content: 'Long report…',
    });
    expect(endingOf({ tool: 'email', text: 'Email to Dave' }, act, true)).toEqual({
      line: 'Draft ready',
      content: '',
    });
    expect(endingOf(null, act, false)).toEqual({ line: 'Done', content: '' });
  });

  it("reads the model's second line as a request for a notification", () => {
    expect(wantsNotify('Valve email\nNOTIFY')).toBe(true);
    expect(wantsNotify('Valve email')).toBe(false);
    expect(wantsNotify('Notify the manager\nplain')).toBe(false);
  });

  it('notifies only when the app is not in front, with the name and no content', async () => {
    const sent: string[][] = [];
    let front = false;
    let on = true;
    setNotifyDeps({
      front: () => front,
      on: () => on,
      send: async (a, b) => void sent.push([a, b]),
    });
    await notifyTask(mk('done', 3), 'result', false);
    expect(sent).toEqual([['Send valve serials', 'Done']]);
    await notifyTask(mk('waiting', 3), 'needs', false);
    expect(sent[1]).toEqual(['Send valve serials', 'Needs you']);
    front = true;
    await notifyTask(mk('done', 3), 'result', false);
    expect(sent).toHaveLength(2);
    front = false;
    on = false;
    await notifyTask(mk('done', 3), 'result', false);
    expect(sent).toHaveLength(2);
    // Asked for this task: whatever the setting says.
    await notifyTask(mk('done', 3, 3, true), 'result', false);
    expect(sent).toHaveLength(3);
    setNotifyDeps({ front: () => true });
  });
});
