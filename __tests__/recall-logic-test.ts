import {
  alternatesOf,
  chatMedia,
  aroundTimes,
  confidenceThreshold,
  confidentMatches,
  bundlePrompt,
  heardLines,
  imageQuestion,
  lookArgs,
  lookPlan,
  mergeSpaces,
  whenText,
  mmr,
  needsVerify,
  otherViewLine,
  rank,
  sightings,
  spread,
  verifyKeeps,
  type Candidate,
  liveLookByCode,
} from '@/memory/recall-logic';
import { parseFrameLine } from '@/memory/frames';
import { recallContext, type RecallDeps } from '@/memory/recall';

jest.mock('../modules/sidekick-native', () => ({ __esModule: true, default: {} }));
jest.mock('@/memory/db', () => ({ EMBED_DIMS: 4, getDb: jest.fn(), vecParam: (v: number[]) => v }));
jest.mock('@/memory/photo-ocr', () => ({ OCR_NO_TEXT: 1, OCR_PENDING: 0, readTextOf: jest.fn() }));
jest.mock('@/engine/llm', () => ({ askLlm: jest.fn() }));
jest.mock('@/engine/downloads', () => ({ isDownloaded: () => false, modelPath: () => '' }));
jest.mock('@/engine/settings', () => ({ getSettings: () => ({}) }));

const c = (id: number, sim: number, at = id * 60_000, path: string | null = `f${id}.jpg`) => ({
  id,
  sim,
  at,
  path,
  text: '',
});

test('the look arguments are read as the model wrote them, with no words guessed', () => {
  expect(lookArgs({})).toEqual({
    thing: '',
    when: '',
    earlier: false,
    during: '',
    count: false,
    show: 'photo',
    order: 'newest',
    measure: '',
  });
  expect(
    lookArgs({
      thing: ' keys ',
      when: 'yesterday',
      earlier: true,
      count: 'true',
      show: 'clip',
      order: 'oldest',
    }),
  ).toEqual({
    thing: 'keys',
    when: 'yesterday',
    earlier: true,
    during: '',
    count: true,
    show: 'clip',
    order: 'oldest',
    measure: '',
  });
  // Anything else is the default, never a guess.
  expect(lookArgs({ show: 'video', order: 'best', earlier: 'yes', thing: 5 })).toEqual(
    lookArgs({}),
  );
  expect(lookArgs(null)).toEqual(lookArgs({}));
});

test('the plan follows the arguments and the time window, not the question', () => {
  const a = (o: object) => lookArgs(o);
  // In view now: nothing said about the past.
  expect(lookPlan(a({}), false)).toEqual(['live']);
  expect(lookPlan(a({ thing: 'the sign' }), false)).toEqual(['live']);
  // The model said it was earlier, or gave a time.
  expect(lookPlan(a({ thing: 'keys', earlier: true }), false)).toEqual(['search', 'verify']);
  expect(lookPlan(a({ thing: 'gates', earlier: true, count: true }), false)).toEqual([
    'search',
    'count',
    'verify',
  ]);
  expect(lookPlan(a({}), true)).toEqual(['browse']);
  // What was said then fixes the moment first, then the pictures around it.
  expect(lookPlan(a({ during: 'oat milk' }), false)).toEqual(['lines', 'browse']);
  expect(lookPlan(a({ during: 'oat milk', thing: 'sign' }), false)).toEqual([
    'lines',
    'search',
    'verify',
  ]);
  expect(lookPlan(a({ thing: 'red car' }), true)).toEqual(['search', 'verify']);
  // A count with the camera in view now is still a look at what is in view (Gemma counts it).
  expect(lookPlan(a({ count: true, thing: 'people' }), false)).toEqual(['live']);
});

test('two spaces: a frame both find ranks first; each list stays gated on its own', () => {
  const a = [c(1, 0.3), c(2, 0.28)];
  const b = [c(2, 0.5), c(3, 0.4)];
  const merged = mergeSpaces([a, b]);
  expect(merged.map((x) => x.id)).toEqual([2, 1, 3]);
  // The better of the two similarities is kept.
  expect(merged[0].sim).toBe(0.5);
  expect(mergeSpaces([a]).map((x) => x.id)).toEqual([1, 2]);
  expect(mergeSpaces([])).toEqual([]);
});

test('sorts: the model’s order picks newest or oldest; best match uses variety', () => {
  const cands = [c(1, 0.3, 100), c(2, 0.2, 300), c(3, 0.25, 200)];
  expect(rank(cands, 'newest', 3).map((x) => x.id)).toEqual([2, 3, 1]);
  expect(rank(cands, 'oldest', 3).map((x) => x.id)).toEqual([1, 3, 2]);
  expect(rank(cands, 'best', 1)[0].id).toBe(1);
});

test('only matches that stand out from stored similarities are confident', () => {
  // Typical crowd of text-to-image similarities (~0.05–0.15), one real "red car" at 0.31.
  const crowd = Array.from({ length: 200 }, (_, i) => c(100 + i, 0.05 + (i % 10) * 0.01));
  const all = [c(1, 0.31), c(2, 0.29), ...crowd];
  const t = confidenceThreshold(all.map((x) => x.sim));
  expect(t).toBeGreaterThan(0.15);
  expect(t).toBeLessThan(0.29);
  expect(confidentMatches(all).map((x) => x.id)).toEqual([1, 2]);
  // Nothing stands out (no red car stored): nothing is shown, rather than the "least bad".
  expect(confidentMatches(crowd)).toEqual([]);
  // An absolute floor: a tiny memory where every similarity is low.
  expect(confidentMatches([c(1, 0.09), c(2, 0.02), c(3, 0.03)])).toEqual([]);
  // Far below the best match: dropped even if above the crowd.
  expect(confidentMatches([c(1, 0.4), c(2, 0.3), ...crowd]).map((x) => x.id)).toEqual([1]);
});

test('MMR avoids five near-identical frames of the same thing', () => {
  const same = [1, 0, 0, 0];
  const other = [0, 1, 0, 0];
  const cands: Candidate[] = [
    { id: 1, at: 0, sim: 0.3, vector: same },
    { id: 2, at: 1, sim: 0.29, vector: same },
    { id: 3, at: 2, sim: 0.28, vector: same },
    { id: 4, at: 3, sim: 0.25, vector: other },
  ];
  expect(mmr(cands, 2).map((x) => x.id)).toEqual([1, 4]);
});

test('counting: frames seconds apart are one sighting; the best frame represents it', () => {
  const s = 1000;
  const m = [
    c(1, 0.2, 0),
    c(2, 0.3, 2 * s),
    c(3, 0.25, 5 * s),
    c(4, 0.3, 60 * s),
    c(5, 0.2, 200 * s),
    c(6, 0.21, 206 * s),
  ];
  const groups = sightings(m);
  expect(groups.map((g) => g.id)).toEqual([2, 4, 6]);
  // A chain of frames each a few seconds apart is one long sighting (walking past one tree).
  expect(sightings([c(1, 0.2, 0), c(2, 0.2, 7 * s), c(3, 0.2, 14 * s)])).toHaveLength(1);
  expect(sightings([])).toEqual([]);
});

test('frames around a moment, spreads and the verify gate', () => {
  expect(aroundTimes(10_000, 3, 1000)).toEqual([9000, 10_000, 11_000]);
  expect(aroundTimes(10_000, 2, 1000)).toEqual([10_000, 11_000]);
  expect(spread([1, 2, 3, 4, 5, 6, 7], 3)).toEqual([1, 4, 7]);
  expect(needsVerify([c(1, 0.4), c(2, 0.2)], 0.2)).toBe(false);
  expect(needsVerify([c(1, 0.22)], 0.2)).toBe(true);
  expect(needsVerify([c(1, 0.4), c(2, 0.395)], 0.2)).toBe(true);
  expect(verifyKeeps('No.')).toBe(false);
  expect(verifyKeeps('Yes')).toBe(true);
  expect(verifyKeeps('Not sure')).toBe(true);
});

test('the bundle prompt is short, has times, text, place and heard lines, and says when nothing matched', () => {
  const at = new Date(2026, 10, 25, 14, 32).getTime();
  const now = new Date(2026, 10, 25, 15).getTime();
  expect(bundlePrompt({ mode: 'recall', at: [], frames: 0, none: 'matched' }, now)).toMatch(
    /nothing seen matches/,
  );
  expect(bundlePrompt({ mode: 'recall', at: [], frames: 0, none: 'kept' }, now)).toMatch(
    /kept nothing from then/,
  );
  expect(
    bundlePrompt({ mode: 'recall', at: [], frames: 0, none: 'matched', closest: at }, now),
  ).toMatch(/closest, a weak match, was at 14:32/);
  const counted = bundlePrompt(
    { mode: 'recall', at: [at, at + 60_000], frames: 2, what: 'gates', count: 2 },
    now,
  );
  expect(counted).toMatch(/2 separate sightings of gates, at 14:32, 14:33/);
  expect(counted).toMatch(/say "about"/);
  const found = bundlePrompt(
    {
      mode: 'recall',
      at: [at],
      frames: 3,
      consecutive: true,
      read: 'OAKWOOD PRIMARY SCHOOL',
      place: 'Leeds',
      lines: [{ at: at + 2000, speaker: 'You', text: 'That is a lovely old oak tree.' }],
      clip: { wanted: true, kept: false },
    },
    now,
  );
  expect(found).toMatch(/saw at 14:32 in Leeds/);
  expect(found).toMatch(/3 frames, ~1 s apart/);
  expect(found).toMatch(/Text read in that frame: "OAKWOOD PRIMARY SCHOOL"/);
  expect(found).toMatch(/- 14:32 You: "That is a lovely old oak tree."/);
  expect(found).toMatch(/no longer kept/);
  expect(bundlePrompt({ mode: 'live', at: [], frames: 3 }, now)).toMatch(/last 3 frames/);
  expect(bundlePrompt({ mode: 'live', at: [], frames: 1 }, now)).toBe(
    'Camera now: the last 1 frame.\n',
  );
  expect(whenText(new Date(2026, 10, 24, 9, 5).getTime(), now)).toBe('24 Nov 09:05');
  expect(imageQuestion(at, now)).toMatch(/camera saw at 14:32/);
  // Only the nearest lines go in, in time order.
  const many = Array.from({ length: 10 }, (_, i) => ({
    at: at + i * 1000,
    speaker: null,
    text: `l${i}`,
  }));
  expect(heardLines(many, at, now)).toHaveLength(6);
  expect(heardLines(many, at, now)[0]).toMatch(/Someone: "l0"/);
});

test('journal lines: only well-formed frames with the right vector size', () => {
  const ok = JSON.stringify({
    kind: 'frame',
    at: 1,
    path: '/f.jpg',
    vector: [0, 0, 0, 1],
    ocrNeeded: true,
    stillPath: '/full.jpg',
  });
  expect(parseFrameLine(ok)).toMatchObject({
    kind: 'frame',
    at: 1,
    path: '/f.jpg',
    vector: [0, 0, 0, 1],
    ocrNeeded: true,
    stillPath: '/full.jpg',
  });
  expect(
    parseFrameLine(JSON.stringify({ kind: 'frame', at: 1, path: '/f.jpg', vector: [1] })),
  ).toBeNull();
  expect(parseFrameLine('{bad')).toBeNull();
  // Not embedded yet (no model loaded natively): kept, embedded later.
  expect(
    parseFrameLine(JSON.stringify({ kind: 'frame', at: 2, path: '/g.jpg', vector: null }))?.vector,
  ).toBeNull();
  expect(parseFrameLine(JSON.stringify({ kind: 'line', at: 1 }))).toBeNull();
});

const deps = (over: Partial<RecallDeps> = {}): RecallDeps => {
  const crowd = Array.from({ length: 100 }, (_, i) => c(100 + i, 0.05 + (i % 10) * 0.01, i));
  return {
    embed: async () => [1, 0, 0, 0],
    nearest: async () => [c(1, 0.32, 1000), c(2, 0.31, 3000), c(3, 0.3, 600_000), ...crowd],
    between: async () => [],
    around: async () => ['a.jpg', 'b.jpg', 'c.jpg'],
    latest: (n) => ['l1.jpg', 'l2.jpg', 'l3.jpg'].slice(-n),
    readText: async () => 'Read: "AB12 CDE"',
    hasVideo: async () => true,
    look: async () => 'yes',
    frameWindow: () => 3,
    now: () => new Date(2026, 10, 25, 15),
    ...over,
  };
};

const asked = (o: object) => lookArgs(o);

test('recall: count with evidence, read, the seconds around, live, and the fast path', async () => {
  const count = await recallContext(
    'How many red cars did I see?',
    asked({ thing: 'red cars', earlier: true, count: true }),
    deps(),
  );
  expect(count.count).toBe(2);
  expect(count.promptPart).toMatch(/2 separate sightings of red cars/);
  // The evidence: one frame per sighting, oldest first, to show beside the answer.
  expect(count.evidence.map((e) => e.at)).toEqual(
    [...count.evidence.map((e) => e.at)].sort((x, y) => x - y),
  );
  expect(count.evidence).toHaveLength(2);
  expect(count.media?.kind).toBe('photo');

  const read = await recallContext(
    "What was that car's number plate I saw?",
    asked({ thing: 'number plate', earlier: true }),
    deps({ modelImages: () => 1 }),
  );
  expect(read.promptPart).toMatch(/AB12 CDE/);
  expect(read.images).toHaveLength(1);

  const move = await recallContext(
    'Was the dog I saw moving?',
    asked({ thing: 'dog', earlier: true }),
    deps({ modelImages: () => 3 }),
  );
  expect(move.images).toEqual(['a.jpg', 'b.jpg', 'c.jpg']);
  expect(move.promptPart).toMatch(/3 frames, ~1 s apart/);

  const live = await recallContext(
    'What am I looking at?',
    asked({}),
    deps({ frameWindow: () => 2, modelImages: () => 2 }),
  );
  expect(live.mode).toBe('live');
  expect(live.images).toEqual(['l2.jpg', 'l3.jpg']);
  expect(live.promptPart).toMatch(/last 2 frames/);

  // A clip is asked for, and video from then is there.
  const clip = await recallContext(
    'Show me the video of the keys',
    asked({ thing: 'keys', earlier: true, show: 'clip' }),
    deps(),
  );
  expect(clip.media?.kind).toBe('video');
});

test('recall: the bundle carries the lines heard around the moment and the place', async () => {
  const heard = jest.fn(async () => [{ at: 1500, speaker: 'You', text: 'Buy oat milk' }]);
  const r = await recallContext(
    'What was I looking at when I said I needed oat milk?',
    asked({ thing: 'path', earlier: true }),
    deps({
      heard,
      nearest: async () => [
        { ...c(1, 0.32, 1000), place: 'Leeds' },
        ...Array.from({ length: 100 }, (_, i) => c(100 + i, 0.05 + (i % 10) * 0.01, i)),
      ],
    }),
  );
  expect(heard).toHaveBeenCalledWith(1000 - 30_000, 1000 + 30_000);
  expect(r.lines).toHaveLength(1);
  expect(r.place).toBe('Leeds');
  expect(r.chat?.[0]).toMatchObject({ kind: 'photo', momentId: 1, place: 'Leeds' });
  expect(r.promptPart).toMatch(/You: "Buy oat milk"/);
  expect(r.promptPart).toMatch(/in Leeds/);
});

test('recall: nothing matched says so, and a camera that kept nothing says that', async () => {
  const crowd = Array.from({ length: 100 }, (_, i) => c(100 + i, 0.05 + (i % 10) * 0.01, i));
  const miss = await recallContext(
    'Did I see a giraffe?',
    asked({ thing: 'giraffe', earlier: true }),
    // Nothing stands out, so the nearest two are checked by looking: no giraffe in them.
    deps({ nearest: async () => crowd, look: async () => 'no' }),
  );
  expect(miss.none).toBe('matched');
  expect(miss.media).toBeUndefined();
  expect(miss.promptPart).toMatch(/nothing seen matches/);
  // Said plainly, never as "no access", and the nearest frames come with it.
  expect(miss.promptPart).toMatch(/didn't see that in what I remember/);
  expect(miss.promptPart).toMatch(/Never say you have no access/);
  expect(miss.images.length).toBeGreaterThan(0);
  expect(miss.images.length).toBeLessThanOrEqual(2);
  expect(miss.promptPart).toMatch(/nearest frame/);

  const off = await recallContext(
    'What did I see ten minutes ago?',
    asked({ earlier: true, when: '10 minutes ago' }),
    deps({ between: async () => [], anyFrames: async () => false }),
  );
  expect(off.none).toBe('kept');
  expect(off.promptPart).toMatch(/kept nothing from then/);
});

test('recall: both embedding spaces and the words read in frames are searched', async () => {
  const embedFast = jest.fn(async () => [0, 1, 0, 0]);
  const nearestFast = jest.fn(async () => [
    c(7, 0.6, 5000),
    ...Array.from({ length: 100 }, (_, i) => c(200 + i, 0.2 + (i % 10) * 0.01, i)),
  ]);
  const words = jest.fn(async () => [c(9, 0.5, 90_000)]);
  const r = await recallContext(
    'Where did I see the Oakwood sign?',
    asked({ thing: 'Oakwood sign', earlier: true, order: 'oldest' }),
    deps({ embedFast, nearestFast, words, nearest: async () => [] }),
  );
  expect(embedFast).toHaveBeenCalledWith('Oakwood sign');
  expect(words).toHaveBeenCalled();
  // Oldest first among the matches of both.
  expect(r.refs.map((x) => x.id)).toEqual([7, 9]);
});

test('recall: the model’s `when` is parsed to a time window; nothing browsed when a thing was named', async () => {
  const between = jest.fn(async () => [{ id: 7, at: 1, sim: 0, path: '/f/7.jpg', text: '' }]);
  const r = await recallContext(
    'what did I see this morning',
    asked({ earlier: true, when: 'this morning' }),
    deps({ between }),
  );
  expect(between).toHaveBeenCalled();
  expect(r.modelQuestion).toMatch(/my camera saw at/);
});

test('recall: Gemma rejecting an unsure match removes it; no video → photo', async () => {
  // The newest (f2) comes first and is rejected; f1 is then looked at and kept.
  const look = jest.fn(async (p: string) => (p === 'f2.jpg' ? 'No' : 'Yes'));
  const r = await recallContext(
    'Did I see a red car?',
    asked({ thing: 'red car', earlier: true }),
    deps({
      nearest: async () => [
        c(1, 0.2),
        c(2, 0.199),
        ...Array.from({ length: 50 }, (_, i) => c(9 + i, 0.05)),
      ],
      look,
      hasVideo: async () => false,
    }),
  );
  expect(look).toHaveBeenCalled();
  expect(r.verified).toBe(2);
  expect(r.refs.map((x) => x.id)).toEqual([1]);
  expect(r.media?.kind).toBe('photo');
});

test('recall: once Gemma confirms a frame, the next is not looked at (one model pass saved)', async () => {
  const look = jest.fn(async () => 'Yes');
  const r = await recallContext(
    'Did I see a red car?',
    asked({ thing: 'red car', earlier: true }),
    deps({
      nearest: async () => [
        c(1, 0.2),
        c(2, 0.199),
        ...Array.from({ length: 50 }, (_, i) => c(9 + i, 0.05)),
      ],
      look,
      hasVideo: async () => false,
    }),
  );
  expect(look).toHaveBeenCalledTimes(1);
  expect(r.verified).toBe(1);
  expect(r.refs[0].id).toBe(2);
});

test('recall: "when I said …" finds the line, then the frames nearest it', async () => {
  const lineAt = jest.fn(async () => 52_000);
  const between = jest.fn(async () => [
    { id: 1, at: 30_000, sim: 0, path: 'early.jpg', text: '' },
    { id: 2, at: 51_000, sim: 0, path: 'near.jpg', text: '' },
    { id: 3, at: 80_000, sim: 0, path: 'late.jpg', text: '' },
  ]);
  const heard = jest.fn(async () => [
    { at: 52_000, speaker: 'You', text: 'Remember to buy oat milk' },
  ]);
  const r = await recallContext(
    'What was I looking at when I said I needed oat milk?',
    asked({ during: 'oat milk' }),
    deps({ lineAt, between, heard }),
  );
  expect(lineAt).toHaveBeenCalledWith('oat milk', null);
  expect(between).toHaveBeenCalledWith(22_000, 82_000);
  expect(r.images).toEqual(['near.jpg']);
  expect(r.promptPart).toMatch(/You: "Remember to buy oat milk"/);
  // No such line heard: nothing is made up.
  const none = await recallContext(
    'x',
    asked({ during: 'giraffe' }),
    deps({ lineAt: async () => null }),
  );
  expect(none.none).toBe('matched');
});

test('the answer card gets the moment with its place and the next places for "Not this one"', () => {
  const m = (id: number, at: number, place: string | null) => ({
    id,
    at,
    path: `/f/${id}.jpg`,
    place,
  });
  const ranked = [
    m(1, 100_000, 'Kitchen'),
    m(2, 103_000, 'Kitchen'),
    m(3, 400_000, 'Hall'),
    m(4, 900_000, null),
  ];
  const alt = alternatesOf(ranked);
  // Frame 2 is the same sighting as frame 1, so only the hall and the later one are offered.
  expect(alt.map((a) => a.id)).toEqual([3, 4]);
  const [main, ...rest] = chatMedia({ top: ranked[0], clip: false, alternates: alt, evidence: [] });
  expect(main).toMatchObject({ kind: 'photo', momentAt: 100_000, momentId: 1, place: 'Kitchen' });
  expect(main.alternates?.map((a) => [a.momentId, a.place])).toEqual([
    [3, 'Hall'],
    [4, null],
  ]);
  expect(rest).toEqual([]);
  const clip = chatMedia({
    top: ranked[0],
    clip: true,
    alternates: [],
    evidence: [{ at: 5, path: '/e.jpg' }],
  });
  expect(clip[0]).toMatchObject({ kind: 'video', startAt: 97_000 });
  expect(clip[1]).toMatchObject({ kind: 'photo', momentAt: 5 });
});

test('how the phone was moving goes with the pictures, live and recalled', () => {
  const now = Date.now();
  const moving = 'about 5 km/h, heading north';
  expect(bundlePrompt({ mode: 'live', at: [], frames: 2, moving }, now)).toContain(
    'Phone moving: about 5 km/h, heading north.',
  );
  expect(bundlePrompt({ mode: 'recall', at: [now - 60_000], frames: 1, moving }, now)).toContain(
    'Phone moving then: about 5 km/h, heading north.',
  );
  expect(bundlePrompt({ mode: 'live', at: [], frames: 2 }, now)).not.toContain('moving');
});

test('recall and live questions carry how the phone was moving at that moment', async () => {
  const asks: number[] = [];
  const moving = async (at: number) => {
    asks.push(at);
    return 'about 5 km/h, heading north';
  };
  const seen = await recallContext(
    'Where did I see the dog?',
    asked({ thing: 'dog', earlier: true }),
    deps({ moving }),
  );
  expect(seen.promptPart).toContain('Phone moving then: about 5 km/h, heading north.');
  const live = await recallContext('What am I looking at?', asked({}), deps({ moving }));
  expect(live.promptPart).toContain('Phone moving: about 5 km/h');
  expect(asks).toHaveLength(2);
  // No location (or it failed): nothing is said about moving.
  const none = await recallContext(
    'What am I looking at?',
    asked({}),
    deps({ moving: async () => Promise.reject(new Error('no db')) }),
  );
  expect(none.promptPart).not.toContain('moving');
});

describe('spanSummary: a look over a span with nothing to find', () => {
  const {
    spanSummary,
    namesThing,
    lookArgs: la,
  } = jest.requireActual('../src/memory/recall-logic');
  test.each([
    [{ earlier: true, thing: 'what I saw today' }, true],
    [{ earlier: true, thing: 'everything this morning' }, true],
    [{ earlier: true }, true],
    [{ earlier: true, thing: 'my keys' }, false],
    [{ earlier: true, thing: 'sheep', count: true }, false],
    [{ earlier: true, thing: '', show: 'clip' }, false],
    [{ earlier: true, during: 'oat milk' }, false],
    [{ earlier: false, thing: 'what I see' }, false],
  ])('%j → %s', (a, want) => {
    expect(spanSummary(la(a))).toBe(want);
  });
  test('namesThing keeps a real object among filler words', () => {
    expect(namesThing('the red car I saw today')).toBe(true);
    expect(namesThing('what I saw')).toBe(false);
  });
});

describe('summaryPictures: what stands for a span', () => {
  const { summaryPictures } = jest.requireActual('../src/memory/recall-logic');
  const at = (i: number) => 1_000_000 + i * 10_000;
  test('the sharpest first; a blank frame at the start never stands for the span', () => {
    const items = [
      { at: at(0), sharp: 0.5 }, // grey frame as the camera starts
      { at: at(1), sharp: 80 },
      { at: at(2), sharp: 300 },
      { at: at(3), sharp: 40 },
    ];
    expect(summaryPictures(items, 1).map((x: { at: number }) => x.at)).toEqual([at(2)]);
    expect(summaryPictures(items, 2).map((x: { at: number }) => x.at)).toEqual([at(2), at(1)]);
  });
  test('with no sharpness measured: the middle of the span first', () => {
    const items = Array.from({ length: 5 }, (_, i) => ({ at: at(i) }));
    expect(summaryPictures(items, 1)[0].at).toBe(at(2));
  });
});

describe('counting: Gemma’s reply and the count', () => {
  const { countReply, seenCount } = jest.requireActual('../src/memory/recall-logic');
  test.each([
    ['8', 8],
    ['Eight.', 8],
    ['There are 12.', 12],
    ['There are eight cones.', 8],
    ['none', 0],
    ['No', 0],
    ['I am not sure', null],
  ])('%s → %s', (reply, n) => expect(countReply(reply)).toBe(n));
  test('the larger of the sightings and the most in one picture', () => {
    expect(seenCount(2, 12)).toBe(12);
    expect(seenCount(5, 1)).toBe(5);
    expect(seenCount(3, null)).toBe(3);
  });
});

test('the other view says which attached picture is now and which is earlier', () => {
  const now = new Date(2026, 11, 8, 12, 0).getTime();
  expect(otherViewLine('now')).toMatch(/last attached image is what the camera sees now/);
  const past = otherViewLine('earlier', now - 5 * 60_000, now);
  expect(past).toMatch(/best match in what the camera kept, from /);
  expect(past).toMatch(/first is what it sees now/);
});

describe('counting over glances', () => {
  const { glanceViews, glancePicks, glanceCount, sightingSpans } = jest.requireActual(
    '../src/memory/recall-logic',
  ) as typeof import('../src/memory/recall-logic');
  const g = (at: number, change: number) => ({ at: at * 1000, path: `/g/${at}.jpg`, change });

  test('sighting spans are padded and joined', () => {
    expect(sightingSpans([{ at: 10_000 }, { at: 20_000 }, { at: 90_000 }], 5_000)).toEqual([
      { from: 5_000, to: 25_000 },
      { from: 85_000, to: 95_000 },
    ]);
  });

  test('a held view is three or more barely changed glances; motion stands alone', () => {
    const list = [g(0, 1), g(1, 0.2), g(2, 0.3), g(3, 0.001), g(4, 0.002), g(5, 0.001), g(6, 0.3)];
    expect(glanceViews(list).map((v) => v.length)).toEqual([1, 1, 4, 1]);
  });

  test('picks: up to 3 inside each held view, the moving ones spread over what is left', () => {
    const held = Array.from({ length: 12 }, (_, i) => g(i, i ? 0.001 : 0.5));
    const moving = Array.from({ length: 20 }, (_, i) => g(20 + i, 0.2));
    const picks = glancePicks([...held, ...moving], 8);
    expect(picks.filter((p) => p.at < 12_000)).toHaveLength(3);
    expect(picks).toHaveLength(8);
  });

  test('a held flock counts once, as the median (one miscount does not carry)', () => {
    const held = [g(0, 0.5), ...Array.from({ length: 10 }, (_, i) => g(i + 1, 0.001))];
    const counted = [
      { at: 3000, n: 12 },
      { at: 5000, n: 16 },
      { at: 7000, n: 11 },
    ];
    expect(glanceCount(held, counted)).toBe(12);
  });

  test('fading in, then held: the held view adds only what the fade did not show', () => {
    const list = [
      g(0, 0.4),
      g(1, 0.3),
      g(2, 0.2),
      ...Array.from({ length: 8 }, (_, i) => g(3 + i, 0.001)),
    ];
    const counted = [
      { at: 0, n: 4 },
      { at: 1000, n: 9 },
      { at: 5000, n: 12 },
      { at: 7000, n: 12 },
    ];
    expect(glanceCount(list, counted)).toBe(12);
  });

  test('a long gap starts afresh; no number anywhere is no count', () => {
    const list = [g(0, 0.3), g(1, 0.3), g(60, 0.3)];
    expect(
      glanceCount(list, [
        { at: 0, n: 2 },
        { at: 1000, n: 2 },
        { at: 60_000, n: 3 },
      ]),
    ).toBe(5);
    expect(glanceCount(list, [{ at: 0, n: null }])).toBeNull();
  });
});

describe('askedInPast and defaultEarlier (a look that left `earlier` out)', () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { askedInPast, defaultEarlier } = require('@/memory/recall-logic');
  it('reads the tense of the question, not what it is about', () => {
    expect(askedInPast('Where did I leave it?')).toBe(true);
    expect(askedInPast('What was on the shelf yesterday')).toBe(true);
    expect(askedInPast('What is this?')).toBe(false);
    expect(askedInPast('What does the sign say?')).toBe(false);
  });
  it('other arguments that only make sense for the past settle it first', () => {
    expect(defaultEarlier({ when: 'today' }, 'What is on it')).toBe(true);
    expect(defaultEarlier({ order: 'oldest' }, 'What is on it')).toBe(true);
    expect(defaultEarlier({ show: 'clip' }, 'Show it')).toBe(true);
    expect(defaultEarlier({ when: '  ' }, 'What is on it')).toBe(false);
    // The model fills `when` with "now" for a question about now: not a time range.
    expect(defaultEarlier({ when: 'now' }, 'How many are there right now')).toBe(false);
  });
});

describe('a look with no argument pass', () => {
  const now = new Date(2026, 11, 14, 10, 0);

  test('a short present-tense request about what is in front is settled by code', () => {
    for (const q of [
      'What does this label say?',
      'Can you read that notice?',
      'What am I looking at right now?',
      'What is written here?',
    ])
      expect(liveLookByCode(q, { now })).toEqual({ thing: '', earlier: false });
  });

  test('the past, a time, a count, a clip, a search or a number go through the model', () => {
    for (const q of [
      'What did that label say?',
      'What was on this board yesterday?',
      'How many cups are on this shelf?',
      'Show me the clip of this',
      'Where did I see this label?',
      'What does this say at 5 pm?',
      'What does this say this morning?',
      'No, that is the other one, read it again',
      'Read every line of this long notice and tell me what each of the three paragraphs means for me',
      'Tell me something',
    ])
      expect(liveLookByCode(q, { now })).toBeNull();
  });

  test('a follow-up, or an empty request, is never settled by code', () => {
    expect(liveLookByCode('What does this say?', { now, followUp: true })).toBeNull();
    expect(liveLookByCode('  ', { now })).toBeNull();
  });
});
