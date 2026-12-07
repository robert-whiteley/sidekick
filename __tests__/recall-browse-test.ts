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

describe('a summary of a span carries the recap pictures', () => {
  const strip = [
    { momentAt: frame.at, kind: 'strip' as const, frames: [{ at: frame.at, path: '/f/7.jpg' }] },
  ];

  test('"recap what I saw today" (thing names nothing): browsed, never searched, with the strip', async () => {
    const d = deps({ strip: jest.fn(async () => strip) });
    const r = await recallContext(
      'Recap what I saw today.',
      lookArgs({ earlier: true, thing: 'what I saw today' }),
      d,
    );
    expect(d.embed).not.toHaveBeenCalled();
    expect(d.look).not.toHaveBeenCalled();
    const start = new Date(now).setHours(0, 0, 0, 0);
    expect(d.strip).toHaveBeenCalledWith(start, expect.any(Number));
    expect(r.chat).toEqual(strip);
    expect(r.media?.at).toBe(frame.at);
  });

  test('no time said: the span is today so far', async () => {
    const d = deps({ strip: jest.fn(async () => strip) });
    await recallContext('Sum up what the camera saw', lookArgs({ earlier: true }), d);
    expect(d.strip).toHaveBeenCalledWith(new Date(now).setHours(0, 0, 0, 0), now.getTime() + 1);
  });

  test('a thing to find, a count or a clip is no summary: no strip', async () => {
    for (const a of [
      { earlier: true, thing: 'my keys', when: 'today' },
      { earlier: true, thing: 'sheep', count: true, when: 'today' },
      { earlier: true, when: 'today', show: 'clip' },
    ]) {
      const d = deps({ strip: jest.fn(async () => strip) });
      const r = await recallContext('q', lookArgs(a), d);
      expect(d.strip).not.toHaveBeenCalled();
      expect(r.chat).not.toEqual(strip);
    }
  });
});

test('a summary shows the model its sharpest picture, not the blank one the day started with', async () => {
  const blank = {
    id: 1,
    at: now.getTime() - 3_600_000,
    sim: 0,
    path: '/f/1.jpg',
    text: '',
    sharp: 0.3,
  };
  const road = {
    id: 2,
    at: now.getTime() - 1_800_000,
    sim: 0,
    path: '/f/2.jpg',
    text: '',
    sharp: 210,
  };
  const d = deps({ between: async () => [blank, road] });
  const r = await recallContext(
    'Recap what I saw today.',
    lookArgs({ earlier: true, thing: 'what I saw today' }),
    d,
  );
  expect(r.images[0]).toBe('/f/2.jpg');
  expect(r.media?.at).toBe(road.at);
});
