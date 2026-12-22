import {
  cameraConfigFor,
  cameraNotice,
  liveShown,
  cameraStartTook,
  iphoneCameraConfig,
  nextWatchFrame,
  REFEED_MS,
  sceneMotion,
  unchangedSinceFed,
} from '@/engine/camera-logic';

test('settings become the camera config', () => {
  expect(cameraConfigFor({ fps: 2, imageDetail: 'medium', videoKeepHours: 48 })).toEqual({
    source: 'auto',
    lens: 'back',
    zoom: 1,
    sampleFps: 2,
    videoHeight: 720,
    keepVideoHours: 48,
    whileLocked: true,
  });
  expect(cameraConfigFor({ fps: 1, imageDetail: 'low', videoKeepHours: 24 }).videoHeight).toBe(480);
  expect(
    cameraConfigFor({ fps: 1, imageDetail: 'low', videoKeepHours: 24 }, true, 'front').lens,
  ).toBe('front');
  // A lens on the back and the zoom on top of it, as chosen in Sidekick's camera.
  expect(
    cameraConfigFor({ fps: 1, imageDetail: 'low', videoKeepHours: 24 }, true, 'wide', 2),
  ).toMatchObject({ lens: 'wide', zoom: 2 });
});

test('throttle and lost events in plain words', () => {
  const base = { kind: 'throttle', from: 2, videoFrom: 10, videoTo: 10, paused: false } as const;
  expect(cameraNotice({ ...base, to: 1, reason: 'heat', tempC: 44, batteryPct: 80 })?.text).toBe(
    'Phone is hot: camera slowed to 1 frame a second.',
  );
  expect(
    cameraNotice({ ...base, to: 0.5, videoTo: 0, reason: 'battery', tempC: null, batteryPct: 15 })
      ?.text,
  ).toBe('Battery is low: camera slowed to 1 frame every 2 seconds, video recording paused.');
  expect(
    cameraNotice({ ...base, to: 0, paused: true, reason: 'heat', tempC: 48, batteryPct: 80 })?.text,
  ).toMatch(/paused/);
  expect(cameraNotice({ ...base, to: 2, reason: null, tempC: null, batteryPct: 80 })?.text).toBe(
    'Camera back to normal speed.',
  );
  expect(cameraNotice({ kind: 'lost', reason: 'usb', fallback: 'phone' })?.text).toMatch(
    /unplugged/,
  );
  expect(cameraNotice({ kind: 'lost', reason: 'usb no picture', fallback: 'phone' })?.text).toMatch(
    /sends no picture.*phone camera/,
  );
  expect(cameraNotice({ kind: 'status', running: true })).toBeNull();
});

test('the camera keeps filming while locked unless turned off', () => {
  expect(cameraConfigFor({ fps: 2, imageDetail: 'medium', videoKeepHours: 48 }).whileLocked).toBe(
    true,
  );
  expect(
    cameraConfigFor({ fps: 2, imageDetail: 'medium', videoKeepHours: 48 }, false).whileLocked,
  ).toBe(false);
});

test('a start asked for in the background only counts if the camera really runs', () => {
  expect(cameraStartTook(true, false, true)).toBe(true); // visible: the service starts a moment later
  expect(cameraStartTook(true, true, false)).toBe(true);
  expect(cameraStartTook(true, false, false)).toBe(false); // refused by Android while locked
  expect(cameraStartTook(false, true, true)).toBe(false);
});

test('the iPhone camera samples small frames, films nothing, and keeps keyframes as memories', () => {
  expect(iphoneCameraConfig()).toEqual({
    source: 'phone',
    lens: 'back',
    sampleFps: 2,
    keyframeEdge: 1024,
    liveFrames: 4,
    keepFrames: true,
  });
  expect(iphoneCameraConfig('front').lens).toBe('front');
  // Off the record: nothing new is kept.
  expect(iphoneCameraConfig('back', false).keepFrames).toBe(false);
  expect(iphoneCameraConfig()).not.toHaveProperty('keepVideoHours');
});

test('a watch gets each frame once, and none when the camera saw nothing new', () => {
  const frames = [
    { at: 1000, path: 'a' },
    { at: 1500, path: 'b' },
  ];
  expect(nextWatchFrame(frames, 0)).toEqual({ at: 1500, path: 'b' });
  expect(nextWatchFrame(frames, 1500)).toBeNull();
  expect(nextWatchFrame([], 0)).toBeNull(); // Live off, or the app was in the background
});

test('a frame that did not change is not handed to the watches again (skip before the model)', () => {
  const a = [0.1, 0.2, 0.3, 0.4];
  expect(sceneMotion(a, a)).toBe(0);
  expect(sceneMotion(a, [0.1, 0.2, 0.3, 0.6])).toBeCloseTo(0.25);
  expect(sceneMotion(a, undefined)).toBeNull();
  expect(sceneMotion(a, [0.1])).toBeNull();
  const last = { at: 1000, sig: a };
  expect(unchangedSinceFed({ at: 3000, sig: a }, last)).toBe(true);
  // One cell of four moved a little: a new scene.
  expect(unchangedSinceFed({ at: 3000, sig: [0.1, 0.2, 0.3, 0.45] }, last)).toBe(false);
  // Unchanged but long enough ago: handed over again.
  expect(unchangedSinceFed({ at: 1000 + REFEED_MS, sig: a }, last)).toBe(false);
  // No grid to compare, or nothing handed over yet: never left out.
  expect(unchangedSinceFed({ at: 3000 }, last)).toBe(false);
  expect(unchangedSinceFed({ at: 3000, sig: a }, null)).toBe(false);
});

test('the low-power profile: 480p at 600 kbit/s, at most a frame a second', () => {
  const t = { fps: 2, imageDetail: 'high' as const, videoKeepHours: 48 };
  expect(cameraConfigFor(t)).not.toHaveProperty('lowPower');
  const low = cameraConfigFor(t, true, 'back', 1, true);
  expect(low).toMatchObject({
    videoHeight: 480,
    videoBitrate: 600_000,
    sampleFps: 1,
    lowPower: true,
  });
  // 600 kbit/s for an hour is about 0.27 GB (the storage estimate's 480p rate).
  expect(((600_000 / 8) * 3600) / 1e9).toBeCloseTo(0.27, 2);
  // A slower phone's own rate is kept when it is already below one a second.
  expect(cameraConfigFor({ ...t, fps: 0.5 }, true, 'back', 1, true).sampleFps).toBe(0.5);
});

test('the live camera is shown as on only once a frame came (Android); a failed open says so', () => {
  // Started, the device not open yet: not on.
  expect(liveShown({ running: true }, 0, true)).toBe(false);
  // The first frame came.
  expect(liveShown({ running: true, seeing: true }, 1, true)).toBe(true);
  expect(liveShown({ running: true }, 12, true)).toBe(true);
  expect(liveShown({ running: false, seeing: true }, 12, true)).toBe(false);
  // iPhone: as before, on when running.
  expect(liveShown({ running: true }, 0, false)).toBe(true);
  expect(
    cameraNotice({ kind: 'lost', reason: 'open failed: camera unavailable: error 3' })?.text,
  ).toMatch(/could not start.*Seeing is off/);
});
