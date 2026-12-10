import { fireEvent, render, screen } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';

import { askCameraState, resetAskCamera, setAskExposure } from '@/engine/ask-camera';
import {
  BASIC_ABILITIES,
  type CameraAbilities,
  clampZoom,
  DEFAULT_SETUP,
} from '@/engine/ask-camera-logic';
import {
  CAM,
  cameraBoxes,
  clock,
  DOUBLE_TAP_MS,
  exposureAt,
  exposureFrac,
  overlaps,
  PreviewGestures,
  swipeMode,
  zoomPill,
} from '@/engine/camera-ui-logic';
import { AskCameraView } from '@/features/ask/AskCameraView';

jest.mock('../modules/sidekick-native', () => ({
  __esModule: true,
  default: {
    askCameraInfo: jest.fn(async () => null),
    askCameraApply: jest.fn(async () => true),
    askCameraFocus: jest.fn(async () => true),
    kvGet: jest.fn(() => null),
    kvSet: jest.fn(),
  },
}));
jest.mock('expo-camera', () => {
  const { Component } = jest.requireActual('react');
  class CameraView extends Component {
    render() {
      return null;
    }
  }
  return { CameraView };
});

const CAN: CameraAbilities = {
  lenses: ['main', 'wide'],
  minZoom: 0.5,
  maxZoom: 8,
  torch: true,
  exposure: true,
  focus: true,
};
const g = (can = CAN, zoom = 1) =>
  new PreviewGestures(
    () => can,
    () => zoom,
    clampZoom,
  );
const at = (x: number, y: number) => [{ x, y }];
const two = (gap: number) => [
  { x: 100, y: 200 },
  { x: 100 + gap, y: 200 },
];

describe('gestures on the preview', () => {
  it('a tap focuses where it landed', () => {
    const p = g();
    p.start(at(50, 60), 0);
    expect(p.end(100)).toEqual({ kind: 'focus', at: { x: 50, y: 60 } });
  });

  it('a long press or a drag is not a tap', () => {
    const p = g();
    p.start(at(50, 60), 0);
    expect(p.end(900)).toBeNull();
    p.start(at(50, 60), 1000);
    p.move(at(120, 60), 1050);
    expect(p.end(1100)).toBeNull();
  });

  it('two taps close together flip the camera, far apart or slow ones focus', () => {
    const p = g();
    p.start(at(50, 60), 0);
    p.end(50);
    p.start(at(60, 70), 150);
    expect(p.end(200)).toEqual({ kind: 'flip' });
    // The double tap is used up: the next tap focuses again.
    p.start(at(60, 70), 250);
    expect(p.end(300)?.kind).toBe('focus');
    p.start(at(60, 70), 300 + DOUBLE_TAP_MS + 50);
    expect(p.end(300 + DOUBLE_TAP_MS + 100)?.kind).toBe('focus');
    p.start(at(300, 400), 2000);
    p.end(2050);
    p.start(at(60, 70), 2100);
    expect(p.end(2150)?.kind).toBe('focus');
  });

  it('two fingers zoom from where they started, never past the lens limits', () => {
    const p = g(CAN, 1);
    p.start(two(100), 0);
    expect(p.move(two(100), 10)).toBeNull(); // the starting spread
    const out: number[] = [];
    for (let t = 50, gap = 110; gap <= 1000; t += 50, gap += 40) {
      const z = p.move(two(gap), t);
      if (z?.kind === 'zoom') out.push(z.zoom);
    }
    expect(out.length).toBeGreaterThan(5);
    expect(Math.max(...out)).toBeLessThanOrEqual(8);
    expect(out[out.length - 1]).toBeGreaterThan(out[0]);
    // Smooth: no single step jumps more than a notch of the whole range.
    for (let i = 1; i < out.length; i++) expect(Math.abs(out[i] - out[i - 1])).toBeLessThan(3.5);
    // Fingers together: down to the minimum, not under it.
    const q = g(CAN, 1);
    q.start(two(400), 0);
    q.move(two(400), 5);
    let low = 1;
    for (let t = 50, gap = 380; gap > 5; t += 50, gap -= 40) {
      const z = q.move(two(gap), t);
      if (z?.kind === 'zoom') low = z.zoom;
    }
    expect(low).toBeGreaterThanOrEqual(0.5);
    expect(low).toBeLessThan(1);
  });

  it('sends zoom no more often than the camera can take it', () => {
    const p = g();
    p.start(two(100), 0);
    p.move(two(100), 0);
    const sent = [0, 5, 10, 15, 40].map((t) => p.move(two(150), t));
    expect(sent.filter(Boolean).length).toBe(2);
  });

  it('after a pinch, lifting the fingers is not a tap', () => {
    const p = g();
    p.start(two(100), 0);
    p.move(two(100), 0);
    p.move(two(200), 100);
    expect(p.end(150)).toBeNull();
  });
});

describe('the zoom pill', () => {
  it('lists 0.5×, 1× and 2× where the phone has them, in order', () => {
    const pills = zoomPill(DEFAULT_SETUP, CAN);
    expect(pills.map((p) => p.label)).toEqual(['0.5×', '1×', '2×']);
    expect(pills.filter((p) => p.on).map((p) => p.label)).toEqual(['1×']);
  });
  it('shows the live number between two stops, and has none on the front and a lone 1× with one choice', () => {
    const mid = zoomPill({ ...DEFAULT_SETUP, zoom: 1.6 }, CAN);
    expect(mid.find((p) => p.on)?.label).toBe('1.6×');
    expect(zoomPill({ ...DEFAULT_SETUP, facing: 'front' }, CAN)).toEqual([]);
    expect(zoomPill(DEFAULT_SETUP, BASIC_ABILITIES).map((p) => p.label)).toEqual(['1×']);
  });
  it('uses the telephoto where there is one', () => {
    const tele = zoomPill(
      { ...DEFAULT_SETUP, lens: 'tele' },
      { ...CAN, lenses: ['main', 'wide', 'tele'] },
    );
    expect(tele.map((p) => p.key)).toEqual(['wide', 'main', 'tele']);
    expect(tele[2].on).toBe(true);
  });
});

describe('modes, clock and brightness', () => {
  it('a swipe left goes to video, right back to photo, a small move does nothing', () => {
    expect(swipeMode('photo', -60)).toBe('video');
    expect(swipeMode('video', 60)).toBe('photo');
    expect(swipeMode('photo', 60)).toBe('photo');
    expect(swipeMode('photo', -5)).toBe('photo');
  });
  it('shows the recording clock', () => {
    expect(clock(0)).toBe('0:00');
    expect(clock(7400)).toBe('0:07');
    expect(clock(62000)).toBe('1:02');
  });
  it('maps the slider to brightness steps and back', () => {
    expect(exposureAt(0)).toBe(3);
    expect(exposureAt(0.5)).toBe(0);
    expect(exposureAt(1)).toBe(-3);
    expect(exposureAt(9)).toBe(-3);
    for (const s of [-3, -1, 0, 2, 3]) expect(exposureAt(exposureFrac(s))).toBe(s);
  });
});

describe('the layout', () => {
  const sizes: [number, number, number][] = [
    [360, 640, 0],
    [393, 852, 3],
    [412, 915, 4],
  ];
  it.each(sizes)(
    '%i x %i: nothing overlaps, targets are 48 dp, all inside the safe area',
    (w, h, toggles) => {
      const insets = { top: 47, bottom: 34, left: 0, right: 0 };
      const b = cameraBoxes(w, h, insets, toggles + 1);
      const all = [b.close, ...b.right, b.shutter, b.gallery, b.flip, b.modes, b.pill];
      for (let i = 0; i < all.length; i++)
        for (let j = i + 1; j < all.length; j++) expect(overlaps(all[i], all[j])).toBe(false);
      for (const x of [b.close, ...b.right, b.pill, b.modes])
        expect(x.height).toBeGreaterThanOrEqual(CAM.modesH);
      for (const x of [b.close, ...b.right, b.shutter]) {
        expect(x.width).toBeGreaterThanOrEqual(48);
        expect(x.height).toBeGreaterThanOrEqual(48);
      }
      for (const x of all) {
        expect(x.x).toBeGreaterThanOrEqual(insets.left);
        expect(x.x + x.width).toBeLessThanOrEqual(w - insets.right);
        expect(x.y).toBeGreaterThanOrEqual(insets.top);
        expect(x.y + x.height).toBeLessThanOrEqual(h - insets.bottom);
      }
      // The zoom pill clears the shutter by the standard gap.
      expect(b.shutter.y - (b.pill.y + b.pill.height)).toBeGreaterThanOrEqual(CAM.gap);
      // The shutter is the biggest control.
      expect(b.shutter.width).toBeGreaterThan(b.flip.width);
    },
  );
  it('the top bar fits five buttons on the narrowest phone with gaps between them', () => {
    const b = cameraBoxes(320, 568, { top: 24, bottom: 0, left: 0, right: 0 }, 4);
    const all = [b.close, ...b.right];
    for (let i = 0; i < all.length; i++)
      for (let j = i + 1; j < all.length; j++) expect(overlaps(all[i], all[j])).toBe(false);
    expect(
      Math.min(...b.right.map((r) => r.x)) - (b.close.x + b.close.width),
    ).toBeGreaterThanOrEqual(CAM.gap);
  });
});

const props = {
  onReady: jest.fn(),
  mute: false,
  count: null,
  filming: false,
  capturing: false,
  onClose: jest.fn(),
  onShutter: jest.fn(),
  onShutterHold: jest.fn(),
  onShutterRelease: jest.fn(),
  onGallery: jest.fn(),
  review: null,
  onUse: jest.fn(),
  onRetake: jest.fn(),
};

describe('the screen', () => {
  beforeEach(() => {
    resetAskCamera();
    jest.clearAllMocks();
  });

  it('has the controls where a camera app has them, each labelled', async () => {
    await render(<AskCameraView {...props} />);
    for (const label of [
      'Close camera',
      'Flash off',
      'Self-timer off',
      'Grid lines',
      'Light',
      'Take photo',
      'Choose from the gallery',
      'Use the front camera',
      'Photo mode',
      'Video mode',
    ])
      expect(screen.getByLabelText(label)).toBeTruthy();
    // Text buttons are not in a row: the modes row is the only text, and it is a selector.
    expect(screen.queryByLabelText('Film a short video')).toBeNull();
  });

  it('gives the secondary buttons one translucent round look at 48 dp, and the shutter its own', async () => {
    await render(<AskCameraView {...props} />);
    const close = StyleSheet.flatten(screen.getByLabelText('Close camera').props.style);
    expect(close.width).toBe(48);
    expect(close.height).toBe(48);
    expect(close.borderRadius).toBe(999);
    expect(close.backgroundColor).toMatch(/rgba/);
    const flip = StyleSheet.flatten(screen.getByLabelText('Use the front camera').props.style);
    expect(flip.backgroundColor).toBe(close.backgroundColor);
    const shutter = StyleSheet.flatten(screen.getByLabelText('Take photo').props.style);
    expect(shutter.width).toBe(CAM.shutter);
    expect(shutter.width).toBeGreaterThan(close.width);
    const gallery = StyleSheet.flatten(
      screen.getByLabelText('Choose from the gallery').props.style,
    );
    expect(gallery.width).toBeGreaterThanOrEqual(48);
  });

  it('presses reach the screen', async () => {
    await render(<AskCameraView {...props} />);
    await fireEvent.press(screen.getByLabelText('Take photo'));
    await fireEvent.press(screen.getByLabelText('Close camera'));
    await fireEvent.press(screen.getByLabelText('Choose from the gallery'));
    expect(props.onShutter).toHaveBeenCalled();
    expect(props.onClose).toHaveBeenCalled();
    expect(props.onGallery).toHaveBeenCalled();
  });

  it('modes: Video changes what the shutter says; filming shows the clock and hides the rest', async () => {
    const { rerender } = await render(<AskCameraView {...props} />);
    await fireEvent.press(screen.getByLabelText('Video mode'));
    expect(askCameraState().setup.shot).toBe('video');
    expect(await screen.findByLabelText('Start filming')).toBeTruthy();
    await rerender(<AskCameraView {...props} filming />);
    expect(screen.getByLabelText('Stop filming')).toBeTruthy();
    expect(screen.getByTestId('rec-clock')).toBeTruthy();
    expect(screen.queryByLabelText('Flash off')).toBeNull();
    expect(screen.queryByLabelText('Use the front camera')).toBeNull();
    expect(screen.queryByTestId('modes')).toBeNull();
  });

  it('the grid toggles, and stays off the review', async () => {
    const { rerender } = await render(<AskCameraView {...props} />);
    expect(screen.queryByTestId('camera-grid')).toBeNull();
    await fireEvent.press(screen.getByLabelText('Grid lines'));
    expect(screen.getByTestId('camera-grid')).toBeTruthy();
    await rerender(<AskCameraView {...props} review="/cache/shot.jpg" />);
    expect(screen.queryByTestId('camera-grid')).toBeNull();
  });

  it('review: the two buttons have equal weight on one baseline, and the photo is not under them', async () => {
    await render(<AskCameraView {...props} review="/cache/shot.jpg" />);
    const retake = StyleSheet.flatten(screen.getByLabelText('Retake').props.style);
    const use = StyleSheet.flatten(screen.getByLabelText('Use photo').props.style);
    expect(retake.height).toBe(use.height);
    expect(retake.flex).toBe(use.flex);
    expect(retake.borderWidth).toBeGreaterThan(0);
    expect(use.backgroundColor).toBeTruthy();
    const photo = StyleSheet.flatten(screen.getByLabelText('The photo you took').props.style);
    expect(photo.flex).toBe(1);
    expect(photo.position).toBeUndefined();
    expect(
      StyleSheet.flatten(screen.getByTestId('review-bar').props.style).backgroundColor,
    ).toBeTruthy();
    // The close button stays above the review.
    expect(screen.getByLabelText('Close camera')).toBeTruthy();
  });

  it('shows a lone 1× zoom pill on a single-lens camera', async () => {
    await render(<AskCameraView {...props} />);
    expect(screen.getByTestId('zoom-pill')).toBeTruthy();
    expect(screen.getByLabelText('Zoom 1×')).toBeTruthy();
  });

  it('review: Use photo and Retake, with no shutter under it', async () => {
    await render(<AskCameraView {...props} review="/cache/shot.jpg" />);
    expect(screen.queryByLabelText('Take photo')).toBeNull();
    await fireEvent.press(screen.getByLabelText('Retake'));
    await fireEvent.press(screen.getByLabelText('Use photo'));
    expect(props.onRetake).toHaveBeenCalled();
    expect(props.onUse).toHaveBeenCalled();
  });

  it('exposure steps stay within -3 to 3', () => {
    setAskExposure(9);
    expect(askCameraState().setup.exposure).toBe(3);
    setAskExposure(-9);
    expect(askCameraState().setup.exposure).toBe(-3);
  });
});
