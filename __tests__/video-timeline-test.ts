import { pictureMatchLine } from '@/video/timeline';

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
    expect(pictureMatchLine(pictures, at(0))).toBe(
      'Pictures through the video that look most like what is asked (picture search, not certain): at 0:10, 0:40: 2 separate moments.',
    );
  });

  test('nothing when nothing stands out or there is too little to compare', () => {
    expect(pictureMatchLine([pic(5, 1), pic(10, 1), pic(15, 1), pic(20, 1)], at(1))).toBe('');
    expect(pictureMatchLine([pic(5, 0)], at(0))).toBe('');
    expect(pictureMatchLine([pic(5, 0), pic(10, 1), pic(15, 2)], [])).toBe('');
  });
});
