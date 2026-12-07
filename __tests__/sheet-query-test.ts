/**
 * Questions about an attached spreadsheet (src/engine/sheet-query.ts): the model's formula is
 * worked out in code, a broken one is asked for again with the reason, and a new column comes
 * back as a changed sheet. The model is a stub here.
 */
import {
  answerSheetQuestion,
  conditionalTerms,
  groupedFormula,
  overallRate,
  readShow,
  SHEET_SYSTEM,
  sheetTool,
} from '@/engine/sheet-query';
import { csvSheet, toCsv } from '@/files/sheet';

const sheets = [
  csvSheet(
    'Date,Customer,Amount\n2026-03-02,Ann,10.10\n2026-03-15,Bob,20.20\n2026-04-01,Ann,5',
    'Sales',
    false,
  ),
];

function stub(...replies: string[]) {
  const prompts: string[] = [];
  const ask = async (p: string) => {
    prompts.push(p);
    return replies.shift() ?? '';
  };
  return { ask, prompts };
}

test('a question in parts: each formula worked out and shown with its result', async () => {
  // The model wrote "=SUM(C:C) ; SUMIF(…) ; …" for "the total, and per customer" (28 Nov).
  const { ask } = stub(
    '{"formula": "=SUM(C:C) ; SUMIF(B:B, \\"Ann\\", C:C) ; SUMIF(B:B, \\"Bob\\", C:C)"}',
  );
  const r = await answerSheetQuestion('The total, and for each customer?', sheets, 0, ask);
  expect(r).toEqual({
    kind: 'answer',
    text: '35.3 (=SUM(C:C))\n15.1 (=SUMIF(B:B, "Ann", C:C))\n20.2 (=SUMIF(B:B, "Bob", C:C))',
    formula: '=SUM(C:C); =SUMIF(B:B, "Ann", C:C); =SUMIF(B:B, "Bob", C:C)',
  });
});

test('a chart asked for: the kind, and the table it is drawn from', async () => {
  const costs = [csvSheet('Team,Cost\nRed,10\nBlue,4\nRed,2.5', 'Costs', false)];
  const { ask } = stub('{"group_by": "Team", "aggregate": "sum", "of": "Cost", "chart": "pie"}');
  const r = await answerSheetQuestion('Pie chart of cost by team', costs, 0, ask);
  expect(r).toMatchObject({
    kind: 'answer',
    chart: 'pie',
    table: [
      ['Team', 'SUM of Cost'],
      ['Red', 12.5],
      ['Blue', 4],
    ],
  });
  // One number is not a table; a kind that is not a chart's is dropped.
  const one = await answerSheetQuestion(
    'Total?',
    costs,
    0,
    stub('{"formula": "=SUM([Cost])", "chart": "donut"}').ask,
  );
  expect(one).toMatchObject({ kind: 'answer', text: expect.stringContaining('16.5') });
  expect('table' in one && one.table).toBeUndefined();
  expect('chart' in one && one.chart).toBeUndefined();
});

test('the tool shows the sheet and its columns', () => {
  const t = sheetTool(sheets);
  expect(t.name).toBe('query_sheet');
  expect(t.desc).toContain('Sheet "Sales"');
  expect(t.desc).toContain('Amount');
});

test('the tool is in the kept system prompt, the same for every sheet; the sheet is in the prompt', async () => {
  // Read whole with every question, the formula pass took 11–16 s on a Pixel 5 (phone, vc18).
  const other = [csvSheet('Team,Cost\nRed,1\nBlue,2', 'Costs', false)];
  const seen: { p: string; s: string }[] = [];
  const ask = async (p: string, s: string) => {
    seen.push({ p, s });
    return '{"none": true}';
  };
  await answerSheetQuestion('What is this?', sheets, 0, ask);
  await answerSheetQuestion('What is this?', other, 0, ask);
  expect(seen.map((x) => x.s)).toEqual([SHEET_SYSTEM, SHEET_SYSTEM]);
  expect(SHEET_SYSTEM).toContain('query_sheet(formula?: string');
  expect(seen[0].p).not.toContain('query_sheet(');
  expect(seen[0].p).toContain('Sheet "Sales"');
  expect(seen[1].p).toContain(
    'Its headers (of and group_by take the header of the one the request names): Team, Cost',
  );
  expect(seen[1].p).not.toContain('Sales');
});

test('a formula is worked out and shown with the answer', async () => {
  const { ask } = stub('{"formula": "SUMIFS([Amount],[Customer],\\"Ann\\")", "label": "Ann paid"}');
  const r = await answerSheetQuestion('How much did Ann pay?', sheets, 0, ask);
  expect(r).toEqual({
    kind: 'answer',
    text: 'Ann paid: 15.1\n\nFormula: =SUMIFS([Amount],[Customer],"Ann")',
    formula: '=SUMIFS([Amount],[Customer],"Ann")',
  });
});

test('a broken formula is asked for once more, with the reason', async () => {
  const { ask, prompts } = stub('{"formula": "SUM([Total])"}', '{"formula": "SUM([Amount])"}');
  const r = await answerSheetQuestion('What is the total?', sheets, 0, ask);
  expect(r.kind).toBe('answer');
  if (r.kind === 'answer') expect(r.text).toMatch(/^35\.3\n/);
  expect(prompts[1]).toContain('there is no column [Total]');
});

test('two failures: the reason and the formula tried', async () => {
  const { ask } = stub('{"formula": "SUM([Amount]"}', '{"formula": "1/0"}');
  const r = await answerSheetQuestion('Total?', sheets, 0, ask);
  expect(r.kind).toBe('failed');
  if (r.kind === 'failed') expect(r.text).toContain('Formula tried: =1/0');
});

test('not a calculation: read the sheet instead', async () => {
  const { ask } = stub('{"none": true}');
  expect(await answerSheetQuestion('What is this sheet about?', sheets, 0, ask)).toEqual({
    kind: 'read',
  });
});

test('a new column comes back as a changed sheet that saves as CSV', async () => {
  const { ask } = stub('{"formula": "[Amount]*1.2", "new_column": "With VAT"}');
  const r = await answerSheetQuestion('Add a column with VAT at 20%', sheets, 0, ask);
  expect(r.kind).toBe('answer');
  if (r.kind !== 'answer' || !r.sheets) throw new Error('no sheet');
  expect(r.text).toContain('Added the column "With VAT" (3 rows: 12.12, 24.24, 6');
  // The new column's total is summed in code, not left to the model (h2h F04).
  expect(r.text).toMatch(/ Total: \d/);
  expect(toCsv(r.sheets[0]).split(/\r?\n/)[1]).toBe('2026-03-02,Ann,10.1,12.12');
  expect(sheets[0].rows[0]).toHaveLength(3);
});

// "A total per team" got one grand total: the model added one SUMIF per team (cloud emulator).
test('conditional totals added together: each shown with its result, then the sum', async () => {
  const { ask } = stub(
    '{"formula": "=SUMIF(B:B, \\"Ann\\", C:C) + SUMIF(B:B, \\"Bob\\", C:C)", "label": "Totals"}',
  );
  const r = await answerSheetQuestion('A total for each customer', sheets, 0, ask);
  expect(r).toEqual({
    kind: 'answer',
    text: 'Totals:\n15.1 (=SUMIF(B:B, "Ann", C:C))\n20.2 (=SUMIF(B:B, "Bob", C:C))\nTogether: 35.3',
    formula: '=SUMIF(B:B, "Ann", C:C); =SUMIF(B:B, "Bob", C:C)',
  });
});

test('only a plain sum of conditional totals is split', () => {
  expect(conditionalTerms('=SUMIFS(C:C,A:A,"Red")+COUNTIF(A:A,"Blue")')).toEqual([
    '=SUMIFS(C:C,A:A,"Red")',
    'COUNTIF(A:A,"Blue")',
  ]);
  expect(conditionalTerms('=SUMIF(A:A,"Red",C:C)')).toBeNull();
  expect(conditionalTerms('=SUMIF(A:A,"Red",C:C)*2+SUMIF(A:A,"Blue",C:C)')).toBeNull();
  expect(conditionalTerms('=SUMIF(A:A,"Red",C:C)-SUMIF(A:A,"Blue",C:C)')).toBeNull();
  expect(conditionalTerms('=SUM(C:C)+SUMIF(A:A,"Blue",C:C)')).toBeNull();
  expect(conditionalTerms('=SUMIF(A:A,"a+b",C:C)')).toBeNull();
});

test('text in single quotes is read as text, not a sheet name', async () => {
  const { ask } = stub('{"formula": "=SUMIFS(C:C, B:B, \'Ann\')"}');
  const r = await answerSheetQuestion('How much did Ann spend?', sheets, 0, ask);
  expect(r).toMatchObject({ kind: 'answer', formula: "=SUMIFS(C:C, B:B, 'Ann')" });
  expect(r.kind === 'answer' && r.text).toMatch(/^15\.1\n/);
});

// One result per group is worked out in code from the columns and the aggregate the model names:
// it wrote SUMIF+SUMIF+SUMIF (a grand total), GROUPBY with COUNT inside, or one group's average.
const teams = [
  csvSheet(
    'Team,Item,Cost\nRed,Paint,12.40\nBlue,Brushes,8.75\nRed,Rollers,15.10\nGreen,Tape,3.99\nBlue,Paint,24.60',
    'Costs',
    false,
  ),
];

test('a result for each group: from group_by, aggregate and of, largest first', async () => {
  const { ask } = stub('{"group_by": "Team", "aggregate": "sum", "of": "Cost"}');
  const r = await answerSheetQuestion('Which team spent the most?', teams, 0, ask);
  expect(r).toMatchObject({ kind: 'answer', formula: '=SORT(GROUPBY([Team],[Cost],SUM),2,-1)' });
  expect(r.kind === 'answer' && r.text).toMatch(/Blue: 33\.35\nRed: 27\.5\nGreen: 3\.99/);
});

test('the column to add up defaults to the only one of numbers; count needs none', () => {
  const each = { each: true } as const;
  expect(groupedFormula('Team', 'sum', '', each, 'Cost')).toBe(
    '=SORT(GROUPBY([Team],[Cost],SUM),2,-1)',
  );
  expect(groupedFormula('Team', 'count', '', each, 'Cost')).toBe(
    '=SORT(GROUPBY([Team],[Team],COUNTA),2,-1)',
  );
  expect(groupedFormula('Team', 'min', 'Cost', each)).toBe('=SORT(GROUPBY([Team],[Cost],MIN),2,1)');
  expect(() => groupedFormula('Team', 'average', '', each, null)).toThrow(/say in "of"/);
});

test('the model decides with show: each group, the top one, or the groups it names', () => {
  expect(readShow(undefined)).toEqual({ each: true });
  expect(readShow('each')).toEqual({ each: true });
  expect(readShow('most')).toEqual({ top: 'most' });
  expect(readShow('least')).toEqual({ top: 'least' });
  expect(readShow('named', 'Red')).toEqual({ values: ['Red'] });
  expect(readShow('named', 'Red, Blue')).toEqual({ values: ['Red', 'Blue'] });
  expect(readShow('named', ['Red', 'Blue'])).toEqual({ values: ['Red', 'Blue'] });
  expect(readShow('named')).toEqual({ each: true });
  expect(groupedFormula('Team', 'sum', 'Cost', { values: ['Red', 'Blue'] })).toBe(
    '=SUMIFS([Cost],[Team],"Red"); =SUMIFS([Cost],[Team],"Blue")',
  );
  expect(groupedFormula('Team', 'count', '', { values: ['Red'] })).toBe('=COUNTIFS([Team],"Red")');
  expect(groupedFormula('Team', 'max', 'Cost', null)).toBe('=MAX([Cost])');
});

test('no group_by: one result over all rows, not one per group', async () => {
  const { ask } = stub('{"aggregate": "sum", "of": "Cost"}');
  const r = await answerSheetQuestion('What is the total cost?', teams, 0, ask);
  expect(r).toMatchObject({ kind: 'answer', formula: '=SUM([Cost])' });
  expect(r.kind === 'answer' && r.text).toMatch(/^64\.84\n/);
});

test('show most: the one group with the largest result, named ("the most expensive item")', async () => {
  const { ask } = stub('{"group_by": "Item", "aggregate": "max", "of": "Cost", "show": "most"}');
  const r = await answerSheetQuestion('Which item is the most expensive?', teams, 0, ask);
  expect(r).toMatchObject({
    kind: 'answer',
    formula: '=TAKE(SORT(GROUPBY([Item],[Cost],MAX),2,-1),1)',
  });
  expect(r.kind === 'answer' && r.text).toMatch(/Paint: 24\.6/);
  expect(r.kind === 'answer' && r.text).not.toMatch(/Rollers/);
});

test('aggregate and of with no group_by and no formula: one result over all rows', async () => {
  const { ask } = stub('{"query_sheet": {"aggregate": "sum", "of": "Cost"}}');
  const r = await answerSheetQuestion('Add up the costs', teams, 0, ask);
  expect(r).toMatchObject({ kind: 'answer', formula: '=SUM([Cost])' });
  expect(groupedFormula('', 'count', '', null, 'Cost')).toBe('=COUNTA([Cost])');
  expect(() => groupedFormula('', 'count', '', null, null)).toThrow(
    /say in "of" which column to count$/,
  );
});

test('show named: one result for each group the model lists in groups', async () => {
  const { ask } = stub(
    '{"group_by": "Team", "aggregate": "sum", "of": "Cost", "show": "named", "groups": "Red, Blue"}',
  );
  const r = await answerSheetQuestion('What is the total for Red and for Blue?', teams, 0, ask);
  expect(r).toMatchObject({
    kind: 'answer',
    formula: '=SUMIFS([Cost],[Team],"Red"); =SUMIFS([Cost],[Team],"Blue")',
  });
});

test('an average of one column over another is the overall rate: total over total', () => {
  expect(overallRate('=AVERAGE(sk-test-runs!C:C / sk-test-runs!B:B)')).toBe(
    '=SUM(sk-test-runs!C:C)/SUM(sk-test-runs!B:B)',
  );
  expect(overallRate('=AVERAGE([Amount])')).toBe('=AVERAGE([Amount])');
});
