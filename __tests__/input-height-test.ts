import { readFileSync } from 'fs';
import { join } from 'path';
import { growMaxHeight, isMultiLine } from '../src/ui/input-height';

describe('growing text box', () => {
  it('caps in whole lines at every font size', () => {
    expect(growMaxHeight(6, 25, 1, 16)).toBe(166);
    // A large system font: still six lines visible before it scrolls.
    expect(growMaxHeight(6, 25, 1.6, 16)).toBe(256);
    // A font scale under 1 never shrinks it below six normal lines.
    expect(growMaxHeight(6, 25, 0.85, 16)).toBe(166);
  });

  it('tells one line from several', () => {
    expect(isMultiLine(25, 25, 1)).toBe(false);
    expect(isMultiLine(50, 25, 1)).toBe(true);
    expect(isMultiLine(40, 25, 1.6)).toBe(false);
    expect(isMultiLine(80, 25, 1.6)).toBe(true);
  });

  it('no growing text box uses a fixed pixel cap', () => {
    for (const f of ['src/features/ask/Composer.tsx', 'src/features/ask/AskBar.tsx']) {
      const src = readFileSync(join(__dirname, '..', f), 'utf8');
      expect(src).not.toMatch(/input: \{[^}]*maxHeight: \d+/);
    }
  });
});
