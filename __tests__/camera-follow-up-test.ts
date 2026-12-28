/**
 * The owner's sequence (fix/camera-follow-up): the live camera is asked what something is, the
 * feed is stopped, and "no it's next to a train track, can you try and tell me what it is again"
 * must look at the same pictures again plus the new hint, never answer "photo search is off".
 * The app's own pictures are kept in its private storage (recent-view.ts), with photo search and
 * Remember photos off; off the record keeps none. The model, memory and the phone are fakes.
 */
import { Platform } from 'react-native';

import { drafts } from '@/engine/actions';
import { lastRecord, noteRecord } from '@/engine/answer-record';
import { answer, forgetConversation, startNewChat } from '@/engine/assistant';
import { foundItem, rememberFound } from '@/engine/found-item';
import { lastAnswerText, setLastAnswer } from '@/engine/last-answer';
import { noteFeedStopped, recentViewImage } from '@/engine/recent-view';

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
const mockFill = jest.fn(async (_q: string, tool: string) => ({
  offered: [tool],
  tool,
  args: {} as Record<string, unknown>,
  ms: 0,
}));
const mockLocation = jest.fn();
const mockOffer = jest.fn((_id: string, _q: string) => 'Tap Approve below to turn it on.');
const mockRecall = jest.fn(async (_q: string, _look?: object) => ({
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
/** The model's reading of the request (look-gate-logic.ts): about something seen, or not. */
const mockSight = jest.fn(async (_q: string) => true);
jest.mock('@/engine/decide', () => ({
  readRisk: async () => 'other',
  harmUnread: () => false,
  decideRequest: (...a: unknown[]) => mockDecide(...a),
  aboutSight: (q: string) => mockSight(q),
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
  sidePromptCold: () => false,
  sidePromptState: () => 'kept',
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
jest.mock('@/engine/quick-commands', () => ({
  forgetSaid: jest.fn(),
  trackAnswer: (f: unknown) => f,
}));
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
  fillTool: (q: string, tool: string) => mockFill(q, tool),
  resolveTimeWithModel: async () => null,
  runTool: (...a: unknown[]) => mockRunTool(...a),
}));
jest.mock('@/engine/agent', () => ({
  planRequest: async () => ({ plan: null, ms: 0, reply: 'no plan' }),
  firstStep: async () => ({ plan: null, ms: 0, reply: 'no plan' }),
  continueSteps: async () => ({ step: null, ms: 0 }),
  askStep: async () => '',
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
  drafts: { latestOpen: () => null, clear: jest.fn() },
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
jest.mock('@/memory/recall', () => ({
  recallContext: (q: string, look: object) => mockRecall(q, look),
}));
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
const lastPrompt = () => mockAskLlm.mock.calls.at(-1)![0];
const lastImage = () => mockAskLlm.mock.calls.at(-1)![1];

beforeAll(() => {
  Platform.OS = 'android';
});
afterAll(() => {
  Platform.OS = 'ios';
});

beforeEach(() => {
  jest.clearAllMocks();
  mockLive = false;
  mockSight.mockResolvedValue(true);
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

const FEED = ['/cam/f1.jpg', '/cam/f2.jpg', '/cam/f3.jpg'];
const hint = "No it's next to a train track, can you try and tell me what it is again";

/** The first answer, with the live feed on. */
async function firstAnswerFromFeed() {
  mockLive = true;
  mockFrames = FEED;
  FEED.forEach((p) => mockFiles.add(p));
  sortedAs('look');
  mockRunTool.mockResolvedValue({ kind: 'answer', look: true });
  await answer('What is that thing in front of me?', null, () => {});
  expect(lastImage()).toBe('/cam/f3.jpg');
}

/** The feed is stopped: the recorder's files are gone, as camera clean-up may leave it. */
function stopFeed(now = Date.now()) {
  noteFeedStopped(
    FEED.map((path, i) => ({ path, at: now - (FEED.length - i) * 1000 })),
    now,
  );
  mockLive = false;
  mockFrames = [];
  FEED.forEach((p) => mockFiles.delete(p));
}

/** A feed that stopped with nothing asked about it. */
function stopFeedWithout(files: string[]) {
  files.forEach((p) => mockFiles.add(p));
  stopFeed();
}

it('a live look has no arguments: what it was about is filled in when its picture is asked for', async () => {
  mockLive = true;
  mockFrames = FEED;
  FEED.forEach((p) => mockFiles.add(p));
  const first = 'What does the notice on this gate mean?';
  sortedAs('look_now');
  mockRunTool.mockResolvedValue({ kind: 'answer', look: { earlier: false } });
  await answer(first, null, () => {});
  expect(lastImage()).toBe('/cam/f3.jpg');
  expect(mockFill.mock.calls.filter(([, tool]) => tool === 'look')).toEqual([]);

  mockFill.mockImplementation(async (_q, tool) => ({
    offered: [tool],
    tool,
    args: { thing: 'notice' },
    ms: 0,
  }));
  mockDecide.mockResolvedValue({ decision: { kind: 'answer' }, ms: 0, reply: 'answer' });
  await answer('Show me the image of it', null, () => {});
  expect(mockFill).toHaveBeenLastCalledWith(first, 'look');
  expect(mockRecall.mock.calls.at(-1)![1]).toMatchObject({ thing: 'notice', earlier: true });
});

it('asked to see the picture just talked about, the app shows that very one', async () => {
  await firstAnswerFromFeed();
  const looked = recentViewImage()!.path;
  mockAskLlm.mockClear();
  mockRecall.mockClear();
  mockDecide.mockResolvedValue({
    decision: { kind: 'do', tool: 'last_photo', args: {} },
    ms: 0,
    reply: 'look > show it',
    showPicture: true,
  });
  const r = await answer('Das Bild bitte', null, () => {});
  expect(r.media).toMatchObject([{ kind: 'photo', path: looked }]);
  // No search among the kept pictures, and no words from the model about what it cannot do.
  expect(mockRecall).not.toHaveBeenCalled();
  expect(mockAskLlm).not.toHaveBeenCalled();
});

it('the sorter is told when the last answer came from the live view, and only then', async () => {
  const told = () => mockDecide.mock.calls.at(-1)![1].device.viewChat;
  await firstAnswerFromFeed();
  mockDecide.mockResolvedValue({ decision: { kind: 'answer' }, ms: 0, reply: 'answer' });
  await answer('Ist das Gatter offen?', null, () => {});
  expect(told()).toBe(true);
  // That one was answered in words.
  await answer('Und jetzt?', null, () => {});
  expect(told()).toBe(false);
  // A look at what was seen before is no live view.
  sortedAs('look');
  mockRunTool.mockResolvedValue({ kind: 'answer', look: { earlier: true } });
  mockRecall.mockResolvedValueOnce({ promptPart: 'SEEN\n', images: [], refs: [], intent: 'recall', mode: 'recall', lines: [] } as never); // prettier-ignore
  await answer('Wie viele Gatter waren es?', null, () => {});
  await answer('Und Zäune?', null, () => {});
  expect(told()).toBe(false);
});

describe('the owner’s sequence: ask, stop the feed, correct with a hint', () => {
  it('the follow-up looks at the same picture again with the hint, from the app’s own storage', async () => {
    await firstAnswerFromFeed();
    stopFeed();
    sortedAs('look');
    mockRunTool.mockResolvedValue({ kind: 'answer', look: true });
    const r = await answer(hint, null, () => {});
    expect(r.text).toBe('model answer');
    expect(lastImage()).toMatch(/^\/app\/data\/recent-view\/answer-/);
    expect(lastPrompt()).toContain("camera's last view");
    expect(lastPrompt()).toContain('you answered about before');
    expect(lastPrompt()).toMatch(/Question: No it's next to a train track/);
  });

  it('with photo search off, the sorter’s phone-search pick is answered from the camera’s last view', async () => {
    await firstAnswerFromFeed();
    stopFeed();
    sortedAs('find_on_phone');
    mockRunTool.mockResolvedValue({ kind: 'find', req: { what: 'it', type: 'any' } });
    const r = await answer(hint, null, () => {});
    expect(r.text).toBe('model answer');
    expect(r.text).not.toMatch(/search is off/i);
    expect(lastImage()).toMatch(/recent-view/);
    expect(lastPrompt()).toMatch(/train track/);
  });

  // Told that the live camera was on for the two hours the view is kept, the sorter sent ordinary
  // requests to it (Pixel 5, 22 Dec): it is told of an open camera only.
  it('the sorter is not told a camera is on once the feed has stopped', async () => {
    await firstAnswerFromFeed();
    stopFeed();
    sortedAs('look');
    mockRunTool.mockResolvedValue({ kind: 'answer', look: true });
    await answer(hint, null, () => {});
    const opts = mockDecide.mock.calls.at(-1)![1] as {
      device: { cameraOn: boolean; pictureChat: boolean };
    };
    expect(opts.device).toMatchObject({ cameraOn: false, pictureChat: true });
  });

  it('a request about nothing seen opens no kept picture, whatever tool was picked', async () => {
    await firstAnswerFromFeed();
    stopFeed();
    mockSight.mockResolvedValue(false);
    for (const [tool, outcome] of [
      ['look', { kind: 'answer', look: true }],
      ['look_now', { kind: 'answer', look: true }],
      ['last_photo', { kind: 'answer', lastPhoto: true }],
      ['find_on_phone', { kind: 'find', req: { what: 'it', type: 'any' } }],
    ] as const) {
      sortedAs(tool);
      mockRunTool.mockResolvedValue(outcome);
      const asked = mockAskLlm.mock.calls.length;
      await answer('The buttons on this kettle are stiff, what helps?', null, () => {});
      for (const c of mockAskLlm.mock.calls.slice(asked)) {
        expect(c[1]).toBeNull();
        expect(c[0]).not.toContain('attached image');
      }
    }
  });

  it('an unreadable check opens nothing either', async () => {
    await firstAnswerFromFeed();
    stopFeed();
    mockSight.mockRejectedValue(new Error('model failed'));
    sortedAs('look');
    mockRunTool.mockResolvedValue({ kind: 'answer', look: true });
    await answer('Which day is the recycling?', null, () => {});
    expect(lastImage()).toBeNull();
  });

  it('a question about now, long after the feed, is told the camera is off', async () => {
    stopFeedWithout(FEED);
    expect(recentViewImage()).not.toBeNull();
    jest.setSystemTime(Date.now() + 20 * 60_000);
    sortedAs('look_now');
    mockRunTool.mockResolvedValue({ kind: 'answer', look: true });
    const r = await answer('What is in front of me?', null, () => {});
    expect(r.text).toMatch(/live camera is off/);
  });

  it('with no answer yet, the last seconds of the feed are what it looks at (newest first choice)', async () => {
    mockLive = true;
    FEED.forEach((p) => mockFiles.add(p));
    stopFeed();
    expect(recentViewImage()?.path).toMatch(/feed-/);
    sortedAs('look');
    mockRunTool.mockResolvedValue({ kind: 'answer', look: true });
    await answer(hint, null, () => {});
    expect(lastImage()).toMatch(/recent-view\/feed-/);
    // Said to be what was there: "What was in front of me?" got "No. I cannot determine what was in
    // front of you based on the image alone" from the right picture (Pixel 5, 22 Dec).
    expect(lastPrompt()).toContain('It is what was in front of me then');
    expect(lastPrompt()).not.toContain('begin with Yes or No');
  });

  it('a feed older than its last seconds is not what it looks at', async () => {
    FEED.forEach((p) => mockFiles.add(p));
    noteFeedStopped(
      FEED.map((path, i) => ({ path, at: 1000 + i })),
      Date.now(),
    );
    expect(recentViewImage()).toBeNull();
  });

  it('a new feed starts fresh: the earlier view is not what a follow-up means any more', async () => {
    await firstAnswerFromFeed();
    stopFeed();
    expect(recentViewImage()).not.toBeNull();
    const { forgetRecentView } = jest.requireActual('@/engine/recent-view');
    forgetRecentView();
    expect(recentViewImage()).toBeNull();
  });
});

describe('Delete everything', () => {
  it('leaves nothing of the chat in memory: the last answer, its sources, an open draft', () => {
    setLastAnswer('The bike lock word is heron.');
    noteRecord({ question: 'heron' } as never);
    rememberFound({ kind: 'photo', at: Date.now() } as never);
    expect(foundItem()).not.toBeNull();
    forgetConversation();
    expect(lastAnswerText()).toBe('');
    expect(lastRecord()).toBeNull();
    expect(foundItem()).toBeNull();
    expect(drafts.clear).toHaveBeenCalled();
  });
});

describe('off the record keeps no frames', () => {
  it('nothing is copied while off the record, and a follow-up has nothing to look at again', async () => {
    mockOffRecord = true;
    await firstAnswerFromFeed();
    stopFeed();
    expect([...mockFiles].filter((p) => p.includes('recent-view'))).toEqual([]);
    expect(recentViewImage()).toBeNull();
    sortedAs('look');
    mockRunTool.mockResolvedValue({ kind: 'answer', look: true });
    const r = await answer(hint, null, () => {});
    expect(r.text).toMatch(/live camera is off/);
  });

  it('pictures kept before are not read in an off-the-record question', async () => {
    await firstAnswerFromFeed();
    stopFeed();
    expect(recentViewImage()).not.toBeNull();
    expect(recentViewImage(true)).toBeNull();
    sortedAs('look');
    mockRunTool.mockResolvedValue({ kind: 'answer', look: true });
    mockOffRecord = true;
    const r = await answer(hint, null, () => {});
    expect(r.text).toMatch(/live camera is off/);
  });
});

describe('a photo taken in the app, with Remember photos off', () => {
  it('"that photo again" still finds it: its copy is in the app’s own storage', async () => {
    mockFiles.add('/tmp/shot.jpg');
    sortedAs('answer');
    mockRunTool.mockResolvedValue(null);
    await answer('What is this?', '/tmp/shot.jpg', () => {});
    mockFiles.delete('/tmp/shot.jpg'); // the camera's temporary file is gone
    mockLastPhoto = null; // nothing in memory: Remember photos is off
    sortedAs('last_photo');
    mockRunTool.mockResolvedValue({ kind: 'answer', lastPhoto: true });
    await answer('And what was that photo again, it is by a track', null, () => {});
    expect(lastImage()).toMatch(/recent-view\/answer-/);
  });
});

describe('what is kept (recent-view-logic)', () => {
  const { keptView, feedTail, pickViewImage, viewLine, VIEW_MAX, VIEW_LIFE_MS } =
    jest.requireActual('@/engine/recent-view-logic');
  const f = (at: number, role = 'feed') => ({ at, path: `/v/${role}-${at}.jpg`, role });

  it('only a few, only for a while, and never past the retention setting', () => {
    const now = 10 * VIEW_LIFE_MS;
    const many = Array.from({ length: 12 }, (_, i) => f(now - i * 1000));
    expect(keptView(many, now)).toHaveLength(VIEW_MAX);
    expect(keptView([f(now - VIEW_LIFE_MS - 1)], now)).toEqual([]);
    // Retention of one day cannot make it longer; a retention shorter than the life shortens it.
    expect(keptView([f(now - 1000)], now, 1)).toHaveLength(1);
    expect(keptView([f(now - 3 * 3_600_000)], now, 1, 10 * 3_600_000)).toHaveLength(1);
    expect(keptView([f(now - 3 * 3_600_000)], now, 0.05, 10 * 3_600_000)).toEqual([]);
  });

  it('the feed’s tail is its last seconds, the answered picture wins a follow-up', () => {
    const now = 100_000;
    expect(feedTail([f(now - 30_000), f(now - 5000), f(now - 1000)], now)).toHaveLength(2);
    expect(pickViewImage([f(1), f(2, 'answer'), f(3)])?.at).toBe(2);
    expect(pickViewImage([f(1), f(3)])?.at).toBe(3);
    expect(pickViewImage([])).toBeNull();
  });

  it('of the feed’s tail the clearest is looked at, not the one taken as the phone was lowered', () => {
    const now = 100_000;
    const q = (ago: number, sharp: number, dark = 0.4) => ({ ...f(now - ago), sharp, dark });
    const frames = [
      q(6000, 90),
      q(4000, 300),
      q(3000, 120),
      q(2000, 900, 0.95),
      q(1000, 5),
      q(0, 6),
    ];
    const tail = feedTail(frames, now);
    expect(tail).toHaveLength(4);
    expect(tail.map((x: { sharp: number }) => x.sharp)).toEqual([90, 300, 120, 900]);
    expect(pickViewImage(tail)?.sharp).toBe(300);
    // An answered picture still wins, however clear the others are.
    expect(pickViewImage([f(1, 'answer'), q(0, 300)])?.role).toBe('answer');
  });

  it('a last view that is dark or blurred is said to be, and never a clear or unmeasured one', () => {
    expect(viewLine({ ...f(1), sharp: 200, dark: 0.95 })).toMatch(/too dark to tell/);
    expect(viewLine({ ...f(1), sharp: 5, dark: 0.4 })).toMatch(/too blurred to tell/);
    expect(viewLine({ ...f(1), sharp: 200, dark: 0.4 })).not.toContain('to tell');
    expect(viewLine(f(1))).not.toContain('to tell');
  });
});

/**
 * The sorter's prompts for one request as the app asks it, against the in-app and desktop decide
 * benches' (decideRequest with the request alone): a difference is state the benches never have.
 */
describe('what the app sends the sorter, against the bench', () => {
  type Real = typeof import('@/engine/decide');
  const Q = 'The buttons on this kettle are stiff, what helps?';
  const passes = async (opts?: Parameters<Real['decideRequest']>[1]) => {
    const { decideRequest } = jest.requireActual<Real>('@/engine/decide');
    mockAskLlm.mockClear();
    await decideRequest(Q, opts);
    return mockAskLlm.mock.calls.map(([prompt, , , o]) => ({
      system: (o as { system: string }).system,
      prompt,
    }));
  };
  /** The request asked through the chat; what it handed the sorter. */
  const live = async () => {
    mockDecide.mockResolvedValue({ decision: { kind: 'answer' }, ms: 0, reply: 'answer' });
    await answer(Q, null, () => {});
    const { onPick: _p, onGettingReady: _g, ...opts } = mockDecide.mock.calls.at(-1)![1];
    return opts;
  };

  it('is the same, word for word, in a new chat with a picture still kept', async () => {
    await firstAnswerFromFeed();
    stopFeed();
    startNewChat();
    expect(recentViewImage()).not.toBeNull();
    const opts = await live();
    const app = await passes(opts);
    expect(app).toEqual(await passes());
  });

  it('a new chat has no answer of the old one to save or say again', async () => {
    setLastAnswer('The kettle takes 1.7 litres.');
    startNewChat();
    expect(lastAnswerText()).toBe('');
    expect((await live()).device.answer).toBe(false);
  });

  it('has only the last exchange and the recent things more, in the same chat', async () => {
    await firstAnswerFromFeed();
    stopFeed();
    const opts = await live();
    expect(opts.previous).toBeDefined();
    if (process.env.PRINT_PROMPTS)
      process.stderr.write(`PROMPTS ${JSON.stringify([opts, await passes(opts), await passes()])}`);
    expect(await passes({ ...opts, previous: undefined, recent: undefined })).toEqual(
      await passes(),
    );
  });
});
