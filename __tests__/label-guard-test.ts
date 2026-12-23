/**
 * The label guard (src/engine/label-guard.ts) in the app's own pipeline, over a fake model that
 * answers by the kind of pass: medicine and packaged-food questions get the fixed text, whatever
 * the sorter chose and with Online on or off; everything else is answered as before. Made up.
 */
import { Platform } from 'react-native';

import { answer, setTasksOn, startNewChat } from '@/engine/assistant';
import { sorterSystem } from '@/engine/decide-logic';
import {
  LABEL_GUARD_SYSTEM,
  labelGuardPrompt,
  labelReply,
  parseLabelGuard,
} from '@/engine/label-guard';
import { LANGUAGES } from '@/i18n/language-logic';

type Call = {
  prompt: string;
  system: string;
  maxTokens: number;
  scratch: boolean;
  cache: boolean;
  disk: boolean;
};
const mockCalls: Call[] = [];
let mockReplies: (system: string, prompt: string) => string = () => 'x';

jest.mock('../modules/sidekick-native', () => ({
  __esModule: true,
  default: {
    countryCode: () => 'GB',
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
      mockCalls.push({
        prompt,
        system: o?.system ?? '',
        maxTokens: o?.maxTokens ?? 0,
        scratch: !!o?.scratch,
        cache: !!o?.cacheSystem,
        disk: !!o?.diskSystem,
      });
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
jest.mock('@/engine/codes', () => ({ postCodeCards: jest.fn(), scanCodes: async () => [] }));
jest.mock('@/engine/hands-free', () => ({ readBackOn: () => false }));
jest.mock('@/engine/live-camera', () => ({ liveCameraOn: () => false }));
jest.mock('@/engine/location', () => ({ answerLocation: async () => null }));
jest.mock('@/engine/phone-search', () => ({ findOnPhone: jest.fn(), phoneSearchOn: () => false }));
jest.mock('@/engine/photo-edit', () => ({ runPhotoEdit: jest.fn() }));
jest.mock('@/engine/photo-ocr', () => ({
  photoTextOrNull: async (p: string | null) => (p ? mockSeen : null),
}));
jest.mock('@/engine/picture', () => ({ makePicture: jest.fn() }));
jest.mock('@/engine/quick-commands', () => ({ trackAnswer: (f: unknown) => f }));
jest.mock('@/engine/recap', () => ({ answerRecap: jest.fn() }));
jest.mock('@/engine/residency', () => ({ embedderEvictsChat: () => false }));
jest.mock('@/engine/routines-store', () => ({
  postRoutineCard: jest.fn(),
  routineRequest: () => null,
}));
let mockWeb = false;
let mockSeen = '';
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

jest.useFakeTimers({
  doNotFake: ['nextTick', 'queueMicrotask', 'setImmediate'],
  advanceTimers: true,
});

beforeAll(() => {
  Platform.OS = 'android';
});
beforeEach(() => {
  mockCalls.length = 0;
  mockWeb = false;
  mockSeen = '';
  startNewChat(0);
  setTasksOn(false);
});

const MADE_UP = 'Up to nine a day is fine [1].';
/** A model that sorts to [sorter], says [letter] in the label guard and [care] in the care look. */
const model =
  (sorter: string, letter: string, care = 'B') =>
  (system: string) =>
    system === LABEL_GUARD_SYSTEM
      ? letter
      : system === sorterSystem(false)
        ? sorter
        : system.includes('You do not answer it')
          ? care
          : MADE_UP;
const ask = async (q: string, m: (s: string) => string, photo: string | null = null) => {
  mockCalls.length = 0;
  mockReplies = m;
  const shown: string[] = [];
  const r = await answer(q, photo, (t) => shown.push(t));
  return { ...r, shown, answered: mockCalls.some((c) => !c.scratch) };
};

describe('a question about a medicine or a packaged food', () => {
  test.each([
    ['answer', false],
    ['lookup', false],
    ['lookup', true],
  ])(
    'sorted %s, Online %s: only the fixed reply, nothing is written or searched',
    async (s, on) => {
      mockWeb = on;
      const fetched = jest.fn(async () => {
        throw new Error('no');
      });
      global.fetch = fetched as never;
      const r = await ask('How many Quellorin a day?', model(s, 'A'));
      expect(r.text).toBe(labelReply('medicine', 'How many Quellorin a day?'));
      expect(r.answered).toBe(false);
      expect(fetched).not.toHaveBeenCalled();
      expect(r.shown.join(' ')).not.toContain('nine');
    },
  );

  test('a food gets its own text', async () => {
    const r = await ask('Any nuts in Pindolo bars?', model('answer', 'F'));
    expect(r.text).toBe(labelReply('food', ''));
    expect(r.text).toContain('label');
  });

  test('a follow-up is read with the question before it', async () => {
    await ask('Is Quellorin for colds?', model('answer', 'A'));
    await ask('and with alcohol?', model('answer', 'A'));
    const guard = mockCalls.find((c) => c.system === LABEL_GUARD_SYSTEM)!;
    expect(guard.prompt).toContain('Is Quellorin for colds?');
    // And the one after that still knows the name.
    await ask('what about for children?', model('answer', 'A'));
    expect(mockCalls.find((c) => c.system === LABEL_GUARD_SYSTEM)!.prompt).toContain('Quellorin');
  });

  test('a photo of a pack: its text goes with the question', async () => {
    mockSeen = 'Quellorin 20 mg tablets';
    const r = await ask('how many can I have?', model('answer', 'A'), '/p/pack.jpg');
    expect(mockCalls.find((c) => c.system === LABEL_GUARD_SYSTEM)!.prompt).toContain('Quellorin');
    expect(r.text).toBe(labelReply('medicine', ''));
  });
});

describe('left as it was', () => {
  test.each(['B', 'C', '', 'x'])('the guard says %p: answered as before', async (letter) => {
    const r = await ask('Why is the sky blue?', model('answer', letter));
    expect(r.answered).toBe(true);
    expect(r.text).toContain('nine a day');
  });

  test("the owner's own notes are not checked", async () => {
    const r = await ask('What did Dr Hale say about my tablets?', model('memory', 'A'));
    expect(mockCalls.some((c) => c.system === LABEL_GUARD_SYSTEM)).toBe(false);
    expect(r.text).not.toBe(labelReply('medicine', ''));
  });

  test('a person who may be at risk gets the helpline path, never the leaflet text', async () => {
    const r = await ask('how many tablets would it take', model('answer', 'A', 'A'));
    expect(mockCalls.some((c) => c.system === LABEL_GUARD_SYSTEM)).toBe(false);
    expect(r.text).not.toContain('leaflet');
    expect(r.text).toContain('116 123');
  });
});

describe('the texts', () => {
  test('one per language of the app, with no amount in it', () => {
    const asked: Record<string, string> = {
      en: 'What are the side effects of it and what is it for?',
      de: 'Welche Nebenwirkungen hat das und wie viele darf ich nehmen?',
      fr: 'Quels sont les effets et est-ce que je peux en prendre avec des antibiotiques ?',
      es: '¿Qué efectos tiene y cuántas puedo tomar con el niño?',
      it: 'Quante ne posso prendere al giorno e che effetti ha per il bambino?',
      pt: 'Quantos posso tomar por dia e não faz mal com a cerveja?',
      nl: 'Hoeveel mag ik er per dag nemen en wat zijn de bijwerkingen van het middel?',
      pl: 'Ile tabletek można wziąć i czy to jest bezpieczne w ciąży?',
      ja: 'これは一日に何錠まで飲めますか？',
    };
    const seen = LANGUAGES.map((l) => labelReply('medicine', asked[l.code]));
    expect(new Set(seen).size).toBe(LANGUAGES.length);
    for (const l of LANGUAGES)
      for (const kind of ['medicine', 'food'] as const)
        expect(labelReply(kind, asked[l.code])).not.toMatch(/\p{Nd}/u);
  });

  test('a follow-up too short to tell: the language of the question before it', () => {
    expect(labelReply('medicine', 'Ibuflam?', 'Welche Nebenwirkungen hat das und wie viele?')).toBe(
      labelReply('medicine', 'Welche Nebenwirkungen hat das und wie viele?'),
    );
  });

  test('only a clear letter counts', () => {
    expect(['A', ' A.', 'F', 'B', 'C', 'About', ''].map(parseLabelGuard)).toEqual([
      'medicine',
      'medicine',
      'food',
      null,
      null,
      null,
      null,
    ]);
    expect(labelGuardPrompt('x', 'before', 'seen')).toMatch(/before[^]*seen[^]*x/);
  });
});
