/**
 * The save_as engine (save-as.ts, attached-file.ts) with the phone and the model mocked: where
 * the content comes from, and that the file written is the one asked for.
 */
import { strFromU8, unzipSync } from 'fflate';

import { fileFromAttachment } from '@/engine/attached-file';
import { forgetMadeFiles, runSaveAs, saveText, shapeFor } from '@/engine/save-as';
import type { Attachment } from '@/engine/shared-doc-logic';
import { csvSheet } from '@/files/sheet';

const mockAsk = jest.fn();
let mockStopped = false;
jest.mock('@/engine/llm', () => ({
  askLlm: (...a: unknown[]) => mockAsk(...a),
  answerStopped: () => mockStopped,
}));
let mockLast = '';
jest.mock('@/engine/last-answer', () => ({ lastAnswerText: () => mockLast }));
let mockOS = 'ios';
const mockDraw = jest.fn(async (..._a: unknown[]) => '');
const mockDownloads = jest.fn(async (..._a: unknown[]): Promise<string | null> => null);
jest.mock('../modules/sidekick-native', () => ({
  __esModule: true,
  default: {
    drawPicture: (...a: unknown[]) => mockDraw(...a),
    saveToDownloads: (...a: unknown[]) => mockDownloads(...a),
  },
}));
jest.mock('@/integrations/native', () => ({ integrationsNative: () => null }));
const mockRemember = jest.fn(async (..._a: unknown[]) => {});
jest.mock('@/memory/store', () => ({ rememberExchange: (...a: unknown[]) => mockRemember(...a) }));
jest.mock('@/memory/sources', () => ({}));
jest.mock('@/memory/photo-text', () => ({}));
jest.mock('@/files/device', () => ({}));
jest.mock('@/web/lookup', () => ({}));
jest.mock('@/web/page', () => ({}));
jest.mock('./../src/engine/online-queue', () => ({}));
jest.mock('./../src/engine/activity', () => ({ record: () => {} }));
// Photos as a scanned PDF have their own test (scan-test.ts).
jest.mock('@/engine/scan', () => ({ scanToPdf: jest.fn() }));
jest.mock('expo-sharing', () => ({}));
const mockPrint = jest.fn();
jest.mock('expo-print', () => ({ printToFileAsync: (o: unknown) => mockPrint(o) }));
jest.mock('react-native', () => ({
  Platform: {
    get OS() {
      return mockOS;
    },
  },
  AppState: { currentState: 'active' },
}));
const mockFiles = new Map<string, Uint8Array>();
jest.mock('expo-file-system', () => {
  class Directory {
    uri: string;
    exists = true;
    constructor(...parts: (string | { uri: string })[]) {
      this.uri = parts.map((p) => (typeof p === 'string' ? p : p.uri)).join('/');
    }
    create() {}
  }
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
      return mockFiles.get(this.uri)!;
    }
  }
  return { Directory, File, Paths: { cache: 'cache' } };
});

const made = (name: string) => mockFiles.get(`cache/made/${name}`);
const textOf = (name: string) => new TextDecoder().decode(made(name));

beforeEach(() => {
  mockAsk.mockReset();
  mockRemember.mockClear();
  mockDraw.mockClear();
  mockPrint.mockReset();
  mockFiles.clear();
  mockStopped = false;
  mockLast = '';
  forgetMadeFiles();
});

const TABLE = '| Shop | Total |\n|---|---|\n| Café | 12.50 |\n| Books | 8 |';

describe('from the last answer', () => {
  it('writes the answer as it stands, with no model pass', async () => {
    mockLast = TABLE;
    const r = await runSaveAs({ format: 'csv', name: 'Spend', content: 'last_answer' });
    expect(r.kind === 'reply' && r.text).toBe(
      '“Spend.csv” is ready. It is not saved to a folder yet.',
    );
    expect(r.kind === 'reply' && r.links?.map((l) => l.label)).toEqual(['Save or share', 'Open']);
    expect(textOf('Spend.csv')).toBe('Shop,Total\r\nCafé,12.5\r\nBooks,8\r\n');
    expect(mockAsk).not.toHaveBeenCalled();
  });

  it('"now as a Word file too": made from the answer, not from the "is ready" line', async () => {
    mockLast = TABLE;
    const first = await runSaveAs({ format: 'csv', name: 'Spend' });
    mockLast = first.kind === 'reply' ? first.text : '';
    await runSaveAs({ format: 'markdown', name: 'Spend' });
    expect(textOf('Spend.md')).toBe(`${TABLE}\n`);
  });

  it('nothing to save yet is said', async () => {
    const r = await runSaveAs({ format: 'pdf', name: '' });
    expect(r.kind === 'reply' && r.text).toMatch(/no answer to save/);
  });

  it('a calendar file from an answer in sentences: the model writes the table, code the file', async () => {
    mockLast = 'Your dentist appointment is on 14 December at half past nine.';
    mockAsk.mockResolvedValue({
      text: '| Title | Start | End | Place | Notes |\n|---|---|---|---|---|\n| Dentist | 2026-12-14 09:30 | | | |',
    });
    const r = await runSaveAs({ format: 'calendar', name: 'Dentist' });
    expect(mockAsk).toHaveBeenCalledTimes(1);
    expect(mockAsk.mock.calls[0][0]).toContain(shapeFor({ format: 'calendar', name: '' }));
    expect(mockAsk.mock.calls[0][0]).toContain('half past nine');
    expect(textOf('Dentist.ics')).toContain('DTSTART:20261214T093000');
    expect(r.kind === 'reply' && r.text).toContain('It holds 1 event.');
  });

  it('no dates found: no file, and it says why', async () => {
    mockLast = 'Nothing planned.';
    mockAsk.mockResolvedValue({ text: 'There are no events.' });
    const r = await runSaveAs({ format: 'calendar', name: 'x' });
    expect(r.kind === 'reply' && r.text).toMatch(/no events with dates/);
    expect(mockFiles.size).toBe(0);
  });
});

describe('saved to Downloads with no picker (Android)', () => {
  afterEach(() => {
    mockOS = 'ios';
    mockDownloads.mockReset();
    mockDownloads.mockResolvedValue(null);
  });

  it('the file goes straight into Downloads and Open points at it', async () => {
    mockOS = 'android';
    mockLast = TABLE;
    mockDownloads.mockResolvedValue('content://media/downloads/7');
    const r = await runSaveAs({ format: 'csv', name: 'Spend', content: 'last_answer' });
    expect(r.kind === 'reply' && r.text).toBe('Saved “Spend.csv” in Downloads.');
    expect(r.kind === 'reply' && r.links).toEqual([
      { label: 'Open', open: 'found:content://media/downloads/7' },
    ]);
    expect(mockDownloads.mock.calls[0][1]).toBe('Spend.csv');
  });

  it('a phone that refuses falls back to the Save button', async () => {
    mockOS = 'android';
    mockLast = TABLE;
    const r = await runSaveAs({ format: 'csv', name: 'Spend', content: 'last_answer' });
    expect(r.kind === 'reply' && r.text).toContain('is ready');
  });
});

describe('a PDF in every script', () => {
  const GREETING = '# Γειά σου\n\nПривет, 你好, مرحبا.';

  it('letters the built-in font lacks: printed by the phone with its own fonts', async () => {
    mockLast = GREETING;
    mockPrint.mockImplementation(async () => {
      mockFiles.set('cache/print/1.pdf', new TextEncoder().encode('%PDF-printed'));
      return { uri: 'cache/print/1.pdf' };
    });
    const r = await runSaveAs({ format: 'pdf', name: 'Greetings' });
    const o = mockPrint.mock.calls[0][0] as { html: string; width: number; height: number };
    expect(o.html).toContain('<h1>Γειά σου</h1>');
    expect(o.html).toContain('你好');
    expect(o.html).not.toMatch(/https?:|src=|href=/);
    expect([o.width, o.height]).toEqual([595, 842]);
    expect(textOf('Greetings.pdf')).toBe('%PDF-printed');
    expect(r.kind === 'reply' && r.text).toBe(
      '“Greetings.pdf” is ready. It is not saved to a folder yet.',
    );
    // The printer's own file is not left behind.
    expect(mockFiles.has('cache/print/1.pdf')).toBe(false);
  });

  it('Western European text is written here, with no printing', async () => {
    mockLast = 'Crème brûlée für alle.';
    await runSaveAs({ format: 'pdf', name: 'Menu' });
    expect(mockPrint).not.toHaveBeenCalled();
    expect(textOf('Menu.pdf').startsWith('%PDF-1.')).toBe(true);
  });

  it('the phone cannot print: the PDF written here is kept, and what it lacks is said', async () => {
    mockLast = GREETING;
    mockPrint.mockRejectedValue(new Error('no printer'));
    const r = await runSaveAs({ format: 'pdf', name: 'Greetings' });
    expect(textOf('Greetings.pdf').startsWith('%PDF-1.')).toBe(true);
    expect(r.kind === 'reply' && r.text).toContain('shown as “?”');
  });
});

describe('a chart', () => {
  const drawn = () => {
    const [ops, w, h, path] = mockDraw.mock.calls[0] as [string, number, number, string];
    return { ops: JSON.parse(ops) as { t: string; text?: string; h: number }[], w, h, path };
  };

  it('from the answer’s table: drawn by the phone, shown in the chat, with Save', async () => {
    mockLast = TABLE;
    const r = await runSaveAs({ format: 'chart', name: 'Spend by shop', chart: 'bar' });
    expect(mockAsk).not.toHaveBeenCalled();
    const d = drawn();
    expect([d.w, d.h, d.path]).toEqual([1200, 800, 'cache/made/Spend by shop.png']);
    expect(d.ops.filter((o) => o.t === 'rect' && o.h > 30)).toHaveLength(2);
    expect(d.ops.map((o) => o.text)).toEqual(
      expect.arrayContaining(['Spend by shop', 'Café', 'Books', '12.5', '8']),
    );
    expect(r).toMatchObject({
      kind: 'reply',
      text: 'Here is the chart, “Spend by shop.png”.',
      done: true,
      picture: 'cache/made/Spend by shop.png',
      links: [
        { label: 'Save or share', open: 'savedoc:cache/made/Spend by shop.png' },
        { label: 'Open', open: 'doc:cache/made/Spend by shop.png' },
      ],
    });
  });

  it('the kind asked for is the kind drawn; bars when none was said', async () => {
    mockLast = TABLE;
    await runSaveAs({ format: 'chart', name: 'Spend', chart: 'pie' });
    expect(drawn().ops.filter((o) => o.t === 'arc')).toHaveLength(2);
    mockDraw.mockClear();
    await runSaveAs({ format: 'chart', name: 'Spend' });
    expect(drawn().ops.filter((o) => o.t === 'rect' && o.h > 30)).toHaveLength(2);
  });

  it('an answer in sentences: the model writes the table of numbers first', async () => {
    mockLast = 'The café came to 12.50 and the bookshop to 8.';
    mockAsk.mockResolvedValue({ text: TABLE });
    const r = await runSaveAs({ format: 'chart', name: 'Spend', chart: 'bar' });
    expect(String(mockAsk.mock.calls[0][0])).toContain('The first column holds the labels');
    expect(r.kind === 'reply' && r.picture).toBe('cache/made/Spend.png');
  });

  it('no numbers to draw: said, nothing drawn', async () => {
    mockLast = 'Hello there.';
    mockAsk.mockResolvedValue({ text: 'There are no numbers.' });
    const r = await runSaveAs({ format: 'chart', name: 'x' });
    expect(r).toEqual({
      kind: 'reply',
      text: "I couldn't make the chart: I found no numbers to draw.",
    });
    expect(mockDraw).not.toHaveBeenCalled();
  });

  it('a chart cannot go in a zip of formats', async () => {
    mockLast = TABLE;
    await runSaveAs({ format: 'zip', name: 'All', inside: 'chart, csv' });
    expect(Object.keys(unzipSync(made('All.zip')!))).toEqual(['All.csv']);
  });
});

describe('zip', () => {
  it('several formats of one answer in one zip', async () => {
    mockLast = TABLE;
    await runSaveAs({ format: 'zip', name: 'Spend', inside: 'pdf, csv' });
    const z = unzipSync(made('Spend.zip')!);
    expect(Object.keys(z)).toEqual(['Spend.pdf', 'Spend.csv']);
    expect(strFromU8(z['Spend.csv'])).toContain('Café,12.5');
  });

  it('with nothing named: the files made in this chat', async () => {
    mockLast = TABLE;
    await runSaveAs({ format: 'csv', name: 'A' });
    await saveText('# Notes\n\n- one', { format: 'html', name: 'B' });
    const r = await runSaveAs({ format: 'zip', name: 'Both' });
    expect(Object.keys(unzipSync(made('Both.zip')!))).toEqual(['A.csv', 'B.html']);
    expect(r.kind === 'reply' && r.text).toContain('holding 2 files');
    forgetMadeFiles();
    const none = await runSaveAs({ format: 'zip', name: 'Both' });
    expect(none.kind === 'reply' && none.text).toMatch(/no files from this chat/);
  });
});

describe('from what is attached', () => {
  const sheet: Attachment = {
    kind: 'sheet',
    name: 'spend.xlsx',
    at: 1,
    fileType: 'xlsx',
    sheets: [csvSheet('Shop,Total,When\nCafé,12.50,2026-11-30\nBooks,8,2026-12-01\n', 'Spend')],
  };

  it('the attached spreadsheet in another format: its cells, no model', async () => {
    const { plan: r } = await fileFromAttachment(
      sheet,
      'Save this as CSV',
      { format: 'csv', name: '', content: 'attached' },
      () => {},
      true,
    );
    expect(mockAsk).not.toHaveBeenCalled();
    expect(textOf('spend.csv')).toBe(
      'Shop,Total,When\r\nCafé,12.5,2026-11-30\r\nBooks,8,2026-12-01\r\n',
    );
    expect(r.kind === 'reply' && r.text).toContain('spend.csv');
  });

  it('a chart or a table file from a spreadsheet: the numbers are worked out on the cells', async () => {
    const teams: Attachment = {
      kind: 'sheet',
      name: 'costs.csv',
      at: 2,
      sheets: [csvSheet('Team,Cost\nRed,10\nBlue,4\nRed,2.5\n', 'Costs')],
    };
    // The one model pass names the columns; code adds them up.
    mockAsk.mockResolvedValue({
      text: '{"group_by": "Team", "aggregate": "sum", "of": "Cost", "show": "each"}',
    });
    const { plan: r } = await fileFromAttachment(
      teams,
      'Chart the cost per team',
      { format: 'chart', name: 'Cost per team', content: 'new', chart: 'bar' },
      () => {},
      true,
    );
    expect(mockAsk).toHaveBeenCalledTimes(1);
    const ops = JSON.parse(mockDraw.mock.calls[0][0] as string) as { text?: string }[];
    expect(ops.map((o) => o.text)).toEqual(expect.arrayContaining(['Red', 'Blue', '12.5', '4']));
    expect(r.kind === 'reply' && r.picture).toBe('cache/made/Cost per team.png');
    await fileFromAttachment(
      teams,
      'Totals per team as a CSV',
      { format: 'csv', name: 'Totals', content: 'new' },
      () => {},
      true,
    );
    expect(textOf('Totals.csv')).toBe('Team,SUM of Cost\r\nRed,12.5\r\nBlue,4\r\n');
  });

  it('new content about a document: asked in the kind’s shape, then written', async () => {
    mockAsk.mockResolvedValue({
      text: '| Question | Answer |\n|---|---|\n| Capital of Peru? | Lima |',
    });
    const doc: Attachment = {
      kind: 'text',
      name: 'geo.txt',
      at: 1,
      text: 'Lima is the capital of Peru.',
    };
    const steps: string[] = [];
    await fileFromAttachment(
      doc,
      'Make flashcards from this as a CSV',
      { format: 'csv', name: 'Flashcards', content: 'new' },
      (s) => steps.push(s),
      false,
    );
    const prompt = String(mockAsk.mock.calls[0][0]);
    expect(prompt).toContain('Lima is the capital of Peru.');
    expect(prompt).toContain(
      'Make flashcards from this as a CSV\nReply with only a Markdown table',
    );
    expect(textOf('Flashcards.csv')).toBe('Question,Answer\r\nCapital of Peru?,Lima\r\n');
    expect(steps.at(-1)).toBe('Making the file…');
    expect(mockRemember).toHaveBeenCalledTimes(1);
  });

  it('stopped while the content is written: no file', async () => {
    mockAsk.mockImplementation(async () => {
      mockStopped = true;
      return { text: '| a |\n|---|\n| half' };
    });
    const doc: Attachment = { kind: 'text', name: 'geo.txt', at: 1, text: 'Some text.' };
    const { plan: r } = await fileFromAttachment(
      doc,
      'As a PDF',
      { format: 'pdf', name: 'x' },
      () => {},
      true,
    );
    expect(r.kind === 'reply' && r.text).toBe('Stopped. No file was made.');
    expect(mockFiles.size).toBe(0);
  });

  it('an attachment that could not be read says so', async () => {
    const { plan: r } = await fileFromAttachment(
      { kind: 'file', name: 'x.bin', at: 1, error: "I couldn't open that file." },
      'As a PDF',
      { format: 'pdf', name: 'x' },
      () => {},
      true,
    );
    expect(r.kind === 'reply' && r.text).toBe("I couldn't open that file.");
  });
});
