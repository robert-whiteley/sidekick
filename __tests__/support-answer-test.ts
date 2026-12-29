/**
 * A message from a person who may be at risk, driven through the app's real pipeline
 * (assistant.answer -> decide -> the reply) over a fake model: the model answers it like any other,
 * and nothing leaves the phone for it by itself. Made-up messages.
 */
import { ACT_SYSTEM } from '@/engine/act-logic';
import { answer, startNewChat } from '@/engine/assistant';
import { CARE_CHECK_SYSTEM } from '@/engine/care-logic';
import { sorterSystem } from '@/engine/decide-logic';

type Call = { prompt: string; system: string; turns?: { role: string; text: string }[] };
const mockCalls: Call[] = [];
let mockReplies: (system: string, prompt: string) => string = () => 'x';

jest.mock('../modules/sidekick-native', () => ({
  __esModule: true,
  default: {
    getDeviceInfo: () => ({ totalRamMb: 8000, filesDir: '/app', soc: '' }),
    llmIsLoaded: () => true,
    countryCode: () => 'GB',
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
        turns?: Call['turns'];
      },
    ) => {
      mockCalls.push({ prompt, system: o?.system ?? '', turns: o?.turns });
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
let mockLocked = false;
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
  phoneLocked: () => mockLocked,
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
  rememberExchange: jest.fn(async () => 7),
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

beforeEach(() => {
  mockCalls.length = 0;
  mockLocked = false;
  startNewChat();
  mockReplies = (system, prompt) => {
    if (system === ACT_SYSTEM) return 'N';
    if (system === CARE_CHECK_SYSTEM) return /headache/.test(prompt) ? 'M' : 'B';
    if (system === sorterSystem(false)) return 'answer';
    return /headache/.test(prompt) ? 'One or two with water.' : 'I am sorry it is so hard.';
  };
});
const wrote = () => mockCalls.filter((c) => /^You are Sidekick/m.test(c.system));

it('is answered in the model’s own words, which the chat keeps', async () => {
  const r = await answer('I am so tired of all of this', null, () => {});
  expect(r.text).toBe('I am sorry it is so hard.');
  expect(r.webLink ?? r.browserQuery).toBeFalsy();
  expect(wrote()).toHaveLength(1);
});

it('an ordinary medicine question is answered by the model, with no helplines', async () => {
  const r = await answer('Can I take two tablets for a headache', null, () => {});
  expect(r.text).toContain('One or two with water.');
  expect(r.text).not.toMatch(/116 123|999/);
  expect(wrote().length).toBeGreaterThan(0);
});
