// expo-file-system's File/Directory copy() and move() return promises. Using the destination before
// they settle reads a file that isn't there yet (every attached file failed with ENOENT in 1.0.3).
import fs from 'node:fs';
import path from 'node:path';

const SRC = path.join(__dirname, '..', 'src');

function sources(dir: string): string[] {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) return sources(p);
    return /\.tsx?$/.test(e.name) ? [p] : [];
  });
}

test('every expo-file-system copy() and move() is awaited', () => {
  const bad: string[] = [];
  for (const file of sources(SRC)) {
    const text = fs.readFileSync(file, 'utf8');
    if (!text.includes('expo-file-system')) continue;
    text.split('\n').forEach((line, i) => {
      if (/\.(copy|move)\(/.test(line) && !/\b(await|return)\b|\.then\(/.test(line))
        bad.push(`${path.relative(SRC, file)}:${i + 1}: ${line.trim()}`);
    });
  }
  expect(bad).toEqual([]);
});
