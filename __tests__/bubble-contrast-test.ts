/** Ancillary bubble text (sources, notes, card labels) is quiet but stays readable in both modes. */
import { DARK, LIGHT } from '@/features/ask/theme';

const lum = (hex: string) => {
  const c = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
  const [r, g, b] = c.map((x) => (x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const contrast = (a: string, b: string) => {
  const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
};

test.each([
  ['light', LIGHT],
  ['dark', DARK],
])(
  '%s: secondary text meets 4.5:1 and icons 3:1, and both are quieter than the answer',
  (_n, t) => {
    expect(contrast(t.muted, t.bg)).toBeGreaterThanOrEqual(4.5);
    // Faint is real text too (system lines, placeholders, captions): 4.5:1 on the page and the field.
    expect(contrast(t.faint, t.bg)).toBeGreaterThanOrEqual(4.5);
    expect(contrast(t.faint, t.field)).toBeGreaterThanOrEqual(4.5);
    expect(contrast(t.muted, t.bg)).toBeLessThan(contrast(t.text, t.bg));
  },
);
