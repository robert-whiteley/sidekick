/**
 * A closer look at a photo (closer-look-logic.ts, closer-look.ts): the model replies LOOK
 * instead of an answer, the photo's four parts are cut from the original, and the answer comes
 * from them; it may name a part to follow further.
 */
import { askWithCloserLooks, askWithoutLooks, type LookDeps, NOT_SEEN } from '@/engine/closer-look';
import {
  canLookCloser,
  LOOK_BUDGET_MS,
  LOOK_OFFER,
  MAX_LOOKS,
  mayBeLook,
  mayLookAgain,
  parseLook,
  PARTS,
  partsOf,
  type Region,
  severalPhotosLine,
  within,
} from '@/engine/closer-look-logic';

jest.mock('../modules/sidekick-native', () => ({ __esModule: true, default: {} }));
jest.mock('@/engine/photo-ocr', () => ({ photoTextOrNull: async () => null }));

describe('the request for a closer look', () => {
  test('a reply whose first line is LOOK is one, with the part it names if any', () => {
    expect(parseLook('LOOK')).toEqual({ part: null });
    expect(parseLook(' LOOK.\n')).toEqual({ part: null });
    expect(parseLook('LOOK 2')).toEqual({ part: 2 });
    expect(parseLook('LOOK: picture 4')).toEqual({ part: 4 });
    expect(parseLook('LOOK part 3.')).toEqual({ part: 3 });
    // A number that is no part, or a box of numbers: a look, with no part named.
    expect(parseLook('LOOK 7')).toEqual({ part: null });
    expect(parseLook('LOOK 650 650 680 680')).toEqual({ part: null });
  });

  test('a sentence under the request, or the request after "I cannot see it", still asks', () => {
    // Both seen from the model on the bench.
    expect(parseLook('LOOK 2\n\nI cannot see any white sign in the photo.')).toEqual({ part: 2 });
    expect(parseLook('I cannot see a white sign in the photo you provided. LOOK')).toEqual({
      part: null,
    });
  });

  test('an answer is never taken for one, whatever its words', () => {
    for (const reply of [
      'The sign says 47.',
      'LOOK at the top left: it is a robin.',
      'Look closely and you will see 3 dots.',
      'Look',
      'I would LOOK 2 if I could',
      'The sign says LOOK',
      'LOOKS like a robin',
      '',
    ])
      expect(parseLook(reply)).toBeNull();
  });

  test('while it could still become one, the words are held back; an answer shows at once', () => {
    for (const held of ['', 'L', 'LOO', 'LOOK', 'LOOK ', 'LOOK 2', 'LOOK pic', 'LOOK part 3.'])
      expect(mayBeLook(held)).toBe(true);
    // Once the first line is a request, what follows is never shown.
    expect(mayBeLook('LOOK 2\n\nI cannot see')).toBe(true);
    for (const shown of ['T', 'Lo', 'Look', 'LOOK a', 'The sign', 'LOOKS like a robin'])
      expect(mayBeLook(shown)).toBe(false);
  });

  test('a long run of letters is read at once (no backtracking)', () => {
    const start = Date.now();
    expect(mayBeLook(`LOOK ${'p'.repeat(50_000)}!`)).toBe(false);
    expect(Date.now() - start).toBeLessThan(500);
  });
});

describe('the parts that are cut', () => {
  test('four parts, numbered across then down, each a little over half so nothing is split', () => {
    expect(PARTS).toHaveLength(4);
    expect(PARTS.map((p) => [p.x > 0, p.y > 0])).toEqual([
      [false, false],
      [true, false],
      [false, true],
      [true, true],
    ]);
    for (const p of PARTS) {
      expect(p.w).toBeGreaterThan(0.5);
      expect(p.x + p.w).toBeLessThanOrEqual(1 + 1e-9);
      expect(p.y + p.h).toBeLessThanOrEqual(1 + 1e-9);
    }
    // A thing on the middle line (48–52 %) is whole in a part.
    expect(PARTS[0].x + PARTS[0].w).toBeGreaterThan(0.52);
    expect(PARTS[1].x).toBeLessThan(0.48);
  });

  test('the parts of a part are parts of the whole photo', () => {
    const inner = partsOf(PARTS[3]);
    expect(inner[0].x).toBeCloseTo(PARTS[3].x);
    expect(inner[0].w).toBeCloseTo(PARTS[3].w * PARTS[3].w);
    expect(within({ x: 0.5, y: 0, w: 0.5, h: 1 }, { x: 0.5, y: 0.5, w: 0.5, h: 0.25 })).toEqual({
      x: 0.75,
      y: 0.5,
      w: 0.25,
      h: 0.25,
    });
  });

  test('offered only when a part holds clearly more than the model was shown of it', () => {
    expect(canLookCloser(4000, 3000)).toBe(true);
    expect(canLookCloser(768, 576)).toBe(false);
    expect(canLookCloser(900, 700)).toBe(false);
    expect(canLookCloser(0, 0)).toBe(false);
  });

  test('the first look is always given; later ones only inside the time budget, three at most', () => {
    expect(mayLookAgain(0, 10 * LOOK_BUDGET_MS, 60_000)).toBe(true);
    expect(mayLookAgain(1, 20_000, 20_000)).toBe(true);
    expect(mayLookAgain(1, LOOK_BUDGET_MS - 10_000, 20_000)).toBe(false);
    expect(mayLookAgain(MAX_LOOKS, 0, 0)).toBe(false);
  });
});

describe('asking with closer looks', () => {
  type Call = { prompt: string; images: string[] };
  const run = async (
    replies: string[],
    o: {
      size?: { width: number; height: number } | null;
      passMs?: number;
      cut?: boolean;
      extra?: string[];
    } = {},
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
      readText: async (p) => (p === '/cut/2.jpg' ? 'PLUM' : null),
      done: (p) => done.push(p),
      now: () => clock,
    };
    const r = await askWithCloserLooks({
      image: '/photo.jpg',
      extra: o.extra,
      prompt: 'Question: what is on the label?',
      question: 'Question: what is on the label?',
      onText: (t) => shown.push(t),
      deps,
      ask: async (prompt, images, onText) => {
        calls.push({ prompt, images });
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

  test('the other view goes with the photo on every whole-photo pass, never cut', async () => {
    const { calls } = await run(['It is a robin.'], { extra: ['/now.jpg'] });
    expect(calls[0].images).toEqual(['/photo.jpg', '/now.jpg']);
    const small = await run(['It is a robin.'], {
      extra: ['/now.jpg'],
      size: { width: 300, height: 200 },
    });
    expect(small.calls[0].images).toEqual(['/photo.jpg', '/now.jpg']);
  });

  test('an answer at once: one pass, with the offer, and its words shown as written', async () => {
    const { r, calls, shown } = await run(['It is a robin.']);
    expect(r.text).toBe('It is a robin.');
    expect(r.looks).toBe(0);
    expect(calls).toEqual([
      { prompt: `${LOOK_OFFER}Question: what is on the label?`, images: ['/photo.jpg'] },
    ]);
    expect(shown.at(-1)).toBe('It is a robin.');
  });

  test('a photo no bigger than the model sees gets no offer', async () => {
    const { calls } = await run(['A cat.'], { size: { width: 640, height: 480 } });
    expect(calls[0].prompt).toBe('Question: what is on the label?');
    expect((await run(['A cat.'], { size: null })).calls[0].prompt).not.toContain('LOOK');
  });

  test('LOOK: the four parts are cut from the original and the answer comes from them; the request is never shown', async () => {
    const { r, calls, shown, cuts, done } = await run(['LOOK', 'The label says PLUM.']);
    expect(r.text).toBe('The label says PLUM.');
    expect(r.looks).toBe(1);
    expect(cuts).toEqual([...PARTS]);
    expect(calls[1].images).toEqual(['/cut/1.jpg', '/cut/2.jpg', '/cut/3.jpg', '/cut/4.jpg']);
    expect(calls[1].prompt).toContain('enlarged');
    expect(calls[1].prompt).toContain('Question: what is on the label?');
    // Each part's own text (OCR) goes with it, under its number.
    expect(calls[1].prompt).toContain('picture 2 by OCR (exact): "PLUM"');
    expect(shown.some((t) => t.includes('LOOK'))).toBe(false);
    expect(done).toEqual(calls[1].images);
    // Both passes' time.
    expect(r.stats.totalMs).toBe(10_000);
  });

  test('a part named after that: its own four parts, a smaller piece of the photo', async () => {
    const { r, cuts, calls } = await run(['LOOK', 'LOOK 4', 'A wren.']);
    expect(r.looks).toBe(2);
    expect(cuts).toHaveLength(8);
    expect(cuts.slice(4)).toEqual(partsOf(PARTS[3]));
    expect(calls[2].images).toHaveLength(4);
  });

  test('asked again without saying which part: told to answer from the photo', async () => {
    const { r, calls } = await run(['LOOK', 'LOOK', 'Too small to read.']);
    expect(r.looks).toBe(1);
    expect(calls[2].images).toEqual(['/photo.jpg']);
    expect(calls[2].prompt).toContain('No closer look is possible');
    expect(r.text).toBe('Too small to read.');
  });

  test('slow passes: the first look is given and it is told to answer; no second look starts', async () => {
    const { r, calls } = await run(['LOOK', 'LOOK 1', 'Too blurred to say.'], { passMs: 50_000 });
    expect(r.looks).toBe(1);
    expect(calls[1].prompt).toContain('Answer now');
    expect(calls[2].prompt).toContain('No closer look is possible');
    expect(r.text).toBe('Too blurred to say.');
  });

  test('never more than three looks, and never past the photo’s own pixels', async () => {
    const big = await run(['LOOK', 'LOOK 1', 'LOOK 1', 'LOOK 1', 'LOOK 1'], {
      passMs: 1_000,
      size: { width: 12000, height: 9000 },
    });
    expect(big.r.looks).toBe(MAX_LOOKS);
    expect(big.calls).toHaveLength(5);
    // It never answered: said plainly.
    expect(big.r.text).toBe(NOT_SEEN);
    // A 1600 px photo has one look in it: its parts' parts would only be blur.
    const small = await run(['LOOK', 'LOOK 1', 'A tag.'], {
      passMs: 1_000,
      size: { width: 1600, height: 1200 },
    });
    expect(small.r.looks).toBe(1);
    expect(small.calls[1].prompt).toContain('Answer now');
  });

  test('the parts cannot be cut: answered from the whole photo', async () => {
    const { r, calls } = await run(['LOOK', 'A bird, I think.'], { cut: false });
    expect(r.looks).toBe(0);
    expect(calls[1].images).toEqual(['/photo.jpg']);
    expect(r.text).toBe('A bird, I think.');
  });
});

test('several photos are announced with their count; one photo needs no line', () => {
  expect(severalPhotosLine(3)).toContain('3 photos');
  expect(severalPhotosLine(1)).toBe('');
});

describe('a closer look asked for where none can be given', () => {
  const run = async (replies: string[]) => {
    const prompts: string[] = [];
    const shown: string[] = [];
    const r = await askWithoutLooks({
      images: [],
      prompt: 'Question: what did the small sign say?',
      question: 'Question: what did the small sign say?',
      onText: (t) => shown.push(t),
      ask: async (prompt, _images, onText) => {
        prompts.push(prompt);
        const text = replies[prompts.length - 1] ?? '';
        for (let i = 1; i < text.length; i++) onText(text.slice(0, i));
        onText(text);
        return { text, stats: { totalMs: 1_000, ttftMs: 100 } };
      },
    });
    return { r, prompts, shown };
  };

  test('an answer is shown as written, in one pass', async () => {
    const { r, prompts, shown } = await run(['It said PRIVATE CAR PARK.']);
    expect(r.text).toBe('It said PRIVATE CAR PARK.');
    expect(prompts).toHaveLength(1);
    expect(shown.at(-1)).toBe('It said PRIVATE CAR PARK.');
  });

  test('the bare word LOOK never reaches the chat: asked again, told there is no photo', async () => {
    const { r, prompts, shown } = await run(['LOOK', 'It said PRIVATE CAR PARK.']);
    expect(prompts[1]).toMatch(/no photo to enlarge/);
    expect(r.text).toBe('It said PRIVATE CAR PARK.');
    expect(r.stats.totalMs).toBe(2_000);
    expect(shown.some((t) => /^\s*LOOK/.test(t))).toBe(false);
  });

  test('LOOK twice: the reply is that it could not be made out', async () => {
    const { r, shown } = await run(['LOOK', 'LOOK 2']);
    expect(r.text).toBe(NOT_SEEN);
    expect(shown).toEqual([NOT_SEEN]);
  });

  test('a short answer held back while it might have been LOOK is still shown', async () => {
    const { shown } = await run(['L']);
    expect(shown.at(-1)).toBe('L');
  });
});
