/**
 * Photos of pages into one scanned PDF (scan.ts), with the phone mocked: each page is found and
 * straightened, its words are read, and the PDF holds a page for each with its words.
 */
import { fileFromAttachment } from '@/engine/attached-file';
import { scanToPdf } from '@/engine/scan';
import type { Attachment } from '@/engine/shared-doc-logic';
import { grayFromBase64 } from '@/files/doc-edges';

const mockGray = jest.fn();
const mockStraighten = jest.fn();
const mockOcr = jest.fn();
jest.mock('../modules/sidekick-native', () => ({
  __esModule: true,
  default: {
    pageGray: (...a: unknown[]) => mockGray(...a),
    pageStraighten: (...a: unknown[]) => mockStraighten(...a),
    ocrPhoto: (...a: unknown[]) => mockOcr(...a),
  },
}));
let mockStopped = false;
jest.mock('@/engine/llm', () => ({ askLlm: jest.fn(), answerStopped: () => mockStopped }));
let mockOcrReady = true;
jest.mock('@/engine/photo-ocr', () => ({ ocrReady: () => mockOcrReady }));
jest.mock('@/engine/downloads', () => ({ modelPath: (f: unknown) => `model:${String(f)}` }));
jest.mock('@/engine/models', () => ({ OCR_FILES: { det: 'det', rec: 'rec', dict: 'dict' } }));
jest.mock('@/engine/last-answer', () => ({ lastAnswerText: () => '' }));
jest.mock('@/integrations/native', () => ({ integrationsNative: () => null }));
jest.mock('@/memory/store', () => ({ rememberExchange: async () => {} }));
jest.mock('@/memory/sources', () => ({}));
jest.mock('@/memory/photo-text', () => ({}));
jest.mock('@/files/device', () => ({}));
jest.mock('@/web/lookup', () => ({}));
jest.mock('@/web/page', () => ({}));
jest.mock('./../src/engine/online-queue', () => ({}));
jest.mock('./../src/engine/activity', () => ({ record: () => {} }));
jest.mock('expo-sharing', () => ({}));
jest.mock('react-native', () => ({
  Platform: { OS: 'ios' },
  AppState: { currentState: 'active' },
}));
const mockFiles = new Map<string, Uint8Array>();
jest.mock('expo-file-system', () => {
  class File {
    uri: string;
    name: string;
    constructor(...parts: (string | { uri: string })[]) {
      this.uri = parts.map((p) => (typeof p === 'string' ? p : p.uri)).join('/');
      this.name = this.uri.split('/').pop()!;
    }
    get exists() {
      return mockFiles.has(this.uri);
    }
    delete() {
      mockFiles.delete(this.uri);
    }
    create() {
      mockFiles.set(this.uri, new Uint8Array());
    }
    write(b: Uint8Array) {
      mockFiles.set(this.uri, b);
    }
    async bytes() {
      const b = mockFiles.get(this.uri);
      if (!b) throw new Error('no such file');
      return b;
    }
  }
  class Directory {
    uri: string;
    exists = true;
    constructor(...parts: (string | { uri: string })[]) {
      this.uri = parts.map((p) => (typeof p === 'string' ? p : p.uri)).join('/');
    }
    create() {}
    list() {
      return [...mockFiles.keys()]
        .filter((k) => k.startsWith(`${this.uri}/`))
        .map((k) => new File(k));
    }
  }
  return { Directory, File, Paths: { cache: 'file:///cache' } };
});

// Made with Pillow: a 64×32 grey JPEG.
const JPEG = Buffer.from(
  '/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDABQODxIPDRQSEBIXFRQYHjIhHhwcHj0sLiQySUBMS0dARkVQWnNiUFVtVkVGZIhlbXd7gYKBTmCNl4x9lnN+gXz/wAALCAAgAEABAREA/8QAHwAAAQUBAQEBAQEAAAAAAAAAAAECAwQFBgcICQoL/8QAtRAAAgEDAwIEAwUFBAQAAAF9AQIDAAQRBRIhMUEGE1FhByJxFDKBkaEII0KxwRVS0fAkM2JyggkKFhcYGRolJicoKSo0NTY3ODk6Q0RFRkdISUpTVFVWV1hZWmNkZWZnaGlqc3R1dnd4eXqDhIWGh4iJipKTlJWWl5iZmqKjpKWmp6ipqrKztLW2t7i5usLDxMXGx8jJytLT1NXW19jZ2uHi4+Tl5ufo6erx8vP09fb3+Pn6/9oACAEBAAA/AOourmeO6ht7aGOV5EdyZJSgAUqOyn+9+lN83U/+fS0/8Cm/+N0ebqf/AD6Wn/gU3/xujzdT/wCfS0/8Cm/+N0ebqf8Az6Wn/gU3/wAbo83U/wDn0tP/AAKb/wCN0ebqf/Ppaf8AgU3/AMbp1rczyXU1vcwxxPGiODHKXBDFh3Uf3f1qK7RpNVtkSV4mNtNh0AJHzxeoI/Sn/Yrj/oKXf/fMX/xFH2K4/wCgpd/98xf/ABFH2K4/6Cl3/wB8xf8AxFH2K4/6Cl3/AN8xf/EUfYrj/oKXf/fMX/xFH2K4/wCgpd/98xf/ABFNt1K6tcKWLkWsILNjJ+aXk44p0v8AyGrX/r2m/wDQoqu0UUUUVSi/5DV1/wBe0P8A6FLTrq2nkuobi2mjieNHQiSIuCGKnsw/u/rTfK1P/n7tP/AVv/jlHlan/wA/dp/4Ct/8co8rU/8An7tP/AVv/jlHlan/AM/dp/4Ct/8AHKPK1P8A5+7T/wABW/8AjlHlan/z92n/AICt/wDHKda208d1NcXM0cryIiARxFAApY92P979K//Z',
  'base64',
);

/** A 64×80 grey picture: a light page from (8, 10) to (56, 70) on a dark table. */
function grayPage(): string {
  const px = Buffer.alloc(64 * 80, 50);
  for (let y = 10; y < 70; y++) for (let x = 8; x < 56; x++) px[y * 64 + x] = y % 9 < 2 ? 40 : 210;
  return px.toString('base64');
}

beforeEach(() => {
  mockFiles.clear();
  mockStopped = false;
  mockOcrReady = true;
  mockGray.mockReset();
  mockStraighten.mockReset();
  mockOcr.mockReset();
  mockStraighten.mockImplementation(async (_p: string, _n: number[], out: string) => {
    mockFiles.set(`file://${out}`, new Uint8Array(JPEG));
    return { path: out, width: 1600, height: 2000 };
  });
});

const madePdf = (name: string) =>
  Buffer.from(mockFiles.get(`file:///cache/made/${name}`)!).toString('latin1');

describe('photos into a scanned PDF', () => {
  it('each page is found, pulled straight and cleaned, read, and put in one PDF', async () => {
    mockFiles.set('file:///photos/b.jpg', new Uint8Array(JPEG));
    mockGray
      .mockResolvedValueOnce({ width: 64, height: 80, pixels: grayPage() })
      // The second photo is one flat surface: no page edge to find.
      .mockResolvedValueOnce({
        width: 64,
        height: 80,
        pixels: Buffer.alloc(64 * 80, 128).toString('base64'),
      });
    mockOcr
      .mockResolvedValueOnce({ lines: ['Invoice 2231', 'Total 48.20'], scores: [], ms: 1 })
      .mockResolvedValueOnce({ lines: ['Page two'], scores: [], ms: 1 });
    const steps: string[] = [];
    const r = await scanToPdf(['file:///photos/a.jpg', '/photos/b.jpg'], 'Invoice', (s) =>
      steps.push(s),
    );
    expect(steps).toEqual(['Scanning page 1 of 2…', 'Scanning page 2 of 2…']);
    // The first page's corners, as fractions; its size at the largest edge; ink and paper.
    const [path, numbers] = mockStraighten.mock.calls[0] as [string, number[], string];
    expect(path).toBe('/photos/a.jpg');
    const want = [
      8.5 / 64,
      10.5 / 80,
      55.5 / 64,
      10.5 / 80,
      55.5 / 64,
      69.5 / 80,
      8.5 / 64,
      69.5 / 80,
    ];
    numbers.slice(0, 8).forEach((n, i) => expect(n).toBeCloseTo(want[i], 1));
    expect(numbers[9]).toBe(2000);
    expect(numbers[8]).toBeGreaterThan(1500);
    expect(numbers[8]).toBeLessThan(1700);
    expect(numbers[10]).toBeGreaterThan(0);
    expect(numbers[11]).toBeLessThan(255);
    expect(numbers[12]).toBe(2000);
    // The second is kept whole and as it is.
    const second = mockStraighten.mock.calls[1][1] as number[];
    expect(second.slice(0, 8)).toEqual([0, 0, 1, 0, 1, 1, 0, 1]);
    expect(second.slice(10, 12)).toEqual([0, 255]);
    // OCR reads the straightened pages.
    expect(String(mockOcr.mock.calls[0][3])).toMatch(/^\/cache\/scan\/page-\d+-0\.jpg$/);
    const pdf = madePdf('Invoice.pdf');
    expect(pdf).toContain('/Count 2');
    expect(pdf.split('/Subtype /Image').length - 1).toBe(2);
    expect(r).toMatchObject({
      kind: 'reply',
      done: true,
      text:
        '“Invoice.pdf” is ready, 2 pages. It is not saved to a folder yet. On 1 page I found ' +
        'no page edge: it is in as photographed.',
    });
    // The straightened copies are not left behind.
    expect([...mockFiles.keys()].filter((k) => k.includes('/scan/'))).toEqual([]);
  });

  it('text reading not set up: the pages are still made, and it says the PDF cannot be searched', async () => {
    mockOcrReady = false;
    mockGray.mockResolvedValue({ width: 64, height: 80, pixels: grayPage() });
    const r = await scanToPdf(['/photos/a.jpg'], '', () => {});
    expect(mockOcr).not.toHaveBeenCalled();
    expect(r.kind === 'reply' && r.text).toBe(
      '“Scan.pdf” is ready, 1 page. It is not saved to a folder yet. Text reading is not set ' +
        'up on this phone, so the PDF cannot be searched.',
    );
  });

  it('Stop between pages: no file', async () => {
    mockGray.mockImplementation(async () => {
      mockStopped = true;
      return { width: 64, height: 80, pixels: grayPage() };
    });
    mockOcr.mockResolvedValue({ lines: [], scores: [], ms: 1 });
    const r = await scanToPdf(['/a.jpg', '/b.jpg'], 'x', () => {});
    expect(r).toEqual({ kind: 'reply', text: 'Stopped. No file was made.' });
    expect(mockGray).toHaveBeenCalledTimes(1);
  });

  it('photos sent with "make a PDF of these": the photos themselves, not text about them', async () => {
    mockGray.mockResolvedValue({ width: 64, height: 80, pixels: grayPage() });
    mockOcr.mockResolvedValue({ lines: ['Receipt'], scores: [], ms: 1 });
    const set: Attachment = {
      kind: 'set',
      name: '2 photos',
      at: 1,
      text: '[photo 1]\nA receipt.',
      sections: [
        { label: 'photo 1', text: 'A receipt.' },
        { label: 'photo 2', text: 'A receipt.' },
      ],
      photos: ['/c/r1.jpg', '/c/r2.jpg'],
    };
    const { plan } = await fileFromAttachment(
      set,
      'Scan these into one PDF',
      { format: 'pdf', name: 'Receipts', content: 'attached' },
      () => {},
      true,
    );
    expect(mockStraighten).toHaveBeenCalledTimes(2);
    expect(plan.kind === 'reply' && plan.text).toBe(
      '“Receipts.pdf” is ready, 2 pages. It is not saved to a folder yet.',
    );
    expect(madePdf('Receipts.pdf')).toContain('/Count 2');
  });

  it('base64 from the phone decodes to the same bytes', () => {
    for (const n of [0, 1, 2, 3, 4, 255]) {
      const b = Buffer.from(Array.from({ length: n }, (_, i) => (i * 37) % 256));
      expect(Buffer.from(grayFromBase64(b.toString('base64'))).equals(b)).toBe(true);
    }
  });
});
