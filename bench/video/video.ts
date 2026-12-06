/**
 * The video bench: the question table (questions.ts) against frames of the generated test videos,
 * through the app's model on the laptop (like bench/llm, but with pictures). The prompts are
 * built by prompts.ts (or VIDEO_PROMPTS), the frames are cut from the videos by ask_vision.py,
 * and the answers are scored by score.ts.
 *
 *   bash bench/video/run.sh MODEL.litertlm VIDEO_DIR OUT_DIR [--runs N]
 *
 * Writes OUT_DIR/pending.json (what to ask), reads replies.json, and writes result.json and
 * score.txt: one line with the pass count, and a line per miss.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'fs';

import { QUESTIONS, type Q } from './questions';
import { scoreRuns } from './score';

type Img = { video: string; t: number; crop?: Q['crop'] };
type Item = { id: string; system: string; prompt: string; max_tokens: number; images: Img[] };

const dir = process.env.BENCH_DIR ?? 'bench-out';
const only = (process.env.ONLY ?? '').split(',').filter(Boolean);

function builder(): (q: Q) => { system: string; prompt: string; maxTokens: number } {
  const p = process.env.VIDEO_PROMPTS;
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  return p ? require(p).buildPrompt : require('./prompts').buildPrompt;
}

test('video bench', () => {
  mkdirSync(dir, { recursive: true });
  const replies: Record<string, string | string[]> = existsSync(`${dir}/replies.json`)
    ? JSON.parse(readFileSync(`${dir}/replies.json`, 'utf8'))
    : {};
  const build = builder();
  const asked = QUESTIONS.filter((q) => !only.length || only.includes(q.id));
  const pending: Item[] = [];
  const rows: {
    id: string;
    ask: string;
    pass: boolean;
    passed: number;
    of: number;
    why: string[][];
    answers: string[];
  }[] = [];
  for (const q of asked) {
    const r = replies[q.id];
    if (r === undefined) {
      const b = build(q);
      pending.push({
        id: q.id,
        system: b.system,
        prompt: b.prompt,
        max_tokens: b.maxTokens,
        images: q.frames.map((t) => ({ video: q.video, t, ...(q.crop ? { crop: q.crop } : {}) })),
      });
      continue;
    }
    const answers = Array.isArray(r) ? r : [r];
    rows.push({ id: q.id, ask: q.ask, answers, ...scoreRuns(answers, q.expect, q.need) });
  }
  writeFileSync(`${dir}/pending.json`, JSON.stringify({ items: pending }));
  if (pending.length) return;
  const ok = rows.filter((r) => r.pass).length;
  const bySeries: Record<string, [number, number]> = {};
  for (const r of rows) {
    const s = r.id[0];
    bySeries[s] = [(bySeries[s]?.[0] ?? 0) + (r.pass ? 1 : 0), (bySeries[s]?.[1] ?? 0) + 1];
  }
  const line = `video ${ok}/${rows.length} (${Object.entries(bySeries)
    .map(([s, [a, b]]) => `${s} ${a}/${b}`)
    .join(', ')})`;
  writeFileSync(
    `${dir}/result.json`,
    JSON.stringify({ line, rows, misses: rows.filter((r) => !r.pass) }, null, 1),
  );
  writeFileSync(`${dir}/score.txt`, `${line}\n`);
});
