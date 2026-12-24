/**
 * A sideways row is as high as what is in it. With React Native's own flexGrow a row of two photos
 * grew with the chat and pushed the answers after it out of reach (SideScroll.tsx).
 */
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';

import { render, screen } from '@testing-library/react-native';
import { StyleSheet, View } from 'react-native';

import { SideScroll } from '@/ui';

test('a sideways row never grows or shrinks, and keeps its own style', async () => {
  await render(
    <SideScroll testID="row" style={{ margin: 4 }}>
      <View />
    </SideScroll>,
  );
  const row = screen.getByTestId('row');
  expect(StyleSheet.flatten(row.props.style)).toMatchObject({
    flexGrow: 0,
    flexShrink: 0,
    margin: 4,
  });
  expect(row.props.horizontal).toBe(true);
});

const SRC = join(__dirname, '..', 'src');
const files = (dir: string): string[] =>
  readdirSync(dir).flatMap((f) => {
    const p = join(dir, f);
    return statSync(p).isDirectory() ? files(p) : p.endsWith('.tsx') ? [p] : [];
  });
/** Each opening tag of a list that is given `horizontal`, with its props. */
const sideways = (text: string) =>
  text
    .split(/(?=<(?:Animated\.)?(?:ScrollView|FlatList|SectionList|FlashList)\b)/)
    .slice(1)
    .map((t) => {
      // To the end of its opening tag: the first ">" outside braces.
      let depth = 0;
      for (let i = 0; i < t.length; i++) {
        if (t[i] === '{') depth++;
        else if (t[i] === '}') depth--;
        else if (t[i] === '>' && !depth) return t.slice(0, i);
      }
      return t;
    })
    .filter((t) => /^\s*horizontal\b|\shorizontal\b(?!:)/m.test(t));

test('no screen has a sideways ScrollView of its own, or a sideways list with no style', () => {
  const bad: string[] = [];
  for (const f of files(SRC)) {
    if (f.endsWith('SideScroll.tsx')) continue;
    for (const tag of sideways(readFileSync(f, 'utf8')))
      if (/^<(?:Animated\.)?ScrollView/.test(tag) || !/\sstyle=/.test(tag))
        bad.push(`${relative(SRC, f)}: ${tag.split('\n')[0]}`);
  }
  expect(bad).toEqual([]);
  // The check sees what it is for.
  expect(
    sideways('<View><ScrollView\n  ref={r}\n  onScroll={() => a > b}\n  horizontal\n>'),
  ).toHaveLength(1);
});
