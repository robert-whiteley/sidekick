/**
 * The iPhone's live camera (LiveCamera.swift, frames.ts feedLiveFrame). The Swift is compiled by
 * CI's ios-build; this holds what must stay true of it: it only samples frames while the app is in
 * front, records nothing, and the module has every camera function the JS calls on iPhone.
 */
import { readFileSync } from 'fs';
import { join } from 'path';

import { feedLiveFrame, onNewFrames, resetLiveFeed } from '@/memory/frames';

const mockNative = {
  cameraLatestFrames: jest.fn((_n: number): { at: number; path: string; sig?: number[] }[] => []),
  embedImages: jest.fn(async (..._a: unknown[]): Promise<number[][]> => [[0.1, 0.2]]),
};
let mockDownloaded = true;
let mockEvicts = false;

jest.mock('react-native', () => ({ Platform: { OS: 'ios' } }));
jest.mock('../modules/sidekick-native', () => ({
  __esModule: true,
  default: {
    cameraLatestFrames: (n: number) => mockNative.cameraLatestFrames(n),
    embedImages: (...a: unknown[]) => mockNative.embedImages(...a),
  },
}));
jest.mock('@/memory/db', () => ({ EMBED_DIMS: 2, getDb: jest.fn(), vecParam: jest.fn() }));
jest.mock('@/engine/places', () => ({ here: () => null }));
jest.mock('@/engine/storage-guard', () => ({ mayGrowMemory: () => true }));
jest.mock('@/memory/media-files', () => ({ keptFile: (p: string) => p }));
jest.mock('@/memory/photo-ocr', () => ({
  OCR_NO_TEXT: '',
  OCR_PENDING: null,
  readTextOf: jest.fn(),
}));
jest.mock('@/engine/downloads', () => ({
  isDownloaded: () => mockDownloaded,
  modelPath: (f: string) => `/models/${f}`,
}));
jest.mock('@/engine/residency', () => ({ embedderEvictsChat: () => mockEvicts }));

const ios = join(__dirname, '..', 'modules', 'sidekick-native', 'ios');
const swift = readFileSync(join(ios, 'LiveCamera.swift'), 'utf8');
const moduleSwift = readFileSync(join(ios, 'SidekickNativeModule.swift'), 'utf8');

describe('LiveCamera.swift', () => {
  test('samples frames only: no video file, no photo output, no microphone', () => {
    expect(swift).toMatch(/AVCaptureVideoDataOutput\(\)/);
    expect(swift).not.toMatch(/AVCaptureMovieFileOutput|AVAssetWriter|AVCapturePhotoOutput/);
    expect(swift).not.toMatch(/for: \.audio|AVAudio/);
  });

  test('frames live in the caches folder, are cleared, and old ones are never handed out', () => {
    expect(swift).toMatch(/\.cachesDirectory/);
    expect(swift).toMatch(/removeItem/);
    expect(swift).toMatch(/now - \$0\.at <= freshMs/);
  });

  test('the module has the camera functions the iPhone JS calls', () => {
    for (const f of [
      'cameraStart',
      'cameraConfigure',
      'cameraStop',
      'cameraPause',
      'cameraStatus',
      'cameraLatestFrames',
    ])
      expect(moduleSwift).toContain(`Function("${f}")`);
    expect(moduleSwift).toMatch(/"onCamera"/);
  });
});

describe('feeding the camera watches on iPhone', () => {
  const seen: { at: number; path: string }[] = [];
  let off = () => {};
  beforeEach(() => {
    seen.length = 0;
    mockDownloaded = true;
    mockEvicts = false;
    mockNative.embedImages.mockClear();
    resetLiveFeed();
    off = onNewFrames(
      (frames) => void seen.push(...frames.map((f) => ({ at: f.at, path: f.path }))),
    );
  });
  afterEach(() => off());

  test('the newest frame is read once and handed to the watches', async () => {
    mockNative.cameraLatestFrames.mockReturnValue([{ at: 5000, path: '/c/5000.jpg' }]);
    expect(await feedLiveFrame()).toBe(true);
    expect(seen).toEqual([{ at: 5000, path: '/c/5000.jpg' }]);
    expect(await feedLiveFrame()).toBe(false); // the same frame again
    expect(mockNative.embedImages).toHaveBeenCalledTimes(1);
  });

  test('nothing is read with no watch, no picture model, or on a small iPhone', async () => {
    mockNative.cameraLatestFrames.mockReturnValue([{ at: 9000, path: '/c/9000.jpg' }]);
    mockDownloaded = false;
    expect(await feedLiveFrame()).toBe(false);
    mockDownloaded = true;
    mockEvicts = true;
    expect(await feedLiveFrame()).toBe(false);
    mockEvicts = false;
    off();
    expect(await feedLiveFrame()).toBe(false);
    expect(mockNative.embedImages).not.toHaveBeenCalled();
  });

  test('a frame of the same scene is left out until the scene changes or 10 s pass', async () => {
    const still = Array.from({ length: 192 }, () => 0.4);
    const moved = still.map((v, i) => (i < 40 ? 0.9 : v));
    const frame = (at: number, sig: number[]) => [{ at, path: `/c/${at}.jpg`, sig }];
    mockNative.cameraLatestFrames.mockReturnValue(frame(20_000, still));
    expect(await feedLiveFrame()).toBe(true);
    // Two seconds later, the same scene (a little sensor noise): not read again.
    mockNative.cameraLatestFrames.mockReturnValue(
      frame(
        22_000,
        still.map((v) => v + 0.001),
      ),
    );
    expect(await feedLiveFrame()).toBe(false);
    // The scene changed: read.
    mockNative.cameraLatestFrames.mockReturnValue(frame(24_000, moved));
    expect(await feedLiveFrame()).toBe(true);
    // Still the same scene, but 10 s since it was read: read again.
    mockNative.cameraLatestFrames.mockReturnValue(frame(34_000, moved));
    expect(await feedLiveFrame()).toBe(true);
    expect(mockNative.embedImages).toHaveBeenCalledTimes(3);
    expect(seen.map((f) => f.at)).toEqual([20_000, 24_000, 34_000]);
  });

  test('the Swift hands each frame its brightness grid', () => {
    expect(swift).toMatch(/out\["sig"\]/);
    expect(swift).toMatch(/frames\.append\(\(at: now, path: url\.path, sig: sig\)\)/);
  });

  test('no frame (Live off, app in the background): nothing happens', async () => {
    mockNative.cameraLatestFrames.mockReturnValue([]);
    expect(await feedLiveFrame()).toBe(false);
    expect(seen).toEqual([]);
  });
});
