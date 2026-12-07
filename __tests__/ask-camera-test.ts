/**
 * Sidekick's own camera, changed by its buttons and by asking (ask-camera-logic.ts): lens, zoom,
 * light, brightness, self-timer.
 */
import {
  BASIC_ABILITIES,
  type CameraAbilities,
  cameraAskFor,
  clampZoom,
  clipName,
  clipSeconds,
  countdown,
  DEFAULT_SETUP,
  liveLens,
  MAX_CLIP_S,
  MAX_TIMER_S,
  nextFlash,
  nextTimer,
  pinchZoom,
  planCamera,
  settle,
  zoomAsk,
  zoomLabel,
  zoomStops,
} from '@/engine/ask-camera-logic';

/** A phone with all three back lenses. */
const FULL: CameraAbilities = {
  lenses: ['main', 'wide', 'tele'],
  minZoom: 1,
  maxZoom: 8,
  torch: true,
  exposure: true,
  focus: true,
};
/** One back lens, digital zoom only. */
const PLAIN: CameraAbilities = { ...FULL, lenses: ['main'], maxZoom: 4 };

describe('a change asked for', () => {
  test('several things in one ask all happen: wide camera, light on', () => {
    const r = planCamera(DEFAULT_SETUP, FULL, { lens: 'wide', torch: true });
    expect(r?.setup).toMatchObject({ facing: 'back', lens: 'wide', zoom: 1, torch: true });
    expect(r?.reply).toBe('Using the wide camera. Light on.');
  });

  test('a side: front, back, or the other one; the front has no light', () => {
    const lit = { ...DEFAULT_SETUP, torch: true, lens: 'tele' as const, zoom: 2 };
    const front = planCamera(lit, FULL, { lens: 'front' });
    expect(front?.setup).toMatchObject({ facing: 'front', lens: 'main', zoom: 1, torch: false });
    expect(planCamera(front!.setup, FULL, { lens: 'flip' })?.setup.facing).toBe('back');
    expect(planCamera(front!.setup, FULL, { torch: true })?.reply).toBe(
      'The front camera has no light.',
    );
  });

  test('a lens the phone lacks is said plainly and nothing changes', () => {
    const r = planCamera(DEFAULT_SETUP, PLAIN, { lens: 'tele' });
    expect(r?.setup).toEqual(DEFAULT_SETUP);
    expect(r?.reply).toContain('no telephoto camera');
  });

  test('macro: the wide lens where there is one, else move closer', () => {
    expect(planCamera(DEFAULT_SETUP, FULL, { lens: 'macro' })?.setup.lens).toBe('wide');
    const none = planCamera(DEFAULT_SETUP, PLAIN, { lens: 'macro' });
    expect(none?.setup.lens).toBe('main');
    expect(none?.reply).toContain('Move closer');
  });

  test('zoom: a factor, a step, back to 1×; kept inside what the lens can do', () => {
    expect(planCamera(DEFAULT_SETUP, FULL, { zoom: 3 })?.setup.zoom).toBe(3);
    const far = planCamera(DEFAULT_SETUP, PLAIN, { zoom: 10 });
    expect(far?.setup.zoom).toBe(4);
    expect(far?.reply).toBe('Zoom 4×, as far as this lens goes.');
    const two = planCamera(DEFAULT_SETUP, FULL, { zoom: 'in' })!.setup;
    expect(two.zoom).toBe(2);
    expect(planCamera(two, FULL, { zoom: 'out' })?.setup.zoom).toBe(1);
    expect(planCamera({ ...two, zoom: 5 }, FULL, { zoom: 'reset' })?.setup.zoom).toBe(1);
  });

  test('a lens and a zoom together: the zoom is on top of the new lens', () => {
    const r = planCamera({ ...DEFAULT_SETUP, zoom: 4 }, FULL, { lens: 'tele', zoom: 2 });
    expect(r?.setup).toMatchObject({ lens: 'tele', zoom: 2 });
  });

  test('while the camera is closed the ask is kept, and fitted when it opens', () => {
    const r = planCamera(DEFAULT_SETUP, null, { lens: 'tele', zoom: 20, torch: true });
    expect(r?.setup).toMatchObject({ lens: 'tele', zoom: 20, torch: true });
    expect(settle(r!.setup, PLAIN)).toMatchObject({ lens: 'main', zoom: 4, torch: true });
    expect(settle({ ...r!.setup, facing: 'front' }, FULL).torch).toBe(false);
  });

  test('brightness steps either way, stops at the end, and goes back to normal', () => {
    let s = DEFAULT_SETUP;
    for (let i = 0; i < 3; i++) s = planCamera(s, FULL, { exposure: 'brighter' })!.setup;
    expect(s.exposure).toBe(3);
    expect(planCamera(s, FULL, { exposure: 'brighter' })?.reply).toBe(
      'Already as bright as it goes.',
    );
    expect(planCamera(s, FULL, { exposure: 'normal' })?.setup.exposure).toBe(0);
    expect(planCamera(s, { ...FULL, exposure: false }, { exposure: 'darker' })?.setup).toEqual(s);
  });

  test('flash and self-timer', () => {
    expect(planCamera(DEFAULT_SETUP, FULL, { flash: 'auto' })?.setup.flash).toBe('auto');
    expect(planCamera(DEFAULT_SETUP, FULL, { timer: 5 })?.reply).toBe('Self-timer 5 seconds.');
    expect(planCamera(DEFAULT_SETUP, FULL, { timer: 500 })?.setup.timer).toBe(MAX_TIMER_S);
    expect(planCamera({ ...DEFAULT_SETUP, timer: 5 }, FULL, { timer: 0 })?.reply).toBe(
      'Self-timer off.',
    );
  });

  test('nothing asked: nothing to do', () => {
    expect(planCamera(DEFAULT_SETUP, FULL, {})).toBeNull();
  });
});

describe('zoom by hand', () => {
  test('pinch: the zoom when the fingers touched times how far they spread', () => {
    expect(pinchZoom(1, 100, 250, FULL)).toBe(2.5);
    expect(pinchZoom(2, 100, 10, FULL)).toBe(1);
    expect(pinchZoom(2, 100, 5000, FULL)).toBe(8);
    expect(pinchZoom(2, 0, 100, FULL)).toBe(2);
  });

  test('buttons: each lens the phone has; one lens gets 1× and 2×; the front none', () => {
    expect(zoomStops(DEFAULT_SETUP, FULL).map((s) => s.label)).toEqual(['Wide', '1×', 'Tele']);
    expect(zoomStops(DEFAULT_SETUP, FULL).find((s) => s.on)?.label).toBe('1×');
    expect(zoomStops(DEFAULT_SETUP, PLAIN).map((s) => s.label)).toEqual(['1×', '2×']);
    expect(zoomStops({ ...DEFAULT_SETUP, facing: 'front' }, FULL)).toEqual([]);
    expect(zoomStops(DEFAULT_SETUP, BASIC_ABILITIES)).toEqual([]);
  });

  test('labels and limits', () => {
    expect(zoomLabel(0.5)).toBe('0.5×');
    expect(zoomLabel(3)).toBe('3×');
    expect(clampZoom(NaN, FULL)).toBe(1);
  });
});

test('the zoom the router gives: a number, "3x", or a direction', () => {
  expect(zoomAsk(3)).toBe(3);
  expect(zoomAsk('3x')).toBe(3);
  expect(zoomAsk('2.5')).toBe(2.5);
  expect(zoomAsk(' In ')).toBe('in');
  expect(zoomAsk('reset')).toBe('reset');
  expect(zoomAsk('lots')).toBeUndefined();
  expect(zoomAsk(-1)).toBeUndefined();
});

test('a clip is 2 to 30 seconds, 10 when none is asked; the countdown counts whole seconds', () => {
  expect(clipSeconds(undefined)).toBe(10);
  expect(clipSeconds(1)).toBe(2);
  expect(clipSeconds(120)).toBe(MAX_CLIP_S);
  expect(countdown(3, 0)).toBe(3);
  expect(countdown(3, 2100)).toBe(1);
  expect(countdown(3, 3000)).toBe(0);
});

test('the router’s camera_setting arguments become one change; junk is left out', () => {
  expect(
    cameraAskFor({ lens: 'Wide', zoom: '3x', flash: 'auto', brightness: 'darker', timer: 5 }),
  ).toEqual({ lens: 'wide', zoom: 3, flash: 'auto', exposure: 'darker', timer: 5 });
  expect(cameraAskFor({ lens: 'fisheye', zoom: 'far', flash: 'strobe', frames: 'more' })).toEqual(
    {},
  );
});

test('the live camera films through the saved side and lens', () => {
  expect(liveLens({ cameraLens: 'back' })).toBe('back');
  expect(liveLens({ cameraLens: 'back', cameraBackLens: 'tele' })).toBe('tele');
  expect(liveLens({ cameraLens: 'front', cameraBackLens: 'wide' })).toBe('front');
});

test('the flash and self-timer buttons step round; a clip is named by when it was filmed', () => {
  expect([nextFlash('off'), nextFlash('auto'), nextFlash('on')]).toEqual(['auto', 'on', 'off']);
  expect([nextTimer(0), nextTimer(3), nextTimer(10)]).toEqual([3, 10, 0]);
  expect(clipName(new Date(2026, 11, 5, 14, 3))).toBe('Clip 5 Dec 14.03.mp4');
});
