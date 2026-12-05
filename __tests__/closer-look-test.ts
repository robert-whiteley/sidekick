/**
 * A closer look at a photo (closer-look-logic.ts, closer-look.ts): the model replies with a box
 * instead of an answer, the part is cut from the original, and the answer comes from the cut.
 */
import { askWithCloserLooks, type LookDeps, NOT_SEEN } from '@/engine/closer-look';
import {
  canLookCloser,
  LOOK_BUDGET_MS,
  LOOK_OFFER,
  lookRegion,
  MAX_LOOKS,
  mayBeLook,
  mayLookAgain,
  minFraction,
  parseLook,
  type Region,
  severalPhotosLine,
  within,
} from '@/engine/closer-look-logic';

jest.mock('../modules/sidekick-native', () => ({ __esModule: true, default: {} }));
jest.mock('@/engine/photo-ocr', () => ({ photoTextOrNull: async () => null }));

/** The box a reply asks for, rounded (fractions of the photo). */
const box = (reply: string) => {
  const r = parseLook(reply);
  return r && [r.x, r.y, r.w, r.h].map((n) => Math.round(n * 1000) / 1000);
};

describe('the request for a closer look', () => {
  test('a reply that is only LOOK and a box is one; the box is ymin xmin ymax xmax on 0–1000', () => {
    expect(box('LOOK 200 400 300 600')).toEqual([0.4, 0.2, 0.2, 0.1]);
    expect(box(' LOOK [200, 400, 300, 600]\n')).toEqual([0.4, 0.2, 0.2, 0.1]);
    expect(box('LOOK: 0.2 0.4 0.3 0.6')).toEqual([0.4, 0.2, 0.2, 0.1]);
  });

  test('corners given the other way round, or past the edge, still give a box in the photo', () => {
    expect(box('LOOK 300 600 200 400')).toEqual([0.4, 0.2, 0.2, 0.1]);
    expect(box('LOOK 900 900 1200 1500')).toEqual([0.9, 0.9, 0.1, 0.1]);
  });

  test('an answer is never taken for one, whatever its words', () => {
    for (const reply of [
      'The sign says 47.',
      'LOOK at the top left: it is a robin.',
      'Look closely and you will see 3 dots.',
      'LOOK 200 400',
      'I would LOOK 200 400 300 600',
      'LOOK 200 400 300 600 and then tell me',
      '',
    ])
      expect(parseLook(reply)).toBeNull();
  });

  test('while it could still become one, the words are held back; an answer shows at once', () => {
    for (const held of [
      '',
      'L',
      'LOO',
      'LOOK',
      'LOOK ',
      'LOOK 2',
      'LOOK [200, 4',
      'LOOK 200 400 300 600',
    ])
      expect(mayBeLook(held)).toBe(true);
    for (const shown of ['T', 'Lo', 'Look', 'LOOK a', 'The sign', 'LOOKS like a robin'])
      expect(mayBeLook(shown)).toBe(false);
  });
});

describe('the part that is cut', () => {
  const inside = (r: Region) =>
    r.x >= 0 && r.y >= 0 && r.x + r.w <= 1 + 1e-9 && r.y + r.h <= 1 + 1e-9;

  test('the box gets a margin, and a small box is not cut smaller than is worth it', () => {
    const r = lookRegion({ x: 0.4, y: 0.2, w: 0.2, h: 0.2 });
    expect(r.w).toBeCloseTo(0.3);
    expect(r.x).toBeCloseTo(0.35);
    const tiny = lookRegion({ x: 0.5, y: 0.5, w: 0.01, h: 0.01 }, 0.2);
    expect(tiny.w).toBeCloseTo(0.2);
    expect(tiny.x + tiny.w / 2).toBeCloseTo(0.505);
  });

  test('a box at the edge stays inside the photo; a thin one is widened', () => {
    expect(inside(lookRegion({ x: 0.95, y: 0, w: 0.05, h: 0.05 }))).toBe(true);
    const thin = lookRegion({ x: 0.1, y: 0.1, w: 0.02, h: 0.6 });
    expect(thin.w).toBeGreaterThanOrEqual(thin.h / 2 - 1e-9);
    expect(inside(lookRegion({ x: 0, y: 0, w: 1, h: 1 }))).toBe(true);
  });

  test('a box inside a part is that part of the whole photo', () => {
    const part = { x: 0.5, y: 0.5, w: 0.5, h: 0.25 };
    expect(within(part, { x: 0.5, y: 0, w: 0.5, h: 1 })).toEqual({
      x: 0.75,
      y: 0.5,
      w: 0.25,
      h: 0.25,
    });
  });

  test('offered only when the original holds more than the model is shown', () => {
    expect(canLookCloser(4000, 3000)).toBe(true);
    expect(canLookCloser(768, 576)).toBe(false);
    expect(minFraction(4000)).toBeCloseTo(0.096);
    expect(minFraction(300)).toBe(1);
  });

  test('the first look is always given; later ones only inside the time budget, three at most', () => {
    expect(mayLookAgain(0, 10 * LOOK_BUDGET_MS, 60_000)).toBe(true);
    expect(mayLookAgain(1, 20_000, 20_000)).toBe(true);
    expect(mayLookAgain(1, LOOK_BUDGET_MS - 10_000, 20_000)).toBe(false);
    expect(mayLookAgain(MAX_LOOKS, 0, 0)).toBe(false);
  });
});

describe('asking with closer looks', () => {
  type Call = { prompt: string; image: string | null };
  const run = async (
    replies: string[],
    o: { size?: { width: number; height: number } | null; passMs?: number; cut?: boolean } = {},
  ) => {
    const calls: Call[] = [];
    const shown: string[] = [];
    const cuts: Region[] = [];
    const done: string[] = [];
    let clock = 0;
    const deps: LookDeps = {
      size: () => (o.size === undefined ? { width: 4000, height: 3000 } : o.size),
      cut: async (_p, r, n) => {
        if (o.cut === false) return null;
        cuts.push(r);
        return `/cut/${n}.jpg`;
      },
      readText: async (p) => (p === '/cut/1.jpg' ? 'PLUM' : null),
      done: (p) => done.push(p),
      now: () => clock,
    };
    const r = await askWithCloserLooks({
      image: '/photo.jpg',
      prompt: 'Question: what is on the label?',
      question: 'Question: what is on the label?',
      onText: (t) => shown.push(t),
      deps,
      ask: async (prompt, image, onText) => {
        calls.push({ prompt, image });
        const text = replies[calls.length - 1] ?? '';
        // Streamed a few characters at a time, as the model writes.
        for (let i = 3; i < text.length; i += 3) onText(text.slice(0, i));
        onText(text);
        clock += o.passMs ?? 5_000;
        return { text, stats: { totalMs: o.passMs ?? 5_000, ttftMs: 1_000 } };
      },
    });
    return { r, calls, shown, cuts, done };
  };

  test('an answer at once: one pass, with the offer, and its words shown as written', async () => {
    const { r, calls, shown } = await run(['It is a robin.']);
    expect(r.text).toBe('It is a robin.');
    expect(r.looks).toBe(0);
    expect(calls).toEqual([
      { prompt: `${LOOK_OFFER}Question: what is on the label?`, image: '/photo.jpg' },
    ]);
    expect(shown.at(-1)).toBe('It is a robin.');
  });

  test('a photo no bigger than the model sees gets no offer', async () => {
    const { calls } = await run(['A cat.'], { size: { width: 640, height: 480 } });
    expect(calls[0].prompt).toBe('Question: what is on the label?');
    expect((await run(['A cat.'], { size: null })).calls[0].prompt).not.toContain('LOOK');
  });

  test('a box: that part is cut from the original and the answer comes from it; the request is never shown', async () => {
    const { r, calls, shown, cuts, done } = await run([
      'LOOK 400 600 500 700',
      'The label says PLUM.',
    ]);
    expect(r.text).toBe('The label says PLUM.');
    expect(r.looks).toBe(1);
    expect(cuts).toHaveLength(1);
    // The box (x 0.6–0.7, y 0.4–0.5) is inside the cut.
    expect(cuts[0].x).toBeLessThanOrEqual(0.6);
    expect(cuts[0].x + cuts[0].w).toBeGreaterThanOrEqual(0.7);
    expect(calls[1].image).toBe('/cut/1.jpg');
    expect(calls[1].prompt).toContain('enlarged');
    expect(calls[1].prompt).toContain('Question: what is on the label?');
    // The cut's own text (OCR) goes with it.
    expect(calls[1].prompt).toContain('PLUM');
    expect(shown.some((t) => t.includes('LOOK'))).toBe(false);
    expect(done).toEqual(['/cut/1.jpg']);
    // Both passes' time.
    expect(r.stats.totalMs).toBe(10_000);
  });

  test('a second box is inside the first cut, so it is a smaller part of the photo', async () => {
    const { r, cuts } = await run(['LOOK 0 0 500 500', 'LOOK 0 0 500 500', 'A wren.']);
    expect(r.looks).toBe(2);
    expect(cuts[1].w).toBeLessThan(cuts[0].w);
    expect(cuts[1].x + cuts[1].w).toBeLessThanOrEqual(cuts[0].x + cuts[0].w + 1e-9);
  });

  test('slow passes: the first look is given and it is told to answer; no second look starts', async () => {
    const { r, calls } = await run(
      ['LOOK 0 0 500 500', 'LOOK 0 0 500 500', 'Too blurred to say.'],
      {
        passMs: 50_000,
      },
    );
    expect(r.looks).toBe(1);
    expect(calls[1].prompt).toContain('Answer now');
    // It still asked: one plain answer from the whole photo, with no offer.
    expect(calls[2].image).toBe('/photo.jpg');
    expect(calls[2].prompt).toContain('No closer look is possible');
    expect(r.text).toBe('Too blurred to say.');
  });

  test('never more than three looks', async () => {
    const { r, calls } = await run(
      [
        'LOOK 0 0 900 900',
        'LOOK 0 0 900 900',
        'LOOK 0 0 900 900',
        'LOOK 0 0 900 900',
        'LOOK 1 1 2 2',
      ],
      { passMs: 1_000 },
    );
    expect(r.looks).toBe(MAX_LOOKS);
    expect(calls).toHaveLength(5);
    // It never answered: said plainly.
    expect(r.text).toBe(NOT_SEEN);
  });

  test('the part cannot be cut: answered from the whole photo', async () => {
    const { r, calls } = await run(['LOOK 0 0 500 500', 'A bird, I think.'], { cut: false });
    expect(r.looks).toBe(0);
    expect(calls[1].image).toBe('/photo.jpg');
    expect(r.text).toBe('A bird, I think.');
  });
});

test('several photos are announced with their count; one photo needs no line', () => {
  expect(severalPhotosLine(3)).toContain('3 photos');
  expect(severalPhotosLine(1)).toBe('');
});
