/**
 * The owner's guitar sequence (build 28): a photo is sent with "What's this guitar?", the plan
 * reads it with an ask step, and the next question ("How did you know that?") must find the
 * photo and the answer in the chat, not an older memory. Fakes for the model, memory and phone.
 * (First lines of the file below are the shared harness of camera-follow-up-test.ts.)
 *
 * The owner's sequence (fix/camera-follow-up): the live camera is asked what something is, the
 * feed is stopped, and "no it's next to a train track, can you try and tell me what it is again"
 * must look at the same pictures again plus the new hint, never answer "photo search is off".
 * The app's own pictures are kept in its private storage (recent-view.ts), with photo search and
 * Remember photos off; off the record keeps none. The model, memory and the phone are fakes.
 */
import { Platform } from 'react-native';

import { answer, conversation, setTasksOn, startNewChat } from '@/engine/assistant';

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
jest.mock('@/engine/decide', () => ({
  readRisk: async () => 'other',
  harmUnread: () => false,
  decideRequest: (...a: unknown[]) => mockDecide(...a),
}));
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
jest.mock('@/engine/photo-ocr', () => ({ photoTextOrNull: async () => null }));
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
const GUITAR = 'This appears to be a Fender Stratocaster-style electric guitar.';
jest.mock('@/engine/agent', () => ({
  planRequest: async () => ({ plan: null, ms: 0, reply: 'no plan' }),
  firstStep: async () => ({
    plan: [{ tool: 'ask', on: 0, do: 'What is this guitar?' }],
    ms: 0,
    reply: 'plan',
  }),
  // The planner wanted a second step the user never asked for: it is dropped.
  continueSteps: async () => ({ step: null, ms: 0 }),
  askStep: async () => GUITAR,
  judgeStep: async () => true,
}));
jest.mock('@/engine/multi', () => ({
  splitRequest: (q: string) => mockSplit(q),
}));
jest.mock('@/engine/actions', () => ({
  answerReadBack: async () => null,
  autoSend: jest.fn(),
  holdWaitingDraft: jest.fn(),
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
jest.mock('@/integrations/translate', () => ({ translatePrompt: () => '' }));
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

const sortedAs = (tool: string) =>
  mockDecide.mockResolvedValue({ decision: { kind: 'do', tool }, ms: 0, reply: tool });

beforeAll(() => {
  Platform.OS = 'android';
});
afterAll(() => {
  Platform.OS = 'ios';
});

beforeEach(() => {
  jest.clearAllMocks();
  mockLive = false;
  mockSearchOn = false;
  mockOffRecord = false;
  for (const k of Object.keys(mockKv)) delete mockKv[k];
  mockFiles.clear();
  mockFrames = [];
  mockLastPhoto = null;
  mockLocation.mockResolvedValue(null);
  mockRemember.mockResolvedValue(7);
  startNewChat(0);
  mockSaveChat.mockClear();
  mockSplit.mockImplementation(async (q: string) => ({ parts: [q], ms: 0, reply: '1' }));
});

describe('a photo question that goes through a plan is kept like any answer', () => {
  it('the answer, its photo and its question are the chat’s last turn for the next question', async () => {
    setTasksOn(false);
    mockFiles.add('/cam/guitar.jpg');
    sortedAs('remember');
    const parts: number[] = [];
    const r = await answer("What's this guitar?", '/cam/guitar.jpg', () => {}, {
      onPart: (_i: number, of: number) => parts.push(of),
    });
    // One question, one part: nothing after it ran.
    expect(r.parts).toHaveLength(1);
    expect(parts).toEqual([1]);
    expect(r.text).toBe(GUITAR);
    expect(mockRunTool).not.toHaveBeenCalled();
    // Kept as a turn of the chat, and with its photo in memory.
    const turns = conversation().state.turns;
    expect(turns.at(-1)).toMatchObject({ q: 'What is this guitar?', a: GUITAR });
    const store = jest.requireMock('@/memory/store') as {
      rememberPhotoQuestion: jest.Mock;
    };
    expect(store.rememberPhotoQuestion).toHaveBeenCalledWith(
      '/cam/guitar.jpg',
      'What is this guitar?',
      GUITAR,
    );
    // The next question is sorted after that exchange, with the photo and answer as what "that" means.
    sortedAs('answer');
    mockDecide.mockResolvedValue({ decision: { kind: 'answer' }, ms: 0, reply: 'answer' });
    await answer(
      'How did you know that, is it in your knowledge, or did you search online?',
      null,
      () => {},
    );
    const opts = mockDecide.mock.calls.at(-1)![1] as {
      previous?: { q: string; a: string };
      recent?: string;
    };
    expect(opts.previous?.a).toBe(GUITAR);
    expect(opts.recent).toContain('Stratocaster');
    expect(opts.recent).toContain('picture looked at');
  });
});
