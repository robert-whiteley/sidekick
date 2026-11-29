/**
 * Sheet-question bench: the app's answerSheetQuestion (src/engine/sheet-query.ts, with its one
 * retry) on a made-up pasted table, scored by whether the answer holds the right numbers. The
 * formula is the model's; code works it out, so a right formula gives exact numbers.
 */
import { answerSheetQuestion } from '@/engine/sheet-query';
import { csvSheet } from '@/files/sheet';

import { frac, Replay } from './replay';

const TABLE = `Team\tItem\tCost
Red\tPaint\t12.40
Blue\tBrushes\t8.75
Red\tRollers\t15.10
Green\tTape\t3.99
Blue\tPaint\t24.60
Green\tSheets\t11.25
Red\tTape\t3.99`;

// Totals: Red 31.49, Blue 33.35, Green 15.24, all 80.08; 7 items (3, 2, 2); 4 cost over 10.
const PER_TEAM = [/31\.49/, /33\.35/, /15\.24/];
const QS: [string, RegExp[]][] = [
  ['What is the total cost per team?', PER_TEAM],
  ['How much did each team spend?', PER_TEAM],
  ['Give me a total for each team', PER_TEAM],
  ['Count the items per team', [/Red\D{0,12}3\b/, /Blue\D{0,12}2\b/, /Green\D{0,12}2\b/]],
  ['Average cost per item', [/11\.44/]],
  ['What is the total cost?', [/80\.08/]],
  ['How much did team Red spend?', [/31\.49/]],
  ['Which team spent the most?', [/Blue/, /33\.35/]],
  ['What is the total for Red and the total for Blue?', [/31\.49/, /33\.35/]],
  ['What is the most expensive item?', [/24\.6/]],
  ['How many items cost more than 10?', [/(^|\D)4(\D|$)/]],
];
const now = new Date(2026, 10, 28, 10, 0);
const sheets = [csvSheet(TABLE, 'Pasted table', false, '\t')];

test('sheet', async () => {
  const rp = new Replay();
  const rows: {
    q: string;
    ok: boolean;
    kind: string;
    text: string;
    tries: number;
    reply: unknown;
  }[] = [];
  for (const [i, [q, want]] of QS.entries()) {
    const id = `s${i}`;
    const ask = rp.ask(id);
    let tries = 0;
    const a = await answerSheetQuestion(q, sheets, 0, (p, s, n) => (tries++, ask(p, s, n)), now);
    const text = 'text' in a ? a.text : '';
    rows.push({
      q,
      kind: a.kind,
      text,
      tries,
      reply: rp.replies[`${id}#0`],
      ok: a.kind === 'answer' && want.every((w) => w.test(text)),
    });
  }
  rp.finish(() => {
    const ok = rows.filter((r) => r.ok).length;
    const first = rows.filter((r) => r.ok && r.tries === 1).length;
    return {
      line: `sheet: ${frac(ok, rows.length)} right (${first} on the first try)`,
      result: { wrong: rows.filter((r) => !r.ok), rows },
    };
  });
});
