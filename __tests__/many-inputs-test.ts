/**
 * Several photos and files sent with one request (many-inputs.ts), with the phone and the model
 * mocked: each is read once into a named section, and together they are answered as one.
 */
import { readInputs } from '@/engine/many-inputs';
import { type ChatInput, mergedSheets, photoNotePrompt, setName } from '@/engine/many-inputs-logic';
import { answerShared, contentFromAttachment } from '@/engine/shared-doc';
import type { Attachment } from '@/engine/shared-doc-logic';
import { unreadLine } from '@/engine/shared-doc-logic';
import { makeFile } from '@/files/make-file';
import { csvSheet } from '@/files/sheet';
import {
  composerChips,
  inputsToSend,
  questionForEmpty,
  roomForMore,
  sentSet,
  SEVERAL_QUESTION,
  type Waiting,
  waitingNow,
} from '@/features/ask/composer-attachments';
import { enqueue } from '@/features/ask/send-queue';

const mockAsk = jest.fn();
let mockStopped = false;
jest.mock('@/engine/llm', () => ({
  askLlm: (...a: unknown[]) => mockAsk(...a),
  answerStopped: () => mockStopped,
}));
const mockOcr = jest.fn();
jest.mock('@/engine/photo-ocr', () => ({ photoTextOrNull: (p: string) => mockOcr(p) }));
jest.mock('@/engine/prompts', () => ({ SYSTEM_PROMPT: 'system' }));
jest.mock('../modules/sidekick-native', () => ({ __esModule: true, default: {} }));
jest.mock('@/integrations/native', () => ({ integrationsNative: () => null }));
jest.mock('@/memory/store', () => ({ rememberExchange: async () => {} }));
jest.mock('@/memory/sources', () => ({}));
jest.mock('@/files/device', () => ({}));
jest.mock('@/web/lookup', () => ({}));
jest.mock('@/web/page', () => ({}));
jest.mock('./../src/engine/online-queue', () => ({}));
jest.mock('./../src/engine/activity', () => ({ record: () => {} }));
jest.mock('expo-file-system', () => ({}));
jest.mock('expo-sharing', () => ({}));

beforeEach(() => {
  mockAsk.mockReset();
  mockOcr.mockReset();
  mockStopped = false;
});

const photo = (n: number): ChatInput => ({ kind: 'photo', path: `/c/r${n}.jpg` });
const doc = (name: string, text: string): ChatInput => ({
  kind: 'file',
  attachment: { kind: 'text', name, at: 1, text },
});
const RECEIPTS = [
  { shop: 'Corner Café', total: '12.50', date: '2026-11-30' },
  { shop: 'Books & Co', total: '8.00', date: '2026-12-01' },
  { shop: 'Pharmacy', total: '23.10', date: '2026-12-02' },
];

describe('naming and the composer', () => {
  it('a set is named by what is in it', () => {
    expect(setName([photo(1), photo(2), photo(3)])).toBe('3 photos');
    expect(setName([photo(1), doc('a.txt', 'x')])).toBe('1 photo and 1 file');
    expect(setName([doc('a.txt', 'x'), doc('b.txt', 'y')])).toBe('2 files');
    expect(sentSet([photo(1), photo(2)])).toEqual({
      kind: 'set',
      name: '2 photos',
      label: '2 photos',
    });
  });

  it('a new photo or file joins what waits; all of them go with the message, oldest first', () => {
    const first = waitingNow({ path: '/c/r1.jpg', at: 5, from: 'camera' }, null)!;
    expect(first).toEqual({ key: 'x5', input: photo(1), camera: true });
    const more: Waiting[] = [first];
    const pdf: Attachment = { kind: 'pdf', name: 'bill.pdf', at: 9, text: 'Total 40' };
    expect(composerChips(null, pdf, more).map((c) => [c.key, c.kind])).toEqual([
      ['x5', 'photo'],
      ['f9', 'file'],
    ]);
    expect(inputsToSend(more, null, pdf)).toEqual([photo(1), { kind: 'file', attachment: pdf }]);
    expect(inputsToSend([], { path: '/p', at: 1, from: 'picked' }, null)).toBeNull();
    expect(questionForEmpty(null, pdf, { camera: 'c', picked: 'p', file: 'f' }, true)).toBe(
      SEVERAL_QUESTION,
    );
    expect(roomForMore(more)).toBe(true);
    expect(roomForMore(Array.from({ length: 19 }, () => first))).toBe(false);
  });

  it('a message with only things attached is queued too', () => {
    const q = enqueue([], {
      id: 'q1',
      text: '',
      at: 1,
      spoken: false,
      followUp: false,
      offRecord: false,
      inputs: [photo(1), photo(2)],
    });
    expect(q).toHaveLength(1);
  });

  it('several spreadsheets are one workbook, sheets named by their file', () => {
    const jan = csvSheet('Item,Cost\nA,1\n', 'Sheet1');
    const feb = csvSheet('Item,Cost\nB,2\n', 'Sheet1');
    expect(
      mergedSheets([
        { name: 'jan.csv', sheets: [jan] },
        { name: 'feb.csv', sheets: [feb] },
      ]).map((s) => s.name),
    ).toEqual(['jan', 'feb']);
    expect(
      mergedSheets([
        { name: 'a.xlsx', sheets: [jan, { ...feb, name: 'Notes' }] },
        { name: 'b.xlsx', sheets: [{ ...feb, name: 'Sheet1' }] },
      ]).map((s) => s.name),
    ).toEqual(['a · Sheet1', 'Notes', 'b · Sheet1']);
  });
});

describe('reading several things', () => {
  it('each photo is looked at once with the request in mind, and read by OCR', async () => {
    mockOcr.mockImplementation(async (p: string) => {
      const r = RECEIPTS[Number(p.match(/r(\d)/)![1]) - 1];
      return `${r.shop}\nTOTAL ${r.total}\n${r.date}`;
    });
    mockAsk.mockImplementation(async (_p: string, image: string) => ({
      text: `A till receipt from ${RECEIPTS[Number(image.match(/r(\d)/)![1]) - 1].shop}.`,
    }));
    const steps: string[] = [];
    const set = await readInputs(
      [photo(1), photo(2), photo(3)],
      'Turn these into a spreadsheet',
      (s) => steps.push(s),
    );
    expect(steps).toEqual([
      'Looking at photo 1 of 3…',
      'Looking at photo 2 of 3…',
      'Looking at photo 3 of 3…',
    ]);
    expect(mockAsk).toHaveBeenCalledTimes(3);
    expect(mockAsk.mock.calls[1][1]).toBe('/c/r2.jpg');
    const prompt = String(mockAsk.mock.calls[1][0]);
    expect(prompt).toContain('photo 2 of 3');
    expect(prompt).toContain('"Turn these into a spreadsheet"');
    expect(prompt).toContain('TOTAL 8.00');
    expect(set).toMatchObject({ kind: 'set', name: '3 photos' });
    expect(set!.sections).toEqual([
      {
        label: 'photo 1',
        text: 'A till receipt from Corner Café.\nText read from it (exact):\nCorner Café\nTOTAL 12.50\n2026-11-30',
      },
      expect.objectContaining({ label: 'photo 2' }),
      expect.objectContaining({ label: 'photo 3' }),
    ]);
  });

  it('receipt photos, then "turn these into a spreadsheet": one row for each, real numbers', async () => {
    mockOcr.mockImplementation(async (p: string) => {
      const r = RECEIPTS[Number(p.match(/r(\d)/)![1]) - 1];
      return `${r.shop}\nTOTAL ${r.total}\n${r.date}`;
    });
    mockAsk.mockResolvedValue({ text: 'A till receipt.' });
    const set = (await readInputs(
      [photo(1), photo(2), photo(3)],
      'Turn these into a spreadsheet',
      () => {},
    ))!;
    // The content pass: the model sees every photo's section and writes the table.
    mockAsk.mockReset();
    mockAsk.mockImplementation(async (p: string) => {
      const rows = RECEIPTS.filter((r) => p.includes(r.shop)).map(
        (r) => `| ${r.shop} | ${r.date} | ${r.total} |`,
      );
      return { text: `| Shop | Date | Total |\n|---|---|---|\n${rows.join('\n')}` };
    });
    const content = await contentFromAttachment(
      set,
      'Turn these into a spreadsheet',
      { shape: 'Reply with only a Markdown table.', rows: true },
      () => {},
      true,
    );
    const prompt = String(mockAsk.mock.calls[0][0]);
    expect(prompt).toContain('Here is the 3 photos sent with the request.');
    expect(prompt).toContain(
      '[photo 3]\nA till receipt.\nText read from it (exact):\nPharmacy\nTOTAL 23.10',
    );
    expect(prompt).toContain('Turn these into a spreadsheet\nReply with only a Markdown table.');
    const csv = new TextDecoder().decode(makeFile(content.text, 'csv').bytes);
    expect(csv).toBe(
      'Shop,Date,Total\r\nCorner Café,2026-11-30,12.5\r\nBooks & Co,2026-12-01,8\r\nPharmacy,2026-12-02,23.1\r\n',
    );
  });

  it('a mix of photos and files, compared in one question; what could not be read is said', async () => {
    mockOcr.mockResolvedValue('Offer C: 80');
    mockAsk.mockResolvedValue({ text: 'A printed offer.' });
    const set = (await readInputs(
      [
        doc('offer-a.txt', 'Offer A: 100'),
        photo(1),
        { kind: 'file', attachment: { kind: 'file', name: 'x.bin', at: 1, error: 'unreadable' } },
        doc('offer-b.txt', 'Offer B: 90'),
      ],
      'Which is cheapest?',
      () => {},
    ))!;
    expect(set.name).toBe('1 photo and 3 files');
    expect(set.sections!.map((s) => s.label)).toEqual([
      'the document "offer-a.txt"',
      'photo 1',
      'the document "offer-b.txt"',
    ]);
    expect(set.skipped).toEqual(['x.bin']);
    mockAsk.mockReset();
    mockAsk.mockResolvedValue({ text: 'The photo’s offer, at 80.' });
    const r = await answerShared(
      set,
      'Which is cheapest?',
      () => {},
      () => {},
      true,
    );
    const prompt = String(mockAsk.mock.calls[0][0]);
    expect(prompt).toContain('[the document "offer-a.txt"]\nOffer A: 100');
    expect(prompt).toContain('[the document "offer-b.txt"]\nOffer B: 90');
    expect(prompt).toContain('Offer C: 80');
    expect(r.text).toBe('The photo’s offer, at 80.\n\n(I could not read “x.bin”: it is left out.)');
    expect(unreadLine(set)).toContain('x.bin');
  });

  it('spreadsheets only: one workbook, worked out on the cells', async () => {
    const sheet = (name: string, csv: string): ChatInput => ({
      kind: 'file',
      attachment: { kind: 'sheet', name, at: 1, sheets: [csvSheet(csv, 'Sheet1')] },
    });
    const set = (await readInputs(
      [sheet('jan.csv', 'Item,Cost\nA,10\n'), sheet('feb.csv', 'Item,Cost\nB,32\n')],
      'Total of both?',
      () => {},
    ))!;
    expect(set.kind).toBe('sheet');
    expect(set.sheets!.map((s) => s.name)).toEqual(['jan', 'feb']);
    expect(mockAsk).not.toHaveBeenCalled();
  });

  it('Stop while they are read: nothing is answered from half of them', async () => {
    mockOcr.mockResolvedValue('x');
    mockAsk.mockImplementation(async () => {
      mockStopped = true;
      return { text: 'seen' };
    });
    expect(await readInputs([photo(1), photo(2)], 'q', () => {})).toBeNull();
    expect(mockAsk).toHaveBeenCalledTimes(1);
  });

  it('the per-photo prompt holds the request, clipped, and the OCR line', () => {
    const p = photoNotePrompt(
      0,
      2,
      'x'.repeat(500),
      'Text read from the photo by OCR (exact): "A"\n',
    );
    expect(p.startsWith('Text read from the photo by OCR (exact): "A"\nThis is photo 1 of 2')).toBe(
      true,
    );
    expect(p.length).toBeLessThan(700);
  });
});
