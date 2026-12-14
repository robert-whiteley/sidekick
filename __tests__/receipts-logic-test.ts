/**
 * Receipts to rows (receipts-logic.ts): the model's reply is checked field by field, rows are
 * built in the sheet's shape, repeats are left out, and the card says what will be written.
 */
import {
  amountOf,
  appended,
  isoDate,
  newReceipts,
  parseReceipts,
  receiptCard,
  receiptLine,
  receiptRow,
  RECEIPT_HEADER,
  sheetFileName,
  sheetFor,
} from '@/engine/receipts-logic';
import { XDate } from '@/files/sheet';

const NOW = new Date(2026, 11, 14);

describe('reading the model reply', () => {
  it('takes one object, a list, or JSON among other words', () => {
    const one =
      '```json\n{"date":"2026-11-03","merchant":"Corner Cafe","items":["flat white 3.20","bun 2.10"],"total":"5,30","currency":"EUR"}\n```';
    expect(parseReceipts(one, NOW)).toEqual([
      {
        date: '2026-11-03',
        merchant: 'Corner Cafe',
        items: ['flat white 3.20', 'bun 2.10'],
        total: 5.3,
        currency: 'EUR',
      },
    ]);
    const two =
      'Here you go: [{"merchant":"A","total":4},{"date":"2026-02-30","merchant":"B","total":1.5}]';
    const got = parseReceipts(two, NOW);
    expect(got.map((r) => [r.merchant, r.total, r.date])).toEqual([
      ['A', 4, null],
      // 30 Feb is not a date: left empty, never invented.
      ['B', 1.5, null],
    ]);
  });

  it('refuses what holds nothing, and items given as objects are written out', () => {
    expect(parseReceipts('I cannot read this', NOW)).toEqual([]);
    expect(parseReceipts('{"date":"2026-01-01","items":[]}', NOW)).toEqual([]);
    expect(
      parseReceipts('{"merchant":"Shop","items":[{"name":"tea","price":2.5,"qty":2}]}', NOW)[0],
    ).toMatchObject({ items: ['2 × tea 2.5'], total: null });
  });

  it('reads amounts and dates in the shapes receipts print', () => {
    expect(amountOf('$1,234.50')).toBe(1234.5);
    expect(amountOf('1.234,50')).toBe(1234.5);
    expect(amountOf('12,5')).toBe(12.5);
    expect(amountOf('abc')).toBeNull();
    expect(amountOf(-3)).toBeNull();
    expect(isoDate('2026-3-9', NOW)).toBe('2026-03-09');
    expect(isoDate('1999-01-01', NOW)).toBeNull();
    expect(isoDate('2031-01-01', NOW)).toBeNull();
  });
});

describe('rows', () => {
  const r = {
    date: '2026-11-03',
    merchant: 'Corner Cafe',
    items: ['flat white 3.20', 'bun 2.10'],
    total: 5.3,
    currency: 'EUR',
  };
  it('a row has a date cell, the shop, the items joined, the total and the currency', () => {
    const row = receiptRow(r);
    expect(row[0]).toBeInstanceOf(XDate);
    expect(row.slice(1)).toEqual(['Corner Cafe', 'flat white 3.20; bun 2.10', 5.3, 'EUR']);
  });

  it('a new sheet gets its header, an existing one only the rows', () => {
    expect(appended([], [r])[0]).toEqual([...RECEIPT_HEADER]);
    expect(appended([], [r])).toHaveLength(2);
    const existing = [[...RECEIPT_HEADER], receiptRow(r)];
    expect(appended(existing, [{ ...r, merchant: 'Other' }])).toHaveLength(3);
  });

  it('a receipt already in the sheet is a repeat; one without a date never is', () => {
    const existing = [[...RECEIPT_HEADER], receiptRow(r)];
    const nodate = { ...r, date: null };
    const { add, repeats } = newReceipts(existing, [r, nodate, nodate, { ...r, total: 9 }]);
    expect(repeats).toEqual([r]);
    expect(add).toHaveLength(3);
    // The same receipt sent twice in one go is added once.
    expect(newReceipts([], [r, r])).toEqual({ add: [r], repeats: [r] });
  });
});

describe('the sheet the user names', () => {
  const kept = ['Expenses', 'Trip to Rome'];
  it('finds a kept sheet by what was said, or starts a new one', () => {
    expect(sheetFor('my expenses sheet', kept)).toEqual({ name: 'Expenses', isNew: false });
    expect(sheetFor('the rome trip', kept)).toEqual({ name: 'Trip to Rome', isNew: false });
    expect(sheetFor('work lunches', kept)).toEqual({ name: 'Work Lunches', isNew: true });
    expect(sheetFor('', kept)).toEqual({ name: 'Receipts', isNew: true });
    expect(sheetFor('', ['receipts'])).toEqual({ name: 'receipts', isNew: false });
  });
  it('file names carry no path characters', () => {
    expect(sheetFileName('a/b:c')).toBe('a b c.xlsx');
    expect(sheetFileName('')).toBe('Receipts.xlsx');
  });
});

describe('the card', () => {
  const r = {
    date: '2026-11-03',
    merchant: 'Corner Cafe',
    items: ['flat white 3.20', 'bun 2.10', 'tea 2', 'cake 4'],
    total: 11.3,
    currency: 'EUR',
  };
  it('shows each row, the sheet, and what is left out', () => {
    expect(receiptLine(r)).toBe('3 Nov 2026 · Corner Cafe · flat white, bun, tea +1 · EUR 11.30');
    const card = receiptCard({ name: 'Expenses', isNew: false }, [r], [r, r], 1);
    expect(card).toContain('Add 1 row to your sheet “Expenses”?');
    expect(card).toContain('2 receipts are already in the sheet');
    expect(card).toContain('1 photo had no receipt I could read.');
    const open = receiptCard(
      { name: 'New', isNew: true },
      [{ ...r, date: null, total: null }],
      [],
      0,
    );
    expect(open).toContain('a new sheet “New”');
    expect(open).toContain('no date · Corner Cafe');
    expect(open).toContain('Check the rows marked');
  });
});
