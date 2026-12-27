/**
 * A question asked while the app still gets its model ready (right after set-up): it is kept, the
 * chat says what it waits for, and it is asked by itself, once, as soon as the app is ready.
 */
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react-native';

import { AskScreen } from '@/features/ask/AskScreen';
import { progressLine } from '@/features/ask/answer-watch';
import { GETTING_READY, gettingReady, THINKING } from '@/engine/progress';
import { setLanguageForTest } from '@/i18n';
import { TRANSLATED } from '@/i18n/language-logic';

const mockAnswer = jest.fn();
const mockStop = jest.fn();
const mockOver = jest.fn();
const mockShared = jest.fn();
const mockListeners: Record<string, (e: Record<string, unknown>) => void> = {};
let mockLoad: () => Promise<unknown> = async () => ({ backend: 'cpu' });
let mockLife: () => number = () => 0;
let mockReading = false;

jest.mock('@op-engineering/op-sqlite', () => ({ open: jest.fn() }));
jest.mock('expo-camera', () => ({
  CameraView: () => null,
  useCameraPermissions: () => [{ granted: false }, jest.fn(async () => ({ granted: false }))],
}));
jest.mock('expo-symbols', () => ({ SymbolView: () => null }));
jest.mock('expo-router', () => ({ router: { push: jest.fn() }, useFocusEffect: jest.fn() }));
jest.mock('@/features/ask/chat-history', () => ({ loadChatHistory: async () => [] }));
const mockNewChat = jest.fn();
const mockForget = jest.fn(async () => {});
jest.mock('@/engine/assistant', () => ({
  DEFAULT_PHOTO_QUESTION: 'What am I looking at?',
  answer: (...a: unknown[]) => mockAnswer(...a),
  leaveOffTheRecord: jest.fn(),
  startNewChat: () => mockNewChat(),
  forgetLastExchange: (...a: unknown[]) => mockForget(...(a as [])),
}));
const mockHaptic = jest.fn();
jest.mock('@/engine/hands-free', () => ({
  ...jest.requireActual('@/engine/hands-free'),
  haptic: (...a: unknown[]) => mockHaptic(...a),
}));
jest.mock('@/engine/llm', () => ({
  ensureLlm: () => mockLoad(),
  cancelLlm: jest.fn(),
  stopAnswer: () => mockStop(),
  answerOver: () => mockOver(),
  lastSignOfLife: () => mockLife(),
  readingPromptIn: () => mockReading,
  holdBackground: jest.fn(),
  releaseBackground: jest.fn(),
  holdSideReads: jest.fn(),
  releaseSideReads: jest.fn(),
}));
jest.mock('@/engine/describe-photos', () => ({
  describeOnePhoto: jest.fn(async () => false),
  captionOneFrame: jest.fn(async () => false),
  noteUserActive: jest.fn(),
  yieldToQuestion: async () => {},
}));
jest.mock('@/engine/fact-inference', () => ({
  inferFactsIfIdle: async () => {},
  stopFactInference: async () => {},
}));
jest.mock('@/engine/followup-inference', () => ({
  inferFollowupsIfIdle: async () => {},
  stopFollowupInference: async () => {},
}));
jest.mock('@/engine/name-inference', () => ({
  inferNamesIfIdle: async () => {},
  stopNameInference: async () => {},
}));
jest.mock('@/engine/followup-notify', () => ({ startFollowupNotifications: jest.fn() }));
const mockListening = { on: false };
jest.mock('@/engine/listen', () => ({
  configureListening: jest.fn(),
  isListening: () => mockListening.on,
  askMicPermission: async () => true,
  startListening: async () => null,
  stopListening: jest.fn(),
  resumeListening: jest.fn(async () => false),
}));
jest.mock('@/engine/speaker', () => ({
  StreamingSpeaker: class {
    update() {}
    finish() {}
    stop() {}
  },
}));
jest.mock('@/memory/embed-idle', () => ({ embedWhenIdle: async () => {} }));
jest.mock('@/memory/sources', () => ({ syncSourcesIfDue: async () => {} }));
jest.mock('@/memory/gallery', () => ({
  indexPhotosWhenIdle: async () => 0,
  openOriginal: () => false,
}));
jest.mock('@/memory/store', () => ({
  capturePhoto: jest.fn(),
  ingestJournal: async () => 0,
  learnOwnerVoice: async () => {},
  syncOwnerVoice: async () => {},
  forgetUnagreedVoices: async () => 0,
}));
jest.mock('@/features/ask/LiveConversation', () => ({ LiveConversation: () => null }));
jest.mock('@/features/ask/WebLookupUi', () => ({
  OnlineBadge: () => null,
  WebSources: () => null,
  WebSearchLink: () => {
    const { Text } = jest.requireActual('react-native');
    return <Text>Search in your browser</Text>;
  },
}));
jest.mock('@/engine/shared-doc', () => ({
  ...jest.requireActual('@/engine/shared-doc'),
  pickAttachment: async () => ({ filePath: '/cache/notes.pdf', fileName: 'notes.pdf' }),
  attachmentFor: async () => ({ kind: 'pdf', name: 'notes.pdf', at: 1, text: 'The notes.' }),
  answerShared: (...a: unknown[]) => mockShared(...a),
}));
jest.mock('../modules/sidekick-native', () => ({
  __esModule: true,
  default: {
    addListener: (name: string, f: (e: Record<string, unknown>) => void) => {
      mockListeners[name] = f;
      return { remove: () => {} };
    },
    kvGet: () => null,
    kvSet: () => {},
  },
}));

type Pending = { q: string; words: (s: string) => void; end: (text: string) => void };
const pending: Pending[] = [];
let ready: () => void = () => {};
let broken: (e: Error) => void = () => {};

beforeEach(() => {
  jest.useFakeTimers();
  pending.length = 0;
  mockLife = () => 0;
  mockReading = false;
  mockLoad = () =>
    new Promise((resolve, reject) => {
      ready = () => resolve({ backend: 'cpu' });
      broken = reject;
    });
  mockStop.mockClear();
  mockAnswer.mockReset();
  mockAnswer.mockImplementation(
    (q: string, _p: unknown, words: (s: string) => void) =>
      new Promise((resolve) =>
        pending.push({
          q,
          words,
          end: (text) => resolve({ text, usedPhoto: null, sources: [], ms: 1, ttftMs: 1 }),
        }),
      ),
  );
});
afterEach(async () => {
  // Taken down on the fake clock it ran on.
  await cleanup();
  jest.useRealTimers();
});

const pass = (ms: number) => act(async () => jest.advanceTimersByTimeAsync(ms));
const open = async () => {
  await render(<AskScreen />);
  await pass(2000);
};
const type = async (text: string) => {
  await fireEvent.changeText(screen.getByPlaceholderText('Ask Sidekick'), text);
  await fireEvent.press(screen.getByLabelText('Send'));
  await pass(10);
};
const loaded = async () => {
  await act(async () => ready());
  await pass(50);
};
const reads = (on: boolean) => {
  mockReading = on;
  const at = Date.now();
  mockLife = on ? () => Date.now() : () => at;
};
const asked = () => pending.map((p) => p.q);
const WAITS = 'Getting ready, sends by itself';
const TOO_LONG = /took too long on this phone/;

test('sent while the model loads: shown with what it waits for, asked once it is ready', async () => {
  await open();
  await type('how tall is a giraffe?');
  await pass(240_000);
  expect(asked()).toEqual([]);
  expect(screen.getByText('how tall is a giraffe?')).toBeTruthy();
  expect(screen.getByText(WAITS)).toBeTruthy();
  await loaded();
  expect(asked()).toEqual(['how tall is a giraffe?']);
  expect(screen.queryByText(WAITS)).toBeNull();
});

test('two sent while it loads are asked in turn, once each', async () => {
  await open();
  await type('first one');
  await type('second one');
  await loaded();
  expect(asked()).toEqual(['first one']);
  await act(async () => pending[0].end('One.'));
  await pass(50);
  await act(async () => pending[1].end('Two.'));
  await pass(50);
  expect(asked()).toEqual(['first one', 'second one']);
  expect(screen.getByText('One.')).toBeTruthy();
  expect(screen.getByText('Two.')).toBeTruthy();
});

test('taken back while it loads: never asked', async () => {
  await open();
  await type('never mind this');
  await fireEvent.press(screen.getByText('Remove'));
  await loaded();
  expect(asked()).toEqual([]);
});

test('the model does not load: the question is not lost without a word', async () => {
  await open();
  await type('still here?');
  await act(async () => broken(new Error('no memory')));
  await pass(50);
  expect(screen.getByText('still here?')).toBeTruthy();
  expect(asked()).toEqual(['still here?']);
});

test('loaded, prompts still being read in for four minutes: it waits, says so, then answers', async () => {
  await open();
  await type('why is the sea salty?');
  await loaded();
  reads(true);
  await pass(240_000);
  expect(screen.getByText(/^Getting ready · \d+ s$/)).toBeTruthy();
  expect(screen.queryByText(TOO_LONG)).toBeNull();
  reads(false);
  await act(async () => pending[0].words('Rivers'));
  expect(screen.queryByText(/Getting ready/)).toBeNull();
  await act(async () => pending[0].end('Rivers carry salt.'));
  await pass(50);
  expect(screen.getByText('Rivers carry salt.')).toBeTruthy();
});

test('nothing at all after the reads: given up on two minutes after them, not before', async () => {
  await open();
  await loaded();
  await type('why is grass green?');
  reads(true);
  await pass(150_000);
  reads(false);
  await pass(110_000);
  expect(screen.queryByText(TOO_LONG)).toBeNull();
  await pass(15_000);
  expect(screen.getByText(TOO_LONG)).toBeTruthy();
});

test('Stop while it gets ready: that one ends, the next is asked', async () => {
  await open();
  await loaded();
  await type('the old one');
  reads(true);
  await pass(20_000);
  await fireEvent.press(screen.getByLabelText('Stop'));
  expect(mockStop).toHaveBeenCalled();
  reads(false);
  await act(async () => pending[0].end(''));
  await pass(50);
  await type('the new one');
  await act(async () => pending[1].end('New.'));
  await pass(50);
  expect(screen.getByText('New.')).toBeTruthy();
  expect(screen.queryByText(TOO_LONG)).toBeNull();
});

test('words that come after it was given up on never show', async () => {
  await open();
  await loaded();
  await type('the slow one');
  await pass(125_000);
  expect(screen.getByText(TOO_LONG)).toBeTruthy();
  await act(async () => pending[0].words('Late words'));
  await act(async () => pending[0].end('Late words'));
  await pass(50);
  expect(screen.queryByText('Late words')).toBeNull();
  expect(screen.getByText(TOO_LONG)).toBeTruthy();
});

test.each(TRANSLATED)('what it says while it gets ready is in the app language: %s', (lang) => {
  setLanguageForTest('en');
  const lines = () => [
    progressLine(GETTING_READY, 0),
    progressLine(GETTING_READY, 12_000),
    progressLine(gettingReady(40_000), 0),
    progressLine(THINKING, 0),
  ];
  const english = lines();
  try {
    setLanguageForTest(lang);
    const own = lines();
    own.forEach((l, i) => expect(l).not.toBe(english[i]));
    expect(own[1]).toContain('12');
    expect(own[2]).toContain('40');
  } finally {
    setLanguageForTest(null);
  }
});
