/** Apple rejects App Intent titles, descriptions and phrases that name its products (ITMS-90626). */
import fs from 'node:fs';
import path from 'node:path';

const DIRS = ['app-intents', path.join('targets', 'widgets')].map((d) =>
  path.join(__dirname, '..', d),
);
const BANNED = /\b(iphone|ipad|ipod|apple|siri|mac|ios|watchos|airpods)\b/i;

describe('App Intents text', () => {
  // The widget extension's names and descriptions are shown by iOS in the same places.
  const files = DIRS.flatMap((d) =>
    fs
      .readdirSync(d)
      .filter((f) => f.endsWith('.swift'))
      .map((f) => path.join(d, f)),
  );
  it('has intent files', () => expect(files.length).toBeGreaterThan(1));
  for (const f of files) {
    it(`${path.basename(f)} names no Apple product in user-facing strings`, () => {
      const lines = fs
        .readFileSync(f, 'utf8')
        .split('\n')
        .filter((l) => !l.trim().startsWith('//'));
      const strings = lines.flatMap((l) => l.match(/"(?:[^"\\]|\\.)*"/g) ?? []);
      expect(strings.filter((s) => BANNED.test(s))).toEqual([]);
    });
  }
});
