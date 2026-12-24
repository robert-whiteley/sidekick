/**
 * A download whose checksum is wrong (24 Dec 2026: the speech model was replaced at its source, and
 * setup fetched 482 MB again and again without a word): one more try on Wi-Fi, then it stops until
 * the person asks. Plus model folders fetched file by file.
 */
import { Platform } from 'react-native';

import { arrivedWrong, downloadFile, WrongFileError } from '@/engine/downloads';
import { friendlyMessage } from '@/engine/friendly-error';
import { MODEL_FILES, type ModelFile } from '@/engine/models';

const mockPhone = {
  wifi: true,
  /** path -> size */
  files: new Map<string, number>(),
  kv: new Map<string, string>(),
  /** Addresses whose file is not the one expected. */
  wrong: new Set<string>(),
  started: [] as { url: string; wifiOnly: boolean }[],
};
const mockDest = (p: string) => p.replace('file://', '');

jest.mock('../modules/sidekick-native', () => ({
  __esModule: true,
  default: {
    kvGet: (k: string) => mockPhone.kv.get(k) ?? null,
    kvSet: (k: string, v: string) => mockPhone.kv.set(k, v),
    fileExists: (p: string) => mockPhone.files.has(p),
    downloadPartBytes: () => 0,
    downloadStart: (url: string, _dest: string, _title: string, wifiOnly: boolean) =>
      mockPhone.started.push({ url, wifiOnly }),
    downloadStatus: () => ({ status: 'done', bytes: 1, total: 1, reason: 0 }),
    downloadCancel: () => {},
    downloadFinish: async (dest: string, sha256: string) => {
      if (mockPhone.wrong.has(sha256)) return false;
      mockPhone.files.set(dest, mockSizes.get(sha256) ?? 1);
      return true;
    },
  },
}));
const mockSizes = new Map<string, number>();
jest.mock('expo-file-system', () => ({
  Directory: class {},
  File: class {
    size: number;
    constructor(path: string) {
      this.size = mockPhone.files.get(mockDest(path)) ?? 0;
    }
  },
}));
jest.mock('expo-network', () => ({
  NetworkStateType: { WIFI: 'WIFI', ETHERNET: 'ETHERNET' },
  getNetworkStateAsync: async () => ({
    type: mockPhone.wifi ? 'WIFI' : 'CELLULAR',
    isConnected: true,
  }),
}));
jest.mock('@/engine/battery', () => ({ batteryState: async () => ({ charging: false }) }));
jest.mock('@/engine/paths', () => ({ modelsDir: () => '/m' }));
jest.mock('@/engine/settings', () => ({ getSettings: () => ({}) }));
jest.mock('@/engine/storage-guard', () => ({
  currentSpace: () => ({ level: 'ok', free: 1e12 }),
  guardDownload: () => {},
  spaceMessage: () => '',
  StorageFullError: class extends Error {},
}));

const file: ModelFile = { name: 'a.onnx', url: 'https://x/a.onnx', sha256: 'aa', bytes: 1 };
const stt = MODEL_FILES.speechToText;
for (const p of stt.parts!) mockSizes.set(p.sha256, p.bytes);

/** Runs [work] with the one-second waits passed at once; its error, or null. */
async function run(work: Promise<void>): Promise<unknown> {
  const end = work.then(
    () => null,
    (e: unknown) => e,
  );
  await jest.advanceTimersByTimeAsync(60_000);
  return end;
}

beforeEach(() => {
  Platform.OS = 'android';
  jest.useFakeTimers();
  jest.spyOn(console, 'log').mockImplementation(() => {});
  Object.assign(mockPhone, { wifi: true, started: [] });
  mockPhone.files.clear();
  mockPhone.kv.clear();
  mockPhone.wrong.clear();
});
afterEach(() => {
  jest.useRealTimers();
  jest.restoreAllMocks();
});

test('on Wi-Fi a wrong file is fetched once more (kept to Wi-Fi), then no more', async () => {
  mockPhone.wrong.add('aa');
  expect(await run(downloadFile(file, () => {}))).toBeInstanceOf(WrongFileError);
  expect(mockPhone.started.map((s) => s.wifiOnly)).toEqual([false, true]);
  // Remembered (also by the next start of the app): nothing fetches it by itself again.
  expect(arrivedWrong(file)).toBe(true);
});

test('on mobile data it is never fetched again by itself', async () => {
  mockPhone.wifi = false;
  mockPhone.wrong.add('aa');
  expect(await run(downloadFile(file, () => {}))).toBeInstanceOf(WrongFileError);
  expect(mockPhone.started).toHaveLength(1);
});

test('asking again fetches it once, and a right file clears the mark', async () => {
  mockPhone.wrong.add('aa');
  await run(downloadFile(file, () => {}));
  mockPhone.started = [];
  await run(downloadFile(file, () => {}));
  expect(mockPhone.started).toHaveLength(1);
  mockPhone.wrong.clear();
  expect(await run(downloadFile(file, () => {}))).toBeNull();
  expect(arrivedWrong(file)).toBe(false);
  expect(mockPhone.kv.get('downloads.wrongFiles')).toBe('[]');
});

test('it is said in plain words', () => {
  expect(friendlyMessage(new WrongFileError('a.onnx'))).toBe(
    'A file Sidekick needs arrived damaged or changed, so it was deleted. Try again, on Wi-Fi if you can.',
  );
});

describe('a model folder', () => {
  test('comes file by file, tokens.txt last, with one progress for all', async () => {
    const seen: number[] = [];
    expect(await run(downloadFile(stt, (_t, fraction) => seen.push(fraction)))).toBeNull();
    expect(mockPhone.started.map((s) => s.url)).toEqual(stt.parts!.map((p) => p.url));
    expect(seen).toEqual([...seen].sort((a, b) => a - b));
    expect(seen[seen.length - 1]).toBeCloseTo(1);
  });

  test('already on the phone from the old archive: nothing is downloaded', async () => {
    mockPhone.files.set(`/m/${stt.unpackedCheck}`, 9384);
    expect(await run(downloadFile(stt, () => {}))).toBeNull();
    expect(mockPhone.started).toEqual([]);
  });

  test('what a cut-short unpacking left is replaced, finished files are kept', async () => {
    const [encoder, decoder, joiner, tokens] = stt.parts!;
    mockPhone.files.set(`/m/${encoder.name}`, encoder.bytes - 5);
    mockPhone.files.set(`/m/${decoder.name}`, decoder.bytes);
    expect(await run(downloadFile(stt, () => {}))).toBeNull();
    expect(mockPhone.started.map((s) => s.url)).toEqual([encoder.url, joiner.url, tokens.url]);
  });

  test('one wrong file in it marks the whole model', async () => {
    mockPhone.wrong.add(stt.parts![1].sha256);
    expect(await run(downloadFile(stt, () => {}))).toBeInstanceOf(WrongFileError);
    expect(arrivedWrong(stt)).toBe(true);
  });
});
