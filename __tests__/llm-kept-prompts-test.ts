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

test('after a load: the chat prompt, then the sorter and reply prompts, in the background', async () => {
  Platform.OS = 'android';
  llm.setChatStartSource(() => ({ system: 'CHAT', turns: [] }));
  llm.setKeptPromptsSource(() => ['SORTER', 'REPLY']);
  await llm.ensureLlm();
  await flush();
  expect(prepared()).toEqual(['CHAT', 'SORTER', 'REPLY']);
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
