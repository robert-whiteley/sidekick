/**
 * The iPhone's live camera (LiveCamera.swift, frames.ts feedLiveFrame). The Swift is compiled by
 * CI's ios-build; this holds what must stay true of it: it only samples frames while the app is in
 * front, records nothing, and the module has every camera function the JS calls on iPhone.
 */
import { readFileSync } from 'fs';
import { join } from 'path';

import { feedLiveFrame, onNewFrames } from '@/memory/frames';

const mockNative = {
  cameraLatestFrames: jest.fn((_n: number): { at: number; path: string }[] => []),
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

  test('no frame (Live off, app in the background): nothing happens', async () => {
    mockNative.cameraLatestFrames.mockReturnValue([]);
    expect(await feedLiveFrame()).toBe(false);
    expect(seen).toEqual([]);
  });
});
