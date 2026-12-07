import { fixArithmetic } from '@/engine/answer-check';
import { readDate } from '@/integrations/date-words';
import { calculateTool } from '@/integrations/compute';

describe('fixArithmetic', () => {
  it('puts a wrong sum right and the same wrong number after it', () => {
    const t = '1. 3 × 8.99 = 26.98\n2. 50 - 26.98 - 2.50 = 20.52\nAnswer: 20.52 left';
    const f = fixArithmetic(t);
    expect(f).toContain('3 × 8.99 = 26.97');
    expect(f).toContain('50 - 26.97 - 2.50 = 20.53');
  });
  it('leaves right sums and rounded divisions alone', () => {
    const t = '60*3=180\n10/3=3.33\n(30+4)/2=17';
    expect(fixArithmetic(t)).toBe(t);
  });
  it('fixes the answer line that repeats a wrong result', () => {
    expect(fixArithmetic('60*3 = 190. Answer: 190')).toBe('60*3 = 180. Answer: 180');
  });
  it('ignores text with no sum', () => {
    expect(fixArithmetic('The owl is second.')).toBe('The owl is second.');
  });
});

describe('the clock line as a date', () => {
  it('reads a copied "Mon Dec 07 2026 19:21"', () => {
    const r = readDate('Mon Dec 07 2026 19:21', new Date(2026, 11, 7, 19, 21));
    expect(r && r.kind === 'date' && r.date.getMonth()).toBe(11);
  });
  it('still reads weekday phrases', () => {
    expect(readDate('next monday', new Date(2026, 11, 7))?.kind).toBe('date');
    expect(readDate('friday after next', new Date(2026, 11, 7))?.kind).toBe('date');
  });
});

describe('calculateTool', () => {
  it('is null for a word problem, so the request goes on to be answered', () => {
    expect(calculateTool('the ball costs five cents')).toBeNull();
  });
});
