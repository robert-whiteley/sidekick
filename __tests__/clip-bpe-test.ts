import * as fs from 'fs';
import * as path from 'path';
import { gunzipSync } from 'zlib';

import { CLIP_CONTEXT, ClipTokenizer } from '../src/memory/clip-bpe';

// The vectors are what OpenAI CLIP's SimpleTokenizer (open_clip 3.x) gives for the same text.
const dir = path.join(__dirname, 'fixtures');
const merges = gunzipSync(fs.readFileSync(path.join(dir, 'bpe_simple_vocab_16e6.txt.gz'))).toString(
  'utf8',
);
const vectors = JSON.parse(fs.readFileSync(path.join(dir, 'clip-bpe-vectors.json'), 'utf8')) as {
  text: string;
  ids: number[];
}[];
const tok = new ClipTokenizer(merges);

test.each(vectors.map((v) => [v.text, v.ids] as const))('same ids as CLIP for %j', (text, ids) => {
  expect(tok.inputIds(text)).toEqual(ids);
});

test('input is always the model context long, cut to fit with the end marker kept', () => {
  const long = tok.inputIds('word '.repeat(200));
  expect(long).toHaveLength(CLIP_CONTEXT);
  expect(long[0]).toBe(49406);
  expect(long[CLIP_CONTEXT - 1]).toBe(49407);
  expect(tok.inputIds('')).toEqual([49406, 49407, ...new Array(CLIP_CONTEXT - 2).fill(0)]);
});
