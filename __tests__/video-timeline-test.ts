import { pictureMatchLine, pictureMatches, evenMoments, parseThing } from '@/video/timeline';

describe('pictureMatchLine', () => {
  // A unit vector pointing at [i] (a 4-number space is enough for cosine).
  const at = (i: number) => [0, 1, 2, 3].map((j) => (j === i ? 100 : 5));
  const pic = (s: number, i: number) => ({ atMs: s * 1000, v: at(i) });

  test('the pictures that stand out, close ones as one moment, with their times', () => {
    const pictures = [
      pic(5, 1),
      pic(10, 0),
      pic(15, 0),
      pic(20, 1),
      pic(25, 2),
      pic(30, 1),
      pic(40, 0),
      pic(45, 3),
      pic(50, 1),
      pic(60, 2),
    ];
    expect(pictureMatchLine(pictures, at(0), null, 7_500)).toBe(
      'Pictures through the video that look most like what is asked (picture search, not certain): at 0:10, 0:40: 2 separate moments.',
    );
  });

  test('nothing when nothing stands out or there is too little to compare', () => {
    expect(pictureMatchLine([pic(5, 1), pic(10, 1), pic(15, 1), pic(20, 1)], at(1))).toBe('');
    expect(pictureMatchLine([pic(5, 0)], at(0))).toBe('');
    expect(pictureMatchLine([pic(5, 0), pic(10, 1), pic(15, 2)], [])).toBe('');
  });
});

describe('the picture search over small pictures, against a neutral question', () => {
  // TinyCLIP's likeness of SK-WALK-01's pictures (one every 2 s, from 0:01) to "How many gates are
  // in this video?" and to "What is in this video?" (measured 8 Dec 2026). Five gates cross at
  // 0:08, 0:20, 0:33, 0:47 and 0:62, 4 s each; the permit sign is on screen 0:38-0:44.
  const asked = [
    0.1997, 0.1997, 0.1997, 0.1997, 0.2271, 0.2323, 0.1689, 0.1689, 0.1689, 0.2025, 0.2284, 0.2267,
    0.202, 0.202, 0.202, 0.202, 0.2167, 0.2132, 0.2007, 0.2166, 0.2166, 0.2166, 0.2025, 0.221,
    0.2107, 0.202, 0.202, 0.202, 0.202, 0.202, 0.202, 0.2221, 0.2254, 0.2002, 0.2002, 0.1777,
    0.1777, 0.1777, 0.2025, 0.2025, 0.2025, 0.2025, 0.2025, 0.2025, 0.2025,
  ];
  const neutral = [
    0.1958, 0.1958, 0.1958, 0.1958, 0.2003, 0.1892, 0.1814, 0.1814, 0.1814, 0.1954, 0.2036, 0.189,
    0.196, 0.196, 0.196, 0.196, 0.1867, 0.1929, 0.1966, 0.1999, 0.1999, 0.1999, 0.1954, 0.1914,
    0.1912, 0.196, 0.196, 0.196, 0.196, 0.196, 0.196, 0.1939, 0.1885, 0.1935, 0.1935, 0.1606,
    0.1606, 0.1606, 0.1954, 0.1954, 0.1954, 0.1954, 0.1954, 0.1954, 0.1954,
  ];
  // A unit vector whose cosine with (1,0,0) and (0,1,0) is the two likenesses.
  const pictures = asked.map((a, i) => ({
    atMs: (1 + 2 * i) * 1000,
    v: [a, neutral[i], Math.sqrt(1 - a * a - neutral[i] * neutral[i])],
  }));

  test('five gates, five moments, and not the sign', () => {
    const m = pictureMatches(pictures, [1, 0, 0], [0, 1, 0]);
    expect(m.moments.map((x) => x / 1000)).toEqual([9, 21, 33, 47, 63]);
    expect(pictureMatchLine(pictures, [1, 0, 0], [0, 1, 0])).toContain('5 separate moments');
  });

  test('the question alone also takes the sign and misses a gate', () => {
    const m = pictureMatches(pictures, [1, 0, 0]);
    expect(m.moments.length).not.toBe(5);
  });
});

test('the thing a question looks for is read from the model, none is nothing', () => {
  expect(parseThing('gates')).toBe('gates');
  expect(parseThing('"Traffic cones".')).toBe('Traffic cones');
  expect(parseThing('none')).toBeNull();
  expect(parseThing('')).toBeNull();
});

test('moments spread evenly when none stood out', () => {
  const pics = Array.from({ length: 45 }, (_, i) => ({ atMs: i * 4000 }));
  const m = evenMoments(pics, 8);
  expect(m).toHaveLength(8);
  expect(m[0]).toBe(0);
  expect(m[7]).toBe(44 * 4000);
  expect(evenMoments(pics.slice(0, 3), 8)).toHaveLength(3);
});
