/// <reference types="node" />
import { readdirSync, readFileSync, statSync } from 'fs';
import { join } from 'path';

/**
 * Guards for the classes of chat polish problems that can be seen in the source (owner, 14 Dec:
 * "professional quality"): the rest is checked by looking at the emulator's screenshots
 * (scripts/android-emu.sh chat_polish).
 */
const ROOT = join(__dirname, '..');
const files = (dir: string): string[] =>
  readdirSync(join(ROOT, dir)).flatMap((n) => {
    const p = join(dir, n);
    return statSync(join(ROOT, p)).isDirectory() ? files(p) : /\.tsx$/.test(p) ? [p] : [];
  });
const read = (f: string) => readFileSync(join(ROOT, f), 'utf8');
const line = (src: string, i: number) => src.slice(0, i).split('\n').length;

/** The text of an opening JSX tag starting at `at` (braces balanced, so `=>` does not end it). */
function openTag(src: string, at: number): string {
  let depth = 0;
  for (let i = at; i < src.length; i++) {
    const ch = src[i];
    if (ch === '{') depth++;
    else if (ch === '}') depth--;
    else if (ch === '>' && depth === 0 && src[i - 1] !== '=') return src.slice(at, i + 1);
  }
  return src.slice(at);
}

test('every multiline text box grows and then scrolls (TextField caps it in lines)', () => {
  const bad: string[] = [];
  for (const f of [...files('src/app'), ...files('src/features')]) {
    const src = read(f);
    for (const m of src.matchAll(/<(TextInput|TextField)\b/g)) {
      const tag = openTag(src, m.index ?? 0);
      if (!/\bmultiline\b/.test(tag)) continue;
      // A raw TextInput must cap its own height in lines (src/ui/input-height.ts).
      if (m[1] === 'TextInput' && !/maxHeight|grow\.style/.test(tag))
        bad.push(`${f}:${line(src, m.index ?? 0)}`);
    }
  }
  expect(bad).toEqual([]);
});

test('no fixed pixel cap on a text box that grows', () => {
  expect(read('src/ui/Layout.tsx')).toMatch(/useGrowingInput/);
});

/** Mirrored in a right-to-left language: start and end, never left and right. */
const PHYSICAL_OK: Record<string, string> = {
  'src/ui/Sheet.tsx': 'the system bar insets are physical',
  'src/ui/Slider.tsx': 'a track drawn by fraction, not mirrored',
  'src/ui/Tabs.tsx': 'symmetrical',
  'src/features/media/MomentPlayer.tsx': 'a timeline drawn by fraction',
};
test('chat and shared styles use start and end, not left and right', () => {
  const bad: string[] = [];
  for (const f of [...files('src/ui'), ...files('src/features')]) {
    if (PHYSICAL_OK[f] || /AskCameraView|PhotoGroup|VideoAttachment|ScreenCrop|TaskRing/.test(f))
      continue;
    const src = read(f);
    src.split('\n').forEach((l, i) => {
      if (/insets?\.|inset\b/.test(l)) return;
      if (/\b(margin|padding)(Left|Right)\b|border(Left|Right)Width/.test(l))
        bad.push(`${f}:${i + 1}`);
    });
  }
  expect(bad).toEqual([]);
});

test('a text-only touchable in the chat has a 48 dp target or its own sized style', () => {
  const bad: string[] = [];
  for (const f of files('src/features/ask')) {
    const src = read(f);
    for (const m of src.matchAll(/<Tappable\b/g)) {
      const tag = openTag(src, m.index ?? 0);
      if (!/\btarget\b|\bstyle=/.test(tag)) bad.push(`${f}:${line(src, m.index ?? 0)}`);
    }
  }
  // Each listed one is a wrapper round something that already has its size (a thumbnail, a
  // 48 dp icon, or a name line inside a row).
  const SIZED = [
    'ChatHeader.tsx',
    'Composer.tsx',
    'AskBar.tsx',
    'PhotoGroup.tsx',
    'LiveConversation.tsx',
    'WebLookupUi.tsx',
  ];
  expect(bad.filter((b) => !SIZED.some((s) => b.includes(s)))).toEqual([]);
});

test('no chat block caps its height in fixed pixels (it counts lines at the font size)', () => {
  const bad: string[] = [];
  for (const f of files('src/features/ask')) {
    read(f)
      .split('\n')
      .forEach((l, i) => {
        if (/\bmaxHeight:\s*\d+/.test(l)) bad.push(`${f}:${i + 1}`);
      });
  }
  expect(bad).toEqual([]);
});
