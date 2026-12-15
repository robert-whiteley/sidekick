import { readFileSync } from 'fs';
import { join } from 'path';

// A Hugging Face file fetched by branch name can be replaced under the same name, and every new
// download then fails its checksum (litert-community replaced the Gemma files on 14 Dec 2026).
// Every model URL the app downloads must name a fixed revision or a release tag.
describe('model downloads are pinned', () => {
  const src = readFileSync(join(__dirname, '..', 'src', 'engine', 'models.ts'), 'utf8');

  it('no Hugging Face URL resolves a branch', () => {
    expect(src).not.toMatch(/huggingface\.co\/[^'`\s]*\/resolve\/(main|master)\b/);
  });

  it('every Hugging Face resolve names a 40-character revision', () => {
    const resolves = [...src.matchAll(/\/resolve\/([^/'`\s]+)/g)].map((m) => m[1]);
    expect(resolves.length).toBeGreaterThan(0);
    for (const r of resolves) expect(r).toMatch(/^[0-9a-f]{40}$/);
  });
});
