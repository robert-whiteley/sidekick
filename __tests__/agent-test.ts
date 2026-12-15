import { decideParallel, type Conditions, Width } from '@/engine/agent-concurrency';
import {
  AGENT_LIBRARY,
  parseNext,
  pickExamples,
  planPrompt,
  AGENT_SYSTEM,
  agentPrompt,
  guessedTools,
  fillRequest,
  isNone,
  isYes,
  type Item,
  linesAsItems,
  MAX_STEPS,
  NOT_PLANNED,
  parsePlan,
  partsMayChain,
  planToolLines,
  STATUS_TOOLS,
  splitErrand,
  type PlanStep,
  type StepResult,
} from '@/engine/agent-logic';
import { haltedText, runPlan } from '@/engine/agent-run';
import { DECIDE_TOOLS } from '@/engine/decide-logic';

const photo = (name: string, text = ''): Item => ({
  kind: 'photo',
  name,
  text,
  path: `/p/${name}.jpg`,
});

describe('the plan', () => {
  it('reads a plan one object to a line, whatever surrounds it', () => {
    const plan = parsePlan(
      '```json\n1. {"tool":"find_on_phone","do":"red valves"}\n{"tool":"ask","each":1,"do":"serial?"}\n{"tool":"email","attach":2,"do":"Email Dave {2}"}\n```',
    );
    expect(plan?.map((s) => s.tool)).toEqual(['find_on_phone', 'ask', 'email']);
    expect(plan?.[1].each).toBe(1);
    expect(plan?.[2].attach).toBe(2);
  });

  it('reads 1, nothing, or one step as a single request', () => {
    expect(parsePlan('1')).toBeNull();
    expect(parsePlan('')).toBeNull();
    expect(parsePlan('{"tool":"alarm","do":"alarm at 7"}')).toBeNull();
  });

  it('refuses a plan with an unknown tool or a reference to a later step', () => {
    expect(parsePlan('{"tool":"weather","do":"w"}\n{"tool":"nope","do":"x"}')).toBeNull();
    expect(parsePlan('{"tool":"weather","do":"w"}\n{"tool":"email","do":"mail {3}"}')).toBeNull();
    expect(parsePlan('{"tool":"weather","do":"w"}\n{"tool":"ask","each":2,"do":"x"}')).toBeNull();
    // Step 0 is the photo sent with the request, only when one came.
    const two = '{"tool":"ask","on":0,"do":"read"}\n{"tool":"message","do":"Text Pat {1}"}';
    expect(parsePlan(two)).toBeNull();
    expect(parsePlan(two, undefined, true)).toHaveLength(2);
  });

  it('reads a list written as "tool: request", drops a repeated line, and reads the sorter\'s guess', () => {
    expect(
      parsePlan('1. calculate: 18% of 64\n2. message: Text Sam the tip')?.map((s) => s.tool),
    ).toEqual(['calculate', 'message']);
    const plan = parsePlan(
      '{"tool":"find_on_phone","do":"x"}\n{"tool":"ask","each":1,"do":"y"}\n{"tool":"ask","each":1,"do":"y"}\n{"tool":"email","attach":3,"do":"mail {3}"}',
    );
    expect(plan?.map((s) => s.tool)).toEqual(['find_on_phone', 'ask', 'email']);
    expect(plan?.[2]).toMatchObject({ attach: 2, do: 'mail {2}' });
    expect(guessedTools('weather, reminder')).toEqual(['weather', 'reminder']);
    expect(guessedTools('answer')).toEqual([]);
    expect(agentPrompt('Do x', null, ['weather', 'email'])).toContain(
      'guessed these tools: weather, email',
    );
  });

  it('cuts a long plan at the step limit', () => {
    const lines = Array.from(
      { length: MAX_STEPS + 3 },
      (_, i) => `{"tool":"weather","do":"w${i}"}`,
    );
    expect(parsePlan(lines.join('\n'))).toHaveLength(MAX_STEPS);
  });

  it('lists every tool of the catalog and the examples use only those', () => {
    const lines = planToolLines().join('\n');
    for (const t of DECIDE_TOOLS)
      if (!NOT_PLANNED.has(t.name)) expect(lines).toContain(`\n${t.name}: `);
    expect(lines).toContain('\nmemory_search: ');
    for (const { steps } of AGENT_LIBRARY)
      if (steps[0] !== '1') expect(parsePlan(steps.join('\n'), undefined, true)).not.toBeNull();
    expect(AGENT_SYSTEM).toContain('reply only 1');
  });

  it('fills a request from earlier results and reads lines and answers', () => {
    const results: (StepResult | undefined)[] = [undefined, { text: 'Sunny, 21', items: [] }];
    expect(fillRequest({ tool: 'email', do: 'Email Dave: {1}' }, results)).toBe(
      'Email Dave: Sunny, 21',
    );
    expect(linesAsItems('- 3 May: rent\n2) 9 May: tax\n\nnone').map((i) => i.text)).toEqual([
      '3 May: rent',
      '9 May: tax',
    ]);
    expect(isNone('None.')).toBe(true);
    expect(isNone('NONE of these')).toBe(true);
    expect(isNone('Nonetheless 4')).toBe(false);
    expect(isYes('Yes.')).toBe(true);
    expect(isYes('no')).toBe(false);
  });
});

describe('an errand step that holds several errands of one kind', () => {
  it('splits into the things themselves, sharing a place named once', () => {
    expect(splitErrand('Find charging points and parking near the Roman Baths in Bath')).toEqual([
      'Find charging points near the Roman Baths in Bath',
      'parking near the Roman Baths in Bath',
    ]);
    expect(splitErrand('Find a hotel in Bath, a table for two')).toEqual([
      'Find a hotel in Bath',
      'a table for two in Bath',
    ]);
  });
  it('leaves one thing alone', () => {
    expect(splitErrand('Find a recipe for fish and chips')).toEqual([
      'Find a recipe for fish and chips',
    ]);
    expect(splitErrand('Compare prices for a Dyson V15')).toEqual([
      'Compare prices for a Dyson V15',
    ]);
  });
});

describe('running a plan', () => {
  const base = { stopped: () => false, judge: async () => true };

  it('runs each errand of a links step when the request has more parts than the plan has steps', async () => {
    const plan: PlanStep[] = [
      { tool: 'links', do: 'Find charging points and parking near the Roman Baths in Bath' },
    ];
    const run = async (parts: number) => {
      const seen: string[] = [];
      const out = await runPlan(plan, {
        ...base,
        parts,
        exec: async (_step, request, input) => {
          seen.push(`${input.at}: ${request}`);
          return { result: { text: `links for ${request}`, items: [] }, raw: request };
        },
      });
      return { seen, out };
    };
    const two = await run(2);
    expect(two.seen).toEqual([
      '1: Find charging points near the Roman Baths in Bath',
      '2: parking near the Roman Baths in Bath',
    ]);
    expect(two.out[0].raw).toHaveLength(2);
    expect(two.out[0].result?.text).toMatch(/charging[\s\S]*parking/);
    // The request has one part: the step runs as written.
    expect((await run(1)).seen).toHaveLength(1);
  });

  it('passes each step what the earlier ones found: items, text and the attachments', async () => {
    const plan = parsePlan(
      '{"tool":"find_on_phone","do":"valves"}\n{"tool":"ask","each":1,"do":"serial?"}\n{"tool":"email","attach":2,"do":"Mail Dave {2}"}',
    )!;
    const seen: { tool: string; request: string; items: string[] }[] = [];
    const out = await runPlan(plan, {
      ...base,
      exec: async (step, request, input) => {
        seen.push({ tool: step.tool, request, items: input.items.map((i) => i.name ?? '') });
        if (step.tool === 'find_on_phone')
          return { result: { text: 'Found 3', items: [photo('a'), photo('b'), photo('c')] } };
        if (step.tool === 'ask')
          return {
            result: {
              text: input.item!.name === 'b' ? 'NONE' : `SN-${input.item!.name}`,
              items: [],
            },
          };
        return { result: { text: 'draft', items: [] } };
      },
    });
    expect(out.map((o) => o.state)).toEqual(['done', 'done', 'done']);
    // The photo that was not a valve is left out of the email.
    expect(seen.at(-1)).toEqual({
      tool: 'email',
      request: 'Mail Dave a: SN-a\nc: SN-c',
      items: ['a', 'c'],
    });
    expect(seen.filter((s) => s.tool === 'ask')).toHaveLength(3);
  });

  it('stops and says so when a step finds nothing the next one needs', async () => {
    const plan = parsePlan(
      '{"tool":"find_on_phone","do":"valves"}\n{"tool":"email","attach":1,"do":"Mail Dave"}',
    )!;
    const calls: string[] = [];
    const out = await runPlan(plan, {
      ...base,
      exec: async (step) => {
        calls.push(step.tool);
        return { result: { text: "I couldn't find any", items: [] } };
      },
    });
    expect(calls).toEqual(['find_on_phone']);
    expect(out.map((o) => o.state)).toEqual(['done', 'blocked']);
    expect(haltedText(out)).toMatch(/found nothing/);
  });

  it('skips a step whose condition is not true, and the steps that use it', async () => {
    const plan = parsePlan(
      '{"tool":"weather","do":"tomorrow"}\n{"tool":"reminder","after":1,"is":"rain","do":"umbrella"}\n{"tool":"message","do":"Text Jo {2}"}',
    )!;
    const ran: string[] = [];
    const out = await runPlan(plan, {
      ...base,
      judge: async () => false,
      exec: async (step) => {
        ran.push(step.tool);
        return { result: { text: 'dry', items: [] } };
      },
    });
    expect(ran).toEqual(['weather']);
    expect(out.map((o) => o.state)).toEqual(['done', 'skipped', 'skipped']);
  });

  it('marks a step that asked for a card as waiting, and a thrown one as failed', async () => {
    const plan = parsePlan(
      '{"tool":"weather","do":"w"}\n{"tool":"email","do":"mail {1}"}\n{"tool":"alarm","do":"a"}',
    )!;
    let cards = 0;
    const out = await runPlan(plan, {
      ...base,
      cards: () => cards,
      exec: async (step) => {
        if (step.tool === 'email') cards++;
        if (step.tool === 'alarm') throw new Error('x');
        return { result: { text: 'ok', items: [] } };
      },
    });
    expect(out.map((o) => o.state)).toEqual(['done', 'waiting', 'failed']);
  });

  it('stops at once on Stop, and at the limits of items and time', async () => {
    const plan = parsePlan('{"tool":"find_on_phone","do":"x"}\n{"tool":"ask","each":1,"do":"y"}')!;
    let n = 0;
    const many = Array.from({ length: 12 }, (_, i) => photo(`p${i}`));
    await runPlan(plan, {
      ...base,
      exec: async (step) =>
        step.tool === 'ask'
          ? (n++, { result: { text: 'v', items: [] } })
          : { result: { text: 'f', items: many } },
    });
    expect(n).toBe(6);
    let stop = false;
    const out = await runPlan(plan, {
      ...base,
      stopped: () => stop,
      exec: async () => ((stop = true), { result: { text: 'f', items: many } }),
    });
    expect(out.map((o) => o.state)).toEqual(['stopped', 'stopped']);
    let t = 0;
    const slow = await runPlan(plan, {
      ...base,
      now: () => t,
      exec: async () => ((t += 5 * 60_000), { result: { text: 'f', items: many } }),
    });
    expect(slow.at(-1)?.state).toBe('stopped');
  });

  it('gives a step the photo sent with the request as step 0', async () => {
    const plan = parsePlan(
      '{"tool":"ask","on":0,"do":"read the sign"}\n{"tool":"message","do":"Text Pat {1}"}',
      undefined,
      true,
    )!;
    const got: string[] = [];
    await runPlan(plan, {
      ...base,
      sent: photo('sent'),
      exec: async (step, request, input) => {
        got.push(`${step.tool}:${input.items.map((i) => i.name)}:${request}`);
        return { result: { text: '12 Oak St', items: [] } };
      },
    });
    expect(got).toEqual(['ask:sent:read the sign', 'message::Text Pat 12 Oak St']);
  });
});

describe('a reference to what a step did not give', () => {
  const base = { stopped: () => false, judge: async () => true };
  it('reads attach to a step that gave words as {N}, and each over words as each line', async () => {
    const plan = parsePlan(
      '{"tool":"weather","do":"weather now"}\n{"tool":"email","attach":1,"do":"Email Dave the weather"}\n{"tool":"ask","list":true,"do":"list dates"}\n{"tool":"reminder","each":3,"do":"Remind me: {item}"}',
    )!;
    const seen: string[] = [];
    await runPlan(plan, {
      ...base,
      exec: async (step, request) => {
        seen.push(request);
        return {
          result: {
            text:
              step.tool === 'weather' ? 'Rain' : step.tool === 'ask' ? '- 3 May\n- 9 May' : 'ok',
            items: [],
          },
        };
      },
    });
    expect(seen).toEqual([
      'weather now',
      'Email Dave the weather Rain',
      'list dates',
      'Remind me: 3 May',
      'Remind me: 9 May',
    ]);
  });
});

describe('how many photos are read at once', () => {
  const fast: Conditions = {
    engineParallel: true,
    tier: 'high',
    ramMb: 12_000,
    freeRamMb: 4000,
    thermal: 'cool',
    batteryLevel: 0.8,
    charging: false,
    lowPower: false,
  };
  it('is one unless the engine, the phone and its state all allow more', () => {
    expect(decideParallel(fast).n).toBe(2);
    for (const [c, why] of [
      [{ engineParallel: false }, /one chat/],
      [{ thermal: 'warm' }, /warm/],
      [{ lowPower: true }, /low-power/],
      [{ batteryLevel: 0.2 }, /battery/],
      [{ tier: 'mid' }, /mid/],
      [{ ramMb: 8000 }, /GB/],
      [{ freeRamMb: 900 }, /free/],
    ] as [Partial<Conditions>, RegExp][]) {
      const d = decideParallel({ ...fast, ...c });
      expect(d.n).toBe(1);
      expect(d.reason).toMatch(why);
    }
    expect(decideParallel({ ...fast, batteryLevel: 0.2, charging: true }).n).toBe(2);
  });
  it('starts alone, and backs off when two were not faster or the phone warms', () => {
    let c = fast;
    const lines: string[] = [];
    const w = new Width(
      () => c,
      (n, why) => lines.push(`[agent] parallel ${n}: ${why}`),
    );
    expect(w.next()).toBe(1);
    w.took(1, 1000);
    expect(w.next()).toBe(2);
    w.took(2, 1900);
    expect(w.next()).toBe(1);
    expect(lines.at(-1)).toMatch(/parallel 1: two at once/);
    const w2 = new Width(() => c);
    w2.next();
    w2.took(1, 1000);
    expect(w2.next()).toBe(2);
    w2.took(2, 1100);
    c = { ...fast, thermal: 'hot' };
    expect(w2.next()).toBe(1);
  });

  it('picks the worked plans nearest the request, a photo one for a photo', () => {
    const a = pickExamples('Email Jo the weather', null, ['weather', 'email']).map((e) => e.q);
    expect(a).toHaveLength(3);
    expect(a.join(' ')).toMatch(/snow|calendar|wind|email/i);
    const b = pickExamples('Text Sam what this sign says', 'photo', ['ask', 'message']);
    expect(b.some((e) => e.sent)).toBe(true);
  });

  it('reads the next step, DONE, a repeat, and a bad reply', () => {
    const one: PlanStep = { tool: 'weather', do: 'What is the weather?' };
    expect(parseNext('{"tool":"email","do":"Email Dave: {1}"}', [one]).kind).toBe('step');
    expect(parseNext('DONE', [one]).kind).toBe('done');
    expect(parseNext(JSON.stringify(one), [one]).kind).toBe('done');
    expect(parseNext('{"tool":"nope","do":"x"}', [one]).kind).toBe('bad');
    expect(parseNext('{"tool":"email","do":"Email {3}"}', [one]).kind).toBe('bad');
    expect(parseNext('1', []).kind).toBe('done');
  });

  it('ends at a step that was already done, written again after another one', () => {
    const a: PlanStep = { tool: 'phone_setting', do: 'Turn the volume down' };
    const b: PlanStep = { tool: 'alarm', do: 'Wake me at 5:50' };
    expect(parseNext('{"tool":"phone_setting","do":"turn the volume down "}', [a, b]).kind).toBe(
      'done',
    );
    // The same tool for another thing asked is a step of its own.
    expect(parseNext('{"tool":"alarm","do":"Wake me at 6:10"}', [a, b]).kind).toBe('step');
  });

  it('asks for a plan only when a part before the last may give a later one something', () => {
    // Every part but the last only does something: nothing can wait on it.
    expect(partsMayChain('alarm, message, answer')).toBe(false);
    expect(partsMayChain('phone_setting,timer')).toBe(false);
    expect(partsMayChain('camera_setting, phone_setting')).toBe(false);
    // Cut short by the reply's few tokens: the part cut is the last one seen.
    expect(partsMayChain('alarm,email,phone_')).toBe(false);
    // A lookup, a reading or an answer before another part may feed it.
    expect(partsMayChain('weather, reminder')).toBe(true);
    expect(partsMayChain('contact_number, message')).toBe(true);
    expect(partsMayChain('answer, message')).toBe(true);
    expect(partsMayChain('timer, translate, message')).toBe(true);
    // One word: the plan decides, as before.
    expect(partsMayChain('trip')).toBe(true);
    // Each of these is a tool the sorter can name.
    for (const t of STATUS_TOOLS) expect(DECIDE_TOOLS.some((d) => d.name === t)).toBe(true);
  });

  it('asks for the first step, then the next with what was done', () => {
    expect(planPrompt('x', null, [], [])).toMatch(/Request: x\nStep 1:$/);
    const p = planPrompt(
      'x',
      null,
      [],
      [{ step: { tool: 'weather', do: 'w' }, text: 'Rain', items: [] }],
    );
    expect(p).toMatch(/Step 1: \{"tool":"weather","do":"w"\} -> "Rain"\nStep 2:$/);
    expect(p).toContain(': DONE');
  });

  it('runs the next steps one at a time until the model says done', async () => {
    const seen: string[] = [];
    const out = await runPlan<null>([], {
      stopped: () => false,
      judge: async () => true,
      exec: async (_s, request) => {
        seen.push(request);
        return { result: { text: 'Rain', items: [] } };
      },
      next: async (done) =>
        done.length === 0
          ? { tool: 'weather', do: 'w' }
          : done.length === 1
            ? { tool: 'email', do: 'Email Dave: {1}' }
            : null,
    });
    expect(seen).toEqual(['w', 'Email Dave: Rain']);
    expect(out.map((o) => o.state)).toEqual(['done', 'done']);
  });

  it('reads "each" over a plain ask step as over its lines', () => {
    const plan = parsePlan(
      '{"tool":"ask","on":0,"do":"List the dates"}\n{"tool":"reminder","each":1,"do":"Remind me: {item}"}',
      undefined,
      true,
    );
    expect(plan?.[0].list).toBe(true);
  });

  it('asks about several photos one at a time', async () => {
    const seen: string[] = [];
    const photos: Item[] = [
      { kind: 'photo', text: 'a', path: '/a.jpg', name: 'a.jpg' },
      { kind: 'photo', text: 'b', path: '/b.jpg', name: 'b.jpg' },
    ];
    const out = await runPlan<null>(
      [
        { tool: 'find_on_phone', do: 'photos' },
        { tool: 'ask', on: 1, do: 'What is on it?' },
      ],
      {
        stopped: () => false,
        judge: async () => true,
        exec: async (step, request, input) => {
          if (step.tool === 'find_on_phone') return { result: { text: 'Found 2', items: photos } };
          seen.push(`${request}|${input.items.map((i) => i.name).join(',')}`);
          return { result: { text: 'x', items: [] } };
        },
      },
    );
    expect(seen).toEqual(['What is on it?|a.jpg', 'What is on it?|b.jpg']);
    expect(out[1].state).toBe('done');
  });
});
