import { countAcrossFrames, fuse, robustZ, Z_SURE, type Space } from '@/memory/fusion-logic';
import type { Candidate } from '@/memory/recall-logic';

const hit = (id: number, at: number, sim: number): Candidate => ({ id, at, sim });
/** A crowd of 30 frames with similarities near 0.3, a few of them set higher. */
const crowd = (high: Record<number, number>): Candidate[] =>
  Array.from({ length: 30 }, (_, i) => hit(i, i * 2_000, (high[i] ?? 0.3) + (i % 5) * 0.004));

describe('robustZ', () => {
  it('puts the outlier far above and the crowd near zero', () => {
    const z = robustZ(crowd({ 7: 0.6 }).map((h) => h.sim));
    expect(z[7]).toBeGreaterThan(Z_SURE);
    expect(Math.abs(z[0])).toBeLessThan(2);
  });
  it('is empty for nothing and finite for a flat crowd', () => {
    expect(robustZ([])).toEqual([]);
    expect(robustZ([0.2, 0.2, 0.2]).every(Number.isFinite)).toBe(true);
  });
});

describe('fuse', () => {
  it('finds a frame one space is sure of, whatever that space’s scale', () => {
    // Two spaces on different scales (0.3 vs 0.7 crowds): neither has a number that fits both.
    const a: Space<Candidate> = { name: 'tiny', hits: crowd({ 7: 0.5 }) };
    const b: Space<Candidate> = {
      name: 'big',
      hits: crowd({}).map((h) => ({ ...h, sim: h.sim + 0.4 })),
    };
    const r = fuse([a, b]);
    expect(r.confident.map((f) => f.id)).toEqual([7]);
  });

  it('says nothing is found when no space stands out (a flat crowd)', () => {
    const r = fuse([
      { name: 'tiny', hits: crowd({}) },
      { name: 'big', hits: crowd({}) },
    ]);
    expect(r.confident).toEqual([]);
    expect(r.all.length).toBe(30);
  });

  it('puts a frame found by two spaces above one found by a single space', () => {
    const a = { name: 'tiny', hits: crowd({ 3: 0.55, 20: 0.56 }) };
    const b = { name: 'desc', hits: crowd({ 3: 0.55 }) };
    const r = fuse([a, b], 0);
    expect(r.confident[0].id).toBe(3);
    expect(r.all.find((f) => f.id === 3)!.votes).toBe(2);
  });

  it('counts exact word matches as sure, with no similarity to measure', () => {
    const r = fuse([
      { name: 'tiny', hits: crowd({}) },
      { name: 'words', exact: true, hits: [hit(11, 22_000, 0.5)] },
    ]);
    expect(r.confident.map((f) => f.id)).toEqual([11]);
  });

  it('lets a frame beside strong matches lend its evidence to a neighbour the model missed', () => {
    const hits = crowd({ 10: 0.6, 11: 0.6 });
    const without = fuse([{ name: 'tiny', hits }], 0).all;
    const withSupport = fuse([{ name: 'tiny', hits }], 4_000).all;
    const rank = (l: { id: number }[], id: number) => l.findIndex((f) => f.id === id);
    // Frame 9 sits next to a strong frame: it moves up past frames far from any match.
    expect(rank(withSupport, 9)).toBeLessThan(rank(without, 9));
  });

  it('weights spaces', () => {
    const a = { name: 'a', weight: 3, hits: crowd({ 1: 0.55 }) };
    const b = { name: 'b', hits: crowd({ 2: 0.55 }) };
    expect(fuse([a, b], 0).confident.map((f) => f.id)).toEqual([1, 2]);
  });
});

describe('countAcrossFrames', () => {
  it('counts a held flock once and things passing one after another as they enter', () => {
    expect(
      countAcrossFrames([
        { at: 0, n: 14 },
        { at: 2_000, n: 14 },
        { at: 4_000, n: 13 },
      ]),
    ).toBe(14);
    expect(
      countAcrossFrames([
        { at: 0, n: 1 },
        { at: 2_000, n: 2 },
        { at: 4_000, n: 3 },
      ]),
    ).toBe(3);
  });
  it('starts afresh after a gap and ignores frames with no number', () => {
    expect(
      countAcrossFrames([
        { at: 0, n: 1 },
        { at: 2_000, n: null },
        { at: 30_000, n: 1 },
      ]),
    ).toBe(2);
    expect(countAcrossFrames([{ at: 0, n: null }])).toBeNull();
    expect(countAcrossFrames([])).toBeNull();
  });
});

describe('a count over a shared video', () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { countPictures, countAcrossMoments } = require('@/video/timeline');
  const pics = Array.from({ length: 20 }, (_, i) => ({ atMs: i * 2000 }));
  test('one picture after each moment, spread when there are many', () => {
    expect(countPictures(pics, [4000, 20000]).map((p: { atMs: number }) => p.atMs)).toEqual([
      6000, 22000,
    ]);
    const many = countPictures(pics, pics.map((p) => p.atMs).slice(0, 18), 4);
    expect(many).toHaveLength(4);
  });
  test('things in different moments add up; no number adds nothing', () => {
    expect(countAcrossMoments([1, null, 2, 1, 0])).toBe(4);
    expect(countAcrossMoments([null, null])).toBeNull();
  });
});
