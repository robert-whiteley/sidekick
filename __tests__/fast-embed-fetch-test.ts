/**
 * The fast frame embedder's files arrive after Live camera was switched on (7 Dec 2026, Pixel 5:
 * TinyCLIP finished a minute after Live started and no frame got a fast vector until a restart).
 * The fetch must call back once every file is in, so the running camera can be told.
 */
import { fastVisionReady, fetchFastEmbedderInBackground } from '@/engine/fast-embed';

const mockHave = new Set<string>();
const mockDownload = jest.fn(async (f: string) => {
  mockHave.add(f);
});

jest.mock('react-native', () => ({ Platform: { OS: 'android' } }));
jest.mock('expo-file-system', () => ({ File: jest.fn() }));
jest.mock('../modules/sidekick-native', () => ({ __esModule: true, default: {} }));
jest.mock('@/memory/clip-bpe', () => ({ ClipTokenizer: jest.fn() }));
jest.mock('@/memory/frame-spikes-logic', () => ({ quantiseInt8: jest.fn() }));
jest.mock('@/engine/models', () => ({
  FAST_EMBED_FILES: { vision: 'v.onnx', text: 't.onnx', merges: 'm.txt' },
}));
jest.mock('@/engine/downloads', () => ({
  arrivedWrong: () => false,
  isDownloaded: (f: string) => mockHave.has(f),
  downloadFile: (f: string) => mockDownload(f),
  modelPath: (f: string) => `/models/${f}`,
  wifiOnlyDownloads: () => true,
}));

const settle = () => new Promise((r) => setTimeout(r, 0));

beforeEach(() => {
  mockHave.clear();
  mockDownload.mockClear();
});

test('calls back once all three files are in, and the vision model then counts as ready', async () => {
  const cb = jest.fn(() => expect(fastVisionReady()).toBe(true));
  fetchFastEmbedderInBackground(cb);
  expect(cb).not.toHaveBeenCalled();
  await settle();
  expect(mockDownload).toHaveBeenCalledTimes(3);
  expect(cb).toHaveBeenCalledTimes(1);
});

test('a second start while fetching is not lost: both callers hear, the files are fetched once', async () => {
  const a = jest.fn();
  const b = jest.fn();
  fetchFastEmbedderInBackground(a);
  fetchFastEmbedderInBackground(b);
  await settle();
  expect(mockDownload).toHaveBeenCalledTimes(3);
  expect(a).toHaveBeenCalledTimes(1);
  expect(b).toHaveBeenCalledTimes(1);
});

test('nothing missing: no fetch and no call back (the camera was started with them)', async () => {
  ['v.onnx', 't.onnx', 'm.txt'].forEach((f) => mockHave.add(f));
  const cb = jest.fn();
  fetchFastEmbedderInBackground(cb);
  await settle();
  expect(mockDownload).not.toHaveBeenCalled();
  expect(cb).not.toHaveBeenCalled();
});

test('a failed fetch does not call back, and a later start can try again', async () => {
  mockDownload.mockImplementationOnce(async () => {
    throw new Error('offline');
  });
  const log = jest.spyOn(console, 'log').mockImplementation(() => {});
  const cb = jest.fn();
  fetchFastEmbedderInBackground(cb);
  await settle();
  expect(cb).not.toHaveBeenCalled();
  fetchFastEmbedderInBackground(cb);
  await settle();
  expect(cb).toHaveBeenCalledTimes(1);
  log.mockRestore();
});
