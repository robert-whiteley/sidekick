/**
 * "The camera's newest picture" is only ever the running camera's: with the camera closed and
 * Live stopped the module hands back old keyframes, and a look described one of them (Pixel 5,
 * feat-vid-media step 12, 7 Dec).
 */
import { latestFramePaths } from '@/memory/frames';

let mockRunning = true;
const mockLatest = jest.fn((_n: number) => [{ at: 1000, path: '/frames/old.jpg' }]);
jest.mock('../modules/sidekick-native', () => ({
  __esModule: true,
  default: {
    cameraStatus: () => ({ running: mockRunning }),
    cameraLatestFrames: (n: number) => mockLatest(n),
  },
}));
jest.mock('@/memory/db', () => ({ EMBED_DIMS: 256, getDb: jest.fn(), vecParam: jest.fn() }));

beforeEach(() => mockLatest.mockClear());

test('the camera running: its newest frames', () => {
  mockRunning = true;
  expect(latestFramePaths(1)).toEqual(['/frames/old.jpg']);
});

test('the camera off: nothing, never its old keyframes', () => {
  mockRunning = false;
  expect(latestFramePaths(1)).toEqual([]);
  expect(mockLatest).not.toHaveBeenCalled();
});
