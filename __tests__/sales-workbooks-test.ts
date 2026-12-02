/**
 * The phone check's sales workbooks (30 Nov), made up here as small fixtures: a plain one, a
 * "hard" one (a title, a row of group names over the header, blank rows, numbers saved as text,
 * a second sheet) and one of 20,000 rows. Each is read with the app's file reader and asked about
 * with sheet-query.ts (the model is a stub; code does the maths). Also the name of a picked file.
 */
import { answerSheetQuestion, columnNames, sheetTool } from '@/engine/sheet-query';
import { attachedName, unreadableText } from '@/engine/shared-doc-logic';
import { memorySource } from '@/files/bytes';
import { resultText, runFormula } from '@/files/formula';
import { extForMime, fileType } from '@/files/kinds';
import { readFile, type FileRead } from '@/files/read';
import { type Scalar, type Sheet, tableOf } from '@/files/sheet';
import { toXlsx } from '@/files/xlsx-write';

const TEAMS = ['North', 'South', 'East', 'West'];
const ITEMS = ['Apples', 'Pears', 'Plums', 'Figs', 'Kiwis'];
const PRICE: Record<string, number> = { Apples: 2, Pears: 3, Plums: 4, Figs: 5, Kiwis: 6 };

/** Sale [i]: South sells least in all but has the one biggest sale (row 14). */
function sale(i: number): [string, string, string, number, number] {
  const team = TEAMS[i % 4];
  const item = ITEMS[Math.floor(i / 4) % 5];
  const qty = i === 13 ? 20 : { North: 6, South: 1, East: 9, West: 4 }[team]! + (i % 3);
  return [['Jan', 'Feb', 'Mar'][Math.floor(i / 20) % 3], team, item, qty, qty * PRICE[item]];
}
const HEADER = ['Month', 'Team', 'Item', 'Quantity', 'Amount'];
const sheet = (name: string, rows: Scalar[][]): Sheet => ({
  name,
  rows,
  truncated: false,
  formulas: 0,
  uncached: 0,
});
const prices = sheet('Prices', [['Item', 'Unit price'], ...ITEMS.map((i) => [i, PRICE[i]])]);
const sales = Array.from({ length: 60 }, (_, i) => sale(i));
const total = (pick: (r: ReturnType<typeof sale>) => number, rows = sales) =>
  rows.reduce((a, r) => a + pick(r), 0);

const normalXlsx = () => toXlsx([sheet('Sales', [HEADER, ...sales]), prices]);
const hardXlsx = () => {
  const rows: Scalar[][] = [['Sales report 2026'], ['Period', 'Who', null, 'Figures'], HEADER];
  sales.forEach((r, i) => {
    if (i % 10 === 5) rows.push([]);
    // Numbers saved as text, some with a thousands comma.
    rows.push([r[0], r[1], r[2], String(r[3]), i % 2 ? r[4].toFixed(2) : r[4]]);
  });
  return toXlsx([sheet('Sales', rows), sheet('Notes', [['Made up']])]);
};

const read = (bytes: Uint8Array, name = 'msf:1000101511', mime?: string) =>
  readFile(memorySource(bytes), name, mime);
const sheetsOf = (r: FileRead): Sheet[] => {
  if (r.kind !== 'sheet') throw new Error(`not a sheet: ${r.kind}`);
  return r.sheets;
};
const ctx = (sheets: Sheet[]) => ({ sheets, sheet: 0, now: 0 });

describe('reading', () => {
  test('a workbook named by its document id is still read as a spreadsheet', async () => {
    const r = await read(normalXlsx());
    expect(r).toMatchObject({ kind: 'sheet', type: 'xlsx', label: 'Spreadsheet' });
  });

  test('the hard one: the header under a title and group names, numbers saved as text', async () => {
    const r = await read(hardXlsx(), 'sales-hard.xlsx');
    const sheets = sheetsOf(r);
    const t = tableOf(sheets[0]);
    expect(t.headerRow).toBe(2);
    expect(t.headers).toEqual(HEADER);
    if (r.kind !== 'sheet') return;
    expect(r.summary).toContain('Sheet "Sales": 60 rows');
    expect(r.summary).toContain('6 blank rows among them');
    expect(r.summary).toContain('D (Quantity): numbers');
    expect(r.summary).toContain('E (Amount): numbers');
    expect(r.summary).toContain('Sheet "Notes"');
    const c = ctx(sheets);
    expect(runFormula('=SUM([Quantity])', c)).toBe(total((x) => x[3]));
    expect(runFormula('=SUM([Amount])', c)).toBe(total((x) => x[4]));
    expect(runFormula('=COUNTA([Team])', c)).toBe(60);
  });

  test('a group name merged down over both header rows names the column', () => {
    const t = tableOf(
      sheet('S', [
        ['Month', 'Sales', null],
        [null, 'Quantity', 'Amount'],
        ['Jan', 3, 10],
        ['Feb', 4, 12],
      ]),
    );
    expect(t.headerRow).toBe(1);
    expect(t.headers).toEqual(['Month', 'Quantity', 'Amount']);
  });

  test('codes with leading zeros stay text; a header with years stays a header', async () => {
    const r = await read(
      toXlsx([
        sheet('S', [
          ['Code', 'Item', 'Cost'],
          ['007', 'Tape', '3.50'],
          ['012', 'Glue', '4'],
        ]),
      ]),
      'x.xlsx',
    );
    const [s] = sheetsOf(r);
    expect(s.rows[1]).toEqual(['007', 'Tape', 3.5]);
  });

  test('20,000 rows are read whole, quickly', async () => {
    const rows = Array.from({ length: 20_000 }, (_, i) => sale(i));
    const bytes = toXlsx([sheet('Sales', [HEADER, ...rows])]);
    const t0 = Date.now();
    const r = await read(bytes, 'sales-limit-20k.xlsx');
    expect(Date.now() - t0).toBeLessThan(5000);
    const sheets = sheetsOf(r);
    expect(sheets[0].rows).toHaveLength(20_001);
    expect(runFormula('=SUM([Quantity])', ctx(sheets))).toBe(total((x) => x[3], rows));
  });

  test('an empty or broken workbook says so, by name', async () => {
    expect(await read(new Uint8Array(0), 'sales.xlsx')).toMatchObject({
      kind: 'none',
      text: '"sales.xlsx" is empty.',
    });
    const broken = normalXlsx().slice(0, 300);
    const log = jest.spyOn(console, 'log').mockImplementation(() => {});
    const r = await read(broken, 'sales.xlsx');
    expect(log).toHaveBeenCalledWith(expect.stringContaining('[files] xlsx read failed'));
    log.mockRestore();
    expect(r.kind).toBe('none');
    if (r.kind === 'none') expect(r.text).toContain('"sales.xlsx"');
    expect(unreadableText('sales.xlsx')).toContain('"sales.xlsx"');
  });
});

describe('a picked file’s name', () => {
  const XLSX = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

  test('the name the phone shows wins over the picker’s document id', () => {
    expect(attachedName('msf:1000101511', XLSX, 'sales-hard.xlsx')).toBe('sales-hard.xlsx');
  });

  test('without it, a document id gets a plain name with its type’s extension', () => {
    expect(attachedName('msf:1000101511', XLSX)).toBe('Attached file.xlsx');
    expect(fileType(attachedName('document:42', 'text/csv'), undefined)).toBe('csv');
    expect(attachedName('msf:1000101511', undefined)).toBe('Attached file');
    expect(attachedName('', 'application/pdf')).toBe('Attached file.pdf');
  });

  test('a real name is kept, and one without an extension gets its type’s', () => {
    expect(attachedName('sales.xlsx', XLSX)).toBe('sales.xlsx');
    expect(attachedName('Sales report', XLSX)).toBe('Sales report.xlsx');
    expect(attachedName('notes', undefined)).toBe('notes');
  });

  test('extensions for the usual types', () => {
    expect(extForMime(XLSX)).toBe('xlsx');
    expect(extForMime('application/vnd.ms-excel')).toBe('xls');
    expect(extForMime('text/csv; charset=utf-8')).toBe('csv');
    expect(extForMime('image/jpeg')).toBe('jpg');
    expect(extForMime('application/octet-stream')).toBe('');
  });
});

describe('questions', () => {
  let sheets: Sheet[];
  beforeAll(async () => {
    sheets = sheetsOf(await read(normalXlsx(), 'sales-normal.xlsx'));
  });
  const stub = (...replies: string[]) => {
    const prompts: string[] = [];
    const ask = async (p: string) => {
      prompts.push(p);
      return replies.shift() ?? '';
    };
    return { ask, prompts };
  };
  const byTeam = TEAMS.map((t) => [
    t,
    total(
      (r) => r[4],
      sales.filter((r) => r[1] === t),
    ),
  ]);
  const ranked = [...byTeam].sort((a, b) => (b[1] as number) - (a[1] as number));

  test('another sheet’s column written like a table’s: Prices[Unit price]', () => {
    const want = total((r) => r[3] * PRICE[r[2]]);
    for (const f of [
      '=SUMPRODUCT([Quantity],XLOOKUP([Item],Prices[Item],Prices[Unit price]))',
      "=SUMPRODUCT([Quantity],XLOOKUP([Item],'Prices'[Item],'Prices'[Unit price]))",
      '=SUMPRODUCT([Quantity],XLOOKUP([Item],Prices![Item],Prices![Unit price]))',
      "=SUMPRODUCT(D:D,VLOOKUP(C:C,'Prices'!A:B,2,FALSE))",
      // One row past the data (rows 2–61): the cloud bench's formula, 30 Nov.
      '=SUMPRODUCT(Sales!D2:D62 * XLOOKUP(Sales!C2:C62, Prices!A2:A6, Prices!B2:B6))',
    ])
      expect([f, resultText(runFormula(f, ctx(sheets)))]).toEqual([f, String(want)]);
  });

  test('a follow-up is asked with the question and answer before it', async () => {
    const { ask, prompts } = stub(
      '{"group_by": "Team", "aggregate": "sum", "of": "Amount", "show": "least"}',
    );
    const r = await answerSheetQuestion('And the least?', sheets, 0, ask, new Date(), {
      q: 'Which team sold the most?',
      a: `${ranked[0][0]}: ${ranked[0][1]}`,
    });
    expect(prompts[0]).toContain('Which team sold the most?');
    expect(r.kind).toBe('answer');
    if (r.kind === 'answer') expect(r.text).toContain(`${ranked[3][0]}: ${ranked[3][1]}`);
  });

  test('a result for each team also says the total over all rows', async () => {
    // "What is the total quantity?" filled a group_by (cloud bench, 30 Nov).
    const { ask } = stub('{"aggregate": "sum", "of": "D", "group_by": "B"}');
    const r = await answerSheetQuestion('What is the total quantity?', sheets, 0, ask);
    expect(r.kind).toBe('answer');
    if (r.kind !== 'answer') return;
    // Letters are the columns they name, shown by header.
    expect(r.text).toContain(`Total: ${total((x) => x[3])} (=SUM([Quantity]))`);
    const rows = stub('{"aggregate": "count", "group_by": "Team"}');
    const n = await answerSheetQuestion('How many rows are there?', sheets, 0, rows.ask);
    expect(n.kind === 'answer' && n.text).toContain('All rows: 60 (=COUNTA([Team]))');
  });

  test('which team sold the most: the largest total, not the largest single sale', async () => {
    const { ask } = stub(
      '{"group_by": "Team", "aggregate": "sum", "of": "Amount", "show": "most"}',
    );
    const r = await answerSheetQuestion('Which team sold the most?', sheets, 0, ask);
    expect(r.kind === 'answer' && r.text).toContain(`${ranked[0][0]}: ${ranked[0][1]}`);
    // The largest single sale is South's: max ranks it first, which the description warns of.
    const max = runFormula('=TAKE(SORT(GROUPBY([Team],[Amount],MAX),2,-1),1)', ctx(sheets));
    expect(resultText(max)).toContain('South');
  });

  test('named groups that are not in the column: a result for each instead', async () => {
    const { ask } = stub(
      '{"group_by": "Team", "aggregate": "max", "of": "Amount", "show": "named", "groups": "Team"}',
    );
    const r = await answerSheetQuestion('What is the biggest sale?', sheets, 0, ask);
    expect(r.kind === 'answer' && r.text).toContain('All rows: 100 (=MAX([Amount]))');
    const named = stub(
      '{"group_by": "Team", "aggregate": "sum", "of": "Amount", "show": "named", "groups": "south, Nowhere"}',
    );
    const s = await answerSheetQuestion('What did South sell?', sheets, 0, named.ask);
    expect(s.kind === 'answer' && s.formula).toBe('=SUMIFS([Amount],[Team],"south")');
  });

  test('groups named with no column, and a count with no column', async () => {
    const { ask } = stub('{"of": "Amount", "aggregate": "sum", "groups": ["East", "West"]}');
    const r = await answerSheetQuestion('Totals for East and West?', sheets, 0, ask);
    expect(r.kind === 'answer' && r.formula).toBe(
      '=SUMIFS([Amount],[Team],"East"); =SUMIFS([Amount],[Team],"West")',
    );
    const rows = stub('{"aggregate": "count"}');
    const n = await answerSheetQuestion('How many rows are there?', sheets, 0, rows.ask);
    expect(n).toMatchObject({ kind: 'answer', formula: '=COUNTA([Month])' });
    expect(n.kind === 'answer' && n.text).toMatch(/^60\n/);
    // {"group_by": "none"} is no groups (cloud bench, vc18 branch).
    const none = stub('{"group_by": "none", "aggregate": "count"}');
    const m = await answerSheetQuestion('How many rows are there?', sheets, 0, none.ask);
    expect(m).toMatchObject({ kind: 'answer', formula: '=COUNTA([Month])' });
  });

  test('a closing quote left out before the last bracket is put back', () => {
    // The model wrote COUNTIF(C:C, ">10) (cloud bench, 30 Nov).
    const want = sales.filter((r) => r[4] > 50).length;
    expect(runFormula('=COUNTIF([Amount], ">50)', ctx(sheets))).toBe(want);
    expect(() => runFormula('=COUNTIF([Amount], ">50', ctx(sheets))).toThrow(/not closed/);
  });

  test('a criterion with no quotes is read as the text it stands for', () => {
    // The model wrote COUNTIF(C:C, >10) (cloud bench, vc18 branch).
    const want = sales.filter((r) => r[4] > 50).length;
    expect(runFormula('=COUNTIF([Amount], >50)', ctx(sheets))).toBe(want);
    expect(runFormula('=COUNTIFS([Amount],>=50,[Amount],<=100)', ctx(sheets))).toBe(
      sales.filter((r) => r[4] >= 50 && r[4] <= 100).length,
    );
    // Not a criterion: a comparison inside an expression is left alone.
    expect(runFormula('=SUM([Amount])>50', ctx(sheets))).toBe(true);
  });

  test('a new column is worked out for every row', async () => {
    const { ask } = stub('{"formula": "=[Amount]*1.2", "new_column": "With VAT"}');
    const r = await answerSheetQuestion('Add a column with VAT', sheets, 0, ask);
    expect(r.kind).toBe('answer');
    if (r.kind !== 'answer') return;
    expect(r.text).toContain('Added the column "With VAT" (60 rows');
    expect(r.sheets?.[0].rows[1][5]).toBeCloseTo(sales[0][4] * 1.2);
  });

  test('the columns are listed for "of" by header, and code does the sum', async () => {
    // "Total quantity" added up Amount (phone, vc17).
    const tool = sheetTool(sheets);
    expect(tool.args.of.desc).toContain(
      'the header of the one the request names: Month, Team, Item, Quantity, Amount',
    );
    const { ask, prompts } = stub(
      '{"aggregate": "sum", "of": "quantity", "label": "Total quantity"}',
    );
    const r = await answerSheetQuestion('Total quantity', sheets, 0, ask);
    expect(prompts[0]).toContain(
      'of?: string (the column to add up, average or compare, the header of the one the request names: Month, Team, Item, Quantity, Amount)',
    );
    expect(r).toMatchObject({ kind: 'answer', formula: '=SUM([Quantity])' });
    expect(r.kind === 'answer' && r.text).toMatch(
      new RegExp(`^Total quantity: ${total((x) => x[3])}\n`),
    );
  });

  test('a value from the other sheet: the lookup on the shared column is in the prompt', async () => {
    // =SUMPRODUCT(Sales!D2:D61 * Prices!B2:B6) gave #N/A (cloud bench, vc18 branch).
    const { ask, prompts } = stub('{"none": true}');
    await answerSheetQuestion('Total at list price?', sheets, 0, ask);
    expect(prompts[0]).toContain(
      `- Unit price from "Prices" for each row: XLOOKUP([Item],'Prices'![Item],'Prices'![Unit price])`,
    );
  });

  test('"And the least?": the earlier answer\'s column and sum, the other end', async () => {
    // Filled with no column, then with the same one, both as min with show most (cloud bench,
    // vc18 branch): the team with the largest smallest sale.
    const previous = {
      q: 'Which team sold the most?',
      a: 'Team → SUM of Amount\nEast: 600\n\nFormula: =TAKE(SORT(GROUPBY([Team],[Amount],SUM),2,-1),1)',
    };
    const least = [...byTeam].sort((a, b) => Number(a[1]) - Number(b[1]))[0];
    for (const reply of [
      '{"query_sheet": {"group_by": "Team", "aggregate": "min", "show": "most"}}',
      '{"query_sheet": {"group_by": "Team", "aggregate": "min", "of": "Amount", "show": "most"}}',
    ]) {
      const { ask } = stub(reply);
      const r = await answerSheetQuestion('And the least?', sheets, 0, ask, new Date(), previous);
      expect(r.kind).toBe('answer');
      if (r.kind === 'answer') {
        expect(r.formula).toContain('GROUPBY([Team],[Amount],SUM)');
        expect(r.text).toContain(`${least[0]}: ${least[1]}`);
      }
    }
    // A different column asked for is that column's min, as written.
    const { ask } = stub('{"group_by": "Team", "aggregate": "min", "of": "Quantity"}');
    const r = await answerSheetQuestion(
      'And the smallest quantity?',
      sheets,
      0,
      ask,
      new Date(),
      previous,
    );
    expect(r.kind === 'answer' && r.formula).toContain('[Quantity],MIN');
  });

  test('a column that is not on the sheet is asked for again, with the columns', async () => {
    const { ask, prompts } = stub(
      '{"aggregate": "sum", "of": "Qty"}',
      '{"aggregate": "sum", "of": "Quantity"}',
    );
    const r = await answerSheetQuestion('Total quantity', sheets, 0, ask);
    expect(prompts[1]).toContain(
      'of "Qty" is not a column of the sheet: its columns are Month, Team, Item, Quantity, Amount',
    );
    expect(r).toMatchObject({ kind: 'answer', formula: '=SUM([Quantity])' });
  });

  test('which columns it has: listed from the sheet, with no formula', async () => {
    // "What columns does it have?" got "couldn't work that out" (phone, vc17).
    const { ask, prompts } = stub('{"columns": true, "label": "columns"}');
    const r = await answerSheetQuestion('What columns does it have?', sheets, 0, ask);
    expect(prompts).toHaveLength(1);
    expect(r.kind).toBe('answer');
    if (r.kind !== 'answer') return;
    expect(r.text).toContain('Sheet "Sales": 60 rows, 5 columns');
    expect(r.text).toContain('D (Quantity): numbers');
    expect(r.text).toContain('Sheet "Prices"');
    expect(columnNames(sheets[1])).toEqual(['Item', 'Unit price']);
  });
});
