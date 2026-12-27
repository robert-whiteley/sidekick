/**
 * What the owner told Sidekick to remember is saved and answers later (Pixel 5, 15 Dec, #518: a
 * fact said after "Remember this:" was not saved, and asking for it later had no answer).
 *
 * Saving: the pick check (decide-logic.ts ASKED_SYSTEM) reads a fact handed over to keep as asked
 * for the remember tool, with a worked case each way. Recall: the saved facts that share a word
 * with the question go into an answer that does not search memory (a plain answer), and a web
 * question answered on the phone with Online off reads memory as an online lookup does.
 * The examples here are made up for the test, not the phone's sentences.
 */
import { Platform } from 'react-native';

import { answer, setTasksOn, startNewChat } from '@/engine/assistant';
import { ASKED_SYSTEM, pickedLine } from '@/engine/decide-logic';
import { factsSharingWords, pickFacts } from '@/engine/prompt-budget';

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
let mockPlan: object[] | null = null;
jest.mock('@/engine/agent', () => ({
  planRequest: async () => ({ plan: null, ms: 0, reply: 'no plan' }),
  firstStep: async () => ({ plan: mockPlan, ms: 0, reply: mockPlan ? 'plan' : 'no plan' }),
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
  savedFacts: async () => mockFacts,
  searchMemory: async (...a: unknown[]) => {
    mockSearched(...a);
    return mockMoments;
  },
}));
const UNRELATED = [
  { id: 1, kind: 'note', at: 1, text: 'UNRELATED-NOTE about the garden', photoPath: null },
];
let mockMoments: object[] = UNRELATED;
const mockSearched = jest.fn();
let mockFacts: { text: string; status: string }[] = [];
jest.mock('@/web/lookup', () => ({
  askWithLookup: async (
    _q: string,
    _photo: boolean,
    build: (web: string) => string,
    ask: (p: string, t: (x: string) => void) => Promise<object>,
    onText: (x: string) => void,
  ) => ({ ...(await ask(build(''), onText)), web: [] }),
}));
const mockResearch = jest.fn();
jest.mock('@/web/research', () => ({ research: (...a: unknown[]) => mockResearch(...a) }));

// The chat plans its idle tidy-up minutes ahead: with real timers the test run would wait for it.
jest.useFakeTimers({ doNotFake: ['nextTick', 'queueMicrotask', 'setImmediate'] });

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
  mockPlan = null;
  setTasksOn(false);
  mockSplit.mockImplementation(async (q: string) => ({ parts: [q], ms: 0, reply: '1' }));
});

beforeAll(() => {
  Platform.OS = 'android';
});
afterAll(() => {
  Platform.OS = 'ios';
});

const GATE = 'the allotment gate code is 4821';
const VET = 'the vet is Dr Okafor on Mill Lane, 01632 960411';

beforeEach(() => {
  jest.clearAllMocks();
  mockOffRecord = false;
  mockFacts = [
    { text: GATE, status: 'saved' },
    { text: VET, status: 'saved' },
    { text: 'the vet bills are paid by card', status: 'suggested' },
  ];
  mockMoments = UNRELATED;
  startNewChat(0);
  setTasksOn(false);
  mockSplit.mockImplementation(async (q: string) => ({ parts: [q], ms: 0, reply: '1' }));
});

const sorted = (decision: object) => mockDecide.mockResolvedValue({ decision, ms: 0, reply: 'x' });
const lastPrompt = () => mockAskLlm.mock.calls.at(-1)![0];

describe('factsSharingWords', () => {
  const facts = [GATE, VET, 'my sister lives in Leeds'];
  it('keeps only the saved facts that share a word with the question', () => {
    expect(factsSharingWords(facts, "What's the vet's phone number?")).toEqual([VET]);
    expect(factsSharingWords(facts, 'Which code opens the allotment?')).toEqual([GATE]);
  });
  it('gives none for a question that shares no word, so an unrelated answer stays short', () => {
    expect(factsSharingWords(facts, 'How tall is Ben Nevis?')).toEqual([]);
  });
  it('ranks and caps as pickFacts does', () => {
    const many = Array.from({ length: 9 }, (_, i) => `vet visit ${i}`);
    expect(factsSharingWords(many, 'the vet', 3)).toEqual(pickFacts(many, 'the vet', 3));
  });
});

describe('a fact told to remember is answered from later, however the question is sorted', () => {
  it('a plain answer gets the saved fact that shares its words (not a suggested one)', async () => {
    sorted({ kind: 'answer' });
    await answer("What's the vet's number?", null, () => {});
    expect(lastPrompt()).toContain(`Saved fact: ${VET}`);
    expect(lastPrompt()).not.toContain(GATE);
    expect(lastPrompt()).not.toContain('paid by card');
    // Memory itself is not searched for a plain answer.
    expect(mockSearched).not.toHaveBeenCalled();
    expect(lastPrompt()).not.toContain('UNRELATED-NOTE');
  });

  it('a plain answer with no saved fact in common has no notes', async () => {
    sorted({ kind: 'answer' });
    await answer('How far away is the moon?', null, () => {});
    expect(lastPrompt()).not.toContain('Saved fact');
  });

  it('a web question answered on the phone (Online off) reads memory and the saved facts', async () => {
    sorted({ kind: 'lookup' });
    await answer('What is the code for the allotment gate?', null, () => {});
    expect(mockSearched).toHaveBeenCalled();
    expect(lastPrompt()).toContain(`Saved fact: ${GATE}`);
  });

  it('a question the sorter sent to memory still gets them as before', async () => {
    sorted({ kind: 'answer', memory: true });
    await answer("What's the vet's number?", null, () => {});
    expect(mockSearched).toHaveBeenCalled();
    expect(lastPrompt()).toContain(`Saved fact: ${VET}`);
  });
});

describe('the pick check reads a fact handed over to keep as asked for (saving)', () => {
  const line = pickedLine({ kind: 'do', tool: 'remember' })!;
  it('says a fact given to be remembered or saved asks for the choice that keeps it', () => {
    expect(ASKED_SYSTEM).toMatch(/something to keep[^\n]*asks for a choice that keeps it/);
  });
  it('has a worked case each way on the remember line as the check writes it', () => {
    const cases = [...ASKED_SYSTEM.matchAll(/Chosen: (.*)\n.*\n([ABC])$/gm)]
      .filter((m) => m[1] === line)
      .map((m) => m[2]);
    expect(cases).toEqual(expect.arrayContaining(['A', 'B']));
  });
});
