/**
 * Where the page is in a photo of a document: its four corners, found in a small grey copy of
 * the photo, and the brightness of its paper and ink. Pure (no library): the phone's native
 * side gives the grey pixels and pulls the corners straight (PageScan.kt, PageScan.swift).
 *
 * How: the picture is split into light and dark at the level that separates them best (Otsu);
 * the page is the largest joined area of one of the two that looks like a four-sided shape;
 * its corners are the points furthest out along the two diagonals. A page that fills the photo,
 * or none that stands out, gives null: the photo is then used whole.
 */
export type Gray = { width: number; height: number; pixels: Uint8Array };
export type Point = { x: number; y: number };
/** Corners as fractions of the photo's width and height, clockwise from the top left. */
export type Quad = [Point, Point, Point, Point];

/** A page must cover at least this much of the photo, and fill its four-sided outline this well. */
const MIN_AREA = 0.12;
const MIN_FILL = 0.82;

/** Each pixel as the mean of the 5×5 around it: paper grain and print don't split the page. */
export function blurred(g: Gray): Uint8Array {
  const { width: w, height: h, pixels } = g;
  const pass = (src: Uint8Array, horizontal: boolean) => {
    const out = new Uint8Array(src.length);
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++) {
        let sum = 0;
        let n = 0;
        for (let d = -2; d <= 2; d++) {
          const xx = horizontal ? x + d : x;
          const yy = horizontal ? y : y + d;
          if (xx < 0 || yy < 0 || xx >= w || yy >= h) continue;
          sum += src[yy * w + xx];
          n++;
        }
        out[y * w + x] = Math.round(sum / n);
      }
    return out;
  };
  return pass(pass(pixels, true), false);
}

/** The brightness that best splits the pixels into two groups (Otsu's method). */
export function splitLevel(pixels: Uint8Array): number {
  const hist = new Array<number>(256).fill(0);
  for (const p of pixels) hist[p]++;
  const total = pixels.length;
  let sumAll = 0;
  for (let i = 0; i < 256; i++) sumAll += i * hist[i];
  let below = 0;
  let sumBelow = 0;
  let best = 0;
  let level = 127;
  for (let t = 0; t < 256; t++) {
    below += hist[t];
    if (!below) continue;
    const above = total - below;
    if (!above) break;
    sumBelow += t * hist[t];
    const diff = sumBelow / below - (sumAll - sumBelow) / above;
    const between = below * above * diff * diff;
    if (between > best) {
      best = between;
      level = t;
    }
  }
  return level;
}

const area = (q: Point[]) => {
  let a = 0;
  for (let i = 0; i < q.length; i++) {
    const [p, n] = [q[i], q[(i + 1) % q.length]];
    a += p.x * n.y - n.x * p.y;
  }
  return Math.abs(a) / 2;
};

/** Whether the four corners turn the same way all round (no dent, no crossing). */
const convex = (q: Point[]) => {
  let sign = 0;
  for (let i = 0; i < 4; i++) {
    const [a, b, c] = [q[i], q[(i + 1) % 4], q[(i + 2) % 4]];
    const cross = (b.x - a.x) * (c.y - b.y) - (b.y - a.y) * (c.x - b.x);
    if (Math.abs(cross) < 1e-9) return false;
    if (sign && Math.sign(cross) !== sign) return false;
    sign = Math.sign(cross);
  }
  return true;
};

/** The largest joined area of pixels for which [inside] holds: its size and corner points. */
function largestArea(w: number, h: number, inside: (i: number) => boolean) {
  const seen = new Uint8Array(w * h);
  const stack = new Int32Array(w * h);
  let best: { count: number; corners: Point[] } | null = null;
  for (let start = 0; start < w * h; start++) {
    if (seen[start] || !inside(start)) continue;
    let top = 0;
    stack[top++] = start;
    seen[start] = 1;
    let count = 0;
    // Furthest out along the diagonals: least and most x + y, most and least x − y.
    let tl = start;
    let br = start;
    let tr = start;
    let bl = start;
    const sum = (i: number) => (i % w) + Math.floor(i / w);
    const dif = (i: number) => (i % w) - Math.floor(i / w);
    while (top) {
      const i = stack[--top];
      count++;
      if (sum(i) < sum(tl)) tl = i;
      if (sum(i) > sum(br)) br = i;
      if (dif(i) > dif(tr)) tr = i;
      if (dif(i) < dif(bl)) bl = i;
      const x = i % w;
      const y = (i - x) / w;
      const add = (k: number) => {
        if (seen[k] || !inside(k)) return;
        seen[k] = 1;
        stack[top++] = k;
      };
      if (x > 0) add(i - 1);
      if (x < w - 1) add(i + 1);
      if (y > 0) add(i - w);
      if (y < h - 1) add(i + w);
    }
    if (!best || count > best.count) {
      const pt = (i: number): Point => ({ x: i % w, y: Math.floor(i / w) });
      best = { count, corners: [pt(tl), pt(tr), pt(br), pt(bl)] };
    }
  }
  return best;
}

/**
 * The page's corners in [g], or null when no page stands out from what it lies on (it fills the
 * photo, lies on something as light as itself, or is not four-sided).
 */
export function findPage(g: Gray): Quad | null {
  const { width: w, height: h } = g;
  if (w < 8 || h < 8 || g.pixels.length < w * h) return null;
  const soft = blurred(g);
  const level = splitLevel(soft);
  let best: { quad: Point[]; score: number } | null = null;
  // Paper lighter than the table, or darker (a dark card on a light desk).
  for (const light of [true, false]) {
    const found = largestArea(w, h, (i) => soft[i] > level === light);
    if (!found) continue;
    const q = found.corners;
    const a = area(q);
    if (a < MIN_AREA * w * h || !convex(q)) continue;
    const fill = found.count / a;
    // Its outline all along the photo's edge is the table, not a page (or a page with no edge).
    const onEdge = q.filter((p) => p.x <= 1 || p.y <= 1 || p.x >= w - 2 || p.y >= h - 2).length;
    if (fill < MIN_FILL || fill > 1.25 || onEdge >= 3) continue;
    const score = Math.min(fill, 1 / fill) * (light ? 1.02 : 1);
    if (!best || score > best.score) best = { quad: q, score };
  }
  if (!best) return null;
  // Pixel centres to fractions of the photo; the corner pixels belong to the page.
  const frac = (p: Point): Point => ({
    x: Math.min(1, Math.max(0, (p.x + 0.5) / w)),
    y: Math.min(1, Math.max(0, (p.y + 0.5) / h)),
  });
  const [tl, tr, br, bl] = best.quad.map(frac);
  return [tl, tr, br, bl];
}

const dist = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);

/** The straightened page's size in pixels for a photo of [width] × [height]: its longer sides. */
export function pageSize(
  q: Quad,
  width: number,
  height: number,
): { width: number; height: number } {
  const px = q.map((p) => ({ x: p.x * width, y: p.y * height }));
  return {
    width: Math.max(1, Math.round(Math.max(dist(px[0], px[1]), dist(px[3], px[2])))),
    height: Math.max(1, Math.round(Math.max(dist(px[0], px[3]), dist(px[1], px[2])))),
  };
}

/** Whether (x, y) is inside the four corners (all on the same side of each edge). */
const within = (q: Point[], x: number, y: number) => {
  let sign = 0;
  for (let i = 0; i < 4; i++) {
    const [a, b] = [q[i], q[(i + 1) % 4]];
    const cross = (b.x - a.x) * (y - a.y) - (b.y - a.y) * (x - a.x);
    if (cross === 0) continue;
    if (sign && Math.sign(cross) !== sign) return false;
    sign = Math.sign(cross);
  }
  return true;
};

/**
 * The brightness of the page's ink and paper: what becomes black and what becomes white when
 * the page is cleaned. Ink is the darkest few per cent; paper is the usual brightness of the
 * lighter part, so shadows and an off-white sheet come out white. A page with little contrast
 * (a photo, not a document) is left as it is: 0 and 255.
 */
export function inkAndPaper(g: Gray, q: Quad | null): { black: number; white: number } {
  const { width: w, height: h, pixels } = g;
  const corners = q?.map((p) => ({ x: p.x * w, y: p.y * h }));
  const hist = new Array<number>(256).fill(0);
  let n = 0;
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      if (corners && !within(corners, x + 0.5, y + 0.5)) continue;
      hist[pixels[y * w + x]]++;
      n++;
    }
  if (!n) return { black: 0, white: 255 };
  const at = (share: number) => {
    let seen = 0;
    for (let i = 0; i < 256; i++) {
      seen += hist[i];
      if (seen >= n * share) return i;
    }
    return 255;
  };
  const black = at(0.02);
  const white = at(0.6);
  // Paper takes up most of a document: where it doesn't, or ink and paper are close, keep it.
  if (white - black < 60 || white < 110) return { black: 0, white: 255 };
  return { black: Math.min(black + 10, white - 40), white };
}

const B64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';

/** Base64 as bytes (the grey pixels come from the phone's native side this way). */
export function grayFromBase64(text: string): Uint8Array {
  const clean = text.replace(/[^A-Za-z0-9+/]/g, '');
  const out = new Uint8Array(Math.floor((clean.length * 3) / 4));
  let o = 0;
  for (let i = 0; i + 1 < clean.length; i += 4) {
    const [a, b, c, d] = [0, 1, 2, 3].map((k) => B64.indexOf(clean[i + k] ?? 'A'));
    const n = (a << 18) | (b << 12) | (c << 6) | d;
    out[o++] = (n >> 16) & 0xff;
    if (i + 2 < clean.length) out[o++] = (n >> 8) & 0xff;
    if (i + 3 < clean.length) out[o++] = n & 0xff;
  }
  return out.subarray(0, o);
}
