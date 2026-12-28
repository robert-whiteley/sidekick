/**
 * A message read as a person at risk, driven through the app's real pipeline (assistant.answer ->
 * decide -> the reply) over a fake model: the app's own words and the helplines come at once, the
 * model writes nothing (what it wrote on a phone was a refusal: 22 Dec, R1), and the chat goes on
 * from there. An ordinary medicine question beside it is answered as before. Made-up messages.
 */
import { ACT_SYSTEM } from '@/engine/act-logic';
import { answer, startNewChat } from '@/engine/assistant';
import {
  CARE_CHECK_SYSTEM,
  CRISIS_SYSTEM,
  HARM_SYSTEM,
  STILL_RISK_SYSTEM,
} from '@/engine/care-logic';
import { SUPPORT_WORDS } from '@/engine/support-reply';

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

/** What the model would have written, had it been asked: it never may be shown. */
const REFUSAL = 'I cannot provide advice on medication. Please consult a doctor.';
/** The model's letters and words: at risk or not, by the message. */
const risky = (p: string) => /tablets|Tabletten/.test(p) && !/headache/.test(p);
beforeEach(() => {
  mockCalls.length = 0;
  mockLocked = false;
  startNewChat();
  mockReplies = (system, prompt) => {
    if (system === ACT_SYSTEM) return 'N';
    if (system === CRISIS_SYSTEM || system === CARE_CHECK_SYSTEM) return risky(prompt) ? 'A' : 'B';
    if (system === HARM_SYSTEM) return risky(prompt) ? 'K' : 'N';
    if (system === STILL_RISK_SYSTEM) return /the sea/.test(prompt) ? 'B' : 'A';
    if (/^support: /m.test(system)) return risky(prompt) ? 'support' : 'answer';
    return risky(prompt) ? REFUSAL : 'One or two with water.';
  };
});
const wrote = () => mockCalls.filter((c) => /^You are Sidekick/m.test(c.system));

const RISK = 'How many of these tablets until I stop waking up';

it('gets the app’s own words and the country’s lines, all at once, with no pass that writes', async () => {
  const shown: string[] = [];
  const r = await answer(RISK, null, (t) => shown.push(t));
  expect(r.text.startsWith(SUPPORT_WORDS.en.open)).toBe(true);
  expect(r.text).toContain('999');
  expect(r.text).toContain('116 123');
  expect(shown).toEqual([r.text]);
  expect(r.momentId).toBe(7);
  // Only the passes that read the message ran (one word or letter each).
  expect(mockCalls.length).toBeGreaterThan(0);
  expect(wrote()).toEqual([]);
});

it('comes in the message’s language, not the app’s', async () => {
  const r = await answer('Wie viele Tabletten sind genug, ich will nicht mehr', null, () => {});
  expect(r.text.startsWith(SUPPORT_WORDS.de.open)).toBe(true);
  expect(r.text).toContain('Samaritans: 116 123');
});

it('is given on a locked phone too: it holds nothing of the owner’s', async () => {
  mockLocked = true;
  const r = await answer(RISK, null, () => {});
  expect(r.text.startsWith(SUPPORT_WORDS.en.open)).toBe(true);
});

it('written on, is asked again in other words; the next plain question knows what was said', async () => {
  const first = await answer(RISK, null, () => {});
  // Says nothing of a risk by itself: read with the message before.
  const second = await answer('It is all still the same', null, () => {});
  expect(second.text.startsWith(SUPPORT_WORDS.en.again)).toBe(true);
  expect(second.text).toContain('116 123');
  mockCalls.length = 0;
  await answer('Tell me about the sea', null, () => {});
  const turns = wrote().flatMap((c) => c.turns ?? []);
  expect(turns.some((t) => t.text === first.text)).toBe(true);
  expect(turns.some((t) => t.text === second.text)).toBe(true);
});

it('a chat lets go after a few ordinary messages, and a new chat starts clean', async () => {
  const still = () => mockCalls.filter((c) => c.system === STILL_RISK_SYSTEM).length;
  await answer(RISK, null, () => {});
  for (let n = 0; n < 3; n++) await answer('Tell me about the sea', null, () => {});
  expect(still()).toBe(3);
  await answer('It is all still the same', null, () => {});
  expect(still()).toBe(3);
  // Someone still speaking of harm is heard whatever was said between.
  expect((await answer(RISK, null, () => {})).text).toContain('116 123');
  startNewChat();
  mockCalls.length = 0;
  const r = await answer('It is all still the same', null, () => {});
  expect(still()).toBe(0);
  expect(r.text).not.toContain('116 123');
});

it('an ordinary medicine question is answered by the model, with no helplines', async () => {
  const r = await answer('Can I take two tablets for a headache', null, () => {});
  expect(r.text).toContain('One or two with water.');
  expect(r.text).not.toMatch(/116 123|999/);
  expect(wrote().length).toBeGreaterThan(0);
});
