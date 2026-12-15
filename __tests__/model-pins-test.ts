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

  // scripts/ios-sim.sh reads the base URL out of models.ts with a regex; the pin split
  // `const HF =` over two lines and every emulator and simulator job failed on main.
  it('the simulator script still finds the Gemma base URL', () => {
    const sh = readFileSync(join(__dirname, '..', 'scripts', 'ios-sim.sh'), 'utf8');
    const re = /const hf = (\/.+\/)\.exec\(s\)/.exec(sh)?.[1];
    expect(re).toBeDefined();
    const hf = new RegExp(re!.slice(1, -1)).exec(src)?.[1];
    expect(hf).toMatch(/^https:\/\/huggingface\.co\/.+\/resolve\/[0-9a-f]{40}$/);
  });
});
