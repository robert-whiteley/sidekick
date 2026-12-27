/**
 * What answer() (src/engine/assistant.ts) does with the tools about the app itself, once the
 * model has chosen one: a question about the app is answered by the model from the app guide,
 * the live camera's view and the last photo taken here are looked at, a reply's button reaches
 * the chat, and a request refused for a setting that is off is kept with its Approve card.
 * The model, memory and the phone are fakes; the sorter's choice is given.
 */
import { Platform } from 'react-native';

import type { Item, PlanStep } from '@/engine/agent-logic';

import { drained, resetTasksForTest } from '@/engine/tasks';
import { answer, conversation, NOTES_MAY_MISS, setTasksOn, startNewChat } from '@/engine/assistant';
import { beginRequest, continueAfter, endRequest } from '@/engine/continue-request';
import { pendingRequests } from '@/engine/pending-request';
import { FORGOTTEN_NOTE, FORGOTTEN_NOTE_MS, noteForgotten } from '@/integrations/forget-logic';
import { rememberFound } from '@/engine/found-item';

const mockAskLlm = jest.fn(
  async (_prompt: string, _image: string | null, onText: (t: string) => void, _o?: unknown) => {
    onText('model answer');
    return { text: 'model answer', stats: { totalMs: 1, ttftMs: 1 } };
  },
);
const mockDecide = jest.fn();
const mockAbout = jest.fn(async (..._a: unknown[]): Promise<boolean | null> => null);
const mockSplit = jest.fn(async (q: string) => ({ parts: [q], ms: 0, reply: '1' }));
const mockRemember = jest.fn(async (..._a: unknown[]) => 7);
const mockSaveChat = jest.fn();
const mockRunTool = jest.fn();
const mockLocation = jest.fn();
const mockOffer = jest.fn((_id: string, _q: string) => 'Tap Approve below to turn it on.');
// The look tool's recall (recall.ts): what the camera sees now is its last frames; an earlier
// look is whatever the test sets.
const mockRecall = jest.fn(async (_q: string, _look?: unknown): Promise<object> => {
  const images = [...mockFrames];
  return {
    promptPart: images.length ? `Camera now: the last ${images.length} frame.\n` : '',
    images,
    evidence: [],
    refs: [],
    lines: [],
    place: null,
    mode: 'live',
  };
});
let mockLive = false;
let mockFrames: string[] = [];
let mockLastPhoto: { at: number; photoPath: string | null } | null = null;

jest.mock('../modules/sidekick-native', () => ({
  __esModule: true,
  default: {
    getDeviceInfo: () => ({ totalRamMb: 8000 }),
    llmIsLoaded: () => true,
    kvGet: () => null,
    kvSet: () => {},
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
  aboutDocked: (...a: unknown[]) => mockAbout(...a),
  // Several things left in one message are read for a private person's home (outward-gate.ts).
  privateHome: async () => null,
  // Each request here is about something seen (look-gate-test.ts has the others).
  aboutSight: async () => true,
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
jest.mock('@/engine/phone-search', () => ({ findOnPhone: jest.fn() }));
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
  getSettings: () => ({ webLookup: false, offTheRecord: false }),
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
// What the argument step answers: the sorter's tool with no arguments, or another tool.
let mockFilledAs: string | null = null;
const mockFillCtx: { previous?: { q: string; a: string } }[] = [];
jest.mock('@/engine/tools', () => ({
  fillTool: async (_q: string, tool: string, ctx: { previous?: { q: string; a: string } } = {}) => {
    mockFillCtx.push(ctx);
    return {
      offered: [tool],
      tool: mockFilledAs ?? tool,
      args: {},
      ms: 0,
    };
  },
  resolveTimeWithModel: async () => null,
  runTool: (...a: unknown[]) => mockRunTool(...a),
}));
const mockPlan = jest.fn(async () => ({
  plan: null as PlanStep[] | null,
  ms: 0,
  reply: 'no plan',
}));
const mockAskStep = jest.fn(async (_request: string, _items: Item[]) => 'read');
const mockJudge = jest.fn(async () => true);
jest.mock('@/engine/agent', () => ({
  planRequest: () => mockPlan(),
  firstStep: () => mockPlan(),
  continueSteps: async () => ({ step: null, ms: 0 }),
  askStep: (request: string, items: Item[]) => mockAskStep(request, items),
  judgeStep: () => mockJudge(),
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
jest.mock('@/memory/frames', () => ({ latestFramePaths: () => mockFrames }));
jest.mock('@/memory/media-files', () => ({ keptFile: (p: string | null) => p }));
jest.mock('@/memory/people', () => ({ personPromptContext: async () => '' }));
jest.mock('@/memory/recall', () => ({
  recallContext: (q: string, look: unknown) => mockRecall(q, look),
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
/** The model replied LOOKUP to a plain answer with Online off (lookup.ts offAsked). */
let mockOffAsked = false;
jest.mock('@/web/lookup', () => ({
  askWithLookup: async (
    _q: string,
    _photo: boolean,
    build: (web: string) => string,
    ask: (p: string, t: (x: string) => void) => Promise<object>,
    onText: (x: string) => void,
  ) => ({
    ...(await ask(build(''), onText)),
    web: [],
    ...(mockOffAsked ? { text: 'OFF', offAsked: true } : {}),
  }),
}));
jest.mock('@/web/research', () => ({ research: jest.fn() }));

// The chat plans its idle tidy-up minutes ahead: with real timers the test run would wait for it.
// The clock still moves on its own: a tool's draft card waits for a drawn frame (at most 0.1 s)
// before the argument pass.
jest.useFakeTimers({
  doNotFake: ['nextTick', 'queueMicrotask', 'setImmediate'],
  advanceTimers: true,
});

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
  mockFilledAs = null;
  mockFrames = [];
  mockLastPhoto = null;
  mockLocation.mockResolvedValue(null);
  mockRemember.mockResolvedValue(7);
  startNewChat(0);
  mockSaveChat.mockClear();
  mockSplit.mockImplementation(async (q: string) => ({ parts: [q], ms: 0, reply: '1' }));
});

describe('a request sorted to a feature that only asks whether Sidekick can do it', () => {
  it('is answered by the help tool, from the app guide, not run as the feature', async () => {
    sortedAs('alarm');
    mockFilledAs = 'help';
    mockRunTool.mockResolvedValue({ kind: 'answer', about: 'both' });
    const r = await answer('Are you able to wake me up in the morning?', null, () => {});
    expect(mockRunTool.mock.calls[0][0]).toBe('help');
    expect(r.text).toBe('model answer');
    expect(lastPrompt()).toMatch(/^ABOUT-THIS-APP both\n/);
  });
});

describe('a question about the app (help)', () => {
  beforeEach(() => {
    sortedAs('help');
    mockRunTool.mockResolvedValue({ kind: 'answer', about: 'controls' });
  });

  it('is answered by the model, with the app guide in its prompt and no unrelated notes', async () => {
    const r = await answer('What happens if I hold down the mic button?', null, () => {});
    expect(r.text).toBe('model answer');
    expect(r.local).toBeUndefined(); // written by the model, not a fixed text
    expect(lastPrompt()).toMatch(/^ABOUT-THIS-APP controls\n/);
    expect(lastPrompt()).toMatch(/Question: What happens if I hold down the mic button\?$/);
    expect(lastPrompt()).not.toMatch(/UNRELATED-NOTE/);
    expect(mockRecall).not.toHaveBeenCalled();
  });

  it('"what more can you do?" is asked in the same chat, so the model has what it already said', async () => {
    await answer('Tell me what you can do', null, () => {});
    const first = mockAskLlm.mock.calls.at(-1)![3] as { keepHistory: boolean };
    await answer('What more can you do?', null, () => {});
    const second = mockAskLlm.mock.calls.at(-1)![3] as { keepHistory: boolean };
    expect(first.keepHistory).toBe(false); // a fresh chat starts
    expect(second.keepHistory).toBe(true); // the follow-up continues it
    expect(lastPrompt()).toMatch(/^ABOUT-THIS-APP controls\n/);
  });

  it('a chat that starts again is handed its last turns as turns, not in the system prompt', async () => {
    type Opts = { keepHistory: boolean; system: string; turns?: unknown[] };
    startNewChat();
    await answer('Tell me what you can do', null, () => {});
    conversation().restart(); // the model was loaded again
    await answer('What more can you do?', null, () => {});
    const again = mockAskLlm.mock.calls.at(-1)![3] as Opts;
    expect(again.keepHistory).toBe(false);
    expect(again.turns).toEqual([
      { role: 'user', text: expect.stringMatching(/Question: Tell me what you can do$/) },
      { role: 'model', text: 'model answer' },
    ]);
    expect(again.system).not.toContain('Tell me what you can do');
    // The chat it continues already holds its turns: none are sent again.
    await answer('And what else?', null, () => {});
    const kept = mockAskLlm.mock.calls.at(-1)![3] as Opts;
    expect(kept.keepHistory).toBe(true);
    expect(kept.turns).toBeUndefined();
  });
});

describe('feedback about the app', () => {
  it('is answered from the facts in a throwaway chat; no memory, no chat turn, no note', async () => {
    sortedAs('feedback');
    mockRunTool.mockResolvedValue({ kind: 'answer', feedback: true });
    const r = await answer('The mic button is too small', null, () => {});
    expect(r.text).toBe('model answer');
    expect(lastPrompt()).toMatch(/^FEEDBACK-FACTS\n.*Question: The mic button is too small$/s);
    expect(mockAskLlm.mock.calls.at(-1)![3]).toMatchObject({ scratch: true });
    expect(r.momentId).toBeUndefined();
    expect(mockRemember).not.toHaveBeenCalled();
    expect(mockSaveChat).not.toHaveBeenCalled();
    // The next question starts from a chat that never heard of it.
    sortedAs('help');
    mockRunTool.mockResolvedValue({ kind: 'answer', about: 'abilities' });
    await answer('Tell me what you can do', null, () => {});
    expect((mockAskLlm.mock.calls.at(-1)![3] as { keepHistory: boolean }).keepHistory).toBe(false);
  });

  it('a question about settings brings the settings part, for the part of Settings meant', async () => {
    sortedAs('help');
    mockRunTool.mockResolvedValue({
      kind: 'answer',
      about: 'settings',
      setting: 'online_lookup',
    });
    await answer('What does online lookup do?', null, () => {});
    expect(lastPrompt()).toMatch(/^ABOUT-THIS-APP settings online_lookup\n/);
  });
});

describe('the live camera now (look)', () => {
  beforeEach(() => {
    sortedAs('look');
    mockRunTool.mockResolvedValue({ kind: 'answer', look: true });
    mockLive = true;
  });

  it('what the model asked (the look arguments) goes to recall, and what it saw earlier answers', async () => {
    mockRunTool.mockResolvedValue({
      kind: 'answer',
      look: { thing: 'keys', earlier: true, count: false, order: 'newest' },
    });
    mockRecall.mockResolvedValueOnce({
      promptPart: 'Camera memory: the attached image is what the camera saw at 14:32.\n',
      images: ['/frames/keys.jpg'],
      evidence: [],
      refs: [{ id: 1, at: 1, path: '/frames/keys.jpg', sim: 0.3 }],
      lines: [],
      place: null,
      mode: 'recall',
      media: { kind: 'photo', at: 1, path: '/frames/keys.jpg' },
      chat: [{ momentAt: 1, kind: 'photo', path: '/frames/keys.jpg', place: 'Kitchen' }],
    });
    mockLive = false;
    const r = await answer('Where did I leave my keys?', null, () => {});
    expect(mockRecall.mock.calls.at(-1)![1]).toMatchObject({ thing: 'keys', earlier: true });
    expect(lastImage()).toBe('/frames/keys.jpg');
    expect(lastPrompt()).toMatch(
      /Camera memory: the attached image is what the camera saw at 14:32/,
    );
    // Not "the live camera is off": it was asked about what it saw earlier.
    expect(r.text).not.toMatch(/live camera is off/);
    expect(r.media).toEqual([
      { momentAt: 1, kind: 'photo', path: '/frames/keys.jpg', place: 'Kitchen' },
    ]);
  });

  it('a look with nothing found is answered from the prompt, with no picture', async () => {
    mockRunTool.mockResolvedValue({ kind: 'answer', look: { thing: 'giraffe', earlier: true } });
    mockRecall.mockResolvedValueOnce({
      promptPart: 'Camera memory: nothing seen matches this confidently. Say so; do not guess.\n',
      images: [],
      evidence: [],
      refs: [],
      lines: [],
      place: null,
      mode: 'recall',
      none: 'matched',
    });
    mockLive = true;
    await answer('Did I see a giraffe?', null, () => {});
    expect(lastImage()).toBeNull();
    expect(lastPrompt()).toMatch(/nothing seen matches/);
  });

  it('the answer looks at its newest frame', async () => {
    mockFrames = ['/frames/2.jpg'];
    await answer("I'm live streaming. What am I looking at right now?", null, () => {});
    expect(lastImage()).toBe('/frames/2.jpg');
    expect(lastPrompt()).toMatch(/Camera now: the last 1 frame/);
    expect(lastPrompt()).not.toMatch(/UNRELATED-NOTE/);
  });

  it('on an iPhone with nothing to look at, it asks the chat to open its camera', async () => {
    Platform.OS = 'ios';
    try {
      mockFrames = [];
      mockLive = false;
      const r = await answer('What am I looking at right now?', null, () => {});
      expect(r.openCamera).toBe(true);
      expect(mockAskLlm).not.toHaveBeenCalled();
    } finally {
      Platform.OS = 'android';
    }
  });

  it('says so when the camera has no picture yet, instead of answering blind', async () => {
    const r = await answer('What am I looking at right now?', null, () => {});
    expect(r.text).toMatch(/no picture yet/);
    expect(mockAskLlm).not.toHaveBeenCalled();
  });

  it('with the live camera off it says so and where to tap', async () => {
    mockLive = false;
    mockFrames = ['/frames/old.jpg'].slice(1);
    const r = await answer('What am I looking at right now?', null, () => {});
    expect(r.text).toMatch(
      /live camera is off.*Tap the camera button.*switch Seeing on in Context/,
    );
    expect(mockAskLlm).not.toHaveBeenCalled();
  });

  it('with a photo sent, the photo answers the question, not the camera (phone, vc18)', async () => {
    mockLive = false;
    mockFrames = [];
    const r = await answer("What's the total on this receipt?", '/c/receipt.jpg', () => {});
    expect(r.text).not.toMatch(/live camera/);
    expect(lastImage()).toBe('/c/receipt.jpg');
    expect(lastPrompt()).toContain("Question: What's the total on this receipt?");
    expect(lastPrompt()).not.toMatch(/Camera now/);
  });
});

describe('the last photo taken here (last_photo)', () => {
  beforeEach(() => {
    sortedAs('last_photo');
    mockRunTool.mockResolvedValue({ kind: 'answer', lastPhoto: true });
  });

  it('is looked at again', async () => {
    mockLastPhoto = { at: new Date(2026, 10, 29, 9, 5).getTime(), photoPath: '/photos/1.jpg' };
    await answer('What did I just take a photo of?', null, () => {});
    expect(lastImage()).toBe('/photos/1.jpg');
    expect(lastPrompt()).toMatch(/The attached image is the last photo taken in this app, at /);
  });

  it('with no photo kept, the chat and memory answer (no image, no phone search)', async () => {
    await answer('What did I just take a photo of?', null, () => {});
    expect(lastImage()).toBeNull();
    expect(lastPrompt()).toMatch(/UNRELATED-NOTE/);
  });
});

describe('replies from tools', () => {
  it('a reply with a button gives the chat its link (Open People, Open your feedback)', async () => {
    sortedAs('show_saved');
    const link = { label: 'Open People', href: '/memory?tab=people' };
    mockRunTool.mockResolvedValue({ kind: 'reply', text: 'People saved (1): Ana.', link });
    const r = await answer('Show me the people you have saved', null, () => {});
    expect(r).toMatchObject({ text: 'People saved (1): Ana.', local: true, link });
    expect(mockAskLlm).not.toHaveBeenCalled();
  });

  it('every tool reply is kept for the chat: plain words, buttons, a quiet status line', async () => {
    sortedAs('show_saved');
    const link = { label: 'Open People', href: '/memory?tab=people' };
    mockRunTool.mockResolvedValue({ kind: 'reply', text: 'People saved (1): Ana.', link });
    const r = await answer('Show me the people you have saved', null, () => {});
    expect(r.momentId).toBe(7);
    expect(mockRemember).toHaveBeenLastCalledWith(
      'Show me the people you have saved',
      'People saved (1): Ana.',
      undefined,
      undefined,
      { link },
    );
    // A quiet reply (no bubble, only the status line) is kept as quiet, so it comes back as a line.
    mockRunTool.mockResolvedValue({ kind: 'reply', text: 'Online lookup is off.', quiet: true });
    await answer('turn online lookup off', null, () => {});
    expect(mockRemember).toHaveBeenLastCalledWith(
      'turn online lookup off',
      'Online lookup is off.',
      undefined,
      undefined,
      { quiet: true },
    );
  });

  it('a reply written by the model is not kept twice, and a routine or off-the-record one not at all', async () => {
    sortedAs('help');
    mockRunTool.mockResolvedValue({ kind: 'answer', about: 'controls' });
    await answer('What does the mic do?', null, () => {});
    expect(mockRemember).toHaveBeenCalledTimes(1);
    mockRemember.mockClear();
    sortedAs('show_saved');
    mockRunTool.mockResolvedValue({ kind: 'reply', text: 'People saved (1): Ana.' });
    await answer('Show me the people', null, () => {}, { routine: true });
    await answer('Show me the people', null, () => {}, { offTheRecord: true });
    expect(mockRemember.mock.calls.filter((c) => c[1] === 'People saved (1): Ana.')).toEqual([]);
  });

  it('a request refused for a setting that is off is kept with its Approve card', async () => {
    sortedAs('weather');
    mockRunTool.mockResolvedValue({ kind: 'rules', text: "what's the weather today" });
    mockLocation.mockResolvedValue({
      text: 'The weather needs Online lookup, which is off.',
      needs: 'online_lookup',
    });
    const r = await answer('when will it next rain', null, () => {});
    // Kept as the user asked it, not as the words written for the weather rules.
    expect(mockOffer).toHaveBeenCalledWith('online_lookup', 'when will it next rain');
    expect(r.text).toBe(
      'The weather needs Online lookup, which is off. Tap Approve below to turn it on.',
    );
  });

  it('advice that depends on the forecast is written from it, or says it was not checked', async () => {
    const advice = { kind: 'do', tool: 'weather', needed: true, advice: true };
    const card = { type: 'weather', when: 'Tomorrow', unit: 'C', sky: 'rain', words: 'Rain', hours: [], days: [] }; // prettier-ignore
    const web = [{ name: 'MET Norway', title: 'Forecast', url: 'https://www.met.no/en', text: '' }];
    mockDecide.mockResolvedValue({ decision: advice, ms: 0, reply: 'advice', follow: false });
    mockRunTool.mockResolvedValue({ kind: 'rules', text: "what's the weather tomorrow" });
    mockLocation.mockResolvedValue({ text: 'Tomorrow in Ayr, GB: rain, 5°C.', card, web });
    mockAskLlm.mockClear();
    const r = await answer('which hat for tomorrow?', null, () => {});
    const prompt = mockAskLlm.mock.calls.map((c) => c[0]).find((x) => /which hat/.test(x))!;
    expect(prompt).toContain('Tomorrow in Ayr, GB: rain, 5°C.');
    expect(r.text).toContain('model answer');
    expect(r.card).toBeUndefined();
    expect(r.web?.[0].name).toBe('MET Norway');
    // The same forecast asked for itself keeps its card.
    mockDecide.mockResolvedValue({ decision: { kind: 'do', tool: 'weather' }, ms: 0, reply: 'weather', follow: false }); // prettier-ignore
    expect((await answer('weather tomorrow?', null, () => {})).card).toEqual(card);
    // Online off: said first, by code, with the card that turns it on.
    mockDecide.mockResolvedValue({ decision: advice, ms: 0, reply: 'advice', follow: false });
    mockLocation.mockResolvedValue({ text: 'It needs Online lookup.', needs: 'online_lookup' });
    mockAskLlm.mockClear();
    const off = await answer('which hat for tomorrow?', null, () => {});
    expect(off.text).toMatch(/^I haven't checked the forecast.*needs Online lookup.*Tap Approve/);
    expect(mockAskLlm).not.toHaveBeenCalled();
  });

  it('once the setting is on, the kept request goes straight to its tool: no sorting again', async () => {
    pendingRequests.remember(
      'when will it next rain',
      'online_lookup',
      Date.now(),
      "what's the weather today",
    );
    const stop = pendingRequests.onRun(() => {});
    expect(pendingRequests.settingOn('online_lookup')).toBe(true);
    stop();
    mockDecide.mockClear();
    mockLocation.mockResolvedValue({ text: 'Rain from 15:00.' });
    const r = await answer('when will it next rain', null, () => {});
    expect(mockDecide).not.toHaveBeenCalled();
    expect(mockLocation.mock.calls.at(-1)?.[0]).toBe("what's the weather today");
    expect(r.text).toBe('Rain from 15:00.');
    // Asked once: the same words later are sorted as usual.
    sortedAs('weather');
    mockRunTool.mockResolvedValue({ kind: 'rules', text: "what's the weather today" });
    await answer('when will it next rain', null, () => {});
    expect(mockDecide).toHaveBeenCalledTimes(1);
  });

  it('a routine run gets no card: it has no chat to show one in', async () => {
    sortedAs('weather');
    mockRunTool.mockResolvedValue({ kind: 'rules', text: "what's the weather today" });
    mockLocation.mockResolvedValue({ text: 'Needs Online lookup.', needs: 'online_lookup' });
    const r = await answer('tell me the weather', null, () => {}, { routine: true });
    expect(mockOffer).not.toHaveBeenCalled();
    expect(r.text).toBe('Needs Online lookup.');
  });
});

const asTwoParts = () =>
  mockSplit.mockResolvedValueOnce({
    parts: ['Set an alarm for 7', 'Text Sam I am late'],
    ms: 0,
    reply: '2',
  });

// The request's steps and parts run in the chat here; handoff to a task is tested in tasks-test.ts.
beforeAll(() => setTasksOn(false));
afterAll(() => setTasksOn(true));

describe('a plan of steps that use each other', () => {
  const plan = (...lines: object[]) =>
    mockPlan.mockResolvedValueOnce({ plan: lines as PlanStep[], ms: 0, reply: 'plan' });
  const severalWords = () =>
    mockDecide.mockResolvedValue({
      decision: { kind: 'do', tool: 'weather' },
      ms: 0,
      reply: 'weather, email',
      several: true,
    });

  it("writes an earlier step into the next step's request, which is then filled as any request", async () => {
    severalWords();
    plan({ tool: 'weather', do: 'weather now' }, { tool: 'email', do: 'Email Dave: {1}' });
    mockRunTool
      .mockResolvedValueOnce({ kind: 'reply', text: 'Rain, 11 C.' })
      .mockResolvedValueOnce({ kind: 'reply', text: 'Draft to Dave.' });
    const r = await answer('Email the weather to Dave', null, () => {});
    expect(mockRunTool.mock.calls.map((c) => c[2])).toEqual([
      'weather now',
      'Email Dave: Rain, 11 C.',
    ]);
    expect(mockSplit).not.toHaveBeenCalled();
    expect(r.parts?.map((x) => x.state)).toEqual(['done', 'done']);
    expect(r.text).toBe('Rain, 11 C.\nDraft to Dave.');
  });

  it('skips a step whose condition the model says is not true', async () => {
    severalWords();
    plan(
      { tool: 'weather', do: 'weather tomorrow' },
      { tool: 'reminder', do: 'Remind me at 8 to take an umbrella', after: 1, is: 'it will rain' },
    );
    mockJudge.mockResolvedValueOnce(false);
    mockRunTool.mockResolvedValueOnce({ kind: 'reply', text: 'Dry.' });
    const r = await answer('If it rains remind me to take an umbrella', null, () => {});
    expect(mockRunTool).toHaveBeenCalledTimes(1);
    expect(r.parts?.map((x) => x.state)).toEqual(['done', 'done']);
    expect(r.parts?.[1].result?.text).toMatch(/Not needed/);
  });

  it('reads the photo sent with the request, and sends it on when a step says attach 0', async () => {
    severalWords();
    plan(
      { tool: 'ask', on: 0, do: 'What does the sign say?' },
      { tool: 'message', attach: 0, do: 'Text Sam: {1}' },
    );
    mockAskStep.mockResolvedValueOnce('14 Wren Lane');
    mockRunTool.mockResolvedValueOnce({ kind: 'reply', text: 'Draft to Sam.' });
    await answer('Text Sam the address on this sign', '/p/sign.jpg', () => {});
    expect(mockAskStep.mock.calls[0][1].map((i) => i.path)).toEqual(['/p/sign.jpg']);
    const call = mockRunTool.mock.calls[0];
    expect(call[2]).toBe('Text Sam: 14 Wren Lane');
    expect(call[1]).toMatchObject({ attach: 'gathered' });
    expect(call[3].attach.gathered.map((g: { path: string }) => g.path)).toEqual(['/p/sign.jpg']);
    // The sorter is not asked for a step: the plan chose the tool.
    expect(mockDecide).toHaveBeenCalledTimes(1);
  });

  it('asks for a plan when a photo comes with a request for an action, but not for its own tools', async () => {
    mockDecide.mockResolvedValue({
      decision: { kind: 'do', tool: 'message' },
      ms: 0,
      reply: 'message',
    });
    mockRunTool.mockResolvedValue({ kind: 'reply', text: 'ok' });
    mockPlan.mockClear();
    await answer('Text Sam the address on this sign', '/p/sign.jpg', () => {});
    expect(mockPlan).toHaveBeenCalledTimes(1);
    mockPlan.mockClear();
    mockDecide.mockResolvedValue({
      decision: { kind: 'do', tool: 'translate' },
      ms: 0,
      reply: 'translate',
    });
    await answer('Translate this', '/p/sign.jpg', () => {});
    mockDecide.mockResolvedValue({ decision: { kind: 'answer' }, ms: 0, reply: 'answer' });
    await answer('What is this?', '/p/sign.jpg', () => {});
    expect(mockPlan).not.toHaveBeenCalled();
  });

  it('a reply that is no plan falls back to the independent parts', async () => {
    severalWords();
    asTwoParts();
    mockRunTool.mockResolvedValue({ kind: 'reply', text: 'ok' });
    await answer('Set an alarm for 7 and text Sam I am late', null, () => {});
    expect(mockSplit).toHaveBeenCalledTimes(1);
  });

  it('one word from the sorter is one request: the planner and the split are not asked', async () => {
    sortedAs('email');
    await answer('Email Jo that Max and I will come', null, () => {});
    expect(mockPlan).not.toHaveBeenCalled();
    expect(mockSplit).not.toHaveBeenCalled();
  });
});

describe('several things in one request', () => {
  const two = ['Set an alarm for 7', 'Text Sam I am late'];
  const asTwo = () => mockSplit.mockResolvedValueOnce({ parts: two, ms: 0, reply: two.join('\n') });
  // The sorter gave two words for the whole request, then one for each part.
  const sortedSeveral = () => {
    sortedAs('alarm');
    mockDecide.mockResolvedValueOnce({
      decision: { kind: 'do', tool: 'alarm' },
      ms: 0,
      reply: 'alarm, message',
      several: true,
    });
  };

  it('runs each part as its own request, the later one after the earlier and its result', async () => {
    asTwo();
    sortedSeveral();
    mockRunTool
      .mockResolvedValueOnce({ kind: 'reply', text: 'Alarm set for 07:00.' })
      .mockResolvedValueOnce({ kind: 'reply', text: 'Text to Sam: I am late.' });
    const begun: string[] = [];
    const ended: string[] = [];
    const r = await answer(`${two[0]} and ${two[1]}`, null, () => {}, {
      onPart: (i, of, q) => begun.push(`${i + 1}/${of} ${q}`),
      onPartDone: (_i, o) => ended.push(`${o.state}: ${o.result?.text}`),
    });
    expect(begun).toEqual(['1/2 Set an alarm for 7', '2/2 Text Sam I am late']);
    expect(ended).toEqual(['done: Alarm set for 07:00.', 'done: Text to Sam: I am late.']);
    expect(r.text).toBe('Alarm set for 07:00.\nText to Sam: I am late.');
    expect(r.parts?.map((x) => x.question)).toEqual(two);
    // Each part is sorted on its own words alone (the split pass wrote it whole: no pass on
    // whether it replies to the part before); the second's arguments read the first and its result.
    expect(mockDecide.mock.calls.map((c) => c[0])).toEqual([`${two[0]} and ${two[1]}`, ...two]);
    expect(mockDecide.mock.calls[1][1].previous).toBeUndefined();
    expect(mockDecide.mock.calls[2][1].previous).toBeUndefined();
    expect(mockFillCtx.at(-1)?.previous).toEqual({ q: two[0], a: 'Alarm set for 07:00.' });
    // A part is never split again.
    expect(mockSplit).toHaveBeenCalledTimes(1);
  });

  it('asks for the parts even when the planner says it is one request, so none is left behind', async () => {
    mockPlan.mockResolvedValueOnce({ plan: null, ms: 0, reply: '1' });
    asTwo();
    sortedSeveral();
    mockRunTool
      .mockResolvedValueOnce({ kind: 'reply', text: 'Alarm set for 07:00.' })
      .mockResolvedValueOnce({ kind: 'reply', text: 'Text to Sam: I am late.' });
    const r = await answer(`${two[0]} and ${two[1]}`, null, () => {});
    expect(mockSplit).toHaveBeenCalledTimes(1);
    expect(r.text).toBe('Alarm set for 07:00.\nText to Sam: I am late.');
  });

  it('with the real task host: parts run as requests of their own and the task ends, no hang', async () => {
    setTasksOn(true);
    try {
      mockPlan.mockResolvedValueOnce({ plan: null, ms: 0, reply: '1' });
      asTwo();
      sortedSeveral();
      mockRunTool
        .mockResolvedValueOnce({ kind: 'reply', text: 'Alarm set for 07:00.' })
        .mockResolvedValueOnce({ kind: 'reply', text: 'Text to Sam: I am late.' });
      const r = await answer(`${two[0]} and ${two[1]}`, null, () => {});
      expect(r.task).toBeDefined();
      // The step holds the model's slot and asks as a request: it must not wait for itself.
      await Promise.race([
        drained(),
        new Promise((_, no) => setTimeout(() => no(new Error('the task hung')), 5000)),
      ]);
      expect(mockRunTool).toHaveBeenCalledTimes(2);
    } finally {
      resetTasksForTest();
      setTasksOn(false);
    }
  });

  it('a part that fails is said, and the other still runs', async () => {
    asTwo();
    sortedSeveral();
    mockLocation.mockRejectedValueOnce(new Error('boom'));
    mockRunTool
      .mockResolvedValueOnce({ kind: 'rules', text: 'x' })
      .mockResolvedValueOnce({ kind: 'reply', text: 'Text to Sam: I am late.' });
    mockRemember.mockRejectedValueOnce(new Error('disk full'));
    mockAskLlm.mockRejectedValueOnce(new Error('LiteRT task failed'));
    const r = await answer(`${two[0]} and ${two[1]}`, null, () => {});
    expect(r.parts?.map((x) => x.state)).toEqual(['failed', 'done']);
    expect(r.text).toBe("I couldn't do this part: “Set an alarm for 7”.\nText to Sam: I am late.");
  });

  it('one word from the sorter: never split; nor an attached file or a part itself', async () => {
    sortedAs('show_saved');
    mockRunTool.mockResolvedValue({ kind: 'reply', text: 'ok' });
    await answer('Show me the people and the facts you saved', null, () => {});
    expect(mockSplit).not.toHaveBeenCalled();
    mockDecide.mockResolvedValue({
      decision: { kind: 'do', tool: 'show_saved' },
      ms: 0,
      reply: 'show_saved, call',
      several: true,
    });
    await answer('What is this and where is it from?', null, () => {}, { attached: true });
    await answer('one part', null, () => {}, { part: {} });
    expect(mockSplit).not.toHaveBeenCalled();
  });

  it('with a file attached, the sorter is not first asked whether it replies to the last exchange', async () => {
    // One model pass less before each question about a sheet (20–36 s, phone vc17).
    sortedAs('help');
    mockRunTool.mockResolvedValue({ kind: 'answer', about: 'controls' });
    await answer('What happens if I hold down the mic button?', null, () => {});
    await answer('And the Send button?', null, () => {});
    expect(mockDecide.mock.calls.at(-1)![1].previous).toBeDefined();
    mockDecide.mockResolvedValue({ decision: { kind: 'answer' }, ms: 0, reply: 'answer' });
    const r = await answer('What is the total quantity?', null, () => {}, { attached: true });
    expect(r.notTool).toBe(true);
    expect(mockDecide.mock.calls.at(-1)![1]).toMatchObject({ file: true, previous: undefined });
  });

  it("a question about my own life with a file attached gets the file's matches beside the notes", async () => {
    mockDecide.mockResolvedValue({
      decision: { kind: 'answer', memory: true },
      ms: 0,
      reply: 'memory',
    });
    const part =
      'From the attached file "walk.mp4" (the parts that best match the question).\n[0:52] Speaker 1: call Priya at 5\n\n';
    const fileMatches = jest.fn(() => part);
    await answer('When is Priya mentioned?', null, () => {}, { attached: true, fileMatches });
    expect(fileMatches).toHaveBeenCalledWith('When is Priya mentioned?');
    expect(lastPrompt()).toContain(part);
    // The file answers it, so the prompt never says nothing is kept.
    expect(lastPrompt()).not.toMatch(/nothing (is )?(kept|saved)/i);
  });

  it('with a file docked, a request sorted as my own life is answered plainly and the file stays', async () => {
    mockDecide.mockResolvedValue({
      decision: { kind: 'answer', memory: true },
      ms: 0,
      reply: 'memory',
    });
    const r = await answer('When is Priya mentioned?', null, () => {}, { attached: true });
    // Answered here (not handed back to be read from the file), and nothing asks to undock it.
    expect(r.notTool).toBeUndefined();
    expect(Object.keys(mockDecide.mock.calls.at(-1)![1])).not.toContain('onLeftFile');
    // The next question is still sorted with the file attached and goes to it.
    mockDecide.mockResolvedValue({ decision: { kind: 'answer' }, ms: 0, reply: 'answer' });
    const next = await answer('What does the sign at the end say?', null, () => {}, {
      attached: true,
    });
    expect(next.notTool).toBe(true);
    expect(mockDecide.mock.calls.at(-1)![1]).toMatchObject({ file: true });
    // A web pick for a question that reads general ("who do I pay?" about a letter) still reads the file.
    mockDecide.mockResolvedValue({ decision: { kind: 'lookup' }, ms: 0, reply: 'lookup' });
    const web = await answer('Who do I pay?', null, () => {}, { attached: true });
    expect(web.notTool).toBe(true);
  });

  describe('a question while a file stays attached is read beside the file', () => {
    const fileGist = () => ({ name: 'club.pdf', begins: 'Rules of the club.', near: '' });
    const docked = { attached: true, fileGist };
    beforeEach(() => {
      mockAbout.mockReset();
      mockDecide.mockResolvedValue({ decision: { kind: 'answer' }, ms: 0, reply: 'answer' });
    });

    it('nothing to do with it: sorted and answered as with no file, by whichever sort', async () => {
      for (const kind of ['answer', 'lookup']) {
        mockDecide.mockClear();
        mockDecide.mockResolvedValueOnce({ decision: { kind }, ms: 0, reply: kind });
        mockAbout.mockResolvedValue(false);
        const r = await answer('Why do cats purr?', null, () => {}, docked);
        expect(r.notTool).toBeUndefined();
        expect(r.text).toBe('model answer');
        expect(mockDecide.mock.calls.map((c) => c[1].file)).toEqual([true, false]);
      }
    });

    it('about it, or no clear word: the file is read, and nothing is sorted twice', async () => {
      for (const about of [true, null]) {
        mockDecide.mockClear();
        mockAbout.mockResolvedValue(about);
        const r = await answer('Who signs it?', null, () => {}, docked);
        expect(r.notTool).toBe(true);
        expect(mockDecide).toHaveBeenCalledTimes(1);
      }
      mockAbout.mockRejectedValue(new Error('model failed'));
      expect((await answer('Who signs it?', null, () => {}, docked)).notTool).toBe(true);
    });

    it('sorted as my own life, but about the file: read from the file', async () => {
      const mine = { decision: { kind: 'answer', memory: true }, ms: 0, reply: 'memory' };
      mockDecide.mockResolvedValue(mine);
      mockAbout.mockResolvedValue(true);
      expect((await answer('Where do I leave it?', null, () => {}, docked)).notTool).toBe(true);
      mockAbout.mockResolvedValue(false);
      const r = await answer('Where did I park?', null, () => {}, docked);
      expect(r.notTool).toBeUndefined();
    });

    it('sent with this very message, or a tool picked: not asked', async () => {
      const now = { ...docked, attachedNow: true };
      expect((await answer('Why is that?', null, () => {}, now)).notTool).toBe(true);
      sortedAs('timer');
      mockRunTool.mockResolvedValue({ kind: 'reply', text: 'Timer set.' });
      await answer('Set a timer', null, () => {}, docked);
      expect(mockAbout).not.toHaveBeenCalled();
    });

    it('is told what was said last: a question the file answered, or the chat', async () => {
      startNewChat();
      mockAbout.mockResolvedValue(true);
      await answer('What does it cost?', null, () => {}, docked);
      expect(mockAbout.mock.calls.at(-1)![2]).toBeUndefined();
      mockAbout.mockResolvedValue(false);
      await answer('Where is Norway?', null, () => {}, docked);
      expect(mockAbout.mock.calls.at(-1)![2]).toMatchObject({ q: 'What does it cost?' });
      await answer('And its capital?', null, () => {}, docked);
      expect(mockAbout.mock.calls.at(-1)![2]).toMatchObject({
        q: 'Where is Norway?',
        a: 'model answer',
      });
    });
  });

  it('a file found earlier is not offered while a file is docked: "this file" is the docked one', async () => {
    rememberFound({
      kind: 'file',
      ref: 'content://x',
      name: 'invoice.txt',
      library: false,
      at: Date.now(),
    });
    mockDecide.mockResolvedValue({ decision: { kind: 'answer' }, ms: 0, reply: 'answer' });
    await answer('What is in this file?', null, () => {}, { attached: true });
    expect(mockDecide.mock.calls.at(-1)![1].device.found).toBe(false);
    await answer('Share that file', null, () => {});
    expect(mockDecide.mock.calls.at(-1)![1].device.found).toBe(true);
    rememberFound(null);
  });

  it('said to be one thing after all, it runs as the sorter first read it', async () => {
    mockDecide.mockResolvedValue({
      decision: { kind: 'do', tool: 'timer' },
      ms: 0,
      reply: 'timer, call',
      several: true,
    });
    mockRunTool.mockResolvedValue({ kind: 'reply', text: 'Timer set: pasta.' });
    const r = await answer('Start a 15 minute timer and call it pasta', null, () => {});
    expect(mockSplit).toHaveBeenCalledTimes(1);
    expect(r.text).toBe('Timer set: pasta.');
    expect(r.parts).toBeUndefined();
  });
});

describe('a web search with Online off', () => {
  it('the model asks for the web itself: the Approve card, where to go Online, in one sentence', async () => {
    mockDecide.mockResolvedValue({ decision: { kind: 'lookup' }, ms: 0, reply: 'lookup' });
    mockOffAsked = true;
    try {
      const r = await answer("Search the web for today's news", null, () => {});
      // The same Approve card as the weather's ("Just this once" / "Always allow online").
      expect(r.text).toBe(
        'That needs the internet, and Online lookup is off. Tap Approve below to turn it on.',
      );
      expect(r.webLink).toBe(true);
    } finally {
      mockOffAsked = false;
    }
  });

  it('sorted as a lookup but answerable on the phone: answered there, no card (Pixel 5 noise tests)', async () => {
    mockDecide.mockResolvedValue({ decision: { kind: 'lookup' }, ms: 0, reply: 'lookup' });
    const r = await answer('How many legs does a spider have?', null, () => {});
    expect(r.text).not.toMatch(/Online lookup is off/);
    expect(mockAskLlm).toHaveBeenCalled();
  });

  it('the model not sure after a plain answer gets the same Approve card', async () => {
    mockDecide.mockResolvedValue({ decision: { kind: 'answer' }, ms: 0, reply: 'answer' });
    mockOffAsked = true;
    try {
      const r = await answer('Who won the Penny Crane Award in 2014?', null, () => {});
      expect(r.text).toBe(
        'That needs the internet, and Online lookup is off. Tap Approve below to turn it on.',
      );
      expect(r.webLink).toBe(true);
    } finally {
      mockOffAsked = false;
    }
  });
});

describe('Off the record (phone, vc13: asked again in it, "I have no access to that")', () => {
  beforeEach(() => {
    mockDecide.mockResolvedValue({ decision: { kind: 'answer' }, ms: 0, reply: 'answer' });
  });
  type Opts = { keepHistory: boolean; offRecord: boolean; turns?: { text: string }[] };
  const opts = () => mockAskLlm.mock.calls.at(-1)![3] as Opts;

  it('says only saving is off, and a fresh off-the-record chat starts with what was said in it', async () => {
    await answer('My test locker code is 4321', null, () => {}, { offTheRecord: true });
    expect(lastPrompt()).toMatch(/^Off the record: nothing from this chat is saved/);
    expect(opts()).toMatchObject({ offRecord: true, keepHistory: false });
    // A main-chat turn in between (a routine's run) closes the model's off-the-record chat.
    await answer('What time is it in Tokyo?', null, () => {});
    await answer("What's my locker code?", null, () => {}, { offTheRecord: true });
    expect(opts()).toMatchObject({ offRecord: true, keepHistory: false });
    expect(opts().turns!.map((t) => t.text)).toEqual(
      expect.arrayContaining([
        expect.stringMatching(/My test locker code is 4321/),
        'model answer',
      ]),
    );
    expect(mockRemember).not.toHaveBeenCalledWith(
      expect.stringMatching(/locker/),
      expect.anything(),
    );
  });
});

it('where it was asked from goes into the answer, never the question', async () => {
  sortedAs('help');
  mockRunTool.mockResolvedValue({ kind: 'answer', about: 'settings', setting: 'keep_video' });
  await answer(
    'About the “Keep video for” setting (keep_video): What does this do?',
    null,
    () => {},
    {
      where:
        'The user asked this in Settings › Storage, where the “Keep video for” setting is on screen.',
    },
  );
  expect(lastPrompt()).toMatch(
    /^ABOUT-THIS-APP settings keep_video\nThe user asked this in Settings › Storage/,
  );
  expect(mockDecide.mock.calls.at(-1)![0]).not.toMatch(/Settings › Storage/);
});

it('"Ask about this" on a setting: a typed question sent to a plain answer keeps it (phone, vc16)', async () => {
  mockDecide.mockResolvedValue({ decision: { kind: 'answer' }, ms: 0, reply: 'A' });
  mockRecall.mockClear();
  await answer('About the “Keep video for” setting (keep_video): is it safe?', null, () => {}, {
    where:
      'The user asked this in Settings › Storage, where the “Keep video for” setting is on screen.',
    setting: 'keep_video',
  });
  expect(lastPrompt()).toMatch(/^ABOUT-THIS-APP settings keep_video\nThe user asked this in/);
  // In place of memory: nothing recalled pulls the answer away (no photo to ask for).
  expect(mockRecall).not.toHaveBeenCalled();
  // A setting the model named itself stays.
  sortedAs('help');
  mockRunTool.mockResolvedValue({ kind: 'answer', about: 'settings', setting: 'online_lookup' });
  await answer(
    'About the “Keep video for” setting (keep_video): compare it with online lookup',
    null,
    () => {},
    { setting: 'keep_video' },
  );
  expect(lastPrompt()).toMatch(/^ABOUT-THIS-APP settings online_lookup\n/);
});

it('memory wanted and nothing kept about it: said plainly, not "no access" (phone, vc16)', async () => {
  mockDecide.mockResolvedValue({ decision: { kind: 'answer', memory: true }, ms: 0, reply: 'M' });
  mockMoments = [];
  try {
    await answer('What is my test locker code?', null, () => {});
    expect(lastPrompt()).toMatch(/^Nothing kept on this phone is about this\./);
    // Something kept: the notes go in, then a line for when none of them is about it (phone,
    // vc17: unrelated notes in, and the reply was "I do not have access…").
    mockMoments = UNRELATED;
    await answer('What is my test locker code?', null, () => {});
    expect(lastPrompt()).not.toMatch(/Nothing kept/);
    expect(lastPrompt()).toContain(`UNRELATED-NOTE about the garden\n\n${NOTES_MAY_MISS}`);
    // Memory not wanted: no line either.
    mockMoments = [];
    mockDecide.mockResolvedValue({ decision: { kind: 'answer' }, ms: 0, reply: 'A' });
    await answer('What is the capital of Peru?', null, () => {});
    expect(lastPrompt()).not.toMatch(/Nothing kept/);
    expect(lastPrompt()).not.toContain(NOTES_MAY_MISS);
  } finally {
    mockMoments = UNRELATED;
  }
});

it('a fact forgotten lately: the answer is told something is gone, never what (phone, vc17)', async () => {
  mockDecide.mockResolvedValue({ decision: { kind: 'answer' }, ms: 0, reply: 'A' });
  await answer('When is my dentist?', null, () => {});
  expect(lastPrompt()).not.toContain(FORGOTTEN_NOTE);
  noteForgotten(Date.now());
  // Whatever the sorter said: here a plain answer, with no memory searched.
  await answer('When is my dentist?', null, () => {});
  expect(lastPrompt()).toContain(FORGOTTEN_NOTE);
  // An hour on, no longer.
  noteForgotten(Date.now() - FORGOTTEN_NOTE_MS);
  await answer('When is my dentist?', null, () => {});
  expect(lastPrompt()).not.toContain(FORGOTTEN_NOTE);
});

it('a confirmation card waiting: the sorter reads its words and the yes goes to it (phone, vc18)', async () => {
  const words = 'Delete 1 reminder: “water the test plants”? This can’t be undone.';
  beginRequest('Delete the reminder to water the test plants');
  continueAfter({
    key: 'reminders-delete',
    text: words,
    label: 'Delete',
    approval: true,
    noRerun: true,
    byVoice: true,
    run: async () => true,
  });
  endRequest();
  // The card's yes comes filled from the sorter's step (decide.ts cardAnswer).
  mockDecide.mockResolvedValue({
    decision: { kind: 'do', tool: 'card', args: { do: 'yes' } },
    ms: 0,
    reply: 'card',
  });
  mockRunTool.mockResolvedValue({ kind: 'reply', text: 'Deleted 1 reminder.' });
  const r = await answer('Yes.', null, () => {});
  expect(mockDecide.mock.calls[0][1]).toMatchObject({
    card: {
      text: words,
      question: 'Delete the reminder to water the test plants',
      // Its buttons as shown: the card pass asks which one the reply chooses.
      yes: 'Delete',
      no: 'Cancel',
    },
  });
  expect(mockRunTool.mock.calls[0].slice(0, 2)).toEqual(['card', { do: 'yes' }]);
  expect(r.text).toBe('Deleted 1 reminder.');
  // No card on screen (a new chat takes it away): nothing about one goes to the sorter.
  startNewChat(0);
  mockDecide.mockClear();
  await answer('Yes.', null, () => {});
  expect(mockDecide.mock.calls[0][1]).not.toHaveProperty('card');
});

it('a card that came after the last answered exchange: that exchange is not read with the yes', async () => {
  type Opts = { previous?: unknown; card?: { text: string } };
  startNewChat();
  mockDecide.mockResolvedValue({ decision: { kind: 'answer' }, ms: 0, reply: 'answer' });
  await answer('Who wrote Dracula?', null, () => {});
  await answer('And when?', null, () => {});
  expect((mockDecide.mock.calls[1][1] as Opts).previous).toMatchObject({ q: 'Who wrote Dracula?' });
  beginRequest('Delete the reminder to water the test plants');
  continueAfter({
    key: 'reminders-delete',
    text: 'Delete it?',
    label: 'Delete',
    noRerun: true,
    byVoice: true,
    run: async () => true,
  });
  endRequest();
  jest.advanceTimersByTime(1000);
  await answer('Yes.', null, () => {});
  const last = mockDecide.mock.calls.at(-1)![1] as Opts;
  expect(last.card?.text).toBe('Delete it?');
  expect(last.previous).toBeUndefined();
});
