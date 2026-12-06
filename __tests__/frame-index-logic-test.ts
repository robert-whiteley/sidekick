import {
  normaliseOcr,
  parseFrameLineV2,
  pictureProblem,
  shouldRunOcr,
} from '../src/memory/frame-index-logic';

const base = {
  kind: 'frame',
  v: 2,
  at: 1000,
  path: '/c/1000.jpg',
  sharp: 120,
  dark: 0.3,
  motion: 0.1,
};

describe('parseFrameLineV2', () => {
  it('parses a full line', () => {
    const f = parseFrameLineV2(
      JSON.stringify({
        ...base,
        vec2: [1, 2, 3],
        ocrText: ' OAKWOOD \n SCHOOL ',
        lens: 'back',
        src: 'phone',
      }),
      3,
    );
    expect(f?.vec2).toEqual([1, 2, 3]);
    expect(f?.ocrText).toBe('OAKWOOD SCHOOL');
    expect(f?.quality).toEqual({ sharp: 120, dark: 0.3, motion: 0.1 });
    expect(f?.lens).toBe('back');
  });
  it('keeps a frame with no vector (model missing) so it is embedded later', () => {
    expect(parseFrameLineV2(JSON.stringify({ ...base, vec2: null }), 3)?.vec2).toBeNull();
    expect(parseFrameLineV2(JSON.stringify(base), 3)?.vec2).toBeNull();
  });
  it('rejects wrong vector size, no fast model configured, v1 lines and junk', () => {
    expect(parseFrameLineV2(JSON.stringify({ ...base, vec2: [1, 2] }), 3)).toBeNull();
    expect(parseFrameLineV2(JSON.stringify({ ...base, vec2: [1, 2, 3] }), null)).toBeNull();
    expect(parseFrameLineV2(JSON.stringify({ ...base, v: 1 }), 3)).toBeNull();
    expect(parseFrameLineV2(JSON.stringify({ ...base, vec2: [1, 'x', 3] }), 3)).toBeNull();
    expect(parseFrameLineV2('not json')).toBeNull();
    expect(parseFrameLineV2(JSON.stringify({ kind: 'speech', v: 2 }))).toBeNull();
  });
});

describe('quality and OCR cadence', () => {
  const ok = { sharp: 100, dark: 0.3, motion: 0 };
  it('names the picture problem', () => {
    expect(pictureProblem(ok)).toBeNull();
    expect(pictureProblem({ ...ok, dark: 0.95 })).toBe('dark');
    expect(pictureProblem({ ...ok, sharp: 10 })).toBe('blurred');
    expect(pictureProblem({ ...ok, sharp: 0 })).toBeNull();
  });
  it('reads text only when the gate fired, spaced out, and the frame is readable', () => {
    const a = { textPresent: true, now: 5000, lastOcrAt: 0, everyMs: 2000, quality: ok };
    expect(shouldRunOcr(a)).toBe(true);
    expect(shouldRunOcr({ ...a, textPresent: false })).toBe(false);
    expect(shouldRunOcr({ ...a, lastOcrAt: 4000 })).toBe(false);
    expect(shouldRunOcr({ ...a, quality: { ...ok, sharp: 5 } })).toBe(false);
  });
  it('normalises whitespace', () => expect(normaliseOcr('a\n\n b  ')).toBe('a b'));
});
