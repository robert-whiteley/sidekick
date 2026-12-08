/**
 * The owner's sequence (claude/photo-referent): the live camera is asked what something is, the
 * feed is stopped, and "no it's next to a train track, can you try and tell me what it is again"
 * must look at the same pictures again plus the new hint, never answer "photo search is off".
 * The app's own pictures are kept in its private storage (recent-view.ts), with photo search and
 * Remember photos off; off the record keeps none. The model, memory and the phone are fakes.
 */
import { Platform } from 'react-native';

import { answer, startNewChat } from '@/engine/assistant';

const mockAskLlm = jest.fn(
  async (_prompt: string, _image: string | null, onText: (t: string) => void, _o?: unknown) => {
    onText('model answer');
    return { text: 'model answer', stats: { totalMs: 1, ttftMs: 1 } };
  },
);
const mockDecide = jest.fn();
const mockSplit = jest.fn(async (q: string) => ({ parts: [q], ms: 0, reply: '1' }));
const mockRemember = jest.fn(async (..._a: unknown[]) => 7);
const mockSaveChat = jest.fn();
const mockRunTool = jest.fn();
const mockLocation = jest.fn();
const mockOffer = jest.fn((_id: string, _q: string) => 'Tap Approve below to turn it on.');
const mockRecall = jest.fn(async (_q: string) => ({
  promptPart: '',
  images: [],
  refs: [],
  intent: 'none',
}));
const mockKv: Record<string, string> = {};
const mockFiles = new Set<string>();
let mockOffRecord = false;
let mockLive = false;
let mockFrames: string[] = [];
let mockLastPhoto: { at: number; photoPath: string | null } | null = null;

jest.mock('../modules/sidekick-native', () => ({
  __esModule: true,
  default: {
    getDeviceInfo: () => ({ totalRamMb: 8000, filesDir: '/app' }),
    llmIsLoaded: () => true,
    kvGet: (k: string) => mockKv[k] ?? null,
    kvSet: (k: string, v: string | null) => {
      if (v === null) delete mockKv[k];
      else mockKv[k] = v;
    },
    fileExists: (p: string) => mockFiles.has(p),
    copyFile: (a: string, b: string) => {
      if (!mockFiles.has(a)) throw new Error('no such file');
      mockFiles.add(b);
      return true;
    },
    deleteFile: (p: string) => mockFiles.delete(p),
  },
}));
jest.mock('@/engine/about-app', () => ({
  aboutAppNow: (topic?: string, section?: string, setting?: string) =>
    `ABOUT-THIS-APP ${[topic, section, setting].filter(Boolean).join(' ')}\n`,
  feedbackNow: () => 'FEEDBACK-FACTS\n',
}));
jest.mock('@/engine/app-settings', () => ({
  offerBlockedSetting: (id: string, q: string) => mockOffer(id, q),
}));
jest.mock('@/engine/codes', () => ({ postCodeCards: jest.fn(), scanCodes: async () => [] }));
jest.mock('@/engine/decide', () => ({ decideRequest: (...a: unknown[]) => mockDecide(...a) }));
jest.mock('@/engine/hands-free', () => ({ readBackOn: () => false }));
jest.mock('@/engine/live-camera', () => ({ liveCameraOn: () => mockLive }));
jest.mock('@/engine/llm', () => ({
  askLlm: (p: string, i: string | null, t: (x: string) => void, o?: unknown) =>
    mockAskLlm(p, i, t, o),
  askLlmInBackground: jest.fn(async () => ({ text: '' })),
  answerStopped: () => false,
  backgroundPreemptions: () => 0,
  ensureLlm: async () => {},
  llmLoadCount: () => 1,
  prepareChat: jest.fn(),
  setChatStartSource: jest.fn(),
  setKeptPromptsSource: jest.fn(),
  prepareKept: jest.fn(),
}));
jest.mock('@/engine/location', () => ({ answerLocation: (...a: unknown[]) => mockLocation(...a) }));
let mockSearchOn = false;
jest.mock('@/engine/phone-search', () => ({
  findOnPhone: jest.fn(async () => ({
    text: 'Phone search is off. Choose which photos and folders I may search, then ask again.',
    ms: 0,
  })),
  phoneSearchOn: () => mockSearchOn,
}));
jest.mock('@/engine/photo-edit', () => ({ runPhotoEdit: jest.fn() }));
const mockOcr = jest.fn(
  async (_p: string | null) => 'Bring a book to life amazon' as string | null,
);
jest.mock('@/engine/photo-ocr', () => ({ photoTextOrNull: (p: string | null) => mockOcr(p) }));
jest.mock('@/engine/picture', () => ({ makePicture: jest.fn() }));
jest.mock('@/engine/quick-commands', () => ({ trackAnswer: (f: unknown) => f }));
jest.mock('@/engine/recap', () => ({ answerRecap: jest.fn() }));
jest.mock('@/engine/residency', () => ({ embedderEvictsChat: () => false }));
jest.mock('@/engine/routines-store', () => ({
  postRoutineCard: jest.fn(),
  routineRequest: () => null,
}));
jest.mock('@/engine/settings', () => ({
  getSettings: () => ({
    webLookup: false,
    offTheRecord: mockOffRecord,
    retentionDays: 0,
  }),
  onSettingsChange: () => () => {},
}));
jest.mock('@/engine/shared-doc', () => ({
  answerAboutPage: jest.fn(),
  answerPastedTable: jest.fn(),
}));
jest.mock('@/engine/speech-clip', () => ({
  speechClipFor: () => undefined,
  usedSpeechClip: async () => null,
}));
jest.mock('@/engine/tools', () => ({
  fillTool: async (_q: string, tool: string) => ({ offered: [tool], tool, args: {}, ms: 0 }),
  resolveTimeWithModel: async () => null,
  runTool: (...a: unknown[]) => mockRunTool(...a),
}));
jest.mock('@/engine/multi', () => ({
  splitRequest: (q: string) => mockSplit(q),
}));
jest.mock('@/engine/actions', () => ({
  answerReadBack: async () => null,
  autoSend: jest.fn(),
  beginReadBack: jest.fn(),
  draftSummary: () => '',
  drafts: { latestOpen: () => null },
}));
jest.mock('@/engine/online-queue', () => ({ queueOnline: jest.fn(() => 'queued') }));
jest.mock('@/integrations/extras', () => ({ withClipboard: (q: string) => q }));
jest.mock('@/integrations/phone-controls', () => ({
  phoneLocked: () => false,
  UNLOCK_FIRST: 'Unlock first.',
}));
const mockTranslatePrompt = jest.fn((t: string, to: string) => `translate ${t} to ${to}`);
jest.mock('@/integrations/translate', () => ({
  translatePrompt: (t: string, to: string) => mockTranslatePrompt(t, to),
}));
jest.mock('@/memory/chat-state', () => ({
  clearChatState: jest.fn(),
  loadChatState: () => ({ summary: '', turns: [] }),
  saveChatStart: jest.fn(),
  saveChatState: (...a: unknown[]) => mockSaveChat(...a),
}));
jest.mock('@/memory/followups', () => ({ addFollowup: jest.fn(), listFollowups: async () => [] }));
jest.mock('@/memory/frames', () => ({ latestFramePaths: (n: number) => mockFrames.slice(-n) }));
jest.mock('@/memory/media-files', () => ({ keptFile: (p: string | null) => p }));
jest.mock('@/memory/people', () => ({ personPromptContext: async () => '' }));
jest.mock('@/memory/recall', () => ({ recallContext: (q: string) => mockRecall(q) }));
jest.mock('@/memory/store', () => ({
  deleteMoment: jest.fn(),
  latestPhoto: async () => mockLastPhoto,
  rememberExchange: (...a: unknown[]) => mockRemember(...a),
  rememberPhotoQuestion: jest.fn(async () => 8),
  rememberPicture: jest.fn(),
  rewriteExchange: jest.fn(),
  savedFacts: async () => [],
  searchMemory: async () => mockMoments,
}));
const UNRELATED = [
  { id: 1, kind: 'note', at: 1, text: 'UNRELATED-NOTE about the garden', photoPath: null },
];
let mockMoments: object[] = UNRELATED;
jest.mock('@/web/lookup', () => ({
  askWithLookup: async (
    _q: string,
    _photo: boolean,
    build: (web: string) => string,
    ask: (p: string, t: (x: string) => void) => Promise<object>,
    onText: (x: string) => void,
  ) => ({ ...(await ask(build(''), onText)), web: [] }),
}));
jest.mock('@/web/research', () => ({ research: jest.fn() }));

// The chat plans its idle tidy-up minutes ahead: with real timers the test run would wait for it.
jest.useFakeTimers({ doNotFake: ['nextTick', 'queueMicrotask', 'setImmediate'] });

const sortedAs = (tool: string, follow = false) =>
  mockDecide.mockResolvedValue({ decision: { kind: 'do', tool }, ms: 0, reply: tool, follow });
const lastPrompt = () => mockAskLlm.mock.calls.at(-1)![0];
const lastImage = () => mockAskLlm.mock.calls.at(-1)![1];
const OLD = '/app/data/photos/1000.jpg';

beforeAll(() => {
  Platform.OS = 'android';
});
afterAll(() => {
  Platform.OS = 'ios';
});

beforeEach(async () => {
  jest.clearAllMocks();
  mockLive = false;
  mockOffRecord = false;
  for (const k of Object.keys(mockKv)) delete mockKv[k];
  mockFiles.clear();
  mockFrames = [];
  // An older photo, kept in memory with its text: what the wrong answer was read from.
  mockFiles.add(OLD);
  mockLastPhoto = { at: 1000, photoPath: OLD };
  mockMoments = [
    { id: 3, kind: 'photo', at: 1000, text: 'Please keep to the public footpath', photoPath: OLD },
  ];
  startNewChat(0);
  mockSplit.mockImplementation(async (q: string) => ({ parts: [q], ms: 0, reply: '1' }));
  // The photo just taken in the chat (Remember photos off: no moment holds it).
  mockFiles.add('/tmp/advert.jpg');
  mockDecide.mockResolvedValue({
    decision: { kind: 'answer' },
    ms: 0,
    reply: 'answer',
    follow: false,
  });
  mockRunTool.mockResolvedValue(null);
  await answer('What is this?', '/tmp/advert.jpg', () => {});
  mockFiles.delete('/tmp/advert.jpg');
  mockLastPhoto = { at: 1000, photoPath: OLD };
  mockAskLlm.mockClear();
});

describe('after a photo taken in the chat, a follow-up means that photo', () => {
  it('"translate that" reads the photo’s text and translates it', async () => {
    sortedAs('translate', true);
    mockRunTool.mockResolvedValue({ kind: 'translate', text: '', to: 'French' });
    await answer('Translate that to French', null, () => {});
    expect(mockOcr).toHaveBeenLastCalledWith(expect.stringMatching(/recent-view\/answer-/));
    expect(mockTranslatePrompt).toHaveBeenCalledWith('Bring a book to life amazon', 'French');
  });

  it('the sorter and the argument filler are told what the chat dealt with lately', async () => {
    sortedAs('translate', true);
    mockRunTool.mockResolvedValue({ kind: 'translate', text: '', to: 'French' });
    await answer('Translate that to French', null, () => {});
    const o = mockDecide.mock.calls.at(-1)![1] as { recent?: string };
    expect(o.recent).toMatch(/1\. photo sent in the chat, just now: asked "What is this\?"/);
  });

  it('the last-photo tool gives the chat’s photo, not the older one memory holds', async () => {
    sortedAs('last_photo', true);
    mockRunTool.mockResolvedValue({ kind: 'answer', lastPhoto: true });
    await answer('No, what does the latest image say', null, () => {});
    expect(lastImage()).toMatch(/recent-view\/answer-/);
    expect(lastPrompt()).not.toContain('footpath');
  });

  it('a plain follow-up that the model says replies to the exchange looks at the photo again', async () => {
    sortedAs('answer', true);
    mockDecide.mockResolvedValue({
      decision: { kind: 'answer', memory: true },
      ms: 0,
      reply: 'memory',
      follow: true,
    });
    await answer('No, the image text', null, () => {});
    expect(lastImage()).toMatch(/recent-view\/answer-/);
    expect(lastPrompt()).not.toContain('footpath');
  });

  it('a request that is not a reply does not carry the photo along', async () => {
    mockDecide.mockResolvedValue({
      decision: { kind: 'answer' },
      ms: 0,
      reply: 'answer',
      follow: false,
    });
    await answer('What is the capital of Peru?', null, () => {});
    expect(lastImage()).toBeNull();
  });

  it('a new chat forgets the photo', async () => {
    startNewChat(Date.now());
    sortedAs('translate', true);
    mockRunTool.mockResolvedValue({ kind: 'translate', text: '', to: 'French' });
    const r = await answer('Translate that to French', null, () => {});
    expect(mockTranslatePrompt).not.toHaveBeenCalled();
    expect(r.text).toBeTruthy();
  });
});

describe('a look back with nothing in memory', () => {
  it('"the latest image" (look, earlier) that finds nothing is about the chat’s photo', async () => {
    mockRecall.mockResolvedValueOnce({
      mode: 'recall',
      promptPart: '',
      images: [],
      refs: [],
      lines: [],
    } as never);
    sortedAs('look', true);
    mockRunTool.mockResolvedValue({ kind: 'answer', look: { earlier: true } });
    await answer('No, what does the latest image say', null, () => {});
    expect(lastImage()).toMatch(/recent-view\/answer-/);
  });
});
