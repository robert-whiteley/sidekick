/// <reference types="node" />
import { readdirSync, readFileSync } from 'fs';
import { join } from 'path';

/**
 * Safe areas (notch / Dynamic Island, status bar, home indicator, Android navigation bar, edge to
 * edge): a screen that ignores them puts its first line under the header or its buttons under the
 * home indicator (the owner's report: the version line on the About page sat under the top bar).
 * This is silent until a screen skips them. Fix it by building on features/settings/Page (its
 * scroll area and docked Ask bar handle them), by `useInsets` / `useBottomInset` from @/ui, or
 * by SafeAreaView. Mark a deliberate exception with `// safe-area-exception: <why>`.
 */
const ROOT = join(__dirname, '..');
const read = (p: string) => readFileSync(join(ROOT, p), 'utf8');
const files = (dir: string): string[] =>
  readdirSync(join(ROOT, dir), { withFileTypes: true }).flatMap((e) =>
    e.isDirectory() ? files(`${dir}/${e.name}`) : [`${dir}/${e.name}`],
  );

const HANDLES =
  /features\/settings\/Page'|ui\/Layout'|\bSafeAreaView\b|\buseSafeAreaInsets\b|\buseInsets\b|\buseBottomInset\b|SafeAreaInsetsContext/;
const EXCEPTION = /safe-area-exception:/;
/** The route's own source plus that of the screen component it renders from src/features. */
const withScreen = (p: string) => {
  const src = read(p);
  const screens = [...src.matchAll(/from '@\/(features\/[\w/-]+(?:Screen|Page))'/g)].map((m) =>
    read(`src/${m[1]}.tsx`),
  );
  return [src, ...screens].join('\n');
};

describe('safe areas', () => {
  const routes = files('src/app').filter((p) => !p.endsWith('_layout.tsx'));

  it('every screen handles the safe areas (Page, insets or SafeAreaView)', () => {
    const bad = routes.filter((p) => {
      const src = withScreen(p);
      return !HANDLES.test(src) && !EXCEPTION.test(src);
    });
    expect(bad).toEqual([]);
  });

  it('every full-screen modal handles them (its window is edge to edge)', () => {
    const bad = [...files('src/features'), ...files('src/app')]
      .filter((p) => p.endsWith('.tsx') && /<Modal\b/.test(read(p)))
      .filter((p) => !HANDLES.test(read(p)) && !EXCEPTION.test(read(p)));
    expect(bad).toEqual([]);
  });

  it('nothing is pinned to a fixed distance from the top or bottom of the screen', () => {
    // `top: 40` was the status bar's height on one phone; the notch / Dynamic Island is taller.
    const bad: string[] = [];
    for (const p of [...files('src/features'), ...files('src/app')]) {
      if (!p.endsWith('.tsx')) continue;
      read(p)
        .split('\n')
        .forEach((line, i) => {
          if (EXCEPTION.test(line)) return;
          if (/\b(top|paddingTop|marginTop):\s*(?:space\.xl\s*\*\s*\d+|\d{2,3})\b/.test(line))
            bad.push(`${p}:${i + 1}: ${line.trim()}`);
        });
    }
    expect(bad).toEqual([]);
  });
});
