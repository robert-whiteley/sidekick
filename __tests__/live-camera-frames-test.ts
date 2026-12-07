/**
 * Frames for a question come from around when it was asked (the wake word), and the camera's
 * journal lines of version 1 and 2 both read.
 */
const mockNative = {
  cameraFramesAt: jest.fn(),
  cameraRingFrames: jest.fn(),
  cameraLenses: jest.fn(),
  cameraClipBetween: jest.fn(),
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
  mockNative.cameraLenses.mockReset();
  mockNative.cameraClipBetween.mockReset();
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

describe('lenses and clips', () => {
  test('the lenses the phone offers, none on iPhone or when it cannot say', () => {
    const lenses = [
      { name: 'back', id: '2', equivMm: 26, facing: 'back' },
      { name: 'wide', id: '3', equivMm: 14, facing: 'back' },
    ];
    mockNative.cameraLenses.mockReturnValue(lenses);
    expect(load<LiveCamera>('android', '@/engine/live-camera').cameraLenses()).toEqual(lenses);
    mockNative.cameraLenses.mockImplementation(() => {
      throw new Error('no module');
    });
    expect(load<LiveCamera>('android', '@/engine/live-camera').cameraLenses()).toEqual([]);
    expect(load<LiveCamera>('ios', '@/engine/live-camera').cameraLenses()).toEqual([]);
  });

  test('a clip from before the event, or null when the video is gone', async () => {
    const cam = load<LiveCamera>('android', '@/engine/live-camera');
    const clip = {
      path: '/c.mp4',
      fileStartMs: 112_000,
      offsetMs: 2_000,
      playMs: 12_000,
      coveredFromMs: 114_000,
      coveredToMs: 126_000,
      partial: false,
    };
    mockNative.cameraClipBetween.mockResolvedValue(clip);
    await expect(cam.clipBetween(118_000, 124_000)).resolves.toEqual(clip);
    expect(mockNative.cameraClipBetween).toHaveBeenCalledWith(118_000, 124_000, 4_000);
    mockNative.cameraClipBetween.mockResolvedValue(null);
    await expect(cam.clipBetween(1, 2, 0)).resolves.toBeNull();
    mockNative.cameraClipBetween.mockRejectedValue(new Error('gone'));
    await expect(cam.clipBetween(1, 2)).resolves.toBeNull();
    await expect(
      load<LiveCamera>('ios', '@/engine/live-camera').clipBetween(1, 2),
    ).resolves.toBeNull();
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
    expect(a).toMatchObject({
      kind: 'frame',
      at: 10,
      path: '/f.jpg',
      vector: [0, 0, 0, 1],
      ocrNeeded: false,
      stillPath: undefined,
      vec2: null,
    });
    // The same frame; version 2 only adds what it knows beyond.
    expect(b).toMatchObject({
      at: 10,
      path: '/f.jpg',
      vector: [0, 0, 0, 1],
      thumb: '/t.jpg',
      lens: 'wide',
    });
  });

  test('a version 2 line carries the fast vector, quality numbers and lens', () => {
    const { parseFrameLine } = load<Frames>('android', '@/memory/frames');
    const vec2 = Array.from({ length: 512 }, (_, i) => (i % 255) - 127);
    const f = parseFrameLine(
      JSON.stringify({
        ...v2,
        vec2,
        thumb: '/t.jpg',
        sharp: 90,
        dark: 0.2,
        motion: 0.1,
        src: 'usb',
        lens: 'usb',
      }),
    );
    expect(f?.vec2).toHaveLength(512);
    expect(f).toMatchObject({
      thumb: '/t.jpg',
      sharp: 90,
      dark: 0.2,
      motion: 0.1,
      src: 'usb',
      lens: 'usb',
    });
  });

  test('a fast vector of the wrong size is dropped, the frame is kept; unknown sources are ignored', () => {
    const { parseFrameLine } = load<Frames>('android', '@/memory/frames');
    const f = parseFrameLine(JSON.stringify({ ...v2, vec2: [1, 2, 3], src: 'laser', sharp: 'x' }));
    expect(f).not.toBeNull();
    expect(f?.vec2).toBeNull();
    expect(f?.src).toBeUndefined();
    expect(f?.sharp).toBeUndefined();
  });

  test('a version 2 line with no vector yet still reads', () => {
    const { parseFrameLine } = load<Frames>('android', '@/memory/frames');
    expect(parseFrameLine(JSON.stringify({ ...v2, vector: null }))?.vector).toBeNull();
  });
});

describe('iPhone keyframe memory (live-video plan 2.1 #7)', () => {
  // The line LiveCamera.swift writes for a kept keyframe (keepIfNew).
  const ios = {
    kind: 'frame',
    v: 2,
    at: 1_800_000_000_000,
    path: '/app/Library/Application Support/camera/frames/1800000000000.jpg',
    vector: null,
    ocrNeeded: true,
    stillPath: null,
    source: 'phone',
    src: 'ios',
    dark: 0.4,
    motion: 0.3,
    lens: 'back',
    thumb: '/app/Library/Application Support/camera/thumbs/1800000000000.jpg',
  };

  test("the iPhone's journal line reads as a frame with no vector yet, to be read for text", () => {
    const { parseFrameLine } = load<Frames>('ios', '@/memory/frames');
    const f = parseFrameLine(JSON.stringify(ios));
    expect(f).toMatchObject({ at: ios.at, path: ios.path, vector: null, ocrNeeded: true });
    expect(f?.src).toBe('ios');
    expect(f?.thumb).toBe(ios.thumb);
    expect(f?.dark).toBe(0.4);
  });

  test('the Swift side writes the keys JS reads, and drains through the module', () => {
    const fs = jest.requireActual<typeof import('fs')>('fs');
    const path = jest.requireActual<typeof import('path')>('path');
    const dir = path.join(__dirname, '..', 'modules', 'sidekick-native', 'ios');
    const swift = fs.readFileSync(path.join(dir, 'LiveCamera.swift'), 'utf8');
    for (const key of [
      '"kind": "frame"',
      '"v": 2',
      '"at"',
      '"path"',
      '"ocrNeeded": true',
      '"src": "ios"',
    ])
      expect(swift).toContain(key);
    // Kept frames live with the app's data, not the cache iOS may empty.
    expect(swift).toMatch(/applicationSupportDirectory[\s\S]*appendingPathComponent\("camera"/);
    const mod = fs.readFileSync(path.join(dir, 'SidekickNativeModule.swift'), 'utf8');
    expect(mod).toContain('Function("cameraFramesDrain")');
  });
});
