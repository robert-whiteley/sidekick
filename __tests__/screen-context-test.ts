/**
 * What "this", "him" or "her" means, from the app's state, never the words, driven through the
 * real pipeline (assistant.answer -> decide -> fill -> tool) over a fake model that answers by the
 * kind of pass (phone, 15 Dec):
 * - a message to a pronoun with nothing before it named a contact the chat never held;
 * - with the screen readable and no camera open, a question about the screen went to the camera;
 * - with a screenshot from the assist key, "this" went to the camera's tools or the contacts.
 * Requests here are made up, several not in English.
 */
import { Platform } from 'react-native';

import { answer, setTasksOn, startNewChat } from '@/engine/assistant';
import { decideRequest } from '@/engine/decide';
import { ASK_WHO } from '@/engine/clarify-logic';
import { eventTitle, SCREEN_EVENT_TITLE } from '@/engine/screen-extract-logic';
import { SCREEN_TOOL } from '@/engine/device-tools-logic';
import { TOOLS } from '@/engine/tools-logic';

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

let mockScreenOn = false;
jest.mock('@/engine/screen-service', () => ({
  ...jest.requireActual('@/engine/screen-service'),
  screenServiceReady: () => mockScreenOn,
}));
jest.mock('@/integrations/contacts', () => ({
  ...jest.requireActual('@/integrations/contacts'),
  findContacts: async (n: string) =>
    /ravi/i.test(n)
      ? [
          { id: '1', name: 'Ravi Patel', phones: ['+441111'], emails: [] },
          { id: '2', name: 'Ravi Shah', phones: ['+442222'], emails: [] },
        ]
      : [],
  findContact: async () => null,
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
  mockScreenOn = false;
  startNewChat(0);
  setTasksOn(false);
});

// eslint-disable-next-line @typescript-eslint/no-require-imports
const dl = require('@/engine/decide-logic') as typeof import('@/engine/decide-logic');
// eslint-disable-next-line @typescript-eslint/no-require-imports
const care = require('@/engine/care-logic') as typeof import('@/engine/care-logic');
// eslint-disable-next-line @typescript-eslint/no-require-imports
const tl = require('@/engine/tools-logic') as typeof import('@/engine/tools-logic');

/** A fake model: the sorter's word, the argument pass's JSON, and plain words for the rest. */
const model =
  (o: { sorter: string; fill?: string; reply?: string; asked?: string }) =>
  (system: string): string => {
    if (system === dl.sorterSystem(false)) return o.sorter;
    if (system === dl.REPLY_SYSTEM) return o.reply ?? 'B';
    if (system === care.CARE_CHECK_SYSTEM) return 'B';
    if (system === dl.ASKED_SYSTEM) return o.asked ?? 'A';
    if (system.startsWith(tl.ROUTER_SYSTEM)) return o.fill ?? '{}';
    return 'Here you are.';
  };

async function ask(q: string, replies: (system: string) => string, dry = false) {
  mockReplies = (s) => replies(s);
  mockCalls.length = 0;
  return answer(q, null, () => {}, dry ? { dryActions: true } : undefined);
}

describe('a message to someone the chat never named', () => {
  test('a pronoun with nothing before it is asked about, never sent to a contact', async () => {
    const r = await ask(
      'Écris-lui que je serai en retard',
      model({ sorter: 'message', fill: '{"to":"Ravi","text":"Je serai en retard"}' }),
    );
    expect(r.text).toBe(ASK_WHO);
    expect(r.text).not.toMatch(/Which|Ravi/);
  });

  test('a name the chat held before is the one meant (the contacts are asked which)', async () => {
    await ask('What did Ravi say about the dinner?', model({ sorter: 'answer' }));
    const r = await ask(
      'Sag ihm, dass ich später komme',
      model({ sorter: 'message', reply: 'A', fill: '{"to":"Ravi","text":"Ich komme später"}' }),
    );
    expect(r.text).not.toBe(ASK_WHO);
    expect(r.text).toMatch(/Ravi Patel|Ravi Shah/);
  });

  test('a name the request says stands', async () => {
    const r = await ask(
      'Text Ravi that the parcel came',
      model({ sorter: 'message', fill: '{"to":"Ravi","text":"The parcel came"}' }),
    );
    expect(r.text).not.toBe(ASK_WHO);
  });
});

describe('the screen readable by the accessibility service, no camera open', () => {
  test('a camera pick is the screen, also when the request replies to the last exchange', async () => {
    mockScreenOn = true;
    await ask('How tall is the Shard?', model({ sorter: 'answer' }));
    const r = await ask(
      'Und was steht gerade auf meinem Bildschirm?',
      model({ sorter: 'look_now', reply: 'A', fill: '{"do":"answer"}' }),
      true,
    );
    expect(r.text).toMatch(/^\[dry\] screen_text/);
    const sorted = mockCalls.find((c) => c.system === dl.sorterSystem(false))!.prompt;
    expect(sorted).toContain("with my phone's screen readable");
  });
});

describe('a screenshot from the assist key: "this" is that screen', () => {
  const llm = jest.requireMock('../modules/sidekick-native') as {
    default: { llmGenerate: unknown };
  };
  void llm;
  const opts = { photo: true, device: { screen: true } } as const;
  const sorterCalls = () =>
    mockCalls.filter((c) => c.system === dl.sorterSystem(false)).map((c) => c.prompt);

  test('the camera switch picked for it is a change to the screenshot, checked with the screen said', async () => {
    mockReplies = model({ sorter: 'camera', asked: 'A' });
    mockCalls.length = 0;
    const d = (await decideRequest('Recorta esto y deja solo la parte de abajo', opts)).decision;
    expect(d).toMatchObject({ kind: 'do', tool: 'edit_photo' });
    expect(sorterCalls()).toHaveLength(1);
    const check = mockCalls.find((c) => c.system === dl.ASKED_SYSTEM)!.prompt;
    expect(check).toContain(dl.ASKED_SCREEN_LINE);
  });

  test('the other camera tools are not offered with it: the sorter gives its next word', async () => {
    let n = 0;
    mockReplies = (s) =>
      s === dl.sorterSystem(false)
        ? n++ === 0
          ? 'camera_app'
          : 'screen_text'
        : model({ sorter: 'x' })(s);
    mockCalls.length = 0;
    const d = (await decideRequest('Was steht da?', opts)).decision;
    expect(d).toMatchObject({ kind: 'do', tool: 'screen_text' });
    expect(sorterCalls()[0]).toContain('with a screenshot of my screen');
    expect(sorterCalls()[1]).toMatch(/^Not possible now: camera_app/);
  });

  test('a camera look now picked for it is read from the screen, with no second sort', async () => {
    mockReplies = model({ sorter: 'look_now' });
    mockCalls.length = 0;
    const d = (await decideRequest('Lies mir das hier vor', opts)).decision;
    expect(d).toEqual({ kind: 'do', tool: 'screen_text' });
    expect(sorterCalls()).toHaveLength(1);
  });

  test('an earlier camera view picked for it gives way to the next word (a note to keep it)', async () => {
    let n = 0;
    mockReplies = (s) =>
      s === dl.sorterSystem(false)
        ? n++ === 0
          ? 'look'
          : 'note'
        : model({ sorter: 'x', asked: 'A' })(s);
    mockCalls.length = 0;
    const d = (await decideRequest('Hou dit even vast voor straks', opts)).decision;
    expect(d).toMatchObject({ kind: 'do', tool: 'note' });
    expect(sorterCalls()[1]).toMatch(/^Not possible now: look/);
  });

  test('a tool of the phone picked for a question about it is checked with the screen said, and read from it', async () => {
    mockReplies = model({ sorter: 'contact_number', asked: 'B' });
    mockCalls.length = 0;
    const d = (await decideRequest('¿Quién mandó esto?', opts)).decision;
    expect(d).toEqual({ kind: 'do', tool: 'screen_text' });
    const check = mockCalls.find((c) => c.system === dl.ASKED_SYSTEM)!.prompt;
    expect(check).toContain(dl.ASKED_SCREEN_LINE);
  });

  test('a tool asked for with it stands (a note to keep it, a message to send it)', async () => {
    for (const [q, word] of [
      ['Garde ça pour plus tard', 'note'],
      ['Send this to Ravi', 'message'],
    ]) {
      mockReplies = model({ sorter: word, asked: 'A' });
      expect((await decideRequest(q, opts)).decision).toMatchObject({ kind: 'do', tool: word });
    }
  });

  test('a photo that is not a screenshot keeps its camera rules and no screen line', async () => {
    mockReplies = model({ sorter: 'edit_photo' });
    mockCalls.length = 0;
    await decideRequest('Make it brighter', { photo: true });
    expect(sorterCalls()[0]).not.toContain('screen');
    expect(mockCalls.some((c) => c.system === dl.ASKED_SYSTEM)).toBe(false);
  });
});

describe('what the screen tool does with it', () => {
  test('a summary or a question is answer; extract is only for pulling things out', () => {
    const d = SCREEN_TOOL.args.do.desc ?? '';
    expect(d).toMatch(/extract only/);
    expect(d).toMatch(/else answer \(a summary/);
  });

  test('a date in running text gives no title made from the sentence around it', () => {
    const line =
      'The fair has been held in the old market square every year since 1890 and falls on 14 March this time';
    expect(eventTitle({ kind: 'date', text: '14 March', line, at: 0, allDay: true } as never)).toBe(
      SCREEN_EVENT_TITLE,
    );
    expect(
      eventTitle({ kind: 'date', text: '14 March', line: 'Book club 14 March', at: 0 } as never),
    ).toBe('Book club');
  });
});

test('the settings tool tells keep periods from deletes', () => {
  const setting = TOOLS.find((t) => t.name === 'app_setting')!.args.setting.desc ?? '';
  expect(setting).toMatch(/keep_ ones are how long/);
  expect(setting).toMatch(/delete_ ones erase now/);
});
