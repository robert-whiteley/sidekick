/**
 * The side passes' kept prompts (the request sorter's and its reply pass's) are read in after
 * each load, after the chat's, so the first question doesn't wait ~30 s for them on a phone
 * (Pixel 5, 1.0.3: 30.8–34.7 s in [decide] for the first one or two questions).
 */
import { Platform } from 'react-native';

const mockNative = {
  llmIsLoaded: jest.fn(() => true),
  llmCancel: jest.fn(),
  llmGenerate: jest.fn(),
  addListener: jest.fn(() => ({ remove: () => {} })),
  getDeviceInfo: () => ({ soc: '', totalRamMb: 8000 }),
  kvGet: () => 'cpu',
  kvSet: () => {},
  fileExists: () => true,
  llmLoad: jest.fn(async () => ({ backend: 'cpu' })),
  llmPrepare: jest.fn(async (..._a: unknown[]) => true),
  llmPrepareAside: jest.fn(async (..._a: unknown[]) => true) as
    ((...a: unknown[]) => Promise<boolean>) | undefined,
  llmUnload: jest.fn(async () => {}),
};
const STATS = {
  ttftMs: 1,
  prefillTokens: 1,
  prefillTokensPerSec: 1,
  decodeTokens: 1,
  decodeTokensPerSec: 1,
  totalMs: 1,
};
/** A promise and its resolve, to hold a native call open. */
function deferred<T>() {
  let resolve: (v: T) => void = () => {};
  const promise = new Promise<T>((r) => (resolve = r));
  return { promise, resolve };
}
jest.mock('../modules/sidekick-native', () => ({ __esModule: true, default: mockNative }));

// eslint-disable-next-line @typescript-eslint/no-require-imports
const llm = require('@/engine/llm') as typeof import('@/engine/llm');

const flush = () => new Promise((r) => setTimeout(r, 0));
const asideMock = mockNative.llmPrepareAside as jest.Mock;
/** Every prompt read in, in order: the chat's (llmPrepare) and the side ones (llmPrepareAside). */
const prepared = () =>
  [
    ...mockNative.llmPrepare.mock.invocationCallOrder.map(
      (o, i) => [o, mockNative.llmPrepare.mock.calls[i][0]] as const,
    ),
    ...asideMock.mock.invocationCallOrder.map((o, i) => [o, asideMock.mock.calls[i][0]] as const),
  ]
    .sort((a, b) => a[0] - b[0])
    .map(([, s]) => s);

beforeEach(async () => {
  mockNative.llmIsLoaded.mockReturnValue(false);
  await llm.unloadLlm();
  mockNative.llmIsLoaded.mockReturnValue(true);
  mockNative.llmPrepare.mockClear();
  asideMock.mockClear();
  mockNative.llmPrepareAside = asideMock;
});

test('after a load: the sorter prompt, then the chat and reply prompts, in the background', async () => {
  Platform.OS = 'android';
  llm.setChatStartSource(() => ({ system: 'CHAT', turns: [] }));
  llm.setKeptPromptsSource(() => ['SORTER', 'REPLY']);
  await llm.ensureLlm();
  await flush();
  // Every request is sorted before it is answered: the sorter's prompt is read first.
  expect(prepared()).toEqual(['SORTER', 'CHAT', 'REPLY']);
  // Asked again (Smart home switched): read again; the phone skips a prompt it already keeps.
  llm.prepareKept();
  await flush();
  expect(prepared().slice(3)).toEqual(['SORTER', 'REPLY']);
});

test('not on the iPhone, which keeps one prepared chat only', async () => {
  Platform.OS = 'ios';
  llm.setKeptPromptsSource(() => ['SORTER', 'REPLY']);
  await llm.ensureLlm();
  await flush();
  expect(prepared()).not.toContain('SORTER');
  Platform.OS = 'android';
});

test('a failing source never stops the load', async () => {
  Platform.OS = 'android';
  llm.setKeptPromptsSource(() => {
    throw new Error('settings not ready');
  });
  await expect(llm.ensureLlm()).resolves.toBeTruthy();
});

test('not on a build without llmPrepareAside: llmPrepare would hold up every native async call', async () => {
  Platform.OS = 'android';
  mockNative.llmPrepareAside = undefined;
  llm.setChatStartSource(() => ({ system: 'CHAT', turns: [] }));
  llm.setKeptPromptsSource(() => ['SORTER', 'REPLY']);
  await llm.ensureLlm();
  await flush();
  expect(prepared()).toEqual(['CHAT']);
});

test('the load does not wait for any prompt to be read', async () => {
  Platform.OS = 'android';
  const chat = deferred<boolean>();
  mockNative.llmPrepare.mockImplementationOnce(() => chat.promise);
  const sorter = deferred<boolean>();
  asideMock.mockImplementationOnce(() => sorter.promise);
  llm.setChatStartSource(() => ({ system: 'CHAT', turns: [] }));
  llm.setKeptPromptsSource(() => ['SORTER', 'REPLY']);
  // Resolves although neither prompt has been read in yet.
  await expect(llm.ensureLlm()).resolves.toBeTruthy();
  sorter.resolve(true);
  chat.resolve(true);
  await flush();
});

test('a question asked at once waits only for the sorter prompt being read, not the chat or reply ones', async () => {
  Platform.OS = 'android';
  const order: string[] = [];
  const sorter = deferred<boolean>();
  asideMock.mockImplementation(async (s: unknown) => {
    order.push(String(s));
    if (s === 'SORTER') await sorter.promise;
    return true;
  });
  mockNative.llmPrepare.mockImplementation(async (s: unknown) => {
    order.push(String(s));
    return true;
  });
  mockNative.llmGenerate.mockImplementation(async () => {
    order.push('ask');
    return STATS;
  });
  llm.setChatStartSource(() => ({ system: 'CHAT', turns: [] }));
  llm.setKeptPromptsSource(() => ['SORTER', 'REPLY']);
  await llm.ensureLlm();
  await flush();
  expect(order).toEqual(['SORTER']);
  // The chat screen holds background work while it answers (AskScreen).
  llm.holdBackground();
  const asked = llm.askLlm('q', null, () => {}, { system: 'SORTER', scratch: true });
  await flush();
  sorter.resolve(true);
  await asked;
  await flush();
  // Sorted as soon as the sorter's prompt is in; the rest waits until the answer is over.
  expect(order).toEqual(['SORTER', 'ask']);
  llm.releaseBackground();
  await flush();
  expect(order).toEqual(['SORTER', 'ask', 'CHAT', 'REPLY']);
  asideMock.mockImplementation(async () => true);
  mockNative.llmPrepare.mockImplementation(async () => true);
});

test('a reload drops what was left to read from the load before', async () => {
  Platform.OS = 'android';
  const sorter = deferred<boolean>();
  asideMock.mockImplementationOnce(() => sorter.promise);
  llm.setChatStartSource(() => ({ system: 'CHAT', turns: [] }));
  llm.setKeptPromptsSource(() => ['SORTER', 'REPLY']);
  await llm.ensureLlm();
  await flush();
  mockNative.llmIsLoaded.mockReturnValue(false);
  await llm.unloadLlm();
  sorter.resolve(true);
  await flush();
  expect(prepared()).toEqual(['SORTER']);
});

test('a question about to be asked: the chat start is read, the side prompts wait for it', async () => {
  Platform.OS = 'android';
  llm.setChatStartSource(() => ({ system: 'CHAT', turns: [] }));
  llm.setKeptPromptsSource(() => ['SORTER', 'REPLY']);
  // Typed while the model loads (AskScreen holds side reads while a question is in the box).
  llm.holdSideReads();
  await llm.ensureLlm();
  await flush();
  expect(prepared()).toEqual(['CHAT']);
  // Sent: the answer holds background work, then the box empties.
  llm.holdBackground();
  llm.releaseSideReads();
  await flush();
  expect(prepared()).toEqual(['CHAT']);
  // The answer is over: the side prompts are read in, the sorter's first.
  llm.releaseBackground();
  await flush();
  expect(prepared()).toEqual(['CHAT', 'SORTER', 'REPLY']);
});

describe('sidePromptCold: asking with it now would read all of it in first', () => {
  afterEach(() => {
    delete (mockNative as { llmKeptState?: unknown }).llmKeptState;
    asideMock.mockImplementation(async () => true);
  });

  test('the phone says (kept, being read, neither)', () => {
    Platform.OS = 'android';
    llm.setKeptPromptsSource(() => ['SORTER']);
    const state = jest.fn((_s: string) => 'none');
    Object.assign(mockNative, { llmKeptState: state });
    expect(llm.sidePromptCold('SORTER')).toBe(true);
    state.mockReturnValue('reading');
    expect(llm.sidePromptCold('SORTER')).toBe(false);
    state.mockReturnValue('kept');
    expect(llm.sidePromptCold('SORTER')).toBe(false);
    expect(state).toHaveBeenCalledWith('SORTER');
  });

  test('a build that can not say: known from the reads since the load', async () => {
    Platform.OS = 'android';
    const sorter = deferred<boolean>();
    asideMock.mockImplementationOnce(() => sorter.promise);
    llm.setChatStartSource(() => ({ system: 'CHAT', turns: [] }));
    llm.setKeptPromptsSource(() => ['SORTER', 'REPLY']);
    expect(llm.sidePromptCold('SORTER')).toBe(true);
    await llm.ensureLlm();
    await flush();
    // Being read in: a question waits for that read rather than reading it again.
    expect(llm.sidePromptCold('SORTER')).toBe(false);
    sorter.resolve(true);
    await flush();
    expect(llm.sidePromptCold('SORTER')).toBe(false);
    // Unloaded: read in again after the next load.
    mockNative.llmIsLoaded.mockReturnValue(false);
    await llm.unloadLlm();
    expect(llm.sidePromptCold('SORTER')).toBe(true);
  });

  test('never where side prompts are read with each question (iPhone, older builds)', () => {
    llm.setKeptPromptsSource(() => ['SORTER']);
    Platform.OS = 'ios';
    expect(llm.sidePromptCold('SORTER')).toBe(false);
    Platform.OS = 'android';
    mockNative.llmPrepareAside = undefined;
    expect(llm.sidePromptCold('SORTER')).toBe(false);
  });
});
