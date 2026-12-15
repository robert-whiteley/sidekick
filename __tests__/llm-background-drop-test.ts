/**
 * A question holds the foreground gate, then stops the background passes and waits for them to
 * end (AskScreen). A pass still waiting at the gate never ended, so the question sat on
 * "Thinking…" with no [decide] until the gate's 3-minute safety release (phone, vc17: slow
 * speech, over 2 min). cancelLlm now drops the passes still waiting for their turn.
 */
const mockNative = {
  llmIsLoaded: jest.fn(() => true),
  llmCancel: jest.fn(),
  llmGenerate: jest.fn(async (..._a: unknown[]) => ({
    ttftMs: 1,
    prefillTokens: 1,
    prefillTokensPerSec: 1,
    decodeTokens: 1,
    decodeTokensPerSec: 1,
    totalMs: 1,
  })),
  addListener: jest.fn(() => ({ remove: () => {} })),
  getDeviceInfo: () => ({ soc: '', totalRamMb: 8000 }),
  kvGet: () => '{"backend":"cpu","soc":"","model":"gemma-4-E2B-it.litertlm","tried":[]}',
  kvSet: () => {},
  fileExists: () => true,
  llmLoad: jest.fn(async () => ({ backend: 'cpu' })),
  llmPrepare: jest.fn(async (..._a: unknown[]) => true),
  llmUnload: jest.fn(async () => {}),
};
jest.mock('../modules/sidekick-native', () => ({ __esModule: true, default: mockNative }));
// On the charger: memory passes (follow-ups among them) run only there (background-budget.ts
// DEFERRABLE_KINDS); the budget is what these tests check.
jest.mock('expo-battery', () => ({
  BatteryState: { CHARGING: 2, FULL: 3 },
  getBatteryStateAsync: async () => 2,
  getBatteryLevelAsync: async () => 1,
  isLowPowerModeEnabledAsync: async () => false,
}));

// eslint-disable-next-line @typescript-eslint/no-require-imports
const llm = require('@/engine/llm') as typeof import('@/engine/llm');
// eslint-disable-next-line @typescript-eslint/no-require-imports
const budget = require('@/engine/background-budget') as typeof import('@/engine/background-budget');

const STATS = {
  ttftMs: 1,
  prefillTokens: 1,
  prefillTokensPerSec: 1,
  decodeTokens: 1,
  decodeTokensPerSec: 1,
  totalMs: 1,
};

const flush = () => new Promise((r) => setTimeout(r, 0));

beforeEach(async () => {
  llm.releaseBackground();
  await llm.ensureLlm();
  await flush();
  mockNative.llmGenerate.mockClear();
});

test('a background pass waiting for the answer to end is dropped by cancelLlm', async () => {
  llm.holdBackground(); // a question has started
  let outcome: unknown = 'pending';
  const pass = llm.askLlmInBackground('facts?', null).then(
    () => 'ran',
    (e) => e,
  );
  void pass.then((o) => (outcome = o));
  await flush();
  expect(outcome).toBe('pending');
  // The question stops it (stopFactInference → cancelLlm) and waits for it: it ends now.
  llm.cancelLlm();
  await flush();
  expect(outcome).toBeInstanceOf(llm.BackgroundCancelled);
  expect(mockNative.llmGenerate).not.toHaveBeenCalled();
  llm.releaseBackground();
});

test('the stop-and-wait of a question no longer waits for the answer to end', async () => {
  // As fact-inference does: a running pass, stopped with cancelled + cancelLlm, then awaited.
  // Started while the last answer was still spoken: it waits at the gate.
  llm.holdBackground();
  let cancelled = false;
  const running = (async () => {
    await llm.askLlmInBackground('facts?', null);
    if (cancelled) return;
  })().catch(() => {});
  await flush();
  // The next question holds the gate again and stops the pass.
  llm.holdBackground();
  cancelled = true;
  llm.cancelLlm();
  let ended = false;
  void running.then(() => (ended = true));
  await flush();
  expect(ended).toBe(true);
  llm.releaseBackground();
});

test('a pass asked after the drop waits its turn and runs once the answer is over', async () => {
  llm.holdBackground();
  llm.cancelLlm();
  let ran = false;
  const pass = llm.askLlmInBackground('later', null).then(() => (ran = true));
  await flush();
  expect(ran).toBe(false);
  llm.releaseBackground();
  await pass;
  expect(ran).toBe(true);
  expect(mockNative.llmGenerate).toHaveBeenCalledTimes(1);
});

test('with nothing being answered a pass runs at once, and a cancel later does not touch it', async () => {
  await expect(llm.askLlmInBackground('now', null)).resolves.toMatchObject({ text: '' });
  llm.cancelLlm();
  await expect(llm.askLlmInBackground('again', null)).resolves.toMatchObject({ text: '' });
});

test('each budgeted pass is checked as it reaches the model, not only when it was queued', async () => {
  // vc23: a names pass and a follow-ups pass were queued together after one check each; the
  // follow-ups pass then started at once after the names pass had used the budget (101 of 90 s).
  budget.resetBackgroundBudget();
  // The pass's time is the smaller of the model's own and the wall clock's, so the clock is
  // moved on too: on a fast runner the mock took 0 ms and the pass wasn't counted at all.
  let clock = Date.now() + 60 * 60_000;
  const now = jest.spyOn(Date, 'now').mockImplementation(() => clock);
  mockNative.llmGenerate.mockImplementationOnce(async () => {
    await flush();
    clock += 17_700;
    return { ...STATS, totalMs: 17_700 };
  });
  try {
    const names = llm.askLlmInBackground('names?', null, undefined, 'names');
    const followups = llm.askLlmInBackground('followups?', null, undefined, 'followups');
    await expect(names).resolves.toMatchObject({ text: '' });
    await expect(followups).rejects.toBeInstanceOf(llm.BackgroundDeferred);
    expect(mockNative.llmGenerate).toHaveBeenCalledTimes(1);
  } finally {
    now.mockRestore();
    budget.resetBackgroundBudget();
  }
});

test('a pass without a kind (a chat summary) is counted but never held back', async () => {
  budget.resetBackgroundBudget();
  await llm.askLlmInBackground('names?', null, undefined, 'names');
  await expect(llm.askLlmInBackground('summary', null)).resolves.toMatchObject({ text: '' });
  expect(mockNative.llmGenerate).toHaveBeenCalledTimes(2);
  budget.resetBackgroundBudget();
});
