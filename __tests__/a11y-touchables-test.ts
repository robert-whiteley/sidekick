/// <reference types="node" />
import { readdirSync, readFileSync, statSync } from 'fs';
import { join, relative } from 'path';

/**
 * TalkBack / VoiceOver: every touchable in src/ says what it is and what it does. A Tappable,
 * Pressable or Touchable* must have an accessibilityRole, and an accessibilityLabel unless it has
 * text inside it (a screen reader reads the text). An IconButton, which shows only a picture,
 * must have an accessibilityLabel. Mark a line `// a11y-exception: <why>` to skip it (a scrim
 * that only repeats the Close button, a hit target spread from props).
 */
const ROOT = join(__dirname, '..');

function files(dir: string): string[] {
  return readdirSync(dir).flatMap((n) => {
    const p = join(dir, n);
    if (statSync(p).isDirectory()) return files(p);
    return /\.tsx$/.test(n) ? [p] : [];
  });
}

type Found = { tag: string; open: string; body: string; line: number; excused: boolean };

/** Every JSX element whose tag is a touchable or IconButton: its opening tag and its children. */
export function scan(src: string): Found[] {
  const out: Found[] = [];
  const re = /<(Tappable|Pressable|Touchable\w+|IconButton)\b/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(src))) {
    let i = m.index + m[0].length;
    let depth = 0;
    let quote = '';
    for (; i < src.length; i++) {
      const ch = src[i];
      if (quote) {
        if (ch === quote && src[i - 1] !== '\\') quote = '';
      } else if (ch === '"' || ch === "'" || ch === '`') quote = ch;
      else if (ch === '{') depth++;
      else if (ch === '}') depth--;
      else if (ch === '>' && depth === 0 && src[i - 1] !== '=') break;
    }
    const open = src.slice(m.index, i + 1);
    let body = '';
    if (!open.endsWith('/>')) {
      const close = src.indexOf(`</${m[1]}>`, i);
      body = close < 0 ? '' : src.slice(i + 1, close);
    }
    const line = src.slice(0, m.index).split('\n').length;
    const lines = src.split('\n');
    const excused = [lines[line - 1], lines[line - 2] ?? ''].some((l) =>
      l.includes('a11y-exception:'),
    );
    out.push({ tag: m[1], open, body, line, excused });
  }
  return out;
}

/** Whether the element has visible text a screen reader can read. */
const hasText = (body: string) =>
  /<(AppText|Text|Markdown)\b/.test(body) ||
  /^\s*[A-Za-z][^<{]*$/m.test(body.replace(/<[^>]*>/g, ''));

export function problems(src: string): { line: number; tag: string; why: string }[] {
  const bad: { line: number; tag: string; why: string }[] = [];
  for (const f of scan(src)) {
    if (f.excused) continue;
    // A wrapper that passes its props on (<Pressable {...rest} />) is checked where it is used.
    if (/\{\.\.\./.test(f.open)) continue;
    const label = /\baccessibilityLabel=|\baria-label=/.test(f.open);
    const role = /\baccessibilityRole=|\brole=/.test(f.open);
    if (f.tag === 'IconButton') {
      if (!label) bad.push({ line: f.line, tag: f.tag, why: 'no accessibilityLabel' });
      continue;
    }
    if (!role) bad.push({ line: f.line, tag: f.tag, why: 'no accessibilityRole' });
    if (!label && !hasText(f.body))
      bad.push({ line: f.line, tag: f.tag, why: 'no accessibilityLabel and no text inside' });
  }
  return bad;
}

describe('touchables are labelled', () => {
  it('finds them (the scan works)', () => {
    const total = files(join(ROOT, 'src')).reduce(
      (n, f) => n + scan(readFileSync(f, 'utf8')).length,
      0,
    );
    expect(total).toBeGreaterThan(20);
  });

  it('no touchable in src/ lacks a role or a label', () => {
    const bad: string[] = [];
    for (const f of files(join(ROOT, 'src'))) {
      for (const p of problems(readFileSync(f, 'utf8')))
        bad.push(`${relative(ROOT, f)}:${p.line} <${p.tag}> ${p.why}`);
    }
    expect(bad).toEqual([]);
  });

  it('keeps the screen-reader order the reading order (no reversed layouts)', () => {
    const bad = files(join(ROOT, 'src')).filter((f) =>
      /flexDirection:\s*['"](row|column)-reverse['"]/.test(readFileSync(f, 'utf8')),
    );
    expect(bad.map((f) => relative(ROOT, f))).toEqual([]);
  });

  it('catches the mistakes it exists for', () => {
    expect(problems('<Tappable onPress={go}><Icon name="x" /></Tappable>')).toHaveLength(2);
    expect(problems('<Tappable accessibilityRole="button" onPress={go} />')).toHaveLength(1);
    expect(problems('<IconButton name="x" onPress={go} />')).toHaveLength(1);
    expect(
      problems('<Tappable accessibilityRole="button"><AppText>Save</AppText></Tappable>'),
    ).toEqual([]);
    expect(
      problems('<Pressable accessibilityRole="button" accessibilityLabel="Close" onPress={go} />'),
    ).toEqual([]);
    expect(problems('// a11y-exception: scrim\n<Pressable onPress={go} />')).toEqual([]);
  });
});
