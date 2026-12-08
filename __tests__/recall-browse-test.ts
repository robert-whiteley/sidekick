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

// A short video's store: the keys are in most frames, so no frame stands out from the crowd.
const crowd = Array.from({ length: 30 }, (_, i) => ({
  id: 100 + i,
  at: now.getTime() - 600_000 + i * 2_000,
  sim: i === 12 ? 0.77 : i === 20 ? 0.76 : 0.74,
  path: `/f/${100 + i}.jpg`,
  text: '',
}));

test('nothing stood out: the nearest three are checked by Gemma, and a clear yes is the answer', async () => {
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
  expect(look).toHaveBeenCalledTimes(3);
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

describe('a count asks Gemma how many are in its best pictures', () => {
  // A flock held in view for 6 s and kept as two frames 4 s apart: still in view, so 12 sheep, not 22.
  const flock = [0.5, 0.48].map((sim, i) => ({
    id: 300 + i,
    at: now.getTime() - 120_000 + i * 4_000,
    sim,
    path: `/f/s${i}.jpg`,
    text: '',
  }));
  const field = Array.from({ length: 30 }, (_, i) => ({
    id: 400 + i,
    at: now.getTime() - 300_000 + i * 5_000,
    sim: 0.1 + (i % 3) * 0.002,
    path: `/f/x${i}.jpg`,
    text: '',
  }));
  const nearest = async () => [...flock, ...field].sort((a, b) => b.sim - a.sim);

  test('a group seen together: the most in one picture, not the sightings', async () => {
    const count = jest.fn(async (path: string) => (path === '/f/s0.jpg' ? '12' : 'Ten.'));
    const r = await recallContext(
      'how many sheep did I see?',
      lookArgs({ earlier: true, thing: 'sheep', count: true }),
      deps({ nearest, count }),
    );
    expect(count).toHaveBeenCalledTimes(2);
    expect(r.count).toBe(12);
    expect(r.promptPart).toContain(
      '12 sheep seen (the most in one picture: 12; 1 separate sighting',
    );
  });

  test('things passed one after another: the sightings, when more than in any one picture', async () => {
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
        nearest: async () => [...gates, ...field].sort((a, b) => b.sim - a.sim),
        count: jest.fn(async () => '1'),
      }),
    );
    expect(r.count).toBe(5);
  });

  test('a picture Gemma counts none in drops out, as a "no" would', async () => {
    const r = await recallContext(
      'how many sheep did I see?',
      lookArgs({ earlier: true, thing: 'sheep', count: true }),
      deps({
        // Two sightings far apart, so each is its own group.
        nearest: async () =>
          [...flock.map((f, i) => ({ ...f, at: f.at + i * 26_000 })), ...field].sort(
            (a, b) => b.sim - a.sim,
          ),
        count: jest.fn(async (p: string) => (p === '/f/s0.jpg' ? '0' : '3')),
      }),
    );
    expect(r.count).toBe(3);
    expect(r.refs.map((x) => x.id)).toEqual([301]);
  });
});

describe('a count over the glances (one small picture a second)', () => {
  // Three cars crossed one after another, overlapping; the camera kept one frame of them.
  const kept = [{ id: 500, at: now.getTime() - 60_000, sim: 0.5, path: '/f/c.jpg', text: '' }];
  const field = Array.from({ length: 30 }, (_, i) => ({
    id: 600 + i,
    at: now.getTime() - 400_000 + i * 5_000,
    sim: 0.1 + (i % 3) * 0.002,
    path: `/f/y${i}.jpg`,
    text: '',
  }));
  // A glance a second from 4 s before to 4 s after the kept frame: cars in view 1,1,2,2,1,2,2,1,1.
  const inView = [1, 1, 2, 2, 1, 2, 2, 1, 1];
  const glanceList = inView.map((_, i) => ({
    at: now.getTime() - 64_000 + i * 1_000,
    path: `/g/${i}.jpg`,
    change: 0.1,
  }));
  const glances = jest.fn(async (from: number, to: number) =>
    glanceList.filter((g) => g.at >= from && g.at <= to),
  );
  const count = jest.fn(async (path: string) => {
    const m = /\/g\/(\d+)\.jpg/.exec(path);
    return m ? String(inView[Number(m[1])]) : '2';
  });

  test('new ones are added as they come into view, and the answer says about', async () => {
    const steps: string[] = [];
    const r = await recallContext(
      'how many cars crossed the road?',
      lookArgs({ earlier: true, thing: 'car', count: true }),
      deps({
        nearest: async () => [...kept, ...field].sort((a, b) => b.sim - a.sim),
        count,
        glances,
      }),
      (line) => steps.push(line),
    );
    expect(glances).toHaveBeenCalledWith(kept[0].at - 4_000, kept[0].at + 4_000);
    // 1 → 2 (+1), 2 → 1 → 2 (+1): three cars from the counts alone; the kept frame is not counted.
    expect(r.count).toBe(3);
    expect(count).not.toHaveBeenCalledWith('/f/c.jpg', 'car');
    expect(r.promptPart).toContain('about 3 car seen (counted in 9 pictures');
    expect(steps[0]).toBe('Counting in picture 1 of 9…');
  });

  test('none in any glance: nothing seen', async () => {
    const r = await recallContext(
      'how many cars crossed the road?',
      lookArgs({ earlier: true, thing: 'car', count: true }),
      deps({
        nearest: async () => [...kept, ...field].sort((a, b) => b.sim - a.sim),
        count: jest.fn(async () => '0'),
        glances,
      }),
    );
    expect(r.count).toBe(0);
    expect(r.none).toBe('matched');
  });

  test('no glances (an iPhone, or older than an hour): the kept frames count as before', async () => {
    const r = await recallContext(
      'how many cars crossed the road?',
      lookArgs({ earlier: true, thing: 'car', count: true }),
      deps({
        nearest: async () => [...kept, ...field].sort((a, b) => b.sim - a.sim),
        count: jest.fn(async () => '2'),
        glances: async () => [],
      }),
    );
    expect(r.count).toBe(2);
    expect(r.promptPart).toContain('the most in one picture: 2');
  });
});

describe('the glances are searched by their picture vectors beside the kept frames', () => {
  // The kept frames are one per scene: none shows the keys clearly; a glance between them does.
  const field = Array.from({ length: 12 }, (_, i) => ({
    id: 100 + i,
    at: now.getTime() - 300_000 + i * 20_000,
    sim: 0.2 + (i % 3) * 0.01,
    path: `/f/${100 + i}.jpg`,
    text: '',
  }));
  const glance = {
    id: -(now.getTime() - 90_000),
    at: now.getTime() - 90_000,
    sim: 0.42,
    path: '/g/keys.jpg',
    text: '',
  };
  const glanceField = Array.from({ length: 30 }, (_, i) => ({
    id: -(now.getTime() - 400_000 + i * 10_000),
    at: now.getTime() - 400_000 + i * 10_000,
    sim: 0.2 + (i % 4) * 0.01,
    path: `/g/${i}.jpg`,
    text: '',
  }));

  test('a glance that stands out is the moment shown, with no stored moment to delete', async () => {
    const readText = jest.fn(async () => '');
    const r = await recallContext(
      'where did I leave my keys?',
      lookArgs({ earlier: true, thing: 'keys' }),
      deps({
        embedFast: async () => [1, 0],
        nearestFast: async () => field,
        nearestGlances: async () => [glance, ...glanceField],
        readText,
        look: jest.fn(async () => 'Yes'),
      }),
    );
    expect(r.refs[0].at).toBe(glance.at);
    expect(r.images).toEqual(['/g/keys.jpg']);
    expect(readText).not.toHaveBeenCalled();
    expect(r.chat?.[0].momentId).toBeUndefined();
  });

  test('a count leaves the glance search alone (it counts over the glances its own way)', async () => {
    const nearestGlances = jest.fn(async () => [glance]);
    await recallContext(
      'how many keys?',
      lookArgs({ earlier: true, thing: 'keys', count: true }),
      deps({ embedFast: async () => [1, 0], nearestFast: async () => field, nearestGlances }),
    );
    expect(nearestGlances).not.toHaveBeenCalled();
  });
});
