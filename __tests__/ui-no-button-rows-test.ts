import { readdirSync, readFileSync, statSync } from 'fs';
import { join } from 'path';

/**
 * Guard (owner: "rows of text buttons wrapping onto several lines"): no container holds three or
 * more text buttons side by side. A row's first action is one button and the rest go in an
 * overflow (RowActions). Allowed, with the reason:
 */
const ALLOWED: Record<string, string> = {
  'src/app/bench.tsx': 'developer benchmark page, not a user screen',
  'src/features/captions/CaptionsScreen.tsx': 'one non-wrapping bar: size A-, A+, contrast, Start',
  'src/features/settings/PeopleSection.tsx': 'Save and Rename never show together',
  'src/app/settings/screen.tsx': 'Resume or the two Pause buttons, never three together',
  'src/features/screen/ScreenDisclosure.tsx': 'one step at a time: two buttons per step',
};

const files = (dir: string): string[] =>
  readdirSync(dir).flatMap((n) => {
    const p = join(dir, n);
    return statSync(p).isDirectory() ? files(p) : p.endsWith('.tsx') ? [p] : [];
  });

function offenders(src: string): number[] {
  const out: number[] = [];
  for (const m of src.matchAll(/<(View|ButtonRow)\b[^>]*>/g)) {
    const name = m[1];
    let depth = 1;
    let end = -1;
    const re = new RegExp(`<(/?)${name}\\b[^>]*?(/?)>`, 'g');
    re.lastIndex = (m.index ?? 0) + m[0].length;
    for (let x = re.exec(src); x; x = re.exec(src)) {
      if (x[2] === '/') continue;
      depth += x[1] === '/' ? -1 : 1;
      if (depth === 0) {
        end = x.index;
        break;
      }
    }
    if (end < 0) continue;
    const body = src
      .slice((m.index ?? 0) + m[0].length, end)
      .replace(/<View\b[\s\S]*?<\/View>/g, '');
    if ((body.match(/<(TextButton|Button)\b/g) ?? []).length >= 3)
      out.push(src.slice(0, m.index).split('\n').length);
  }
  return out;
}

test('no screen has a row of three or more text buttons', () => {
  const bad = files('src')
    .map((f) => [f.replace(/\\/g, '/'), offenders(readFileSync(f, 'utf8'))] as const)
    .filter(([f, o]) => o.length && !ALLOWED[f])
    .map(([f, o]) => `${f}:${o.join(',')}`);
  expect(bad).toEqual([]);
});
