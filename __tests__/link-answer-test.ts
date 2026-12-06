/**
 * Answering about links (shared-doc.ts answerAboutLinks): one link, several links in one
 * message, a file behind a link, links that fail. The model and the network are mocked.
 */
import { answerAboutLinks, answerPageNow } from '@/engine/shared-doc';

const mockAsk = jest.fn();
const mockFetchLink = jest.fn();
const mockQueue = jest.fn(
  (..._a: unknown[]) => "I'll read the page as soon as Sidekick is online.",
);
const mockOnline = jest.fn(async () => true);
const mockSettings = { webLookup: true };
const mockRemember = jest.fn(async (..._a: unknown[]) => {});
const mockDeleted: string[] = [];
const mockRead = jest.fn();

jest.mock('@/engine/llm', () => ({
  askLlm: (...a: unknown[]) => mockAsk(...a),
  answerStopped: () => false,
}));
jest.mock('../modules/sidekick-native', () => ({
  __esModule: true,
  default: { deleteFile: (p: string) => mockDeleted.push(p) },
}));
jest.mock('@/integrations/native', () => ({ integrationsNative: () => null }));
jest.mock('@/memory/store', () => ({ rememberExchange: (...a: unknown[]) => mockRemember(...a) }));
jest.mock('@/memory/sources', () => ({}));
jest.mock('@/memory/photo-text', () => ({
  DESCRIBE_PROMPT: 'describe',
  parseDescription: (t: string) => t,
}));
jest.mock('@/engine/photo-ocr', () => ({ photoTextOrNull: async () => 'PLATFORM 4' }));
jest.mock('@/files/device', () => ({ readDeviceFile: (...a: unknown[]) => mockRead(...a) }));
jest.mock('@/web/lookup', () => ({ isOnline: () => mockOnline() }));
jest.mock('@/web/page', () => ({ fetchLink: (...a: unknown[]) => mockFetchLink(...a) }));
jest.mock('@/engine/settings', () => ({ getSettings: () => mockSettings }));
jest.mock('./../src/engine/online-queue', () => ({
  queueOnline: (...a: unknown[]) => mockQueue(...a),
}));
jest.mock('expo-file-system', () => ({}));
jest.mock('expo-sharing', () => ({}));

const page = (url: string, title: string, text: string, note?: string) => ({
  ok: true,
  kind: 'page',
  page: { url, title, text },
  note,
});
const TEXT = 'Otters are carnivorous mammals. '.repeat(10);

beforeEach(() => {
  mockAsk.mockReset().mockResolvedValue({ text: 'The answer.' });
  mockFetchLink.mockReset();
  mockQueue.mockClear();
  mockRemember.mockClear();
  mockRead.mockReset();
  mockOnline.mockResolvedValue(true);
  mockSettings.webLookup = true;
  mockDeleted.length = 0;
});

const ask = (urls: string[], q: string) =>
  answerAboutLinks(
    urls,
    q,
    () => {},
    () => {},
    false,
  );

it('one link: the page is the material, the address is not part of the question', async () => {
  mockFetchLink.mockResolvedValue(page('https://a.org/x', 'Otters', TEXT));
  const r = await ask(['https://a.org/x'], 'What do they eat? https://a.org/x');
  expect(r.text).toBe('The answer.');
  const prompt = String(mockAsk.mock.calls[0][0]);
  expect(prompt).toContain('the web page "Otters"');
  expect(prompt).toContain('What do they eat?');
  expect(prompt.split('"""')[2]).not.toContain('https://a.org/x');
  expect(r.web).toEqual([expect.objectContaining({ url: 'https://a.org/x', title: 'Otters' })]);
});

it('a bare link is summarised', async () => {
  mockFetchLink.mockResolvedValue(page('https://a.org/x', 'Otters', TEXT));
  await ask(['https://a.org/x'], 'https://a.org/x');
  expect(String(mockAsk.mock.calls[0][0])).toContain('Summarise this.');
});

it('several links: each is read, they are answered as one text, and each is a source', async () => {
  mockFetchLink
    .mockResolvedValueOnce(page('https://a.org/1', 'Otters', TEXT))
    .mockResolvedValueOnce(page('https://b.org/2', 'Beavers', 'Beavers build dams. '.repeat(10)));
  const r = await ask(
    ['https://a.org/1', 'https://b.org/2'],
    'Compare https://a.org/1 and https://b.org/2',
  );
  expect(mockFetchLink).toHaveBeenCalledTimes(2);
  const prompt = String(mockAsk.mock.calls[0][0]);
  expect(prompt).toContain('Link 1: Otters (https://a.org/1)');
  expect(prompt).toContain('Link 2: Beavers (https://b.org/2)');
  expect(prompt).toContain('Compare link 1 and link 2');
  expect(r.web?.map((w) => w.url)).toEqual(['https://a.org/1', 'https://b.org/2']);
});

it('a link that cannot be read is named under the answer from the others', async () => {
  mockFetchLink
    .mockResolvedValueOnce(page('https://a.org/1', 'Otters', TEXT))
    .mockResolvedValueOnce({ ok: false, reason: 'paywall' });
  const r = await ask(['https://a.org/1', 'https://news.example.org/2'], 'Sum up both');
  expect(r.text).toContain('The answer.');
  expect(r.text).toContain("I couldn't read news.example.org: That page is behind a paywall");
});

it('a paywall, a sign-in and a blocked page are said plainly, without asking the model', async () => {
  for (const [reason, words] of [
    ['paywall', 'behind a paywall'],
    ['login', 'asks for a sign-in'],
    ['blocked', "wouldn't let me read"],
    ['private', 'home or office network'],
    ['gone', "doesn't exist"],
  ]) {
    mockFetchLink.mockResolvedValueOnce({ ok: false, reason });
    expect((await ask(['https://a.org/x'], 'https://a.org/x')).text).toContain(words);
  }
  expect(mockAsk).not.toHaveBeenCalled();
});

it('what the page could not give (no captions) is said under the answer', async () => {
  mockFetchLink.mockResolvedValue(page('https://v.org/1', 'A film', TEXT, '(No captions.)'));
  expect((await ask(['https://v.org/1'], 'What is said? https://v.org/1')).text).toBe(
    'The answer.\n\n(No captions.)',
  );
});

it('a document behind a link is read by the file readers', async () => {
  mockFetchLink.mockResolvedValue({
    ok: true,
    kind: 'file',
    url: 'https://a.org/r.pdf',
    path: '/cache/r.pdf',
    name: 'r.pdf',
    mime: 'application/pdf',
    type: 'pdf',
  });
  mockRead.mockResolvedValue({
    kind: 'text',
    type: 'docx',
    label: 'Word document',
    text: TEXT,
    truncated: false,
  });
  const r = await ask(['https://a.org/r.pdf'], 'Summarise https://a.org/r.pdf');
  expect(mockRead).toHaveBeenCalledWith('/cache/r.pdf', 'r.pdf', 'application/pdf');
  expect(String(mockAsk.mock.calls[0][0])).toContain('the document "r.pdf"');
  expect(r.text).toBe('The answer.');
  // The copy in the cache is removed once read.
  expect(mockDeleted).toContain('/cache/r.pdf');
});

it('a spreadsheet behind a link becomes the chat attachment (sums are worked out on it)', async () => {
  mockFetchLink.mockResolvedValue({
    ok: true,
    kind: 'file',
    url: 'https://a.org/s.csv',
    path: '/cache/s.csv',
    name: 's.csv',
    mime: 'text/csv',
    type: 'csv',
  });
  const { csvSheet, sheetText, sheetSummary } = jest.requireActual('@/files/sheet');
  const sheet = csvSheet('item,price\ntea,2\ncake,3\n', 's.csv');
  mockRead.mockResolvedValue({
    kind: 'sheet',
    type: 'csv',
    label: 'Spreadsheet',
    sheets: [sheet],
    summary: sheetSummary([sheet]),
    text: sheetText([sheet]),
    truncated: false,
  });
  const r = await ask(['https://a.org/s.csv'], 'What is the total price? https://a.org/s.csv');
  expect(r.attach?.kind).toBe('sheet');
  expect(r.saved).toBe(true);
});

it('a picture behind a link: its text is read and it is looked at', async () => {
  mockFetchLink.mockResolvedValue({
    ok: true,
    kind: 'file',
    url: 'https://a.org/p.jpg',
    path: '/cache/p.jpg',
    name: 'p.jpg',
    mime: 'image/jpeg',
    type: 'image',
  });
  mockRead.mockResolvedValue({ kind: 'media', type: 'image', label: 'Picture' });
  mockAsk
    .mockResolvedValueOnce({ text: 'a station platform' })
    .mockResolvedValue({ text: 'Platform 4.' });
  const r = await ask(['https://a.org/p.jpg'], 'Which platform? https://a.org/p.jpg');
  expect(mockAsk.mock.calls[0][1]).toBe('/cache/p.jpg');
  const prompt = String(mockAsk.mock.calls[1][0]);
  expect(prompt).toContain('What the picture shows: a station platform');
  expect(prompt).toContain('Text in the picture: PLATFORM 4');
  expect(r.text).toBe('Platform 4.');
  expect(mockDeleted).toContain('/cache/p.jpg');
});

it('more links than are read: says so', async () => {
  mockFetchLink.mockResolvedValue(page('https://a.org/1', 'Otters', TEXT));
  const q =
    'https://a.org/1 https://a.org/2 https://a.org/3 https://a.org/4 https://a.org/5 https://a.org/6';
  const r = await ask(
    ['https://a.org/1', 'https://a.org/2', 'https://a.org/3', 'https://a.org/4'],
    q,
  );
  expect(r.text).toContain('(I read the first 4 links; send the others separately.)');
});

it('offline or Online off: kept for later with the whole question', async () => {
  mockSettings.webLookup = false;
  const off = await ask(['https://a.org/1'], 'Sum up https://a.org/1');
  expect(off.waitingOnline).toBe(true);
  expect(off.text).toContain('needs Online');
  mockSettings.webLookup = true;
  mockFetchLink.mockResolvedValue({ ok: false, reason: 'offline' });
  const r = await ask(
    ['https://a.org/1', 'https://b.org/2'],
    'Sum up https://a.org/1 https://b.org/2',
  );
  expect(r.waitingOnline).toBe(true);
  expect(mockQueue).toHaveBeenLastCalledWith(
    'page',
    'Sum up https://a.org/1 https://b.org/2',
    expect.any(Number),
    'https://a.org/1',
  );
});

it('answered later from the queue: every link in the question is read again', async () => {
  mockFetchLink
    .mockResolvedValueOnce(page('https://a.org/1', 'Otters', TEXT))
    .mockResolvedValueOnce(page('https://b.org/2', 'Beavers', TEXT));
  const text = await answerPageNow('https://a.org/1', 'Sum up https://a.org/1 https://b.org/2');
  expect(text).toBe('The answer.\n\nSource: https://a.org/1, https://b.org/2');
  mockFetchLink.mockResolvedValue({ ok: false, reason: 'offline' });
  await expect(answerPageNow('https://a.org/1', 'Sum up https://a.org/1')).rejects.toThrow(
    'offline',
  );
});
