import { setDeepHandoff } from '@/engine/deep-handoff';
import { deepAnswer, type DeepCtx } from '@/engine/deep-answer';

const mockOnline = jest.fn(() => true);
jest.mock('@/engine/online-access', () => ({ onlineAllowed: () => mockOnline() }));
const mockSave = jest.fn(async () => 7);
jest.mock('@/memory/notes', () => ({ saveNote: (...a: unknown[]) => mockSave(...(a as [])) }));
const mockDeep = jest.fn();
jest.mock('@/web/deep-research', () => ({
  deepResearch: (...a: unknown[]) => mockDeep(...a),
  deepDeps: { wifi: async () => true },
}));
const mockAsk = jest.fn(async () => 'Tides are caused by the moon.');
jest.mock('@/web/research', () => ({
  defaultDeps: { ask: (...a: unknown[]) => mockAsk(...(a as [])) },
}));

const ctx = (over: Partial<DeepCtx> = {}): DeepCtx => ({
  question: 'give me a detailed analysis of tidal power',
  asked: 'give me a detailed analysis of tidal power',
  routine: false,
  offRecord: false,
  saveHere: true,
  onText: jest.fn(),
  status: jest.fn(),
  done: (text, link) => ({
    text,
    usedPhoto: null,
    sources: [],
    ms: 0,
    ttftMs: 0,
    local: true,
    link,
  }),
  offerOnline: () => 'Tap Just this once.',
  queueOnline: jest.fn(() => 'Waiting for the internet.'),
  remember: jest.fn(async () => 1),
  ...over,
});

const report = {
  text: 'Overview [1].\n\n**Sources**\n[1] A',
  noteText: 'Overview [1].\n\n**Sources**\n[1] A\n    https://a.example/',
  web: [{ name: 'W', title: 'A', url: 'https://a.example/', text: '', ref: 1 }],
  queries: ['tidal power'],
  ms: 1000,
};

beforeEach(() => {
  jest.clearAllMocks();
  setDeepHandoff(null);
  mockOnline.mockReturnValue(true);
});

test('with a task system and Online on, the request is handed over and one line said', async () => {
  const start = jest.fn(async () => ({ id: 't1', name: 'Tidal power', estimateMs: 200_000 }));
  setDeepHandoff({ inTask: () => false, start });
  const r = await deepAnswer({ topic: 'tidal power' }, ctx());
  expect(start).toHaveBeenCalledWith(expect.objectContaining({ topic: 'tidal power' }));
  expect(r.text).toBe('Researching Tidal power.');
  expect(r.text).not.toMatch(/mobile data|Wi-Fi|report will be here/);
  expect(mockDeep).not.toHaveBeenCalled();
});

test('inside a task step it runs in place, saves the report as a note and links it', async () => {
  setDeepHandoff({ inTask: () => true, start: jest.fn() });
  mockDeep.mockResolvedValue(report);
  const r = await deepAnswer({ topic: 'tidal power' }, ctx());
  expect(mockDeep).toHaveBeenCalled();
  expect(mockSave).toHaveBeenCalledWith('Research: tidal power', report.noteText);
  expect(r.link?.href).toMatch(/7/);
  expect(r.web).toHaveLength(1);
});

test('no task system: runs in the chat; Off the record saves nothing', async () => {
  mockDeep.mockResolvedValue(report);
  const r = await deepAnswer({ topic: 'tidal power' }, ctx({ saveHere: false, offRecord: true }));
  expect(r.text).toContain('Overview');
  expect(mockSave).not.toHaveBeenCalled();
});

test("Online off: the model's own answer labelled with its cutoff, and the offer", async () => {
  mockDeep.mockResolvedValue({ ...report, text: 'needs Online', off: true, local: true });
  const r = await deepAnswer({ topic: 'tidal power' }, ctx());
  expect(r.text).toMatch(/^From what I know, which ends around .*not\s+researched/s);
  expect(r.text).toContain('Tides are caused by the moon.');
  expect(r.text).toContain('Tap Just this once.');
});

test('no internet: kept for when it is back', async () => {
  mockDeep.mockResolvedValue({ ...report, text: 'no internet', offline: true, local: true });
  const c = ctx();
  const r = await deepAnswer({ topic: 'tidal power', news: true }, c);
  expect(c.queueOnline).toHaveBeenCalledWith(
    'research',
    'tidal power',
    expect.any(Number),
    undefined,
    { news: true, deep: true },
  );
  expect(r.waitingOnline).toBe(true);
});
