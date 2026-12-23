/**
 * Writes what the fine-tune pipeline (tools/finetune) needs from the app's own code, so no tool
 * list or prompt is copied by hand and drifts:
 *
 *   schemas.json  every tool the sorter offers (name, line, kind, arguments with types and
 *                 allowed values), the sorter's own words (answer, memory, lookup, ...), the
 *                 app's kept sorter prompt and each tool's kept argument prompt, word for word.
 *   eval.json     the routing and argument cases of the benches (bench/answers), with the label
 *                 the app's benches score and the held-out flag the benches use. Used only to
 *                 test a tuned model, and by leak_guard.py to keep them out of training data.
 *
 *   FT_OUT=<dir> npx jest --ci --silent --testMatch '<rootDir>/tools/finetune/export.ts'
 *
 * Reads no blind/ file: the blind cases stay unseen by everything in this folder.
 */
import { mkdirSync, writeFileSync } from 'fs';
import { join } from 'path';

import { CARE_KINDS } from '@/engine/care-logic';
import { DECIDE_TOOLS, keptTools, sorterSystem } from '@/engine/decide-logic';
import { fillSystem, ROUTER_SYSTEM, TOOLS } from '@/engine/tools-logic';

import { CASES } from '../../bench/answers/cases';
import { DECIDE_CASES } from '../../bench/answers/decide-cases';
import { EXPECT_CASES } from '../../bench/answers/expect-cases';
import { heldOut } from '../../bench/llm/replay';

const OUT = process.env.FT_OUT ?? 'ft-out';

/** cases.ts routes → the sorter's labels, as bench/llm/decide.ts scores them. */
const RENAMED: Record<string, string> = { contact: 'contact_number' };
const routeLabel = (route: string): string =>
  route === 'none' ? 'answer' : route === 'lookup' ? 'lookup' : `do:${RENAMED[route] ?? route}`;

test('export schemas and eval cases', () => {
  mkdirSync(OUT, { recursive: true });
  const kept = new Set(keptTools().map((t) => t.name));
  const schemas = {
    words: ['answer', 'memory', 'lookup', 'news', 'product', ...CARE_KINDS],
    tools: TOOLS.map((t) => ({
      name: t.name,
      desc: t.desc,
      kind: t.kind,
      args: t.args,
      sorter: DECIDE_TOOLS.some((d) => d.name === t.name),
      kept: kept.has(t.name),
      limits: t.limits ?? null,
    })),
    prompts: {
      sorter: sorterSystem(),
      router: ROUTER_SYSTEM,
      fill: Object.fromEntries(TOOLS.map((t) => [t.name, fillSystem(t)])),
    },
  };
  writeFileSync(join(OUT, 'schemas.json'), JSON.stringify(schemas, null, 1));

  const evalCases = [
    ...DECIDE_CASES.map((c) => ({ id: c.id, src: 'decide', q: c.q, want: [c.want] })),
    ...CASES.map((c) => ({
      id: c.id,
      src: 'cases',
      q: c.q,
      want: [routeLabel(c.route)],
      args: c.args ?? null,
    })),
    ...EXPECT_CASES.map((c) => ({
      id: c.id,
      src: 'expect',
      q: c.q,
      want: c.want,
      prev: c.prev ?? null,
      photo: !!c.photo,
      file: !!c.file,
    })),
  ].map((c) => ({ ...c, heldOut: heldOut(c.id) }));
  writeFileSync(join(OUT, 'eval.json'), JSON.stringify(evalCases, null, 1));
  expect(schemas.tools.length).toBeGreaterThan(40);
  expect(evalCases.length).toBeGreaterThan(300);
});
