/**
 * A long shared text is read part by part (shared-doc.ts answerFromText); the model is mocked.
 */
import { answerFromText, answerShared } from '@/engine/shared-doc';
import { DOC_LIMITS, DOC_NOTHING_FOUND } from '@/engine/shared-doc-logic';
import { csvSheet, sheetText } from '@/files/sheet';

const mockAsk = jest.fn();
jest.mock('@/engine/llm', () => ({
  askLlm: (...a: unknown[]) => mockAsk(...a),
  answerStopped: () => false,
}));
jest.mock('../modules/sidekick-native', () => ({ __esModule: true, default: {} }));
jest.mock('@/integrations/native', () => ({ integrationsNative: () => null }));
jest.mock('@/memory/store', () => ({}));
jest.mock('@/memory/sources', () => ({}));
jest.mock('@/memory/photo-text', () => ({}));
jest.mock('@/files/device', () => ({}));
jest.mock('@/web/lookup', () => ({}));
jest.mock('@/web/page', () => ({}));
jest.mock('./../src/engine/online-queue', () => ({}));
jest.mock('expo-file-system', () => ({}));
jest.mock('expo-sharing', () => ({}));

const long = 'The quick brown fox counts sheep. '.repeat(
  Math.ceil((DOC_LIMITS.singleChars * 2) / 34),
);

beforeEach(() => mockAsk.mockReset());

it('no part has anything on the question: says so, not a bare NONE from the model', async () => {
  mockAsk.mockResolvedValue({ text: 'NONE' });
  const r = await answerFromText(
    'the document "big.txt"',
    long,
    'What is the secret word?',
    () => {},
  );
  expect(r.text).toBe(DOC_NOTHING_FOUND);
  // Only the scope pass and the parts: no answer pass with nothing to answer from.
  expect(mockAsk.mock.calls.every(([p]) => /^(Part |Request: )/.test(String(p)))).toBe(true);
});

it('a part with notes: the answer is written from them', async () => {
  mockAsk.mockImplementation(async (p: string) => ({
    text: p.startsWith('Notes taken')
      ? 'It is marmalade.'
      : p.startsWith('Part 2')
        ? 'marmalade'
        : 'NONE',
  }));
  const r = await answerFromText(
    'the document "big.txt"',
    long,
    'What is the secret word?',
    () => {},
  );
  expect(r.text).toBe('It is marmalade.');
});

it('a long PDF read in part: one reading, its real page count in the prompt, and the pages said', async () => {
  // report-60pages.pdf: "4 pages" after 157 s (phone, vc17).
  mockAsk.mockResolvedValue({ text: 'It has 60 pages.' });
  const shown: string[] = [];
  const r = await answerShared(
    {
      kind: 'pdf',
      name: 'report.pdf',
      at: 1,
      text: 'Intro. '.repeat(100),
      pages: 60,
      pagesRead: 5,
    },
    'How many pages does it have?',
    (t) => shown.push(t),
    () => {},
    true,
  );
  expect(mockAsk).toHaveBeenCalledTimes(1);
  expect(mockAsk.mock.calls[0][0]).toContain(
    'the PDF "report.pdf" (60 pages; only pages 1–5 were read)',
  );
  expect(r.text).toBe('It has 60 pages.\n\n(From the first 5 pages of 60.)');
  expect(shown.at(-1)).toBe(r.text);
});

it("a big sheet's words are read in one reading: its summary and its first rows", async () => {
  // A 20,000-row sheet read for a question about its words went to 24 parts.
  const rows = ['Team,Note', ...Array.from({ length: 20_000 }, (_, i) => `T${i % 4},note ${i}`)];
  const sheet = csvSheet(rows.join('\n'), 'Sales', false);
  mockAsk
    .mockResolvedValueOnce({ text: '{"none": true}' })
    .mockResolvedValueOnce({ text: 'Notes about teams.' });
  const r = await answerShared(
    { kind: 'sheet', name: 'big.csv', at: 1, sheets: [sheet], text: sheetText([sheet]) },
    'What are the notes about?',
    () => {},
    () => {},
    true,
  );
  expect(mockAsk).toHaveBeenCalledTimes(2);
  const prompt = String(mockAsk.mock.calls[1][0]);
  expect(prompt).toContain('the spreadsheet "big.csv" (its summary, then only its first rows)');
  expect(prompt).toContain('Sheet "Sales": 20000 rows');
  expect(prompt.length).toBeLessThan(DOC_LIMITS.singleChars + 1000);
  expect(r.text).toBe('Notes about teams.');
});

describe('an attached video', () => {
  const video = {
    kind: 'video' as const,
    name: 'dog.mp4',
    at: 7,
    durationMs: 90_000,
    frameNotes: 'A dog runs on a beach.',
    screenText: '',
    text: '[0:05] Speaker 1: Come here, Rex.\n[1:20] Speaker 1: Good boy.',
    progress: 1,
  };
  it('keeps a per-video summary after the first answer, for follow-ups', async () => {
    mockAsk.mockResolvedValue({ text: 'The dog appears at 0:05.' });
    const r = await answerShared(
      video,
      'When does the dog appear?',
      () => {},
      () => {},
      true,
    );
    expect(r.text).toContain('0:05');
    expect(r.update?.summary).toContain('Video "dog.mp4" (1:30 long).');
    expect(r.update?.summary).toContain('Come here, Rex.');
  });
  it('keeps the summary it has and says once that a long video was only partly looked at', async () => {
    mockAsk.mockResolvedValue({ text: 'It is a walk.' });
    const long = { ...video, longVideo: true, summary: 'kept summary' };
    const first = await answerShared(
      long,
      'What is it?',
      () => {},
      () => {},
      true,
    );
    expect(first.text).toMatch(/long video, so I looked at only some of it/);
    expect(first.update?.summary).toBe('kept summary');
    const second = await answerShared(
      { ...long, noteSaid: true },
      'And then?',
      () => {},
      () => {},
      true,
    );
    expect(second.text).not.toMatch(/long video/);
  });
});
