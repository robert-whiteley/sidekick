import { heardAround, linesAround, markAlive, pickWakeFrames } from '@/engine/live-context-logic';

jest.mock('../modules/sidekick-native', () => ({ __esModule: true, default: {} }));
jest.mock('@/memory/store', () => ({ listSpeakers: jest.fn(async () => []) }));
jest.mock('@/engine/live-camera', () => ({ liveCameraOn: () => true }));

const f = (at: number) => ({ at, path: `/f/${at}.jpg` });

describe('picking the pictures for a question', () => {
  test('the newest ones from the moment of asking or just before, oldest first', () => {
    const frames = [f(1000), f(2000), f(3000), f(4000), f(9000)];
    expect(pickWakeFrames(frames, 4200, 2).map((x) => x.at)).toEqual([3000, 4000]);
    // The answer started much later and the scene changed: those frames are not used.
    expect(pickWakeFrames(frames, 4200, 3).map((x) => x.at)).toEqual([2000, 3000, 4000]);
  });

  test('a frame a hair after the mark still counts as then', () => {
    expect(pickWakeFrames([f(1000), f(5200)], 5000, 1).map((x) => x.at)).toEqual([5200]);
    expect(pickWakeFrames([f(1000), f(7000)], 5000, 1).map((x) => x.at)).toEqual([1000]);
  });

  test('none from before: the nearest in time stand in; duplicates and empty are handled', () => {
    expect(pickWakeFrames([f(9000), f(12_000), f(30_000)], 5000, 2).map((x) => x.at)).toEqual([
      9000, 12_000,
    ]);
    expect(pickWakeFrames([], 5000, 3)).toEqual([]);
    expect(pickWakeFrames([f(1)], 5000, 0)).toEqual([]);
    expect(pickWakeFrames([f(1), f(1), f(2)], 5000, 5)).toHaveLength(2);
  });
});

describe('the words said around the question', () => {
  const line = (at: number, text: string, extra = {}) => ({
    at,
    text,
    saved: true,
    isOwner: false,
    speakerId: 2,
    ...extra,
  });
  const name = (l: { isOwner: boolean; speakerId: number | null }) =>
    l.isOwner ? 'You' : l.speakerId == null ? null : 'Sam';

  test('only lines within 30 s, only kept ones, oldest first, with who said them', () => {
    const lines = [
      line(120_000, 'far away'),
      line(70_000, 'before', { isOwner: true, speakerId: null }),
      line(82_000, 'unsaved bystander', { saved: false }),
      line(95_000, 'after', { speakerId: 2 }),
      line(80_000, '   '),
    ];
    const got = linesAround(lines, 75_000, name);
    expect(got).toEqual([
      { at: 70_000, speaker: 'You', text: 'before' },
      { at: 95_000, speaker: 'Sam', text: 'after' },
    ]);
  });

  test('prompt lines say how long before the question, drop the oldest when long, say nothing when empty', () => {
    const lines = [
      { at: 88_000, speaker: 'You', text: 'buy oat milk' },
      { at: 99_000, speaker: null, text: 'ok' },
      { at: 103_000, speaker: 'Sam', text: 'later' },
    ];
    expect(heardAround(lines, 100_000)).toBe(
      '- 12 s before, You: buy oat milk\n- then: ok\n- 3 s after, Sam: later',
    );
    const long = Array.from({ length: 30 }, (_, i) => ({
      at: 100_000 - i * 1000,
      speaker: 'You',
      text: `line number ${i} with some words`,
    })).reverse();
    const out = heardAround(long, 100_000, 200);
    expect(out.length).toBeLessThanOrEqual(200);
    expect(out).toContain('line number 0');
    expect(out).not.toContain('line number 29');
    expect(heardAround([], 1)).toBe('');
  });

  test('a mark is alive for a minute and a half', () => {
    expect(markAlive(1000, 1000 + 89_000)).toBe(true);
    expect(markAlive(1000, 1000 + 91_000)).toBe(false);
  });
});

describe('marking an ask', () => {
  // Loaded after the mocks so the native module is the empty stand-in.
  const ctx = () =>
    jest.requireActual<typeof import('@/engine/live-context')>('@/engine/live-context');
  const baseDeps = (over = {}) => ({
    now: () => 10_000,
    frameWindow: () => 2,
    framesNear: jest.fn(async () => [f(5000), f(8000), f(9800), f(14_000)]),
    framesNow: jest.fn(async () => [f(9500), f(9900)]),
    mark: jest.fn(),
    lines: () => [
      { at: 7000, text: 'what is this', saved: true, isOwner: true, speakerId: null },
      { at: 9000, text: 'shh', saved: false, isOwner: false, speakerId: 4 },
    ],
    speaker: async (l: { isOwner: boolean }) => (l.isOwner ? 'You' : 'Sam'),
    ...over,
  });

  afterEach(() => ctx().endAsk());

  test('the frames are from when it was asked, fetched at once, not when the answer starts', async () => {
    const d = baseDeps();
    ctx().markAsk(10_000, d);
    expect(d.mark).toHaveBeenCalledWith(10_000);
    expect(d.framesNear).toHaveBeenCalledWith(10_000, 2);
    // The answer comes much later, but the mark's own time is used.
    const c = await ctx().askContext({ ...d, now: () => 40_000 });
    expect(c?.frames.map((x) => x.at)).toEqual([8000, 9800]);
    expect(c?.lines).toEqual([{ at: 7000, speaker: 'You', text: 'what is this' }]);
    expect(c?.heard).toBe('- 3 s before, You: what is this');
    expect(await ctx().askFramePath({ ...d, now: () => 40_000 })).toBe('/f/9800.jpg');
  });

  test('a typed question marks the moment it is sent and drops an older wake mark', async () => {
    const d = baseDeps();
    ctx().markAsk(2_000, d); // a wake word heard earlier
    ctx().markTypedAsk(10_000, d);
    expect(ctx().askMarkedAt()).toBe(10_000);
    expect(d.mark).toHaveBeenLastCalledWith(10_000);
    // The camera's newest frames at the send, not ones "around" it filled from older frames
    // (a typed question after a bare wake word missed the sign in view, Pixel 5, 7 Dec).
    expect(d.framesNow).toHaveBeenCalledWith(2);
    // The answer starts 8 s later: the pictures are still the ones fetched for the send.
    const c = await ctx().askContext({ ...d, now: () => 18_000 });
    expect(c?.at).toBe(10_000);
    expect(c?.frames.map((x) => x.at)).toEqual([9500, 9900]);
    expect(await ctx().askFramePath({ ...d, now: () => 18_000 })).toBe('/f/9900.jpg');
  });

  test('nothing marked, a stale mark or a finished ask gives nothing', async () => {
    const d = baseDeps();
    expect(await ctx().askContext(d)).toBeNull();
    ctx().markAsk(10_000, d);
    expect(await ctx().askContext({ ...d, now: () => 10_000 + 120_000 })).toBeNull();
    ctx().endAsk();
    expect(await ctx().askContext(d)).toBeNull();
    expect(await ctx().askFramePath(d)).toBeNull();
  });

  test('the camera failing gives an ask with no pictures, not an error', async () => {
    const d = baseDeps({
      framesNear: jest.fn(async () => {
        throw new Error('camera gone');
      }),
    });
    ctx().markAsk(10_000, d);
    const c = await ctx().askContext(d);
    expect(c?.frames).toEqual([]);
    expect(await ctx().askFramePath(d)).toBeNull();
  });
});
