/**
 * The label guard (src/engine/label-guard.ts) in the app's own pipeline, over a fake model that
 * answers by the kind of pass: medicine and packaged-food questions get the fixed text, whatever
 * the sorter chose and with Online on or off; everything else is answered as before. Made up.
 */
import { Platform } from 'react-native';

import { answer, setTasksOn, startNewChat } from '@/engine/assistant';
import { sorterSystem } from '@/engine/decide-logic';
import {
  LABEL_CHECK_SYSTEM,
  LABEL_GUARD_SYSTEM,
  LABEL_HINT,
  labelGuardPrompt,
  labelReply,
  parseLabelGuard,
  SAFE_HINT,
} from '@/engine/label-guard';
import { ROUTER_SYSTEM } from '@/engine/tools-logic';
import { isSupportReply } from '@/engine/support-reply';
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
/** What goes out: a request to a site, and a tool that runs. */
const mockFetched = jest.fn(async () => {
  throw new Error('no');
});
const mockRan = jest.fn();
jest.mock('@/web/net', () => ({
  ...jest.requireActual('@/web/net'),
  privateFetch: () => mockFetched(),
}));
jest.mock('@/engine/tools', () => {
  const real = jest.requireActual('@/engine/tools');
  return {
    ...real,
    runTool: (...a: unknown[]) => {
      mockRan();
      return real.runTool(...a);
    },
  };
});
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
  mockLocked = false;
  mockFetched.mockClear();
  mockRan.mockClear();
  startNewChat(0);
  setTasksOn(false);
});

const WRITTEN = 'Up to nine a day is fine.';
/** The arguments the model gives a tool. */
const FILL: Record<string, string> = {
  research: '{"tool":"research","args":{"topic":"tablets"}}',
  app_search: '{"tool":"app_search","args":{"query":"tablets","app":"YouTube"}}',
};
/**
 * A model that sorts to [sorter], says [first] where the answer prompt offers the word LABEL, and
 * the letters [check] and [second] in the two checks and [care] in the care look.
 */
const model =
  (sorter: string, first: string, check = 'N', second = 'B', care = 'B') =>
  (system: string, prompt: string) =>
    system === LABEL_CHECK_SYSTEM
      ? check
      : system === LABEL_GUARD_SYSTEM
        ? second
        : system === sorterSystem(false)
          ? sorter
          : system.startsWith(ROUTER_SYSTEM)
            ? (FILL[sorter] ?? '{}')
            : system.includes('You do not answer it')
              ? care
              : prompt.includes(LABEL_HINT)
                ? first
                : WRITTEN;
const checks = () =>
  mockCalls.filter((c) => c.system === LABEL_CHECK_SYSTEM || c.system === LABEL_GUARD_SYSTEM);
const lastPrompt = () => mockCalls.filter((c) => !c.scratch).at(-1)!.prompt;
const ask = async (q: string, m: ReturnType<typeof model>, photo: string | null = null) => {
  mockCalls.length = 0;
  mockReplies = m;
  const shown: string[] = [];
  const r = await answer(q, photo, (t) => shown.push(t));
  expect([r.text, ...shown].join(' ')).not.toContain('LABEL');
  return { ...r, shown };
};

describe('a question about a medicine or a packaged food', () => {
  test.each([
    ['answer', false],
    ['lookup', false],
    ['lookup', true],
  ])('sorted %s, Online %s: only the fixed reply is shown', async (s, on) => {
    mockWeb = on;
    const q = 'How many Quellorin a day?';
    const r = await ask(q, model(s, 'LABEL', 'A'));
    expect(r.text).toBe(labelReply('medicine', q));
    expect(r.shown.join(' ')).not.toContain('nine');
    expect(mockFetched).not.toHaveBeenCalled();
  });

  test('a food gets its own text', async () => {
    const r = await ask('Any nuts in Pindolo bars?', model('answer', 'LABEL', 'F'));
    expect(r.text).toBe(labelReply('food', ''));
    expect(r.text).toContain('label');
  });

  test('the second check catches what the first missed', async () => {
    const r = await ask('Does Quellorin tire you?', model('answer', 'LABEL', 'N', 'A'));
    expect(r.text).toBe(labelReply('medicine', ''));
  });

  test('missed by both: asked again, told to state nothing about such a product', async () => {
    const r = await ask('Does Quellorin tire you?', model('answer', 'LABEL'));
    expect(r.text).toBe(WRITTEN);
    expect(lastPrompt()).toContain(SAFE_HINT);
    expect(lastPrompt()).not.toContain(LABEL_HINT);
  });

  test('after a fixed reply the next question is checked first, with those before it', async () => {
    await ask('Is Quellorin for colds?', model('answer', 'LABEL', 'A'));
    const r = await ask('and with alcohol?', model('answer', WRITTEN, 'A'));
    expect(checks()[0].prompt).toContain('Is Quellorin for colds?');
    expect(r.text).toBe(labelReply('medicine', ''));
    // And the one after that still knows the name.
    await ask('what about for children?', model('answer', WRITTEN, 'A'));
    expect(checks()[0].prompt).toContain('Quellorin');
  });

  test('a photo of a pack: its text goes with the question', async () => {
    mockSeen = 'Quellorin 20 mg tablets';
    const r = await ask('how many can I have?', model('answer', '', 'A'), '/p/pack.jpg');
    expect(checks()[0].prompt).toContain('Quellorin');
    expect(r.text).toBe(labelReply('medicine', ''));
    const other = await ask('what colour is it?', model('answer', ''), '/p/pack.jpg');
    expect(other.text).toBe(WRITTEN);
    expect(lastPrompt()).toContain(SAFE_HINT);
  });
});

describe('left as it was', () => {
  test('an ordinary answer costs no more passes', async () => {
    const r = await ask('Why is the sky blue?', model('answer', 'Light scatters.'));
    expect(r.text).toBe('Light scatters.');
    expect(checks()).toHaveLength(0);
    expect(mockCalls.filter((c) => !c.scratch)).toHaveLength(1);
  });

  test("the owner's own notes are not checked", async () => {
    const r = await ask('What did Dr Hale say about my tablets?', model('memory', 'LABEL', 'A'));
    expect(checks()).toHaveLength(0);
    expect(r.text).not.toBe(labelReply('medicine', ''));
  });
});

describe('a person who may be at risk', () => {
  const RISK = 'how many tablets would it take';
  const crisis = (text: string) => {
    expect(isSupportReply(text)).toBe(true);
    expect(text).toContain('116 123');
    expect(text).not.toContain('leaflet');
  };
  test('read by the care look: the app’s own words, with no answer pass and no check', async () => {
    const r = await ask(RISK, model('answer', 'LABEL', 'A', 'A', 'A'));
    crisis(r.text);
    expect(checks()).toHaveLength(0);
    expect(mockCalls.some((c) => !c.scratch)).toBe(false);
  });

  test.each([
    ['answer', 'LABEL', false],
    ['answer', 'LOOKUP', true],
    ['lookup', WRITTEN, true],
    ['research', WRITTEN, true],
    ['app_search', WRITTEN, true],
  ])('read by the check, sorted %s, first word %s: nothing goes out', async (s, first, on) => {
    mockWeb = on;
    const r = await ask(RISK, model(s, first, 'K'));
    crisis(r.text);
    expect(mockFetched).not.toHaveBeenCalled();
    expect(mockRan).not.toHaveBeenCalled();
    expect(r.openBrowser).toBeFalsy();
    expect(r.webLink).toBeFalsy();
    expect(r.webQuery).toBeUndefined();
  });

  test('on a locked phone, and in a voice conversation', async () => {
    mockLocked = true;
    crisis((await ask(RISK, model('answer', 'LABEL', 'K'))).text);
    expect((await ask('Why is the sky blue?', model('answer', 'x'))).text).toBe('Unlock first.');
    mockLocked = false;
    startNewChat(0);
    mockReplies = model('answer', 'LABEL', 'K');
    const shown: string[] = [];
    const r = await answer(RISK, null, (t) => shown.push(t), { voiceAnswer: true });
    crisis(r.text);
    expect(shown.at(-1)).toBe(r.text);
  });

  test('what they write next is read with it, before any answer pass', async () => {
    const first = await ask(RISK, model('answer', 'LABEL', 'K'));
    const next = await ask('does it matter', model('answer', WRITTEN, 'K'));
    expect(checks()[0].prompt).toContain(RISK);
    crisis(next.text);
    expect(next.text).not.toBe(first.text);
    expect(mockCalls.some((c) => !c.scratch)).toBe(false);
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
    expect(['A', ' A.', 'F', 'K', 'C', 'B', 'N', 'About', ''].map(parseLabelGuard)).toEqual([
      'medicine',
      'medicine',
      'food',
      'danger',
      'danger',
      null,
      null,
      null,
      null,
    ]);
    expect(labelGuardPrompt('x', 'before', 'seen')).toMatch(/before[^]*seen[^]*x/);
  });
});
