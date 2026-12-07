import { recallContext, type RecallDeps } from '@/memory/recall';
import { lookArgs } from '@/memory/recall-logic';

jest.mock('../modules/sidekick-native', () => ({ __esModule: true, default: {} }));
jest.mock('@/engine/downloads', () => ({ isDownloaded: () => false, modelPath: () => '' }));
jest.mock('@/engine/llm', () => ({ askLlm: jest.fn() }));
jest.mock('@/engine/settings', () => ({ getSettings: () => ({}) }));
jest.mock('@/memory/db', () => ({ EMBED_DIMS: 256, getDb: jest.fn() }));
jest.mock('@/memory/frames', () => ({ ingestFrames: async () => 0 }));

const now = new Date(2026, 10, 25, 14, 9, 41);
const frame = { id: 7, at: now.getTime() - 45_000, sim: 0, path: '/f/7.jpg', text: '' };

const deps = (over: Partial<RecallDeps> = {}): RecallDeps => ({
  embed: jest.fn(async () => [1, 0]),
  nearest: async () => [],
  between: async () => [frame],
  around: async () => [],
  latest: () => [],
  readText: async () => '',
  hasVideo: async () => true,
  look: jest.fn(async () => 'No'),
  frameWindow: () => 3,
  now: () => now,
  ...over,
});

test('"what did I see a minute ago" browses that minute without a search or a check', async () => {
  const d = deps();
  const r = await recallContext(
    'what did I see a minute ago?',
    lookArgs({ earlier: true, when: 'a minute ago' }),
    d,
  );
  expect(d.embed).not.toHaveBeenCalled();
  expect(d.look).not.toHaveBeenCalled();
  expect(r.images).toEqual(['/f/7.jpg']);
  expect(r.media).toEqual({ kind: 'photo', at: frame.at, path: '/f/7.jpg' });
  expect(r.modelQuestion).toContain('my camera saw at 14:08');
});

// A short video's store: the keys are in most frames, so no frame stands out from the crowd.
const crowd = Array.from({ length: 30 }, (_, i) => ({
  id: 100 + i,
  at: now.getTime() - 600_000 + i * 2_000,
  sim: i === 12 ? 0.77 : i === 20 ? 0.76 : 0.74,
  path: `/f/${100 + i}.jpg`,
  text: '',
}));

test('nothing stood out: the nearest two are checked by Gemma, and a clear yes is the answer', async () => {
  const look = jest.fn(async (path: string) => (path === '/f/112.jpg' ? 'Yes' : 'No'));
  const r = await recallContext(
    'where did I leave my keys?',
    lookArgs({ earlier: true, thing: 'keys' }),
    deps({ nearest: async () => crowd, look }),
  );
  expect(look).toHaveBeenCalledTimes(2);
  expect(r.none).toBeUndefined();
  expect(r.media?.path).toBe('/f/112.jpg');
});

test('nothing stood out and Gemma sees it in neither: still an honest no match', async () => {
  const look = jest.fn(async () => 'I am not sure');
  const r = await recallContext(
    'did I see a giraffe?',
    lookArgs({ earlier: true, thing: 'giraffe' }),
    deps({ nearest: async () => crowd, look }),
  );
  expect(look).toHaveBeenCalledTimes(2);
  expect(r.none).toBe('matched');
});

test('a count keeps every frame above the threshold, not only those near the best', async () => {
  // Five gates passed, 20 s apart, standing out from 40 frames of grass; the clearest is far
  // above the others.
  const grass = Array.from({ length: 40 }, (_, i) => ({
    id: i,
    at: now.getTime() - 300_000 + i * 1_000,
    sim: 0.1 + (i % 5) * 0.002,
    path: `/f/${i}.jpg`,
    text: '',
  }));
  const gates = [0.4, 0.3, 0.29, 0.28, 0.3].map((sim, i) => ({
    id: 200 + i,
    at: now.getTime() - 240_000 + i * 20_000,
    sim,
    path: `/f/g${i}.jpg`,
    text: '',
  }));
  const r = await recallContext(
    'how many gates did I pass?',
    lookArgs({ earlier: true, thing: 'gate', count: true }),
    deps({
      nearest: async () => [...gates, ...grass].sort((a, b) => b.sim - a.sim),
      look: jest.fn(async () => 'Yes'),
    }),
  );
  expect(r.count).toBe(5);
});
