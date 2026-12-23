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
import { DECIDE_TOOLS, decidePrompt, sorterSystem, TURN_TOOLS } from '@/engine/decide-logic';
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
  /** The state of the app the request comes in (synth.py: a photo or a file sent with it). */
  ctx?: Ctx;
  group?: string;
  lang?: string;
};
type Ctx = {
  photo?: boolean;
  file?: boolean;
  draft?: boolean;
  reading?: boolean;
  mail?: boolean;
  voices?: boolean;
  smartHome?: boolean;
  /** The live camera is on. */
  camera?: boolean;
  /** The phone's screen can be read (no screenshot). */
  screen?: boolean;
  /** Heard by the microphone: by Sidekick's name, or with no name just after an answer. */
  heard?: { voice: 'owner' | 'unknown' | 'unsure'; named?: boolean; reply?: boolean };
};

/**
 * The state a tool is offered in. The sorter's kept prompt has no line for these tools: the app
 * reads their lines with the request, and only in that state (decide.ts; smart_home is in the
 * kept prompt only with Smart home switched on). A row that names one without its state would
 * teach the sorter a word its prompt does not offer.
 */
const STATE_OF: Record<string, Ctx> = {
  draft: { draft: true },
  edit_photo: { photo: true },
  lens_search: { photo: true },
  receipt_rows: { photo: true },
  mailbox: { mail: true },
  reading: { reading: true },
  name_voice: { voices: true },
  smart_home: { smartHome: true },
};
const OFFERED: Record<string, keyof Ctx> = {
  draft: 'draft',
  edit_photo: 'photo',
  lens_search: 'photo',
  receipt_rows: 'photo',
  mailbox: 'mail',
  reading: 'reading',
  name_voice: 'voices',
};

/** The sorter's system prompt and request line for a request in a state, as decide.ts builds them. */
export function sortAsk(q: string, ctx: Ctx = {}): { system: string; prompt: string } {
  const extra = DECIDE_TOOLS.filter((t) => TURN_TOOLS.has(t.name) && ctx[OFFERED[t.name]]);
  return {
    system: sorterSystem(!!ctx.smartHome),
    prompt: decidePrompt(
      q,
      undefined,
      !!ctx.photo,
      !!ctx.file,
      false,
      extra,
      !!ctx.camera,
      ctx.heard ? { line: q, ...ctx.heard } : undefined,
      false,
      '',
      '',
      '',
      !!ctx.screen,
    ),
  };
}
type Example = {
  id: string;
  system: string;
  prompt: string;
  target: string;
  /** synth.py's mark on a row of an area the stock model is weak in (trim_rows.py keeps those). */
  group?: string;
  lang?: string;
};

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
      const word = r.label.replace(/^do:/, '');
      const ask = sortAsk(r.q, { ...STATE_OF[word], ...r.ctx });
      sorter.push({
        id: r.id,
        ...ask,
        target: word,
        ...(r.group ? { group: r.group, lang: r.lang } : {}),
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
