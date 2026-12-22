/**
 * Constrained decoding as the app asks for it (llm.ts, constrain-logic.ts): a side pass goes to the
 * model with its pattern, the chat's answer never does, and a pass whose constraint fails is asked
 * again unconstrained, with constraints switched off after repeated failures.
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

// Constraints are Android only (stock LiteRT-LM on iOS builds LLGuidance per conversation).
// eslint-disable-next-line @typescript-eslint/no-require-imports
const { Platform } = require('react-native') as typeof import('react-native');
Platform.OS = 'android';

// eslint-disable-next-line @typescript-eslint/no-require-imports
const llm = require('@/engine/llm') as typeof import('@/engine/llm');
// eslint-disable-next-line @typescript-eslint/no-require-imports
const care = require('@/engine/care-logic') as typeof import('@/engine/care-logic');
// eslint-disable-next-line @typescript-eslint/no-require-imports
const tools = require('@/engine/tools-logic') as typeof import('@/engine/tools-logic');
// eslint-disable-next-line @typescript-eslint/no-require-imports
const decide = require('@/engine/decide-logic') as typeof import('@/engine/decide-logic');

type Opts = { constraintType?: string; constraint?: string; system?: string };
const sent = () => mockNative.llmGenerate.mock.calls.map((c) => c[3] as Opts | undefined);

beforeEach(async () => {
  await llm.ensureLlm();
  mockNative.llmGenerate.mockClear();
});

const careAsk = () =>
  llm.askLlm('Message: "hi"\nLetter:', null, () => {}, {
    system: care.CARE_CHECK_SYSTEM,
    maxTokens: 2,
    scratch: true,
  });

test("a check carries its pattern; the sorter, the argument pass and the chat's answer carry none", async () => {
  await careAsk();
  await llm.askLlm(decide.decidePrompt('Wake me at 7'), null, () => {}, {
    system: decide.catalogSystem(),
    maxTokens: 8,
    scratch: true,
  });
  const alarm = tools.toolByName('alarm')!;
  await llm.askLlm('Request: "wake me at 7"', null, () => {}, {
    system: tools.fillSystem(alarm),
    maxTokens: 140,
    scratch: true,
  });
  await llm.askLlm('Hello', null, () => {}, { system: care.CARE_CHECK_SYSTEM, maxTokens: 50 });
  await llm.askLlm('Hello', null, () => {}, { system: 'You are Sidekick.', scratch: true });
  const [letter, sorter, fill, chat, other] = sent();
  expect(letter).toMatchObject({ constraintType: 'regex', constraint: '[A-G]' });
  expect(sorter?.constraint).toBeUndefined();
  expect(fill?.constraint).toBeUndefined();
  expect(chat?.constraint).toBeUndefined();
  expect(other?.constraint).toBeUndefined();
});

test('a failed constrained pass is asked again without it; two in a row switch it off', async () => {
  const ok = mockNative.llmGenerate.getMockImplementation()!;
  // A runtime that can't apply a constraint: every constrained pass fails, the rest run.
  mockNative.llmGenerate.mockImplementation(async (...a: unknown[]) => {
    if ((a[3] as Opts | undefined)?.constraint) throw new Error('Failed to create constraint');
    return ok(...a);
  });
  await expect(careAsk()).resolves.toBeDefined();
  await expect(careAsk()).resolves.toBeDefined();
  expect(sent().map((o) => !!o?.constraint)).toEqual([true, false, true, false]);
  // Off now: the next pass goes unconstrained at once.
  await expect(careAsk()).resolves.toBeDefined();
  expect(sent()).toHaveLength(5);
  expect(sent()[4]?.constraint).toBeUndefined();
  mockNative.llmGenerate.mockImplementation(ok);
});

test('a stop or a full context is not asked again unconstrained', async () => {
  // (Constraints are off for this module after the test above: a fresh module checks this.)
  jest.resetModules();
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  (require('react-native') as typeof import('react-native')).Platform.OS = 'android';
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const fresh = require('@/engine/llm') as typeof import('@/engine/llm');
  await fresh.ensureLlm();
  mockNative.llmGenerate.mockClear();
  mockNative.llmGenerate.mockImplementationOnce(async () => {
    throw new Error('Not enough space left in the context window for the input');
  });
  await expect(
    fresh.askLlm('Message: "hi"\nLetter:', null, () => {}, {
      system: care.CARE_CHECK_SYSTEM,
      maxTokens: 2,
      scratch: true,
    }),
  ).rejects.toThrow(/context window/);
  expect(mockNative.llmGenerate).toHaveBeenCalledTimes(1);
  expect((mockNative.llmGenerate.mock.calls[0][3] as Opts).constraint).toBe('[A-G]');
});

test('on iOS no pass is constrained (stock LiteRT-LM)', async () => {
  jest.resetModules();
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  (require('react-native') as typeof import('react-native')).Platform.OS = 'ios';
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const fresh = require('@/engine/llm') as typeof import('@/engine/llm');
  await fresh.ensureLlm();
  mockNative.llmGenerate.mockClear();
  await fresh.askLlm('Message: "hi"\nLetter:', null, () => {}, {
    system: care.CARE_CHECK_SYSTEM,
    maxTokens: 2,
    scratch: true,
  });
  expect(mockNative.llmGenerate).toHaveBeenCalledTimes(1);
  expect((mockNative.llmGenerate.mock.calls[0][3] as Opts).constraint).toBeUndefined();
});
