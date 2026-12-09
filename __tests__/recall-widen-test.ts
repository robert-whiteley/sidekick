import { recallContext, type RecallDeps } from '@/memory/recall';
import { lookArgs } from '@/memory/recall-logic';
import type { FrameHit } from '@/memory/frames';

jest.mock('../modules/sidekick-native', () => ({ __esModule: true, default: {} }));
jest.mock('@/engine/downloads', () => ({ isDownloaded: () => false, modelPath: () => '' }));
jest.mock('@/engine/llm', () => ({ askLlm: jest.fn() }));
jest.mock('@/engine/settings', () => ({ getSettings: () => ({}) }));
jest.mock('@/memory/db', () => ({ EMBED_DIMS: 256, getDb: jest.fn() }));
jest.mock('@/memory/frames', () => ({ ingestFrames: async () => 0 }));

const DAY = 86_400_000;
const now = new Date(2026, 11, 8, 15, 0, 0);
// A crowd of alike frames over the last month, and one train frame three days ago.
const crowd: FrameHit[] = Array.from({ length: 60 }, (_, i) => ({
  id: i + 1,
  at: now.getTime() - (i + 1) * 0.45 * DAY,
  sim: 0.1 + (i % 5) * 0.004,
  path: `/f/${i + 1}.jpg`,
  text: '',
}));
const train: FrameHit = {
  id: 500,
  at: new Date(2026, 11, 5, 10).getTime(),
  sim: 0.7,
  path: '/f/train.jpg',
  text: '',
};
const inWin = (hits: FrameHit[], w: { from: number; to: number } | null) =>
  hits.filter((h) => !w || (h.at >= w.from && h.at < w.to));

const deps = (over: Partial<RecallDeps> = {}): RecallDeps => ({
  embed: async () => [1, 0],
  embedFast: async () => [1, 0],
  nearest: async (_q, w) => inWin([...crowd, train], w),
  nearestFast: async (_q, w) => inWin([...crowd, train], w),
  between: async () => [],
  around: async () => [],
  latest: () => [],
  readText: async () => '',
  hasVideo: async () => false,
  anyFrames: async () => true,
  look: jest.fn(async () => 'No'),
  frameWindow: () => 3,
  now: () => now,
  ...over,
});
const ask = lookArgs({ earlier: true, thing: 'train', when: 'today' });

test('nothing today: the window widens in code and the answer is told so', async () => {
  const plan = jest.fn();
  const r = await recallContext('latest photo of a train today', ask, deps({ plan }));
  expect(r.none).toBeUndefined();
  expect(r.media?.at).toBe(train.at);
  expect(r.promptPart).toContain('nothing today');
  expect(r.promptPart).toContain('5 Dec');
  expect(plan).not.toHaveBeenCalled();
});

test('retry off: the look as it was, nothing today', async () => {
  const r = await recallContext('latest photo of a train today', ask, deps(), undefined, {
    retry: false,
  });
  expect(r.none).toBe('matched');
});

test('another way to say it: the model chooses, and the frames are searched again', async () => {
  const plan = jest.fn(async () => '1 locomotive');
  const d = deps({ plan });
  // The first words find nothing anywhere; the rephrased ones do.
  let q = '';
  d.embed = async (t) => ((q = t), [1, 0]);
  d.embedFast = async (t) => ((q = t), [1, 0]);
  d.nearest = async (_v, w) => inWin(q === 'locomotive' ? [...crowd, train] : crowd, w);
  d.nearestFast = d.nearest;
  const r = await recallContext(
    'latest photo of a train',
    lookArgs({ earlier: true, thing: 'train' }),
    d,
  );
  expect(plan).toHaveBeenCalledTimes(1);
  expect(r.none).toBeUndefined();
  expect(r.promptPart).toContain('locomotive');
});

test('another place: the phone’s gallery, when the model says so', async () => {
  const plan = jest.fn(async () => '2 train');
  const gallery = jest.fn(async () => ({ path: '/g/train.jpg', at: train.at, strong: true }));
  const look = jest.fn(async (p: string) => (p.startsWith('/g/') ? 'Yes' : 'No'));
  const d = deps({
    plan,
    gallery,
    look,
    nearest: async () => crowd,
    nearestFast: async () => crowd,
  });
  const r = await recallContext(
    'latest photo of a train',
    lookArgs({ earlier: true, thing: 'train' }),
    d,
  );
  expect(r.images).toEqual(['/g/train.jpg']);
  expect(r.promptPart).toContain('not in what the camera kept');
});

test('a gallery photo from other words that the look does not confirm is not shown', async () => {
  const plan = jest.fn(async () => 'train');
  const gallery = jest.fn(async () => ({ path: '/g/x.jpg', at: train.at, strong: true }));
  const look = jest.fn(async () => 'No');
  const d = deps({
    plan,
    gallery,
    look,
    nearest: async () => crowd,
    nearestFast: async () => crowd,
  });
  const r = await recallContext(
    'latest photo of a train',
    lookArgs({ earlier: true, thing: 'train' }),
    d,
  );
  expect(r.none).toBe('matched');
  expect(r.images ?? []).not.toContain('/g/x.jpg');
});

test('nothing anywhere: it says so, with what was tried, and shows no invented match', async () => {
  const plan = jest.fn(async () => '3');
  const d = deps({ plan, nearest: async () => crowd, nearestFast: async () => crowd });
  const r = await recallContext(
    'latest photo of a unicorn',
    lookArgs({ earlier: true, thing: 'unicorn', when: 'today' }),
    d,
  );
  expect(r.none).toBe('matched');
  expect(r.promptPart).toContain('Nothing matched');
  expect(r.refs).toEqual([]);
});

test('model checks in a wider look stay inside the budget', async () => {
  const look = jest.fn(async () => 'No');
  const plan = jest.fn(async () => '1 another');
  const d = deps({ plan, look, nearest: async () => crowd, nearestFast: async () => crowd });
  await recallContext('x', lookArgs({ earlier: true, thing: 'zzz', when: 'today' }), d);
  expect(plan.mock.calls.length + look.mock.calls.length).toBeLessThanOrEqual(2 + 3);
  expect(plan.mock.calls.length).toBeLessThanOrEqual(2);
});
