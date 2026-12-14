/**
 * Receipts to rows on the phone (receipts.ts): the photo is read, a card shows the rows and the
 * sheet, nothing is written until it is tapped, a second receipt is appended to the same sheet
 * and the same receipt sent twice is not added again.
 */
import { resetContinue } from '@/engine/continue-request';
import { notices } from '@/engine/notices';
import { keptSheets, receiptsToRows } from '@/engine/receipts';
import { readFile } from '@/files/read';
import { memorySource } from '@/files/bytes';

const mockFiles = new Map<string, Uint8Array>();
jest.mock('expo-file-system', () => {
  class Directory {
    name: string;
    constructor(_parent: unknown, name?: string) {
      this.name = name ?? '';
    }
    get exists() {
      return true;
    }
    create() {}
    list() {
      return [...mockFiles.keys()].map((k) => new File(null, k));
    }
  }
  class File {
    name: string;
    constructor(_dir: unknown, name?: string) {
      this.name = name ?? '';
    }
    get uri() {
      return `mem://sheets/${this.name}`;
    }
    get exists() {
      return mockFiles.has(this.name);
    }
    create() {}
    delete() {
      mockFiles.delete(this.name);
    }
    async write(b: Uint8Array) {
      mockFiles.set(this.name, b);
    }
    async bytes() {
      return mockFiles.get(this.name)!;
    }
  }
  return { Directory, File, Paths: { document: 'doc' } };
});
const mockReplies: string[] = [];
jest.mock('@/engine/llm', () => ({
  answerStopped: () => false,
  askLlm: jest.fn(async () => ({ text: mockReplies.shift() ?? '' })),
}));
jest.mock('@/engine/photo-ocr', () => ({ photoTextOrNull: async () => 'CAFE  total 5.30' }));
jest.mock('@/engine/activity', () => ({ record: jest.fn() }));

const reply = (o: object) => JSON.stringify(o);
const CAFE = {
  date: '2026-11-03',
  merchant: 'Corner Cafe',
  items: ['flat white 3.20', 'bun 2.10'],
  total: 5.3,
  currency: 'EUR',
};
const card = () => notices.all.find((n) => n.kind === 'decision')!;
const flush = () => new Promise((r) => setTimeout(r, 0));
const text = (p: Awaited<ReturnType<typeof receiptsToRows>>) => (p.kind === 'reply' ? p.text : '');

beforeEach(() => {
  mockFiles.clear();
  mockReplies.length = 0;
  resetContinue();
  notices.all.forEach((n) => notices.dismiss(n.key));
});

it('shows the rows on a card, writes only when tapped, and appends the next receipt', async () => {
  mockReplies.push(reply(CAFE));
  const plan = await receiptsToRows(['/p/1.jpg'], 'my expenses', () => {});
  expect(text(plan)).toMatch(/I read 1 receipt.*“Expenses”/);
  expect(card().text).toContain('Add 1 row to a new sheet “Expenses”?');
  expect(card().text).toContain('3 Nov 2026 · Corner Cafe · flat white, bun · EUR 5.30');
  expect(keptSheets()).toEqual([]);

  notices.act(card().key, 'go', Date.now() + 60_000);
  await flush();
  expect(keptSheets()).toEqual(['Expenses']);
  const r = await readFile(memorySource(mockFiles.get('Expenses.xlsx')!), 'Expenses.xlsx');
  if (r.kind !== 'sheet') throw new Error('not a sheet');
  expect(r.sheets[0].rows.map((x) => x.slice(1))).toEqual([
    ['Merchant', 'Items', 'Total', 'Currency'],
    ['Corner Cafe', 'flat white 3.20; bun 2.10', 5.3, 'EUR'],
  ]);

  // The next receipt goes to the same sheet, under the first.
  mockReplies.push(reply({ ...CAFE, date: '2026-11-04', merchant: 'Bakery', total: 2 }));
  await receiptsToRows(['/p/2.jpg'], 'expenses', () => {});
  expect(card().text).toContain('Add 1 row to your sheet “Expenses”?');
  notices.act(card().key, 'go', Date.now() + 60_000);
  await flush();
  const r2 = await readFile(memorySource(mockFiles.get('Expenses.xlsx')!), 'Expenses.xlsx');
  if (r2.kind !== 'sheet') throw new Error('not a sheet');
  expect(r2.sheets[0].rows).toHaveLength(3);

  // The same receipt again is not added.
  mockReplies.push(reply(CAFE));
  const again = await receiptsToRows(['/p/1.jpg'], 'expenses', () => {});
  expect(text(again)).toMatch(/already in “Expenses”/);
});

it('says so when the photo has no receipt, and does not make a sheet', async () => {
  mockReplies.push('It is a picture of a cat.');
  const plan = await receiptsToRows(['/p/cat.jpg'], '', () => {});
  expect(text(plan)).toMatch(/could not read a receipt/);
  expect(keptSheets()).toEqual([]);
});
