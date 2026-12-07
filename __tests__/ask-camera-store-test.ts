/**
 * Sidekick's camera state (ask-camera.ts): changes asked for reach the phone's camera, the
 * side, lens and zoom are saved for the live camera, and the torch follows the open preview.
 */
import {
  askCameraClosed,
  askCameraReady,
  askCameraState,
  askCameraTorch,
  changeAskCamera,
  resetAskCamera,
  setShooter,
  takeShot,
  zoomAskCamera,
} from '@/engine/ask-camera';
import { getSettings, resetSettingsCache } from '@/engine/settings';

const mockApply = jest.fn(async (..._a: unknown[]) => true);
const mockInfo = jest.fn(async (_front: boolean, _lens: string) => ({
  lenses: ['main', 'wide', 'tele'],
  minZoom: 1,
  maxZoom: 8,
  torch: true,
  exposure: true,
  focus: true,
}));
const mockKv = new Map<string, string>();
jest.mock('../modules/sidekick-native', () => ({
  __esModule: true,
  default: {
    askCameraInfo: (front: boolean, lens: string) => mockInfo(front, lens),
    askCameraApply: (...a: unknown[]) => mockApply(...a),
    askCameraFocus: async () => true,
    kvGet: (k: string) => mockKv.get(k) ?? null,
    kvSet: (k: string, v: string) => void mockKv.set(k, v),
  },
}));
jest.mock('@/engine/activity', () => ({ asSidekick: (run: () => unknown) => run() }));

const settle = () => new Promise((r) => setTimeout(r, 0));

beforeEach(() => {
  mockKv.clear();
  resetAskCamera();
  resetSettingsCache();
  mockApply.mockClear();
  mockInfo.mockClear();
});

test('closed: a lens and zoom asked for are kept, saved, and applied when the camera opens', async () => {
  expect(changeAskCamera({ lens: 'wide', zoom: 2 })).toBe('Using the wide camera. Zoom 2×.');
  expect(mockApply).not.toHaveBeenCalled();
  expect(getSettings()).toMatchObject({
    cameraLens: 'back',
    cameraBackLens: 'wide',
    cameraZoom: 2,
  });
  askCameraReady();
  await settle();
  expect(mockInfo).toHaveBeenCalledWith(false, 'wide');
  expect(mockApply).toHaveBeenLastCalledWith(false, 'wide', 2, 0, 3);
});

test('open: zoom and brightness go to the camera at once; fingers zoom inside its range', async () => {
  askCameraReady();
  await settle();
  mockApply.mockClear();
  expect(changeAskCamera({ zoom: 3, exposure: 'brighter' })).toBe('Zoom 3×. Picture brighter.');
  expect(mockApply).toHaveBeenLastCalledWith(false, 'main', 3, 1, 3);
  zoomAskCamera(50);
  expect(askCameraState().setup.zoom).toBe(8);
});

test('the front camera keeps the back lens for later, and has no light', async () => {
  changeAskCamera({ lens: 'tele' });
  changeAskCamera({ lens: 'front' });
  expect(getSettings()).toMatchObject({ cameraLens: 'front', cameraBackLens: 'tele' });
  expect(askCameraState().setup).toMatchObject({ facing: 'front', lens: 'main', zoom: 1 });
});

test('the torch: the open camera’s light; closed, the phone’s own, carried into a camera opened next', async () => {
  expect(askCameraTorch(true)).toBeNull();
  askCameraReady();
  await settle();
  expect(askCameraState().setup.torch).toBe(true);
  expect(askCameraTorch(false)).toBe('Light off.');
  expect(askCameraTorch(null)).toBe('Light on.');
  askCameraClosed();
  expect(askCameraState().setup.torch).toBe(false);
  // Nothing asked since: a camera opened later stays dark.
  askCameraReady();
  await settle();
  expect(askCameraState().setup.torch).toBe(false);
});

test('a shot asked for goes to the screen that holds the camera, when there is one', () => {
  expect(takeShot({ kind: 'photo' })).toBe(false);
  const taken: unknown[] = [];
  setShooter((ask) => taken.push(ask));
  expect(takeShot({ kind: 'video', seconds: 5 })).toBe(true);
  expect(taken).toEqual([{ kind: 'video', seconds: 5 }]);
});
