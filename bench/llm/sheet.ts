/**
 * Sheet-question bench: the app's answerSheetQuestion (src/engine/sheet-query.ts, with its one
 * retry) on a made-up pasted table, scored by whether the answer holds the right numbers. The
 * formula is the model's; code works it out, so a right formula gives exact numbers.
 */
import { answerSheetQuestion } from '@/engine/sheet-query';
import { csvSheet, type Sheet } from '@/files/sheet';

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
  // Charts (1.1): the same worked-out numbers, and the kind of chart asked for.
  ['Draw a bar chart of the total cost per team', [...PER_TEAM, /chart:bar/]],
  ['Show the number of items per team as a pie chart', [/Red\D{0,12}3\b/, /chart:pie/]],
];
const now = new Date(2026, 10, 28, 10, 0);
const sheets = [csvSheet(TABLE, 'Pasted table', false, '\t')];

// A made-up workbook like the phone check's sales-normal.xlsx (30 Nov): 60 sales (month, team,
// item, quantity, amount) and a second sheet of unit prices. The expected numbers are worked
// out here in plain code, not with the formula engine under test.
const TEAMS = ['North', 'South', 'East', 'West'];
const ITEMS = ['Apples', 'Pears', 'Plums', 'Figs', 'Kiwis'];
const PRICE: Record<string, number> = { Apples: 2, Pears: 3, Plums: 4, Figs: 5, Kiwis: 6 };
const BASE: Record<string, number> = { North: 6, South: 1, East: 9, West: 4 };
const SALES = Array.from({ length: 60 }, (_, i) => {
  const team = TEAMS[i % 4];
  const item = ITEMS[Math.floor(i / 4) % 5];
  // One big sale for South, the team that sells least in all: the largest single amount is
  // South's, so ranking teams by their largest sale instead of their total names the wrong one.
  const quantity = i === 13 ? 20 : BASE[team] + (i % 3);
  return {
    month: ['Jan', 'Feb', 'Mar'][Math.floor(i / 20)],
    team,
    item,
    quantity,
    amount: quantity * PRICE[item] - (i % 2),
  };
});
const sum = (xs: number[]) => Math.round(xs.reduce((a, b) => a + b, 0) * 100) / 100;
const byTeam = TEAMS.map((t) => ({
  t,
  amount: sum(SALES.filter((r) => r.team === t).map((r) => r.amount)),
}));
const ranked = [...byTeam].sort((a, b) => b.amount - a.amount);
const [most, least] = [ranked[0], ranked[ranked.length - 1]];
const totalQty = sum(SALES.map((r) => r.quantity));
const atListPrice = sum(SALES.map((r) => r.quantity * PRICE[r.item]));
const tsv = (rows: (string | number)[][]) => rows.map((r) => r.join('\t')).join('\n');
const workbook: Sheet[] = [
  csvSheet(
    tsv([
      ['Month', 'Team', 'Item', 'Quantity', 'Amount'],
      ...SALES.map((r) => [r.month, r.team, r.item, r.quantity, r.amount]),
    ]),
    'Sales',
    false,
    '\t',
  ),
  csvSheet(
    tsv([['Item', 'Unit price'], ...ITEMS.map((i) => [i, PRICE[i]])]),
    'Prices',
    false,
    '\t',
  ),
];
const only = (yes: string, no: string) =>
  new RegExp(`^(?![\\s\\S]*\\b${no}\\b)[\\s\\S]*\\b${yes}\\b`);
const n = (x: number) => new RegExp(`(^|[^\\d.])${String(x).replace('.', '\\.')}(?![\\d])`);
const mostLine = `${most.t}: ${most.amount}`;
// Questions about the workbook; the follow-up has the question before it and its answer.
const WB_QS: [string, RegExp[], { q: string; a: string }?][] = [
  ['Which team sold the most?', [only(most.t, least.t)]],
  [
    'And the least?',
    [only(least.t, most.t)],
    {
      q: 'Which team sold the most?',
      a: `Team → SUM of Amount\n${mostLine}\n\nFormula: =TAKE(SORT(GROUPBY([Team],[Amount],SUM),2,-1),1)`,
    },
  ],
  ['How many rows are there?', [n(60)]],
  ['What is the total quantity?', [n(totalQty)]],
  ['What is the total of quantity times the unit price from the Prices sheet?', [n(atListPrice)]],
  ['Add a column with the amount plus 20% VAT', [/Added the column/]],
  // "couldn't work that out" on the phone (vc17); the list comes from the sheet.
  ['What columns does it have?', [/Month/, /Quantity/, /Amount/, /Unit price/]],
];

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
    // A chart's kind is checked with the numbers: "chart:bar" after the answer's text.
    const text = `${'text' in a ? a.text : ''}${'chart' in a && a.chart ? ` chart:${a.chart}` : ''}`;
    rows.push({
      q,
      ok: a.kind === 'answer' && want.every((w) => w.test(text)),
      kind: a.kind,
      reply: rp.replies[`${id}#0`],
      tries,
      // Clipped: the log cuts a long line, and the reply went with it (a list of 60 rows).
      text: text.slice(0, 400),
    });
  }
  for (const [i, [q, want, previous]] of WB_QS.entries()) {
    const id = `w${i}`;
    const ask = rp.ask(id);
    let tries = 0;
    const a = await answerSheetQuestion(
      q,
      workbook,
      0,
      (p, s, n) => (tries++, ask(p, s, n)),
      now,
      previous,
    );
    const text = 'text' in a ? a.text : '';
    rows.push({
      q,
      ok: a.kind === 'answer' && want.every((w) => w.test(text)),
      kind: a.kind,
      reply: rp.replies[`${id}#0`],
      tries,
      // Clipped: the log cuts a long line, and the reply went with it (a list of 60 rows).
      text: text.slice(0, 400),
    });
  }
  rp.finish(() => {
    const ok = rows.filter((r) => r.ok).length;
    const first = rows.filter((r) => r.ok && r.tries === 1).length;
    // The pasted table's questions (the bench's first 11), then the workbook's, scored apart.
    const okTable = rows.slice(0, QS.length).filter((r) => r.ok).length;
    const okBook = rows.slice(QS.length).filter((r) => r.ok).length;
    return {
      line:
        `sheet: ${frac(ok, rows.length)} right (${first} on the first try; ` +
        `table ${frac(okTable, QS.length)}, workbook ${frac(okBook, WB_QS.length)})`,
      result: { wrong: rows.filter((r) => !r.ok), rows },
    };
  });
});
