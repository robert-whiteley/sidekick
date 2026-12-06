/**
 * Frames for a question come from around when it was asked (the wake word), and the camera's
 * journal lines of version 1 and 2 both read.
 */
const mockNative = {
  cameraFramesAt: jest.fn(),
  cameraRingFrames: jest.fn(),
  cameraStatus: jest.fn(() => ({ running: true })),
};
jest.mock('../modules/sidekick-native', () => ({ __esModule: true, default: mockNative }));
jest.mock('@/memory/db', () => ({ EMBED_DIMS: 4, getDb: jest.fn(), vecParam: (v: number[]) => v }));
jest.mock('@/memory/photo-ocr', () => ({ OCR_NO_TEXT: 1, OCR_PENDING: 0, readTextOf: jest.fn() }));
jest.mock('@/engine/downloads', () => ({ isDownloaded: () => false, modelPath: () => '' }));
jest.mock('@/engine/settings', () => ({
  getSettings: () => ({}),
  onSettingsChange: () => () => {},
}));

type LiveCamera = typeof import('@/engine/live-camera');
type Frames = typeof import('@/memory/frames');

function load<T extends object>(os: 'android' | 'ios', mod: string): T {
  let out: T | undefined;
  jest.isolateModules(() => {
    // The module under test reads Platform.OS when it loads: set it on that copy of react-native.
    (jest.requireActual('react-native') as { Platform: { OS: string } }).Platform.OS = os;
    out = jest.requireActual<T>(mod);
  });
  return out as T;
}

beforeEach(() => {
  mockNative.cameraFramesAt.mockReset();
  mockNative.cameraRingFrames.mockReset();
});

describe('frames for a question', () => {
  test('asks the camera for frames around the wake time', () => {
    const cam = load<LiveCamera>('android', '@/engine/live-camera');
    mockNative.cameraFramesAt.mockReturnValue([
      { at: 1000, path: '/a.jpg' },
      { at: 3000, path: '/b.jpg' },
    ]);
    expect(cam.framesForQuestion(3, 12_000)).toEqual([
      { at: 1000, path: '/a.jpg' },
      { at: 3000, path: '/b.jpg' },
    ]);
    expect(mockNative.cameraFramesAt).toHaveBeenCalledWith(12_000, 3);
    // No time given: the last wake.
    cam.framesForQuestion(2);
    expect(mockNative.cameraFramesAt).toHaveBeenLastCalledWith(0, 2);
  });

  test('looks back over a stretch of the last seconds', () => {
    const cam = load<LiveCamera>('android', '@/engine/live-camera');
    mockNative.cameraRingFrames.mockReturnValue([{ at: 5, path: '/r.jpg' }]);
    expect(cam.recentFrames(0, 10_000, 4)).toEqual([{ at: 5, path: '/r.jpg' }]);
    expect(mockNative.cameraRingFrames).toHaveBeenCalledWith(0, 10_000, 4);
  });

  test('no frames, not a crash, when the camera cannot give them', () => {
    const cam = load<LiveCamera>('android', '@/engine/live-camera');
    mockNative.cameraFramesAt.mockImplementation(() => {
      throw new Error('no camera module');
    });
    expect(cam.framesForQuestion(3)).toEqual([]);
    expect(cam.framesForQuestion(0)).toEqual([]);
    expect(cam.recentFrames(0, 1, 0)).toEqual([]);
  });

  test('iPhone has no ring of frames yet: nothing is asked of the module', () => {
    const cam = load<LiveCamera>('ios', '@/engine/live-camera');
    expect(cam.framesForQuestion(3, 1)).toEqual([]);
    expect(mockNative.cameraFramesAt).not.toHaveBeenCalled();
  });
});

describe('journal lines', () => {
  const v1 = { kind: 'frame', at: 10, path: '/f.jpg', vector: [0, 0, 0, 1], ocrNeeded: false };
  const v2 = {
    ...v1,
    v: 2,
    thumb: '/t.jpg',
    sharp: 41.5,
    dark: 0.2,
    motion: 0.1,
    src: 'phone',
    lens: 'wide',
    wake: true,
    source: 'phone',
    stillPath: null,
  };

  test('version 1 and version 2 lines both read, to the same frame', () => {
    const { parseFrameLine } = load<Frames>('android', '@/memory/frames');
    const a = parseFrameLine(JSON.stringify(v1));
    const b = parseFrameLine(JSON.stringify(v2));
    expect(a).toEqual({
      kind: 'frame',
      at: 10,
      path: '/f.jpg',
      vector: [0, 0, 0, 1],
      ocrNeeded: false,
      stillPath: undefined,
    });
    expect(b).toEqual(a);
  });

  test('a version 2 line with no vector yet still reads', () => {
    const { parseFrameLine } = load<Frames>('android', '@/memory/frames');
    expect(parseFrameLine(JSON.stringify({ ...v2, vector: null }))?.vector).toBeNull();
  });
});
