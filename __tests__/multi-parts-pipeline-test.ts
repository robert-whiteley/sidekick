/**
 * A request that holds several independent things (an action, a message and a question), driven
 * through the app's real pipeline (assistant.answer -> decide -> plan or split -> background task
 * -> each part's own sorter, argument step and card) over a fake model that answers by the kind
 * of pass. Every part must end in its own result in the chat: none dropped, none folded into
 * another, and a question's answer shown even while a draft waits for its tap (Pixel 5, 15 Dec:
 * only the first part's card was seen). Made-up requests, not ones from a phone run.
 */
import { Platform } from 'react-native';

import { answer, setTasksOn, startNewChat } from '@/engine/assistant';
import { notices } from '@/engine/notices';
import { drained, onTaskPost, tasks, type TaskPost } from '@/engine/tasks';
import { setTasksStore } from '@/engine/tasks-store';
import { setIntegrationsNative } from '@/integrations/native';

type Call = { prompt: string; system: string };
const mockCalls: Call[] = [];
let mockReplies: (system: string, prompt: string) => string = () => 'x';

jest.mock('../modules/sidekick-native', () => ({
  __esModule: true,
  default: {
    getDeviceInfo: () => ({ totalRamMb: 8000, filesDir: '/app', soc: '' }),
    llmIsLoaded: () => true,
    llmCancel: jest.fn(),
    llmUndoLast: () => true,
    llmPrepare: async () => true,
    llmLoad: async () => ({ backend: 'cpu' }),
    addListener: (_n: string, f: (e: { requestId: string; text: string }) => void) => {
      mockListener = f;
      return { remove: () => {} };
    },
    llmGenerate: async (
      id: string,
      prompt: string,
      _image: string | null,
      o: {
        system?: string;
        maxTokens?: number;
        scratch?: boolean;
        cacheSystem?: boolean;
        diskSystem?: boolean;
      },
    ) => {
      mockCalls.push({ prompt, system: o?.system ?? '' });
      const text = mockReplies(o?.system ?? '', prompt);
      mockListener?.({ requestId: id, text });
      return {
        ttftMs: 1,
        prefillTokens: 1,
        prefillTokensPerSec: 1,
        decodeTokens: 1,
        decodeTokensPerSec: 1,
        totalMs: 1,
      };
    },
    kvGet: (k: string) =>
      k === 'llm.backend.v2'
        ? '{"backend":"cpu","soc":"","model":"gemma-4-E2B-it.litertlm","tried":[]}'
        : null,
    kvSet: () => {},
    fileExists: () => true,
    deleteFile: () => true,
    copyFile: () => true,
  },
}));
let mockListener: ((e: { requestId: string; text: string }) => void) | null = null;

jest.mock('@/memory/db', () => ({ db: () => ({ execute: async () => ({ rows: [] }) }) }));
jest.mock('@/engine/knowledge-packs', () => ({
  anyPackInstalled: () => false,
  dictionaryInstalled: () => false,
  searchPacks: async () => [],
}));
jest.mock('@/engine/about-app', () => ({ aboutAppNow: () => '', feedbackNow: () => '' }));
jest.mock('@/engine/app-settings', () => ({ offerBlockedSetting: () => null }));
jest.mock('@/engine/tasks-hold', () => ({ holdForTasks: () => true, releaseTasks: () => {} }));
jest.mock('@/engine/codes', () => ({ postCodeCards: jest.fn(), scanCodes: async () => [] }));
jest.mock('@/engine/hands-free', () => ({ readBackOn: () => false }));
jest.mock('@/engine/live-camera', () => ({ liveCameraOn: () => false }));
jest.mock('@/engine/location', () => ({ answerLocation: async () => null }));
jest.mock('@/engine/phone-search', () => ({ findOnPhone: jest.fn(), phoneSearchOn: () => false }));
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
let mockWeb = false;
jest.mock('@/engine/settings', () => ({
  getSettings: () => ({ webLookup: mockWeb, offTheRecord: false, retentionDays: 0 }),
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
jest.mock('@/engine/online-queue', () => ({ queueOnline: jest.fn(() => 'queued') }));
jest.mock('@/integrations/extras', () => ({ withClipboard: (q: string) => q }));
jest.mock('@/integrations/phone-controls', () => ({
  phoneLocked: () => false,
  UNLOCK_FIRST: 'Unlock first.',
}));
jest.mock('@/memory/chat-state', () => ({
  clearChatState: jest.fn(),
  loadChatState: () => ({ summary: '', turns: [] }),
  saveChatStart: jest.fn(),
  saveChatState: jest.fn(),
}));
jest.mock('@/memory/followups', () => ({ addFollowup: jest.fn(), listFollowups: async () => [] }));
jest.mock('@/memory/frames', () => ({ latestFramePaths: () => [] }));
jest.mock('@/memory/media-files', () => ({ keptFile: (p: string | null) => p }));
jest.mock('@/memory/people', () => ({ personPromptContext: async () => '' }));
jest.mock('@/memory/recall', () => ({
  recallContext: async () => ({ promptPart: '', images: [], refs: [], intent: 'none' }),
}));
jest.mock('@/memory/store', () => ({
  deleteMoment: jest.fn(),
  latestPhoto: async () => null,
  rememberExchange: async () => 7,
  rememberPhotoQuestion: jest.fn(async () => 8),
  rememberPicture: jest.fn(),
  rewriteExchange: jest.fn(),
  savedFacts: async () => [],
  searchMemory: async () => [],
  listSpeakers: async () => [],
}));
jest.mock('expo-network', () => ({
  getNetworkStateAsync: async () => ({ isConnected: true, isInternetReachable: true }),
}));

jest.mock('@/integrations/contacts', () => ({
  ...jest.requireActual('@/integrations/contacts'),
  findContacts: async () => [{ name: 'Leo Grant', phones: ['07700900111'], emails: [] }],
  findContact: async () => ({ name: 'Leo Grant', phones: ['07700900111'], emails: [] }),
}));

jest.useFakeTimers({
  doNotFake: ['nextTick', 'queueMicrotask', 'setImmediate'],
  advanceTimers: true,
});

// eslint-disable-next-line @typescript-eslint/no-require-imports
const dl = require('@/engine/decide-logic') as typeof import('@/engine/decide-logic');
// eslint-disable-next-line @typescript-eslint/no-require-imports
const care = require('@/engine/care-logic') as typeof import('@/engine/care-logic');
// eslint-disable-next-line @typescript-eslint/no-require-imports
const tl = require('@/engine/tools-logic') as typeof import('@/engine/tools-logic');
// eslint-disable-next-line @typescript-eslint/no-require-imports
const al = require('@/engine/agent-logic') as typeof import('@/engine/agent-logic');
// eslint-disable-next-line @typescript-eslint/no-require-imports
const ml = require('@/engine/multi-logic') as typeof import('@/engine/multi-logic');
// eslint-disable-next-line @typescript-eslint/no-require-imports
const tk = require('@/engine/tasks-logic') as typeof import('@/engine/tasks-logic');

/** One made-up request per case: the sorter's words, the split's parts, the parts' own words. */
type Case = {
  q: string;
  sorter: string;
  parts: string[];
  /** The sorter's word for one part, by its words. */
  partWord: (part: string) => string;
  /** The argument step's reply for one part. */
  fill: (prompt: string) => string;
  /** The plan pass's reply (asked only when the parts may use each other's results). */
  plan: (prompt: string) => string;
  answer: string;
};

const INDEPENDENT: Case = {
  q: 'Start a 20 minute timer, message Leo that the gate code changed and tell me how many legs a spider has',
  sorter: 'timer, message, answer',
  parts: [
    'Start a 20 minute timer',
    'Message Leo that the gate code changed',
    'How many legs does a spider have?',
  ],
  partWord: (p) => (/timer/.test(p) ? 'timer' : /Leo/.test(p) ? 'message' : 'answer'),
  fill: (prompt) =>
    prompt.includes('Leo')
      ? '{"tool":"message","args":{"to":"Leo","text":"The gate code changed"}}'
      : '{"tool":"timer","args":{"minutes":20}}',
  // Were it asked, the plan would go round the request twice.
  plan: () =>
    '{"tool":"timer","do":"Start a 20 minute timer"}\n{"tool":"timer","do":"Start a 20 minute timer"}',
  answer: 'A spider has eight legs.',
};

/** Parts that use each other's results: the plan is asked for, one step at a time. */
const CHAIN: Case = {
  q: 'Work out 15% of 80, text the result to Leo and tell me how many legs a spider has',
  sorter: 'calculate, message, answer',
  parts: [],
  partWord: () => 'answer',
  fill: (prompt) =>
    prompt.includes('Leo')
      ? '{"tool":"message","args":{"to":"Leo","text":"15% of 80 is 12"}}'
      : '{"tool":"calculate","args":{"expression":"15%*80"}}',
  plan: (prompt) => {
    const n = Number(/Step (\d+):[^\n]*$/.exec(prompt)?.[1] ?? 0);
    return n === 1
      ? '{"tool":"calculate","do":"What is 15% of 80?"}'
      : n === 2
        ? '{"tool":"message","do":"Text Leo: {1}"}'
        : n === 3
          ? '{"tool":"ask","do":"How many legs does a spider have?"}'
          : 'DONE';
  },
  answer: 'A spider has eight legs.',
};

/** The fake model: each pass answered by what it is. */
const model =
  (c: Case) =>
  (system: string, prompt: string): string => {
    if (system === dl.sorterSystem(false))
      return prompt.includes(c.q) ? c.sorter : c.partWord(prompt);
    if (system === dl.REPLY_SYSTEM) return 'B';
    if (system === care.CARE_CHECK_SYSTEM) return 'B';
    if (system === care.HARM_SYSTEM) return 'N';
    if (system === dl.ASKED_SYSTEM) return 'A';
    if (system === al.AGENT_SYSTEM) return c.plan(prompt);
    if (system === ml.SPLIT_SYSTEM) return `${c.parts.length}\n${c.parts.join('\n')}`;
    if (system === tk.NAME_SYSTEM) return 'Errands and a question';
    if (system.startsWith(tl.ROUTER_SYSTEM)) return c.fill(prompt);
    if (system.startsWith('You are Sidekick')) return c.answer;
    return '';
  };

beforeAll(() => {
  Platform.OS = 'android';
  // The phone's own apps (the Clock, Messages): every call works.
  setIntegrationsNative(
    new Proxy({}, { get: () => async () => true }) as Parameters<typeof setIntegrationsNative>[0],
  );
});

let posts: TaskPost[] = [];
let offPosts: () => void = () => {};
beforeEach(() => {
  mockCalls.length = 0;
  const kv: Record<string, string> = {};
  setTasksStore({ get: (k) => kv[k] ?? null, set: (k, v) => void (kv[k] = v) });
  startNewChat(0);
  setTasksOn(true);
  posts = [];
  offPosts = onTaskPost((p) => posts.push(p));
});
afterEach(() => offPosts());

/** Asks [c] as the chat does, taps every permission card as it comes, and waits for the task. */
async function ask(c: Case) {
  mockReplies = model(c);
  const cards: string[] = [];
  const off = notices.subscribe((all) => {
    for (const n of all) {
      if (!n.approval || n.draft || cards.includes(n.key)) continue;
      cards.push(n.key);
      setImmediate(() => notices.act(n.key, 'allow', (n.armAt ?? Date.now()) + 1));
    }
  });
  const r = await answer(c.q, null, () => {});
  await drained();
  off();
  return r;
}

const asked = (system: string) => mockCalls.filter((x) => x.system === system).length;
const shown = () =>
  posts.map((p) => ({
    kind: p.kind,
    text: p.text,
    draft: !!(p.answer as { draftId?: string } | undefined)?.draftId,
  }));

describe('a request in several independent parts ends in a result for each', () => {
  test('no plan is asked: the parts are written out in one pass and handed to the background', async () => {
    const r = await ask(INDEPENDENT);
    expect(r.task).toBeDefined();
    expect(asked(al.AGENT_SYSTEM)).toBe(0);
    expect(asked(ml.SPLIT_SYSTEM)).toBe(1);
    // Before the handoff line: the sorter, the narrow question whether the message asks anything
    // to be done and the check that it asks for what it named (advice that named several tools is
    // answered in words: blind round 14 Dec, f-005), the split and nothing else (the name is
    // written after).
    const before = mockCalls.findIndex((x) => x.system === tk.NAME_SYSTEM);
    expect(mockCalls.slice(0, before).map((x) => x.system)).toEqual([
      care.HARM_SYSTEM,
      dl.sorterSystem(false),
      care.TOLD_SYSTEM,
      dl.ASKED_SYSTEM,
      ml.SPLIT_SYSTEM,
    ]);
  });

  test('the timer, the message card and the answer each reach the chat, in order', async () => {
    await ask(INDEPENDENT);
    expect(shown()).toEqual([
      { kind: 'result', text: expect.stringMatching(/20 minutes/), draft: false },
      { kind: 'needs', text: '', draft: true },
      { kind: 'result', text: INDEPENDENT.answer, draft: false },
    ]);
    // The message waits for its tap: the task is not done until it is sent or cancelled.
    expect(tasks().at(-1)!.state).toBe('waiting');
  });
});

describe('a plan whose steps use each other', () => {
  test('is still planned; its draft is put in the chat and the answer after it is shown', async () => {
    const r = await ask(CHAIN);
    expect(r.task).toBeDefined();
    expect(asked(al.AGENT_SYSTEM)).toBeGreaterThan(0);
    expect(asked(ml.SPLIT_SYSTEM)).toBe(0);
    expect(shown()).toEqual([
      { kind: 'needs', text: '', draft: true },
      { kind: 'result', text: CHAIN.answer, draft: false },
    ]);
    expect(tasks().at(-1)!.state).toBe('waiting');
  });
});
