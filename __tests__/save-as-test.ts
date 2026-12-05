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
jest.mock('../modules/sidekick-native', () => ({ __esModule: true, default: {} }));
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
jest.mock('expo-sharing', () => ({}));
jest.mock('react-native', () => ({
  Platform: { OS: 'ios' },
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
