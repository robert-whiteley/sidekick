/**
 * Turns the cleaned synthetic rows (synth.py → leak_guard.py) into training examples, with the
 * prompts built by the app's own code so a tuned model sees exactly what the phone sends:
 *
 *   app-sorter.jsonl  the kept sorter prompt (sorterSystem) and the request as decidePrompt
 *                     writes it; the target is the sorter's one word.
 *   app-fill.jsonl    the tool's kept argument prompt and message (fillAsk); the target is the
 *                     JSON the app's parser reads. Arguments are checked with validateCall first:
 *                     a row the app would refuse is dropped and counted.
 *   merged.jsonl      the one-pass format (docs/research/model-tuning.md, step 3): a short system
 *                     prompt with the tool names and their argument names, and one reply line,
 *                     `word` or `tool {json}`.
 *
 *   FT_OUT=<dir> npx jest --ci --silent --testMatch '<rootDir>/tools/finetune/render.ts'
 *
 * Reads FT_OUT/clean.jsonl, writes the three files and FT_OUT/render-stats.json.
 */
import { readFileSync, writeFileSync } from 'fs';
import { join } from 'path';

import { CARE_KINDS } from '@/engine/care-logic';
import { DECIDE_TOOLS, decidePrompt, sorterSystem } from '@/engine/decide-logic';
import { fillAsk, toolByName, validateCall } from '@/engine/tools-logic';

const OUT = process.env.FT_OUT ?? 'ft-out';
// A fixed clock, so the rows are the same every run (fillAsk writes "Now: ..." into the prompt).
const NOW = new Date(2026, 10, 18, 9, 30);

type Row = {
  id: string;
  q: string;
  label: string | null;
  tool: string | null;
  args: Record<string, unknown> | null;
  kind: 'route' | 'fill' | 'none' | 'can';
};
type Example = { id: string; system: string; prompt: string; target: string };

/** The one-pass system prompt: the sorter's words, then each tool with its argument names. */
export function mergedSystem(): string {
  const tools = DECIDE_TOOLS.map((t) => `${t.name}(${Object.keys(t.args).join(',')})`).join('\n');
  return (
    'You route a request to Sidekick, a phone assistant. Reply with one line: a word from ' +
    `${['answer', 'memory', 'lookup', 'news', 'product', ...CARE_KINDS].join(', ')}; or a tool ` +
    'name and a JSON object of its arguments said or implied by the request.\n' +
    tools
  );
}

test('render training rows', () => {
  const rows: Row[] = readFileSync(join(OUT, 'clean.jsonl'), 'utf8')
    .split('\n')
    .filter(Boolean)
    .map((l) => JSON.parse(l) as Row);
  const sorter: Example[] = [];
  const fill: Example[] = [];
  const merged: Example[] = [];
  const refused: Record<string, number> = {};
  const sys = sorterSystem();
  const msys = mergedSystem();
  for (const r of rows) {
    if (r.label) {
      sorter.push({
        id: r.id,
        system: sys,
        prompt: decidePrompt(r.q),
        target: r.label.replace(/^do:/, ''),
      });
    }
    if (r.tool && r.args) {
      const spec = toolByName(r.tool);
      if (!spec) continue;
      const special = 'none' in r.args || 'help' in r.args;
      if (!special) {
        const v = validateCall({ tool: r.tool, args: r.args });
        if (!v.ok) {
          refused[`${r.tool}: ${v.error}`] = (refused[`${r.tool}: ${v.error}`] ?? 0) + 1;
          continue;
        }
      }
      const a = fillAsk(r.q, NOW, spec);
      fill.push({ id: r.id, system: a.system, prompt: a.prompt, target: JSON.stringify(r.args) });
      if (!special && r.label)
        merged.push({
          id: r.id,
          system: msys,
          prompt: r.q,
          target: `${r.tool} ${JSON.stringify(r.args)}`,
        });
    } else if (r.label) {
      merged.push({ id: r.id, system: msys, prompt: r.q, target: r.label });
    }
  }
  const write = (name: string, xs: Example[]) =>
    writeFileSync(join(OUT, name), xs.map((x) => JSON.stringify(x)).join('\n') + '\n');
  write('app-sorter.jsonl', sorter);
  write('app-fill.jsonl', fill);
  write('merged.jsonl', merged);
  const stats = {
    rows: rows.length,
    sorter: sorter.length,
    fill: fill.length,
    merged: merged.length,
    refused,
    chars: { sorterSystem: sys.length, mergedSystem: msys.length },
  };
  writeFileSync(join(OUT, 'render-stats.json'), JSON.stringify(stats, null, 1));
  expect(rows.length).toBeGreaterThan(0);
});
