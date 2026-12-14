import { judgeFrame, photoTextOrNull, readViewText, readPhotoOutcome } from '@/engine/photo-ocr';

const mockNative = {
  ocrPhoto: jest.fn(),
  imageSize: jest.fn(),
  fileExists: jest.fn(() => true),
};
jest.mock('../modules/sidekick-native', () => ({
  __esModule: true,
  get default() {
    return mockNative;
  },
}));
jest.mock('@/engine/downloads', () => ({
  isDownloaded: () => true,
  modelPath: (f: { name: string }) => `/m/${f.name}`,
}));

const sign = { lines: ['PERMIT HOLDERS ONLY'], scores: [0.9], ms: 300 };
const none = { lines: [], scores: [], ms: 200 };

let logs: string[] = [];
beforeEach(() => {
  mockNative.ocrPhoto.mockReset();
  mockNative.imageSize.mockReset();
  mockNative.imageSize.mockReturnValue({ width: 768, height: 432 });
  logs = [];
  jest.spyOn(console, 'log').mockImplementation((m: string) => void logs.push(String(m)));
});
afterEach(() => jest.restoreAllMocks());

describe('a frame from any source is a real picture before OCR reads it', () => {
  test('missing, empty and tiny files are said, not read', () => {
    expect(judgeFrame(null).ok).toBe(false);
    expect(judgeFrame(undefined).ok).toBe(false);
    expect(judgeFrame({ width: 0, height: 480 }).ok).toBe(false);
    expect(judgeFrame({ width: 12, height: 8 }).ok).toBe(false);
    expect(judgeFrame({ width: 768, height: 432 })).toEqual({ ok: true, width: 768, height: 432 });
    // Portrait and landscape are both fine: the long edge counts.
    expect(judgeFrame({ width: 432, height: 768 }).ok).toBe(true);
  });

  test('an unreadable frame is a failure with its reason, and OCR never runs on it', async () => {
    mockNative.imageSize.mockReturnValue(null);
    const r = await readPhotoOutcome('/f/ring_1.jpg');
    expect(r).toEqual({ text: null, failed: true });
    expect(mockNative.ocrPhoto).not.toHaveBeenCalled();
    expect(logs.join('\n')).toMatch(/\[ocr\] frame not read: file missing/);
  });

  test('the log line has the frame size and the character count', async () => {
    mockNative.ocrPhoto.mockResolvedValue(sign);
    const r = await readPhotoOutcome('/f/ring_2.jpg');
    expect(r.text).toBe('PERMIT HOLDERS ONLY');
    expect(logs.join('\n')).toMatch(/\[ocr\] frame 768x432, 1 lines, 19 chars, 300 ms/);
  });

  test('a frame with no text is not a failure', async () => {
    mockNative.ocrPhoto.mockResolvedValue(none);
    expect(await readPhotoOutcome('/f/ring_3.jpg')).toEqual({ text: null, failed: false });
    expect(logs.join('\n')).toMatch(/0 lines, 0 chars/);
  });
});

describe('the answer does not take a sorter read that never ran', () => {
  test('a failed sorter read is made again for the answer', async () => {
    mockNative.ocrPhoto
      .mockRejectedValueOnce(new Error('session create failed'))
      .mockResolvedValue(sign);
    // The sorter's read (camera-view.ts) fails quietly...
    expect(await readViewText('/f/ring_4.jpg')).toBeNull();
    // ...and the answer reads the frame again instead of taking "no text".
    expect(await photoTextOrNull('/f/ring_4.jpg')).toBe('PERMIT HOLDERS ONLY');
    expect(mockNative.ocrPhoto).toHaveBeenCalledTimes(2);
  });

  test('a good sorter read is used once, not made again', async () => {
    mockNative.ocrPhoto.mockResolvedValue(sign);
    await readViewText('/f/ring_5.jpg');
    expect(await photoTextOrNull('/f/ring_5.jpg')).toBe('PERMIT HOLDERS ONLY');
    expect(mockNative.ocrPhoto).toHaveBeenCalledTimes(1);
  });

  test('a read that found no text is not made again either', async () => {
    mockNative.ocrPhoto.mockResolvedValue(none);
    await readViewText('/f/ring_6.jpg');
    expect(await photoTextOrNull('/f/ring_6.jpg')).toBeNull();
    expect(mockNative.ocrPhoto).toHaveBeenCalledTimes(1);
  });
});
