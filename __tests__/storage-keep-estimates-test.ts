/**
 * The keep periods' estimates as the Storage screen and the app_setting tool use them: this
 * phone's own free space and filming hours, the line beside each option, the fix that fits.
 */
import {
  keepEstimates,
  keepFit,
  keepRates,
  setThumbsKeepDays,
  smallPicturesKeepDays,
  startStorageMonitor,
} from '@/engine/storage-monitor';
import { FOREVER_DAYS } from '@/engine/storage';

const GB = 1e9;
const mockKv: Record<string, string> = {};
let mockFree = 20 * GB;
let mockLive = false;
let mockVideoHours = 24;
const mockLiveListeners = new Set<(live: boolean) => void>();

jest.mock('react-native', () => ({ Platform: { OS: 'android' } }));
jest.mock('expo-file-system', () => ({
  Directory: class {
    exists = false;
    size = 0;
    list() {
      return [];
    }
  },
  File: class {},
  Paths: {
    get availableDiskSpace() {
      return mockFree;
    },
    totalDiskSpace: 128 * GB,
  },
}));
jest.mock('../modules/sidekick-native', () => ({
  __esModule: true,
  default: {
    kvGet: (k: string) => mockKv[k] ?? null,
    kvSet: (k: string, v: string | null) => {
      if (v == null) delete mockKv[k];
      else mockKv[k] = v;
    },
    getDeviceInfo: () => ({ filesDir: '/data/user/0/app/files' }),
    cameraConfigure: jest.fn(),
    deleteFile: jest.fn(() => true),
    addListener: () => ({ remove: () => {} }),
  },
}));
jest.mock('@/engine/notices', () => ({ notices: { post: jest.fn() } }));
jest.mock('@/engine/paths', () => ({ dataDir: () => '/data', modelsDir: () => '/models' }));
jest.mock('@/engine/device-profile', () => ({
  currentTuning: () => ({
    videoKeepHours: mockVideoHours,
    audioKeepDays: 30,
    storageReserveGB: 4,
  }),
}));
const mockSettings: { cameraLowPower?: boolean } = {};
jest.mock('@/engine/settings', () => ({
  updateSettings: jest.fn(),
  getSettings: () => mockSettings,
}));
jest.mock('@/engine/storage-guard', () => ({
  forgetSpaceLevel: jest.fn(),
  spaceLevel: () => 'ok',
  spaceStateMessage: () => null,
}));
jest.mock('@/memory/media-files', () => ({ pruneMissingMedia: async () => 0 }));
jest.mock('@/memory/retention', () => ({
  applySmallPictureRetention: jest.fn(async () => 0),
  pruneMissingThumbs: jest.fn(async () => 0),
}));
jest.mock('@/memory/scenes', () => ({ consolidateWhenCharging: jest.fn(async () => 0) }));
jest.mock('@/engine/live-camera', () => ({
  liveCameraOn: () => mockLive,
  onLiveCamera: (l: (live: boolean) => void) => {
    mockLiveListeners.add(l);
    return () => mockLiveListeners.delete(l);
  },
}));

const OPTIONS = {
  video: [2, 6, 12, 24, 48, 72, 168, 720],
  stills: [30, 90, 365, FOREVER_DAYS],
  thumbs: [30, 90, 365, FOREVER_DAYS],
  audio: [7, 30, 90, 365, 0],
};

beforeEach(() => {
  for (const k of Object.keys(mockKv)) delete mockKv[k];
  mockFree = 20 * GB; // 16 GB past the 4 GB reserve
  mockLive = false;
  mockVideoHours = 24;
  jest.useRealTimers();
});

describe('the line beside each option', () => {
  it('says what it uses and whether it fits past the reserve', () => {
    const e = keepEstimates('video', [24, 168]);
    expect(e[24]).toBe('≈ 4.0 GB · fits');
    expect(e[168]).toBe('≈ 28.0 GB · does not fit (16.0 GB free)');
  });
});

describe('the small-picture period', () => {
  it('is forever until chosen, and back to forever when cleared', () => {
    expect(smallPicturesKeepDays()).toBe(FOREVER_DAYS);
    setThumbsKeepDays(90);
    expect(smallPicturesKeepDays()).toBe(90);
    setThumbsKeepDays(null);
    expect(smallPicturesKeepDays()).toBe(FOREVER_DAYS);
  });
});

describe('the choices together', () => {
  it('nothing to fix when they fit; the way out when they do not', () => {
    // 24 h video (4 GB) + stills 90 d + small pictures forever + audio 30 d fits in 16 GB.
    mockKv['storage.stillsKeepDays.v1'] = '90';
    expect(keepFit(OPTIONS).fix).toBeNull();
    // A month of video does not: the fix keeps less, and what it picks fits.
    mockVideoHours = 720;
    const big = keepFit(OPTIONS);
    expect(big.total).toBeGreaterThan(big.room);
    expect(big.fix).not.toBeNull();
    expect(big.fix!.video).toBeLessThan(720);
    expect(big.room).toBe(16 * GB);
  });
});

describe('the hours filmed', () => {
  it('count while the camera runs, and come to the rates the next day', () => {
    jest.useFakeTimers();
    jest.setSystemTime(new Date(2026, 11, 3, 9, 0));
    mockLive = true;
    const stop = startStorageMonitor();
    jest.setSystemTime(new Date(2026, 11, 3, 12, 0));
    // The camera stops: the stretch is written.
    mockLive = false;
    [...mockLiveListeners].forEach((l) => l(false));
    jest.setSystemTime(new Date(2026, 11, 4, 8, 0));
    expect(keepRates().filmHoursPerDay).toBeCloseTo(3);
    expect(keepRates().measured).toBe(true);
    stop();
  });

  it('are the defaults before a whole day is known', () => {
    expect(keepRates().filmHoursPerDay).toBe(8);
    expect(keepRates().measured).toBe(false);
  });
});

describe('the low-power camera profile', () => {
  test('keep estimates use 480p video (about 0.27 GB an hour) while it is on', () => {
    const { keepRates } = jest.requireActual('@/engine/storage-monitor');
    const { VIDEO_BYTES_PER_HOUR } = jest.requireActual('@/engine/storage');
    expect(keepRates().videoBytesPerHour).toBe(VIDEO_BYTES_PER_HOUR['720p']);
    mockSettings.cameraLowPower = true;
    try {
      expect(keepRates().videoBytesPerHour).toBe(VIDEO_BYTES_PER_HOUR['480p']);
    } finally {
      mockSettings.cameraLowPower = false;
    }
  });
});
