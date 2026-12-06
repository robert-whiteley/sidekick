/**
 * Finding the page in a photo of a document (src/files/doc-edges.ts), on made-up grey pictures:
 * a light sheet on a dark table, tilted, in shadow, and the photos where there is no page.
 */
import {
  findPage,
  type Gray,
  inkAndPaper,
  pageSize,
  type Point,
  type Quad,
  splitLevel,
} from '@/files/doc-edges';

/** A picture of [w] × [h]: [table] everywhere, [paper] inside the four corners, with noise. */
function scene(
  w: number,
  h: number,
  corners: Point[],
  paper = 215,
  table = 60,
  more?: (x: number, y: number, v: number, inside: boolean) => number,
): Gray {
  const pixels = new Uint8Array(w * h);
  let seed = 7;
  const noise = () => ((seed = (seed * 1103515245 + 12345) & 0x7fffffff) % 13) - 6;
  const inside = (x: number, y: number) => {
    let sign = 0;
    for (let i = 0; i < 4; i++) {
      const [a, b] = [corners[i], corners[(i + 1) % 4]];
      const c = (b.x - a.x) * (y - a.y) - (b.y - a.y) * (x - a.x);
      if (c === 0) continue;
      if (sign && Math.sign(c) !== sign) return false;
      sign = Math.sign(c);
    }
    return true;
  };
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const on = inside(x + 0.5, y + 0.5);
      const v = (on ? paper : table) + noise();
      pixels[y * w + x] = Math.max(0, Math.min(255, more ? more(x, y, v, on) : v));
    }
  return { width: w, height: h, pixels };
}

const near = (q: Quad | null, want: Point[], w: number, h: number, by = 3) => {
  expect(q).not.toBeNull();
  q!.forEach((p, i) => {
    expect(Math.abs(p.x * w - want[i].x)).toBeLessThanOrEqual(by);
    expect(Math.abs(p.y * h - want[i].y)).toBeLessThanOrEqual(by);
  });
};

describe('finding the page', () => {
  it('a sheet lying straight on a dark table', () => {
    const c = [
      { x: 30, y: 20 },
      { x: 170, y: 20 },
      { x: 170, y: 220 },
      { x: 30, y: 220 },
    ];
    near(findPage(scene(200, 256, c)), c, 200, 256);
  });

  it('photographed at an angle: the four corners, clockwise from the top left', () => {
    const c = [
      { x: 52, y: 30 },
      { x: 180, y: 44 },
      { x: 190, y: 215 },
      { x: 22, y: 198 },
    ];
    near(findPage(scene(210, 250, c)), c, 210, 250);
  });

  it('with print on it and a shadow across it', () => {
    const c = [
      { x: 40, y: 30 },
      { x: 200, y: 36 },
      { x: 206, y: 200 },
      { x: 34, y: 196 },
    ];
    const g = scene(240, 230, c, 220, 50, (x, y, v, on) => {
      if (!on) return v;
      // Lines of text, and the right half a little darker.
      const text = y % 14 < 3 && x % 50 > 6 ? -150 : 0;
      return v + text - (x > 130 ? 35 : 0);
    });
    near(findPage(g), c, 240, 230, 4);
  });

  it('a dark card on a light desk', () => {
    const c = [
      { x: 60, y: 70 },
      { x: 200, y: 70 },
      { x: 200, y: 160 },
      { x: 60, y: 160 },
    ];
    near(findPage(scene(256, 220, c, 50, 210)), c, 256, 220);
  });

  it('no page: one flat surface, a page filling the photo, a small thing, a round thing', () => {
    const all = [
      { x: 0, y: 0 },
      { x: 200, y: 0 },
      { x: 200, y: 200 },
      { x: 0, y: 200 },
    ];
    expect(findPage(scene(200, 200, all, 200, 200))).toBeNull();
    expect(findPage(scene(200, 200, all))).toBeNull();
    const small = [
      { x: 90, y: 90 },
      { x: 120, y: 90 },
      { x: 120, y: 115 },
      { x: 90, y: 115 },
    ];
    expect(findPage(scene(200, 200, small))).toBeNull();
    const round = scene(200, 200, all, 60, 60, (x, y, v) =>
      Math.hypot(x - 100, y - 100) < 70 ? 215 : v,
    );
    expect(findPage(round)).toBeNull();
    expect(findPage({ width: 4, height: 4, pixels: new Uint8Array(16) })).toBeNull();
  });

  it('the level that splits light from dark lies between them', () => {
    const g = scene(100, 100, [
      { x: 20, y: 20 },
      { x: 80, y: 20 },
      { x: 80, y: 80 },
      { x: 20, y: 80 },
    ]);
    const level = splitLevel(g.pixels);
    expect(level).toBeGreaterThanOrEqual(66);
    expect(level).toBeLessThan(209);
  });
});

describe('the page made straight', () => {
  it('its size is its longer sides, in the photo’s pixels', () => {
    const q: Quad = [
      { x: 0.1, y: 0.1 },
      { x: 0.9, y: 0.1 },
      { x: 0.8, y: 0.9 },
      { x: 0.2, y: 0.9 },
    ];
    expect(pageSize(q, 1000, 2000)).toEqual({ width: 800, height: 1603 });
  });

  it('ink becomes black and paper white; a picture with little contrast is left alone', () => {
    const c = [
      { x: 20, y: 20 },
      { x: 180, y: 20 },
      { x: 180, y: 180 },
      { x: 20, y: 180 },
    ];
    const page = scene(200, 200, c, 190, 40, (x, y, v, on) => (on && y % 12 < 2 ? v - 150 : v));
    const q = findPage(page)!;
    const { black, white } = inkAndPaper(page, q);
    expect(black).toBeGreaterThan(30);
    expect(black).toBeLessThan(120);
    expect(white).toBeGreaterThan(175);
    expect(white).toBeLessThan(200);
    const flat = scene(100, 100, c, 120, 120);
    expect(inkAndPaper(flat, null)).toEqual({ black: 0, white: 255 });
  });
});
