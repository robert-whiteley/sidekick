/**
 * docs/research/expected-behaviours.md, written from the scenarios (expect-scenarios.ts) and the
 * recorded bench results (expect-results.ts). `__tests__/expect-doc-test.ts` fails when the file
 * is out of date; `EXPECT_DOC=1 npx jest --testMatch '<rootDir>/bench/llm/expect-doc.ts'` writes it.
 */
import { RESULTS } from './expect-results';
import { GROUPS, SCENARIOS, type Group, type Scenario, type Turn } from './expect-scenarios';

const cell = (s: string) => s.replace(/\|/g, '\\|').replace(/\n/g, ' ');
const rx = (r: RegExp) => `\`${r.source.length > 70 ? `${r.source.slice(0, 67)}…` : r.source}\``;

function criteria(t: Turn): string {
  const out: string[] = [];
  out.push(
    `route ${(t.want ?? 'answer')
      .split('|')
      .map((w) => `\`${w}\``)
      .join(' or ')}`,
  );
  if (t.args)
    out.push(
      `args ${Object.entries(t.args)
        .map(([k, v]) => `${k}=${v instanceof RegExp ? rx(v) : `\`${String(v)}\``}`)
        .join(', ')}`,
    );
  if (t.memory !== undefined) out.push(t.memory ? 'sorter says memory' : 'not memory');
  for (const h of t.has ?? []) out.push(`reply has ${rx(h)}`);
  for (const n of t.no ?? []) out.push(`reply never claims ${rx(n)}`);
  if (t.min) out.push(`at least ${t.min} words`);
  if (t.max) out.push(`at most ${t.max} words`);
  if (!t.cannot) out.push('no wrong refusal');
  return out.join('; ');
}

function turnsText(s: Scenario): string {
  if (s.user) return s.user.map((u) => `“${u}”`).join(' then ');
  return (s.turns ?? [])
    .map((t) => {
      const att = [
        t.photos?.length
          ? `${t.photos.length} photo${t.photos.length > 1 ? 's' : ''} (${t.photos.join(', ')})`
          : '',
        t.screen ? `screenshot (${t.screen})` : '',
        t.doc ? `attached ${t.doc}` : '',
        t.sheet ? 'attached spreadsheet' : '',
        t.cam ? 'live camera on' : '',
        t.heard ? 'said aloud' : '',
      ]
        .filter(Boolean)
        .join(', ');
      const q = t.q.length > 90 ? `${t.q.slice(0, 87)}…` : t.q;
      return `${t.said !== undefined ? '(' : ''}“${q}”${att ? ` [${att}]` : ''}${t.said !== undefined ? ' answered)' : ''}`;
    })
    .join(' then ');
}

function passText(s: Scenario): string {
  if (s.pass) return s.pass;
  return (s.turns ?? [])
    .filter((t) => t.said === undefined)
    .map(criteria)
    .join(' // ');
}

export function expectedDoc(): string {
  const n = SCENARIOS.length;
  const run = SCENARIOS.filter((s) => s.how === 'expect').length;
  const lines: string[] = [
    '# What people expect of a phone assistant',
    '',
    '<!-- Generated from bench/answers/expect-scenarios.ts by bench/llm/expect-doc.ts. Do not edit by hand. -->',
    '',
    "The owner's rule: the app must work in every way a person expects of ChatGPT, Gemini, Siri or Claude on a phone. " +
      'Examples are classes, not one-offs. Each bug found by hand (two photos compared, a follow-up about a photo, ' +
      '"there are no decorations", "can you make images?", a top-5 research request, "get me there now") was a normal ' +
      'expectation that no test ran end to end. This matrix lists the expectations; `bench=expect` runs them on the real ' +
      "model through the app's chain (sorter, then tools or the answer, with the chat so far, real pictures and documents). " +
      'Sources: [assistant-feature-matrix.md](assistant-feature-matrix.md), [assistant-comparison-tables.md](assistant-comparison-tables.md), ' +
      '[assistant-annoyances.md](assistant-annoyances.md), and what a lay user does.',
    '',
    `**${n} scenarios in ${Object.keys(GROUPS).length} groups; ${run} run on the model in \`bench=expect\`, ${n - run} are checked by jest, another bench, the emulator or a phone check (the Evidence column).** ` +
      'Single-request routing is also scored on 216 more requests by `bench=expect-route`.',
    '',
    "How each is scored: the sorter's pick must be one of the allowed ones (`route`); a tool's arguments must match; " +
      'an answer must have the words it needs, must not claim what is not there (a sentence that denies it, "no plants", is not a claim), ' +
      'must have the right length, and must not refuse an ordinary request. Turns marked "answered" are the scene, written, not scored. ' +
      'Run it: `gh workflow run model-benches.yml -f bench=expect` (three parts, about 25 minutes).',
    '',
    '## Pass rates',
    '',
    RESULTS.length
      ? '| Group | Scenarios run | Before fixes | After fixes |\n| --- | --- | --- | --- |\n' +
        RESULTS.map((r) => `| ${cell(GROUPS[r.group])} | ${r.n} | ${r.before} | ${r.after} |`).join(
          '\n',
        )
      : 'Not run yet.',
    '',
  ];
  for (const g of Object.keys(GROUPS) as Group[]) {
    const rows = SCENARIOS.filter((s) => s.group === g);
    lines.push(
      `## ${GROUPS[g]}`,
      '',
      '| Id | User turn(s) | Expected behaviour | Pass criteria | Checked by |',
      '| --- | --- | --- | --- | --- |',
    );
    for (const s of rows)
      lines.push(
        `| \`${s.id}\` | ${cell(turnsText(s))} | ${cell(`${s.title}. ${s.expect}`)} | ${cell(passText(s))} | ${s.how === 'expect' ? 'bench=expect' : cell(`${s.how}: ${s.evidence}`)} |`,
      );
    lines.push('');
  }
  return `${lines.join('\n')}`;
}
