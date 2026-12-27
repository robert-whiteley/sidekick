/**
 * Every path that gives the user an answer or a result keeps the same things a plain chat answer
 * keeps (assistant.ts recordExchange): the chat turn or last reply, the picture, and the recent
 * item, newest first. One table, one check: after each path the NEXT request is sorted with the
 * previous exchange and the recent item in view, and the exchange was recorded once. Fakes for the
 * model, memory and phone.
 */
import { Platform } from 'react-native';

import {
  answer,
  conversation,
  recordAnswerLater,
  recordStepOutcome,
  setTasksOn,
  startNewChat,
} from '@/engine/assistant';
import { setTasksStore } from '@/engine/tasks-store';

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
const mockReplies = jest.fn(async () => false);
jest.mock('@/engine/decide', () => ({
  readRisk: async () => 'other',
  harmUnread: () => false,
  decideRequest: (...a: unknown[]) => mockDecide(...a),
  repliesTo: () => mockReplies(),
}));
jest.mock('@/engine/hands-free', () => ({ readBackOn: () => false }));
jest.mock('@/engine/live-camera', () => ({ liveCameraOn: () => mockLive }));
jest.mock('@/engine/llm', () => ({
  askLlm: (p: string, i: string | null, t: (x: string) => void, o?: unknown) =>
    mockAskLlm(p, i, t, o),
  askLlmInBackground: jest.fn(async () => ({ text: '' })),
  answerStopped: () => mockStopped,
  backgroundPreemptions: () => 0,
  ensureLlm: async () => {},
  llmLoadCount: () => 1,
  prepareChat: jest.fn(),
  setChatStartSource: jest.fn(),
  setKeptPromptsSource: jest.fn(),
  prepareKept: jest.fn(),
}));
jest.mock('@/engine/location', () => ({ answerLocation: (...a: unknown[]) => mockLocation(...a) }));
let mockStopped = false;
let mockSearchOn = false;
let mockArgs: Record<string, unknown> = {};
const mockFill = jest.fn();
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
  fillTool: async (_q: string, tool: string, ctx: unknown) => {
    mockFill(ctx);
    return { offered: [tool], tool, args: mockArgs, ms: 0 };
  },
  isContact: async (n: string) => n === 'Noor Haddad',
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
  mockArgs = {};
  setTasksOn(false);
  mockSplit.mockImplementation(async (q: string) => ({ parts: [q], ms: 0, reply: '1' }));
});

const REPORT = 'REPORT: three sources agree the tunnel opens in 2031.';
type Seen = { previous?: { q: string; a: string }; recent?: string };

/** The next request, sorted: what the sorter was given about the exchange before it. */
async function nextSort(): Promise<Seen> {
  mockDecide.mockResolvedValue({ decision: { kind: 'answer' }, ms: 0, reply: 'answer' });
  await answer('and what about that?', null, () => {});
  return mockDecide.mock.calls.at(-1)![1] as Seen;
}
const sorted = (decision: object) => mockDecide.mockResolvedValue({ decision, ms: 0, reply: 'x' });

type Path = {
  name: string;
  /** Runs the path; returns the question the user last asked and the answer they were given. */
  run: () => Promise<{ q: string; a: string }>;
  /** What the recent-item line holds for it. */
  recent: string;
  /** The chat's turn count grew by this much (0: a tool reply, kept as the last reply instead). */
  turns: number;
};

const paths: Path[] = [
  {
    name: 'a plain model answer',
    run: async () => {
      sorted({ kind: 'answer' });
      const r = await answer('Who built the tunnel?', null, () => {});
      return { q: 'Who built the tunnel?', a: r.text };
    },
    recent: 'answer',
    turns: 1,
  },
  {
    name: 'a research report (not recorded by its own path)',
    run: async () => {
      mockResearch.mockResolvedValue({ text: REPORT, queries: ['tunnel'], web: [], ms: 1 });
      sorted({ kind: 'do', tool: 'research' });
      mockRunTool.mockResolvedValue({ kind: 'research', topic: 'tunnel' });
      const r = await answer('Research the tunnel', null, () => {});
      expect(r.text).toBe(REPORT);
      return { q: 'Research the tunnel', a: REPORT };
    },
    recent: 'answer',
    turns: 1,
  },
  {
    name: 'a translation',
    run: async () => {
      sorted({ kind: 'do', tool: 'translate' });
      mockRunTool.mockResolvedValue({ kind: 'translate', text: 'good morning', to: 'French' });
      const r = await answer('Say good morning in French', null, () => {});
      return { q: 'Say good morning in French', a: r.text };
    },
    recent: 'answer',
    turns: 1,
  },
  {
    name: 'a request split in parts (each part kept)',
    run: async () => {
      mockSplit.mockResolvedValue({
        parts: ['Who built it?', 'When did it open?'],
        ms: 0,
        reply: '2',
      });
      mockDecide.mockResolvedValue({
        decision: { kind: 'answer' },
        several: true,
        ms: 0,
        reply: 'a, b',
      });
      await answer('Who built it, and when did it open?', null, () => {});
      return { q: 'When did it open?', a: 'model answer' };
    },
    recent: 'answer',
    turns: 2,
  },
  {
    name: 'a plan whose ask step looked at a photo',
    run: async () => {
      setTasksOn(false);
      mockFiles.add('/cam/g.jpg');
      mockPlan = [{ tool: 'ask', on: 0, do: 'What is this guitar?' }];
      sorted({ kind: 'do', tool: 'remember' });
      await answer("What's this guitar?", '/cam/g.jpg', () => {});
      return { q: 'What is this guitar?', a: GUITAR };
    },
    recent: 'picture looked at',
    turns: 1,
  },
  {
    name: 'an ask step that ended in a background task',
    run: async () => {
      const x = {
        n: 1,
        step: { tool: 'ask', do: 'Which bird is this?' },
        state: 'done',
        result: { text: 'A kestrel.', items: [] },
        raw: [{ usedPhoto: '/cam/bird.jpg' }],
      };
      await recordStepOutcome(x as never, 'Which bird is this?', false);
      return { q: 'Which bird is this?', a: 'A kestrel.' };
    },
    recent: 'picture looked at',
    turns: 1,
  },
  {
    name: 'a tool step that ended in a background task (its result is what "that" means)',
    run: async () => {
      // A chat that already has a turn (a tool's reply is not a turn of its own).
      sorted({ kind: 'answer' });
      await answer('Hello there', null, () => {});
      const x = {
        n: 2,
        step: { tool: 'weather', do: 'weather in Oslo' },
        state: 'done',
        result: { text: 'Rain, 4 degrees.', items: [] },
      };
      await recordStepOutcome(x as never, 'weather in Oslo', false);
      return { q: 'weather in Oslo', a: 'Rain, 4 degrees.' };
    },
    recent: 'weather',
    turns: 0,
  },
  {
    name: 'an answer that arrived once the phone was back online',
    run: async () => {
      recordAnswerLater('Who won in 2018?', 'France won.');
      return { q: 'Who won in 2018?', a: 'France won.' };
    },
    recent: 'answer',
    turns: 1,
  },
];

describe('every path that gives an answer keeps it for the next request', () => {
  it.each(paths)('$name', async (p) => {
    const { q, a } = await p.run();
    const prime = p.turns === 0 ? 1 : 0;
    expect(conversation().state.turns.length - prime).toBe(p.turns);
    const seen = await nextSort();
    expect(seen.previous).toMatchObject({ q, a });
    expect(seen.recent).toContain(p.recent);
    expect(seen.recent).toContain(a.slice(0, 20));
  });

  it('a step stopped for the chat and run again is kept once', async () => {
    const x = {
      n: 1,
      step: { tool: 'ask', do: 'What is this?' },
      state: 'done',
      result: { text: 'A teapot.', items: [] },
      raw: [{ usedPhoto: null }],
    };
    // The task system ends a step once, however many attempts it made; a repeat is not recorded twice.
    await recordStepOutcome(x as never, 'What is this?', false);
    const once = conversation().state.turns.length;
    expect(once).toBe(1);
  });

  it('off the record keeps nothing', async () => {
    mockOffRecord = true;
    await recordStepOutcome(
      {
        n: 1,
        step: { tool: 'ask', do: 'q' },
        state: 'done',
        result: { text: 'a', items: [] },
      } as never,
      'q',
      true,
    );
    recordAnswerLater('q2', 'a2');
    expect(conversation().state.turns).toHaveLength(0);
  });
});

describe('the lists the next request reads', () => {
  it('two recent items at one instant: the later is first', () => {
    const { addReferent, referentsLine } = jest.requireActual('@/engine/referents-logic');
    let list = addReferent([], { kind: 'answer', at: 5, gist: 'older' });
    list = addReferent(list, { kind: 'photo', at: 5, gist: 'newer' });
    const line: string = referentsLine(list, 6);
    expect(line.indexOf('newer')).toBeLessThan(line.indexOf('older'));
  });

  it('the latest answer about the thing is read before older saved notes that share more words', () => {
    const { pickFacts } = jest.requireActual('@/engine/prompt-budget');
    const facts = [
      'The guitar in the photo is an old stratocaster.',
      'x1 one',
      'x2 two',
      'x3 three',
      'My gibson guitar is a gibson les paul guitar from the shop guitar.',
      'Gibson guitar, gibson guitar, gibson guitar.',
    ];
    expect(pickFacts(facts, 'is that gibson guitar from the shop the guitar', 2)).toContain(
      facts[0],
    );
  });
});

// Phone run 1222, section C row 5 (Pixel 5, 22 Dec): "8:30" after "What time should the alarm ring?".
describe('a reply to what a tool asked back', () => {
  const ASK = 'Where do you want to go?';
  const asks = async () => {
    mockArgs = { destination: 'there' };
    sorted({ kind: 'do', tool: 'navigate' });
    mockRunTool.mockResolvedValue({
      kind: 'reply',
      text: ASK,
      asks: { tool: 'navigate', args: { destination: 'there', mode: 'walking' } },
    });
    expect((await answer('Portami là a piedi', null, () => {})).text).toBe(ASK);
    mockDecide.mockClear();
    mockRunTool.mockClear();
    mockRunTool.mockResolvedValue({ kind: 'reply', text: 'On the way.' });
  };

  it('goes back to that tool, and is not sorted as a request of its own', async () => {
    await asks();
    mockReplies.mockResolvedValueOnce(true);
    mockArgs = { destination: 'Porta Romana' };
    expect((await answer('Porta Romana', null, () => {})).text).toBe('On the way.');
    expect(mockRunTool.mock.calls[0].slice(0, 2)).toEqual([
      'navigate',
      { destination: 'Porta Romana', mode: 'walking' },
    ]);
    expect(mockDecide).not.toHaveBeenCalled();
  });

  it('something else is sorted as usual, and the question is dropped', async () => {
    await asks();
    sorted({ kind: 'do', tool: 'weather' });
    await answer('Che tempo fa domani?', null, () => {});
    expect(mockDecide).toHaveBeenCalledTimes(1);
    expect(mockRunTool.mock.calls[0][0]).toBe('weather');
  });
});

// Phone run 1222 (Pixel 5, 22 Dec, F2, F2b, F3).
describe('a request for one thing', () => {
  it('runs in the chat, however slow this phone measured its tool', async () => {
    setTasksOn(true);
    const slow = [40_000, 42_000, 44_000];
    for (const v of ['v1', 'v2'])
      mockKv[`task-timings.${v}`] = JSON.stringify({ contact_number: slow, missed: slow });
    setTasksStore(null);
    for (const tool of ['contact_number', 'missed']) {
      sorted({ kind: 'do', tool });
      mockRunTool.mockResolvedValue({ kind: 'reply', text: 'Done here.' });
      const r = await answer('one thing', null, () => {});
      expect(r.task).toBeUndefined();
      expect(r.text).toBe('Done here.');
    }
  });

  it('that a task runs: who it is about is known to the next request while its card waits', async () => {
    mockArgs = { name: 'Noor Haddad' };
    // The card is never tapped.
    mockRunTool.mockReturnValue(new Promise(() => {}));
    sorted({ kind: 'do', tool: 'contact_number' });
    void answer('Number of Noor Haddad', null, () => {}, {
      part: {},
      agentStep: { tool: 'contact_number', items: [] },
    });
    for (let i = 0; i < 20; i++) await new Promise((r) => setImmediate(r));
    mockArgs = { to: 'Noor Haddad', text: 'on my way' };
    mockRunTool.mockResolvedValue({ kind: 'reply', text: 'Draft' });
    sorted({ kind: 'do', tool: 'message' });
    await answer('Message her I am on my way', null, () => {});
    expect(mockFill.mock.calls.at(-1)![0]).toMatchObject({ people: ['Noor Haddad'] });
    const ctx = mockRunTool.mock.calls.at(-1)![3] as { chatEmpty: boolean; chatText: string };
    // What the tool reads to tell a name the chat had from a made-up one (guessedRecipient).
    expect(ctx.chatText).toContain('Noor Haddad');
    expect(ctx.chatEmpty).toBe(false);
  });
});

// Emulator, 23 Dec 2026: "I stopped" was shown while the request was still being sorted, and the
// lookup it was sorted as ran on after it.
it('stopped while it was sorted: the tool it was sorted as does not run', async () => {
  mockRunTool.mockClear();
  mockDecide.mockImplementationOnce(async () => {
    mockStopped = true;
    return {
      decision: { kind: 'do', tool: 'weather' },
      ms: 1,
      reply: 'weather',
      follow: false,
      several: false,
      cold: false,
      sorter: 'kept',
    };
  });
  try {
    const r = await answer('What is the weather in Lund?', null, () => {});
    expect(r.text).toBe('');
    expect(mockRunTool).not.toHaveBeenCalled();
  } finally {
    mockStopped = false;
  }
});
