import {
  chatStart,
  chatSystem,
  chatTurns,
  startChars,
  compact,
  Conversation,
  fitQuestion,
  FOLD_AFTER_TOKENS,
  foldPrompt,
  SUMMARIES_MAX_TOKENS,
  HARD_LIMIT_TOKENS,
  ANSWER_RESERVE_TOKENS,
  WINDOW_TOKENS,
  tokensOf,
  FOLLOW_UP_MS,
  historyBudgetTokens,
  MAX_QUESTION_CHARS,
  IDLE_COMPACT_MS,
  isContextFull,
  isNaturalEnd,
  KEEP_VERBATIM,
  MAX_SAVED_TURNS,
  parseSummary,
  summaryPrompt,
  SUMMARY_INPUT_CHARS,
  verbatimCount,
  verbatimTokens,
  type ChatStart,
  type CompactDeps,
} from '../src/engine/conversation';
import { questionPart } from '../src/engine/prompts';
import { parseChatState } from '../src/memory/chat-state';
import { exchangeText, withoutHeld } from '../src/memory/search-logic';

jest.mock('../modules/sidekick-native', () => ({ __esModule: true, default: {} }));

/** A user turn as a fresh chat is handed it: the question line every question ends with. */
const asked = (q: string, at = 0) => questionPart(q, new Date(at));

const turn = (c: Conversation, q: string, at: number, promptChars = 400) =>
  c.record(q, `answer to ${q}`, promptChars, at);

test('the first question starts a fresh chat, later ones continue it', () => {
  const c = new Conversation();
  expect(c.keepHistory()).toBe(false);
  c.started(800);
  turn(c, 'a', 1000);
  expect(c.keepHistory()).toBe(true);
  // Long after: still the same chat (no per-question reset any more).
  expect(c.keepHistory()).toBe(true);
});

test('a stopped answer: the next question starts a fresh chat that holds the part-answer', () => {
  // LiteRT-LM fails every later turn of a chat whose pass was cancelled, so assistant.ts
  // restarts the chat before recording the part-answer.
  const c = new Conversation();
  c.started(800);
  turn(c, 'tips for a tortoise', 1000);
  c.restart();
  c.record('ten tips for Pebble', '1. Habitat: a large', 400, 2000);
  expect(c.keepHistory()).toBe(false);
  expect(chatTurns(c.state).slice(-2)).toEqual([
    { role: 'user', text: asked('ten tips for Pebble', 2000) },
    { role: 'model', text: '1. Habitat: a large' },
  ]);
});

test('a spoken follow-up is one said over or within the window after an answer', () => {
  const c = new Conversation();
  c.answered(1000);
  expect(c.isFollowUp(false, 1000 + FOLLOW_UP_MS)).toBe(true);
  expect(c.isFollowUp(false, 1001 + FOLLOW_UP_MS)).toBe(false);
  expect(c.isFollowUp(true, 60_000)).toBe(true);
});

test('natural ends', () => {
  for (const s of [
    "I'm going out now",
    "That's all for now",
    'bye',
    'OK, goodnight!',
    "thanks, that's it",
    'talk to you later',
    "I'm off to bed",
  ])
    expect([s, isNaturalEnd(s)]).toEqual([s, true]);
  for (const s of [
    'What time does the bus leave?',
    'Is that all the milk we have?',
    'Who said bye to Sam yesterday?',
    "I'm going out with Sam on Friday, remind me",
  ])
    expect([s, isNaturalEnd(s)]).toEqual([s, false]);
});

test('compaction is due on size, natural end, or 10 minutes idle', () => {
  const c = new Conversation(undefined, 500);
  c.started(400);
  turn(c, 'one', 0, 400);
  expect(c.compactReason(1)).toBeNull();
  turn(c, 'two', 1, 2000);
  expect(c.compactReason(2)).toBe('size');

  // Long answers: only the last two fit word for word.
  const d = new Conversation(undefined, 99_999);
  const long = (q: string, at: number) => d.record(q, 'x'.repeat(100_000), 400, at);
  d.started(100);
  long('a', 0);
  long('b', 1);
  expect(d.compactReason(IDLE_COMPACT_MS)).toBeNull(); // only the verbatim turns: nothing to summarise
  long('c', 2);
  expect(d.compactReason(1 + IDLE_COMPACT_MS)).toBeNull();
  expect(d.compactReason(2 + IDLE_COMPACT_MS)).toBe('idle');
  expect(d.compactReason(3, "I'm going out")).toBe('end');
});

test('a fresh chat starts from the summary and the last turns as real turns, word for word', () => {
  const state = {
    summary: 'Talked about the bus to town.',
    turns: [
      { q: 'old', a: 'old answer', at: 0 },
      { q: 'When is the next bus?', a: 'At 10:15.', at: 1 },
      { q: 'And after that?', a: 'At 10:45.', at: 2 },
    ],
  };
  const { system, turns } = chatStart('BASE', state, 0);
  expect(system.startsWith('BASE')).toBe(true);
  expect(system).toContain('Talked about the bus to town.');
  // The turns are the chat's own messages, not text in the system prompt (where the model
  // copied them as a pattern: bench/llm/context.ts).
  expect(system).not.toContain('10:45');
  expect(system).not.toContain('next bus');
  expect(turns).toEqual([
    { role: 'user', text: asked('When is the next bus?', 1) },
    { role: 'model', text: 'At 10:15.' },
    { role: 'user', text: asked('And after that?', 2) },
    { role: 'model', text: 'At 10:45.' },
  ]);
  // The user's side reads as every question does when it is asked.
  expect(turns[2].text).toMatch(/Question: And after that\?$/);
  // With room, older turns stay word for word too.
  expect(chatTurns(state, 100).slice(0, 2)).toEqual([
    { role: 'user', text: asked('old') },
    { role: 'model', text: 'old answer' },
  ]);
  expect(chatStart('BASE', { summary: '', turns: [] })).toEqual({ system: 'BASE', turns: [] });
  // What the chat starts with counts towards its size: the system prompt and the turns.
  expect(startChars({ system: 'BASE', turns })).toBe(
    4 + turns.reduce((n, t) => n + t.text.length, 0),
  );
});

test('a turn with no answer (or no question) is not handed to a fresh chat', () => {
  // The chat's sides must alternate, and the next message is the user's.
  const turns = chatTurns({
    summary: '',
    turns: [
      { q: 'What time is it?', a: '', at: 0 },
      { q: '  ', a: 'Hello.', at: 1 },
      { q: 'And the bus?', a: 'At 10:15.', at: 2 },
    ],
  });
  expect(turns).toEqual([
    { role: 'user', text: asked('And the bus?', 2) },
    { role: 'model', text: 'At 10:15.' },
  ]);
});

test('turns stay word for word while they fit the share of the budget, the last two always', () => {
  const t = (chars: number) => ({ q: 'q', a: 'x'.repeat(chars - 1), at: 0 });
  // 100 tokens each.
  const turns = [t(400), t(400), t(400), t(400)];
  expect(verbatimCount(turns, 1000)).toBe(4);
  expect(verbatimCount(turns, 300)).toBe(3);
  expect(verbatimCount(turns, 250)).toBe(2);
  expect(verbatimCount(turns, 0)).toBe(KEEP_VERBATIM);
  expect(verbatimCount(turns.slice(0, 1), 0)).toBe(1);
  expect(verbatimCount([], 1000)).toBe(0);
  // Never more than are saved across a restart.
  expect(
    verbatimCount(
      Array.from({ length: 40 }, () => t(4)),
      100_000,
    ),
  ).toBe(MAX_SAVED_TURNS);
  expect(verbatimTokens(2500)).toBe(1000);
});

test('a story stays in a fresh chat after several questions about it', () => {
  const c = new Conversation(undefined, 2500);
  c.started(600);
  c.record(
    'Write a story about Mara',
    `Mara kept the light on Skerrin. ${'x'.repeat(1500)}`,
    400,
    0,
  );
  for (const q of ['How old is she?', 'What is her boat called?', 'What does she eat?'])
    turn(c, q, 1);
  expect(c.older()).toHaveLength(0);
  c.restart(); // the model was loaded again
  expect(chatTurns(c.state, c.keepTokens())[1].text).toContain('Skerrin');
  // A phone with a small budget keeps what fits: the last exchanges.
  const small = new Conversation(structuredClone(c.state), 500);
  expect(small.older().map((x) => x.q)).toEqual(['Write a story about Mara']);
});

test('with no summary the system prompt of a fresh chat is the usual one: the turns are not in it', () => {
  const state = {
    summary: '',
    turns: [{ q: 'Write a story about Mara', a: 'Mara kept the light.', at: 0 }],
  };
  expect(chatSystem('BASE', state)).toBe('BASE');
  expect(chatTurns(state)).toEqual([
    { role: 'user', text: asked('Write a story about Mara') },
    { role: 'model', text: 'Mara kept the light.' },
  ]);
});

test('a fresh chat carries no custom instructions: the usual prompt plus the summary only', () => {
  const turns = [{ q: 'When is the next bus?', a: 'At 10:15.', at: 1 }];
  expect(chatSystem('BASE', { summary: 'Talked about buses.', turns })).toBe(
    'BASE\n\nThis is one continuing conversation with the user.\nEarlier in it (summary): Talked about buses.',
  );
});

function deps(reply: string | (() => string), over?: Partial<CompactDeps>) {
  const saved: unknown[] = [];
  const prepared: ChatStart[] = [];
  const d: CompactDeps = {
    summarise: async () => (typeof reply === 'string' ? reply : reply()),
    preemptions: () => 0,
    save: (s) => saved.push(structuredClone(s)),
    prepare: (s) => prepared.push(s),
    ...over,
  };
  return { d, saved, prepared };
}

test('compaction folds the older turns into the summary and restarts the chat', async () => {
  const c = new Conversation(undefined, 0);
  c.started(100);
  for (const q of ['a', 'b', 'c', 'd']) turn(c, q, 1);
  const { d, saved, prepared } = deps('Summary: The user asked a, b.');
  expect(await compact(c, d, 'BASE')).toBe(true);
  expect(c.state.summary).toBe('The user asked a, b.');
  expect(c.state.turns.map((t) => t.q)).toEqual(['c', 'd']);
  expect(c.state.turns).toHaveLength(KEEP_VERBATIM);
  expect(c.keepHistory()).toBe(false);
  expect(saved).toHaveLength(1);
  expect(prepared[0].system).toContain('The user asked a, b.');
  // The turns kept word for word are prepared with it, as turns.
  expect(prepared[0].turns.map((t) => `${t.role}:${t.text}`)).toEqual([
    expect.stringMatching(/^user:.*Question: c$/s),
    expect.stringMatching(/^model:/),
    expect.stringMatching(/^user:.*Question: d$/s),
    expect.stringMatching(/^model:/),
  ]);
});

test('a question that interrupts the summary leaves everything as it was', async () => {
  const c = new Conversation(undefined, 0);
  c.started(100);
  for (const q of ['a', 'b', 'c']) turn(c, q, 1);
  let n = 0;
  const { d, saved } = deps(
    () => {
      n++;
      return 'The user asked a';
    },
    { preemptions: () => n },
  );
  expect(await compact(c, d, 'BASE')).toBe(false);
  expect(c.state.turns).toHaveLength(3);
  expect(c.keepHistory()).toBe(true);
  expect(saved).toHaveLength(0);
});

test('an empty summary is not used', async () => {
  const c = new Conversation(undefined, 0);
  c.started(100);
  for (const q of ['a', 'b', 'c']) turn(c, q, 1);
  expect(await compact(c, deps('  ').d, 'BASE')).toBe(false);
  expect(c.state.turns).toHaveLength(3);
});

test('a chat too big with only the last turns restarts without the model', async () => {
  const c = new Conversation(undefined, 100);
  c.started(100);
  turn(c, 'huge', 1, 5000);
  let asked = false;
  const { d } = deps(() => {
    asked = true;
    return 'x';
  });
  expect(await compact(c, d, 'BASE')).toBe(true);
  expect(asked).toBe(false);
  expect(c.keepHistory()).toBe(false);
  expect(c.state.turns).toHaveLength(1);
});

test('summary prompt and parsing', () => {
  const p = summaryPrompt('Before.', [{ q: 'Q1', a: 'A1', at: 0 }]);
  expect(p).toContain('Summary so far: Before.');
  expect(p).toContain('User: Q1\nAssistant: A1');
  expect(parseSummary('Updated summary:  The user  is going to town.')).toBe(
    'The user is going to town.',
  );
  expect(parseSummary('ok')).toBeNull();
});

test('smaller phones compact sooner', () => {
  expect(historyBudgetTokens(4096)).toBeLessThan(historyBudgetTokens(8192));
  expect(historyBudgetTokens(8192)).toBeLessThan(historyBudgetTokens(12_288));
});

test('saved chat state survives junk', () => {
  expect(parseChatState(null)).toEqual({ summary: '', turns: [] });
  expect(parseChatState('{bad')).toEqual({ summary: '', turns: [] });
  expect(
    parseChatState(JSON.stringify({ summary: 'S', turns: [{ q: 'a', a: 'b', at: 1 }, { q: 1 }] })),
  ).toEqual({ summary: 'S', turns: [{ q: 'a', a: 'b', at: 1 }] });
});

test('reset forgets everything', () => {
  const c = new Conversation({ summary: 'S', turns: [{ q: 'a', a: 'b', at: 1 }] });
  c.started(10);
  c.reset();
  expect(c.state).toEqual({ summary: '', turns: [] });
  expect(c.keepHistory()).toBe(false);
});

test('a chat that would overflow the model restarts from the summary instead', () => {
  const c = new Conversation(undefined, 2500);
  expect(c.fitOrRestart(100_000)).toBe(false); // a fresh chat has nothing to drop
  c.started(800);
  // Compaction kept being interrupted: the chat grew past the budget.
  for (let i = 0; i < 8; i++) turn(c, `q${i}`, i, 1500);
  expect(c.usedTokens()).toBeGreaterThan(2500);
  expect(c.fitOrRestart(400)).toBe(true);
  expect(c.keepHistory()).toBe(false);
  // The turns stay for the summary and the next fresh chat's last exchanges.
  expect(c.state.turns).toHaveLength(8);
});

test('a small chat keeps going', () => {
  const c = new Conversation(undefined, 2500);
  c.started(800);
  turn(c, 'a', 1, 400);
  expect(c.fitOrRestart(400)).toBe(false);
  expect(c.keepHistory()).toBe(true);
});

test('the summary pass reads only the newest older turns when there are many', () => {
  const many = Array.from({ length: 200 }, (_, i) => ({
    q: `question ${i} ${'x'.repeat(80)}`,
    a: `answer ${i}`,
    at: i,
  }));
  const p = summaryPrompt('', many);
  expect(p.length).toBeLessThan(SUMMARY_INPUT_CHARS + 500);
  expect(p).toContain('question 199');
  expect(p).not.toContain('question 0 ');
  // One huge turn is cut, not dropped.
  expect(summaryPrompt('', [{ q: 'y'.repeat(20_000), a: 'ok', at: 0 }]).length).toBeLessThan(
    SUMMARY_INPUT_CHARS + 500,
  );
});

test('the model saying its chat is full is recognised', () => {
  expect(
    isContextFull(new Error('Max number of tokens reached, the context window is full.')),
  ).toBe(true);
  expect(
    isContextFull(
      'Input token ids are too long. Exceeding the maximum number of tokens allowed: 4096',
    ),
  ).toBe(true);
  expect(isContextFull(new Error('Status Code: 13. Message: Task failed with state: 7'))).toBe(
    true,
  );
  expect(isContextFull(new Error('Task failed with state: 8'))).toBe(false);
  expect(isContextFull(new Error('Model not loaded'))).toBe(false);
});

test.each([
  // Every shape the runtime's own library has for a full window (strings of liblitert-lm 0.20).
  'Status Code: 9. Message: Not enough space left in the context window for the input: 3722 + 391 >= 4096',
  'Prefill input length exceeds available state entries (remaining capacity: 371).',
  'Input token ids are too long. Exceeding the maximum number of tokens allowed: 4096',
  'Reached maximum number of tokens.',
  'Max number of tokens reached, the context window is full.',
  'Required tokens (4300) exceeds max_num_tokens (4096)',
  'Prefill length (4200) exceeds max sequence length (4096)',
  'Input (4200) exceeds cache capacity (4096)',
  'Sequence (4300) exceeds the KV cache size (4096)',
  'Status Code: 13. Message: Task failed with state: 5',
  // A reworded one is still read by its numbers.
  'No room for the prompt: 3900 + 400 >= 4096',
])('a full window is recognised: %s', (said) => {
  expect(isContextFull(new Error(said))).toBe(true);
  expect(isContextFull(said)).toBe(true);
});

test.each([
  'Model not loaded',
  'Task failed with state: 8',
  'Status Code: 13. Message: GPU executor failed',
  'Chunk 3 + 4 >= 2',
])('another failure is not a full window: %s', (said) => {
  expect(isContextFull(new Error(said))).toBe(false);
});

test('a paste too long for the model keeps its start and end', () => {
  expect(fitQuestion('short')).toBe('short');
  const long = `BEGIN ${'word '.repeat(5000)} FINISH`;
  const f = fitQuestion(long);
  expect(f.length).toBeLessThan(MAX_QUESTION_CHARS + 100);
  expect(f.startsWith('BEGIN')).toBe(true);
  expect(f.endsWith('FINISH')).toBe(true);
  expect(f).toContain('characters left out');
});

test('the chat’s own last exchanges are left out of the memory notes', () => {
  const c = new Conversation(undefined, 2500);
  c.record('Write a story about Mara', 'Mara kept the light on Skerrin.', 400, 0);
  c.record('How old is she?', 'Sixty-two.', 400, 1);
  const held = c.held().map((t) => exchangeText(t.q, t.a));
  const notes = [
    {
      kind: 'answer',
      text: exchangeText('Write a story about Mara', 'Mara kept the light on Skerrin.'),
    },
    { kind: 'answer', text: exchangeText('Who is Mara?', 'She runs the book club.') },
    // Another kind with the same words is not the chat's exchange.
    { kind: 'note', text: exchangeText('How old is she?', 'Sixty-two.') },
  ];
  expect(withoutHeld(notes, held)).toEqual(notes.slice(1));
  expect(withoutHeld(notes, [])).toEqual(notes);
  // A turn the fresh chat no longer holds word for word keeps its note.
  const small = new Conversation(undefined, 0);
  for (const q of ['a', 'b', 'c']) turn(small, q, 1);
  expect(small.held().map((t) => t.q)).toEqual(['b', 'c']);
});

describe('whole-life context: the runtime count and two summary tiers', () => {
  test("the runtime's token count replaces the estimate", () => {
    const c = new Conversation();
    c.started(800);
    c.record('a', 'b', 400, 1000, undefined, 1234);
    expect(c.usedTokens()).toBe(1234);
    // Unknown (-1, absent): the estimate adds up as before.
    c.record('c', 'd', 400, 2000, undefined, -1);
    expect(c.usedTokens()).toBe(1234 + tokensOf(400 + 1));
  });

  test('a chat whose measured size leaves no room for the next question starts fresh', () => {
    const c = new Conversation();
    c.started(800);
    c.record('a', 'b', 400, 1000, undefined, HARD_LIMIT_TOKENS - ANSWER_RESERVE_TOKENS - 10);
    expect(c.fitOrRestart(400)).toBe(true);
  });

  test('the summaries, the turns kept word for word and the answer fit the window', () => {
    for (const ram of [3000, 6000, 12000]) {
      const budget = historyBudgetTokens(ram);
      // The system prompt with its tool catalogue is ~1,100 tokens, notes for a question ~500.
      const fixed = 1100 + 500;
      expect(
        fixed + SUMMARIES_MAX_TOKENS + verbatimTokens(budget) + ANSWER_RESERVE_TOKENS,
      ).toBeLessThan(WINDOW_TOKENS);
    }
  });

  test('the system prompt holds both tiers, long past first', () => {
    const sys = chatSystem('BASE', { summary: 'recent bit', earlier: 'old bit', turns: [] });
    expect(sys.indexOf('old bit')).toBeGreaterThan(0);
    expect(sys.indexOf('old bit')).toBeLessThan(sys.indexOf('recent bit'));
    expect(chatSystem('BASE', { summary: '', turns: [] })).toBe('BASE');
    expect(chatSystem('BASE', { summary: '', earlier: 'old', turns: [] })).toContain('old');
  });

  test('a saved chat from before the tiers loads, and the tiers survive a save', () => {
    expect(parseChatState('{"summary":"s","turns":[]}')).toEqual({ summary: 's', turns: [] });
    const st = { summary: 's', earlier: 'e', absorbed: 99, turns: [] };
    expect(parseChatState(JSON.stringify(st))).toEqual(st);
  });

  const filled = (c: Conversation, n: number) => {
    for (let i = 0; i < n; i++)
      c.record(`question ${i} ${'x'.repeat(400)}`, `answer ${'y'.repeat(400)}`, 900, i * 1000);
  };

  test('a small compaction only rewrites the recent summary', async () => {
    const c = new Conversation({ summary: 'recent', turns: [] });
    filled(c, 12);
    const prompts: string[] = [];
    const deps: CompactDeps = {
      summarise: async (p) => (prompts.push(p), 'new recent summary'),
      preemptions: () => 0,
      save: jest.fn(),
    };
    expect(await compact(c, deps, 'BASE')).toBe(true);
    expect(prompts).toHaveLength(1);
    expect(c.state.summary).toBe('new recent summary');
    expect(c.state.earlier).toBeUndefined();
    expect(c.state.absorbed ?? 0).toBeGreaterThan(0);
  });

  test('once the recent summary has absorbed enough it folds into the long past', async () => {
    const c = new Conversation({
      summary: 'recent that grew stale',
      earlier: 'the long past',
      absorbed: FOLD_AFTER_TOKENS,
      turns: [],
    });
    filled(c, 12);
    const seen: { p: string; system?: string }[] = [];
    const deps: CompactDeps = {
      summarise: async (p, system) => {
        seen.push({ p, system });
        return system ? 'folded long past' : 'fresh recent';
      },
      preemptions: () => 0,
      save: jest.fn(),
    };
    expect(await compact(c, deps, 'BASE')).toBe(true);
    expect(seen).toHaveLength(2);
    expect(seen[0].p).toBe(foldPrompt('the long past', 'recent that grew stale'));
    // The recent summary starts again from the turns summarised now, not from the stale one.
    expect(seen[1].p).not.toContain('recent that grew stale');
    expect(c.state.earlier).toBe('folded long past');
    expect(c.state.summary).toBe('fresh recent');
    expect(c.state.absorbed).toBeLessThan(FOLD_AFTER_TOKENS);
  });

  test('a fold that is interrupted changes nothing', async () => {
    const c = new Conversation({
      summary: 'r',
      earlier: 'e',
      absorbed: FOLD_AFTER_TOKENS,
      turns: [],
    });
    filled(c, 12);
    let n = 0;
    const deps: CompactDeps = {
      summarise: async () => 'x',
      preemptions: () => n++,
      save: jest.fn(),
    };
    expect(await compact(c, deps, 'BASE')).toBe(false);
    expect(c.state.earlier).toBe('e');
    expect(c.state.summary).toBe('r');
  });
});

test('a chat that starts again later begins with the turns it started with before (the phone grows its kept history by the new ones)', () => {
  // LlmEngine keeps a fresh chat's start read in and, when the chat starts again, reads only the
  // turns after it (KeptChats.kt). That needs the earlier start's turns, word for word, at the
  // beginning of the later one's while the window still holds them all.
  const c = new Conversation();
  c.record('Who wrote Hamlet?', 'Shakespeare.', 40, 1000);
  c.record('When?', 'Around 1600.', 30, 2000);
  const before = chatTurns(c.state);
  c.record('And Macbeth?', 'Around 1606.', 30, 3000);
  const after = chatTurns(c.state);
  expect(after.length).toBe(before.length + 2);
  expect(after.slice(0, before.length)).toEqual(before);
  expect(after.slice(before.length).map((t) => t.role)).toEqual(['user', 'model']);
});
