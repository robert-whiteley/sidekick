import {
  addReferent,
  dropReferentsIn,
  FILL_REFERENTS_MAX,
  fillRecent,
  REFERENT_LIFE_MS,
  REFERENTS_MAX,
  referentsLine,
} from '@/engine/referents-logic';

const r = (kind: string, at: number, gist = kind) => ({ kind, at, gist });

describe('referents', () => {
  it('lists the newest first, with its age', () => {
    const now = 10 * 60_000;
    const l = referentsLine([r('file a.pdf', 0, 'a.pdf'), r('photo', 9 * 60_000, 'advert')], now);
    expect(l).toMatch(/1\. photo, 1 min ago: advert\n2\. file a\.pdf, 10 min ago: a\.pdf/);
  });
  it('keeps few, short and recent', () => {
    let l: ReturnType<typeof r>[] = [];
    for (let i = 0; i < 9; i++) l = addReferent(l, r('answer', i * 1000, `g${i}`));
    expect(l).toHaveLength(REFERENTS_MAX);
    expect(addReferent(l, r('x', 3 * REFERENT_LIFE_MS))).toHaveLength(1);
    expect(referentsLine([], 0)).toBe('');
    expect(referentsLine([r('a', 0, 'x'.repeat(500))], 0).length).toBeLessThan(300);
  });
  it('drops what came in a deleted stretch of time', () => {
    const l = [r('a', 100), r('b', 5000), r('c', 9000)];
    expect(dropReferentsIn(l, 4000, 8000).map((x) => x.kind)).toEqual(['a', 'c']);
  });
  it("gives a tool's argument pass only the newest things", () => {
    // Phone, 21 Dec: a reminder after a few requests read 253 tokens for its arguments.
    const now = 10 * 60_000;
    const all = referentsLine(
      [r('alarm', 0, 'g0'), r('answer', 1000, 'g1'), r('photo', 2000, 'g2'), r('file', 3000, 'g3')],
      now,
    );
    const lines = fillRecent(all, false, false).split('\n');
    expect(lines.filter((l) => /^\d+\. /.test(l))).toHaveLength(FILL_REFERENTS_MAX);
    expect(lines[0]).toBe(all.split('\n')[0]);
    expect(lines[1]).toContain('g3');
    expect(lines[2]).toContain('g2');
    expect(fillRecent(all, false, false).endsWith('\n')).toBe(true);
    // A request of its own after an exchange: no list at all; a reply to it: the list.
    expect(fillRecent(all, true, false)).toBe('');
    expect(fillRecent(all, true, true)).toContain('g3');
    expect(fillRecent('', false, false)).toBe('');
  });
});
