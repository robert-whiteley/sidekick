/// <reference types="node" />
import { readdirSync, readFileSync, statSync } from 'fs';
import { join } from 'path';

/**
 * Screen polish classes that can be checked without a phone (docs/retest/feat-polish-screens.md
 * holds the rest): every page is in the large-text emulator pass, header titles go through the
 * strings layer, touch targets are not below 48 dp, no developer paths reach the screen, and the
 * docked Ask bar keeps its height for the page.
 */
const ROOT = join(__dirname, '..');
const read = (p: string) => readFileSync(join(ROOT, p), 'utf8');

function files(dir: string): string[] {
  return readdirSync(join(ROOT, dir)).flatMap((n) => {
    const p = `${dir}/${n}`;
    return statSync(join(ROOT, p)).isDirectory() ? files(p) : [p];
  });
}

describe('the large-text, small-screen pass', () => {
  const sh = read('scripts/android-emu.sh');
  const listed = /local pages=\(([^)]*)\)/.exec(sh)?.[1].split(/\s+/).filter(Boolean) ?? [];

  /** The sidekick:// link of a route file ("settings/index.tsx" -> "settings", "[id]" -> "none"). */
  const link = (file: string) =>
    file
      .replace(/^src\/app\//, '')
      .replace(/\.tsx$/, '')
      .replace(/\/index$/, '')
      .replace(/\[id\]/, 'none');

  it('opens every page of the app (a new screen is added to the flow)', () => {
    // The speed test is a developer tool; the home screen is the chat (the other agent's pass).
    const skip = new Set(['_layout', 'index', 'bench']);
    const routes = files('src/app')
      .map(link)
      .filter((l) => !skip.has(l));
    expect(routes.filter((r) => !listed.includes(r))).toEqual([]);
  });

  it('runs at 360 dp wide, text 1.3 and 2.0, light and dark, and puts the phone back', () => {
    expect(sh).toMatch(/wm size 720x1440/);
    expect(sh).toMatch(/wm density 320/);
    expect(sh).toMatch(/for f in 1\.3 2\.0/);
    expect(sh).toMatch(/uimode night/);
    expect(sh).toMatch(/font_scale 1\.0/);
    expect(sh).toMatch(/wm size reset/);
  });
});

describe('header titles and shared components use the strings layer', () => {
  it('has no untranslated header title in a Stack.Screen of src/app', () => {
    const bad = files('src/app').filter((f) => /Stack\.Screen[^>]*title:\s*'/.test(read(f)));
    expect(bad).toEqual([]);
  });

  it('keeps the header title from growing past 130%', () => {
    expect(read('src/app/_layout.tsx')).toMatch(/maxFontSizeMultiplier=\{1\.3\}/);
  });

  it.each([
    ['src/ui/Button.tsx', 't(props.title)'],
    ['src/ui/ListRow.tsx', 't(props.title)'],
    ['src/ui/OptionItem.tsx', 't(props.label)'],
    ['src/ui/Sheet.tsx', 't(props.title)'],
    ['src/ui/Dialog.tsx', 't(req.title)'],
  ])('%s translates what it shows', (file, call) => {
    expect(read(file)).toContain(call);
  });
});

describe('touch targets', () => {
  it('no control in src/ui is made shorter than 48 dp', () => {
    const bad = files('src/ui')
      .filter((f) => /Segmented|Tabs|IconButton|OptionItem|ChoiceRow|ListRow/.test(f))
      .filter((f) => /minHeight:\s*TOUCH\s*-/.test(read(f)));
    expect(bad).toEqual([]);
  });
});

describe('what reaches the screen', () => {
  it('names no repository path in the bundled legal texts', () => {
    // After the generated-file comment on line 1; the libusb source address is a licence duty.
    const text = read('src/content/legal.ts').split('\n').slice(1).join('\n');
    const paths = text.match(/\b(?:docs|scripts|src|__tests__)\/[\w./-]+/g) ?? [];
    expect(paths.filter((p) => !p.startsWith('src/main/jni/libusb'))).toEqual([]);
  });
});

describe('the docked Ask bar on a page', () => {
  it('leaves the assistant offer to the chat (it filled half a small screen)', () => {
    expect(read('src/features/ask/bar-card.ts')).toMatch(
      /isBarCard = \(n: Notice\): boolean =>[\s\S]{0,60}!n\.offer/,
    );
  });

  it('caps the answer area to part of the screen (the shared scroll cap)', () => {
    expect(read('src/features/ask/AskBar.tsx')).toMatch(/useScrollCap\(220, 0\.5\)/);
  });
});

describe('the Memory page', () => {
  it('follows a link to another tab while it is already open', () => {
    expect(read('src/app/memory/index.tsx')).toMatch(/linked !== params\.tab/);
  });
});

describe('the captions screen at large text', () => {
  it('gives the title its own line and lets the controls wrap', () => {
    const src = read('src/features/captions/CaptionsScreen.tsx');
    expect(src).toMatch(/controls:\s*\{[^}]*flexWrap:\s*'wrap'/);
    expect(src).toMatch(/foot:\s*\{[^}]*flexWrap:\s*'wrap'/);
  });
});
