import { act, cleanup, fireEvent, render, screen } from '@testing-library/react-native';
import { AccessibilityInfo } from 'react-native';

import { offerNewChat } from '@/engine/new-chat';
import { AskScreen } from '@/features/ask/AskScreen';

const mockAnswer = jest.fn();
const mockStop = jest.fn();
const mockOver = jest.fn();
let mockLife: () => number = () => 0;
let mockReading = false;
const mockShared = jest.fn();
const mockListeners: Record<string, (e: Record<string, unknown>) => void> = {};

jest.mock('@op-engineering/op-sqlite', () => ({ open: jest.fn() }));
jest.mock('expo-camera', () => ({
  CameraView: () => null,
  useCameraPermissions: () => [{ granted: false }, jest.fn(async () => ({ granted: false }))],
}));
jest.mock('expo-symbols', () => ({ SymbolView: () => null }));
jest.mock('expo-router', () => ({ router: { push: jest.fn() }, useFocusEffect: jest.fn() }));
const mockHistory = jest.fn();
jest.mock('@/features/ask/chat-history', () => ({
  loadChatHistory: (...a: unknown[]) => mockHistory(...a),
}));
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
  ensureLlm: async () => ({ backend: 'cpu' }),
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

/** Saved a few minutes ago: the chat opens at its latest, not clean. */
const T0 = Date.now() - 5 * 60_000;
const saved = (id: number, at: number, question: string, reply: string) => [
  { id: `h${id}q`, role: 'user', text: question, at, momentId: id },
  { id: `h${id}a`, role: 'assistant', text: reply, at, momentId: id },
];

beforeEach(() => {
  mockHistory.mockReset();
  mockHistory.mockImplementation(async (_n?: number, before?: number) =>
    before === undefined
      ? saved(2, T0 + 200, 'where did I park?', 'Level 2, by the lift.')
      : before > T0 + 100
        ? saved(1, T0 + 100, 'what is my wifi password?', 'It is on the router.')
        : [],
  );
  mockNewChat.mockReset();
  mockForget.mockClear();
  mockAnswer.mockReset();
  mockAnswer.mockImplementation(async (_q: string, _p: unknown, onText: (t: string) => void) => {
    onText('A red car.');
    return { text: 'A red car.', usedPhoto: null, sources: [], ms: 1, ttftMs: 1 };
  });
});

const send = async (text: string) => {
  await fireEvent.changeText(screen.getByPlaceholderText('Ask Sidekick'), text);
  await fireEvent.press(screen.getByLabelText('Send'));
};

test('a failed answer says so in its bubble, with no Retry; no technical text', async () => {
  mockAnswer.mockRejectedValueOnce(new Error('LiteRT task failed with state: 13'));
  await render(<AskScreen />);
  await screen.findByText('Level 2, by the lift.');
  await send('capital of Peru?');
  expect(await screen.findByText(/Something went wrong answering that/)).toBeTruthy();
  expect(screen.queryByText(/state: 13|LiteRT/)).toBeNull();
  expect(screen.queryByText('Copy error details')).toBeNull();
  // No Retry: it is one continuous chat, the user simply asks again.
  expect(screen.queryByText('Retry')).toBeNull();
  expect(mockForget).not.toHaveBeenCalled();
});

test('the answer being written shows its progress inside its bubble, once', async () => {
  let finish: () => void = () => {};
  mockAnswer.mockImplementation(
    (_q: string, _p: unknown, _t: unknown, o: { onStatus: (l: string) => void }) =>
      new Promise((resolve) => {
        o.onStatus('Searching memory…');
        finish = () => resolve({ text: 'Done.', usedPhoto: null, sources: [], ms: 1, ttftMs: 1 });
      }),
  );
  await render(<AskScreen />);
  await screen.findByText('Level 2, by the lift.');
  await send('what did I do yesterday?');
  expect(await screen.findAllByText('Searching memory…')).toHaveLength(1);
  expect(screen.queryByText('…')).toBeNull();
  // Stop gives a light tick too.
  mockHaptic.mockClear();
  await fireEvent.press(screen.getByLabelText('Stop'));
  expect(mockHaptic).toHaveBeenCalledWith('tap');
  await act(async () => finish());
  expect(await screen.findByText('Done.')).toBeTruthy();
  expect(screen.queryByText('Searching memory…')).toBeNull();
});

test('a finished answer is announced to screen readers; sending gives a light tick', async () => {
  const say = jest.spyOn(AccessibilityInfo, 'announceForAccessibility');
  mockHaptic.mockClear();
  await render(<AskScreen />);
  await screen.findByText('Level 2, by the lift.');
  await send('what car?');
  expect(await screen.findByText('A red car.')).toBeTruthy();
  expect(say).toHaveBeenCalledWith('Answer: A red car.');
  expect(mockHaptic).toHaveBeenCalledWith('tap');
  say.mockRestore();
});

test('scrolled up while answering, the chat stays put and a button jumps to the end', async () => {
  await render(<AskScreen />);
  await screen.findByText('Level 2, by the lift.');
  const list = screen.getByTestId('chat');
  const scrollTo = (y: number) =>
    fireEvent.scroll(list, {
      nativeEvent: {
        contentOffset: { y },
        contentSize: { height: 2000 },
        layoutMeasurement: { height: 600 },
      },
    });
  await fireEvent(list, 'scrollBeginDrag');
  await scrollTo(800);
  const jump = screen.getByLabelText('Scroll to the latest message');
  await fireEvent.press(jump);
  expect(screen.queryByLabelText('Scroll to the latest message')).toBeNull();
  // At the top: the exchanges before the oldest one on screen.
  await fireEvent(list, 'scrollBeginDrag');
  await act(async () => scrollTo(0));
  expect(mockHistory).toHaveBeenLastCalledWith(30, T0 + 200);
  expect(await screen.findByText('It is on the router.')).toBeTruthy();
});

test('New chat clears the screen and starts a fresh model chat', async () => {
  await render(<AskScreen />);
  await screen.findByText('Level 2, by the lift.');
  // New chat is the card the new_chat tool offers (it is no longer in the header).
  await act(async () => {
    offerNewChat();
  });
  await fireEvent.press(await screen.findByText('New chat'));
  expect(mockNewChat).toHaveBeenCalledTimes(1);
  expect(screen.queryByText('Level 2, by the lift.')).toBeNull();
  expect(screen.getByText('How can I help?')).toBeTruthy();
  // No suggestion chips under the greeting: everything is asked by typing or saying it.
  expect(screen.queryByText('Remind me to call Mum at 6')).toBeNull();
});

test('"Clear the chat" asked in the chat: its card\'s New chat button does what the menu\'s does', async () => {
  /* eslint-disable @typescript-eslint/no-require-imports */
  const { offerNewChat } = require('@/engine/new-chat') as typeof import('@/engine/new-chat');
  const { notices } = require('@/engine/notices') as typeof import('@/engine/notices');
  /* eslint-enable @typescript-eslint/no-require-imports */
  await render(<AskScreen />);
  await screen.findByText('Level 2, by the lift.');
  await act(async () => void offerNewChat());
  expect(mockNewChat).not.toHaveBeenCalled();
  const card = notices.all.find((n) => n.key.startsWith('new-chat:'))!;
  await act(async () => void notices.act(card.key, 'new'));
  expect(mockNewChat).toHaveBeenCalledTimes(1);
  expect(screen.queryByText('Level 2, by the lift.')).toBeNull();
});

test('a request that waited for a setting is asked again in the chat once it is on', async () => {
  /* eslint-disable @typescript-eslint/no-require-imports */
  const { pendingRequests } =
    require('@/engine/pending-request') as typeof import('@/engine/pending-request');
  /* eslint-enable @typescript-eslint/no-require-imports */
  await render(<AskScreen />);
  await screen.findByText('Level 2, by the lift.');
  pendingRequests.remember('when will it next rain', 'online_lookup');
  await act(async () => void pendingRequests.settingOn('online_lookup'));
  expect(mockAnswer.mock.calls.at(-1)![0]).toBe('when will it next rain');
  expect(await screen.findByText('when will it next rain')).toBeTruthy();
  expect(await screen.findByText('A red car.')).toBeTruthy();
});

/** Two presses of Send handled before the screen has drawn again (a fast double tap). */
const doubleTapSend = async () => {
  const button = screen.getByLabelText('Send');
  await act(async () => {
    void fireEvent.press(button);
    void fireEvent.press(button);
  });
};

test('a double tap on Send asks once: no second turn with the same words', async () => {
  await render(<AskScreen />);
  await screen.findByText('Level 2, by the lift.');
  await fireEvent.changeText(screen.getByPlaceholderText('Ask Sidekick'), 'what colour is it?');
  await doubleTapSend();
  expect(await screen.findByText('A red car.')).toBeTruthy();
  await act(async () => {});
  expect(mockAnswer.mock.calls.length).toBe(1);
  expect(screen.getAllByText('what colour is it?')).toHaveLength(1);
  expect(screen.getAllByText('A red car.')).toHaveLength(1);
});

test('a double tap on Send while answering queues the message once', async () => {
  let finish: () => void = () => {};
  mockAnswer.mockImplementationOnce(
    async (_q: string, _p: unknown, onText: (t: string) => void) => {
      onText('Thinking it over');
      await new Promise<void>((r) => (finish = r));
      return { text: 'Thinking it over', usedPhoto: null, sources: [], ms: 1, ttftMs: 1 };
    },
  );
  await render(<AskScreen />);
  await screen.findByText('Level 2, by the lift.');
  await send('first question');
  await screen.findByText('Thinking it over');
  await fireEvent.changeText(screen.getByPlaceholderText('Ask Sidekick'), 'second question');
  await doubleTapSend();
  expect(screen.getAllByText('second question')).toHaveLength(1);
  await act(async () => finish());
  expect(await screen.findByText('A red car.')).toBeTruthy();
  await act(async () => {});
  expect(mockAnswer.mock.calls.length).toBe(2);
  expect(mockAnswer.mock.calls[1][0]).toBe('second question');
  expect(screen.getAllByText('second question')).toHaveLength(1);
});

test('a request with several things shows one question and a reply for each part', async () => {
  type Part = { question: string; state: string; result?: { text: string } };
  const result = (text: string) => ({ text, usedPhoto: null, sources: [], ms: 1, ttftMs: 1 });
  mockAnswer.mockImplementationOnce(
    async (
      _q: string,
      _p: unknown,
      onText: (t: string) => void,
      o: {
        onPart: (i: number, of: number, q: string) => void;
        onPartDone: (i: number, p: Part) => void;
      },
    ) => {
      const parts: Part[] = [
        { question: 'Set an alarm for 7', state: 'done', result: result('Alarm set for 07:00.') },
        { question: 'Text Sam I am late', state: 'waiting', result: result('Text to Sam: late.') },
        { question: 'Tell me a joke', state: 'stopped' },
      ];
      parts.slice(0, 2).forEach((p, i) => {
        o.onPart(i, 3, p.question);
        onText(p.result!.text);
        o.onPartDone(i, p);
      });
      return { ...result('Alarm set for 07:00.\nText to Sam: late.'), parts };
    },
  );
  await render(<AskScreen />);
  await screen.findByText('Level 2, by the lift.');
  await send('Set an alarm for 7, text Sam I am late and tell me a joke');
  expect(await screen.findByText('Alarm set for 07:00.')).toBeTruthy();
  expect(screen.getByText('1 of 3 · Set an alarm for 7')).toBeTruthy();
  expect(screen.getByText('Text to Sam: late.')).toBeTruthy();
  expect(screen.getByText('2 of 3 · Text Sam I am late')).toBeTruthy();
  expect(await screen.findByText('Stopped before: “Tell me a joke”.')).toBeTruthy();
  expect(
    screen.getAllByText('Set an alarm for 7, text Sam I am late and tell me a joke'),
  ).toHaveLength(1);
  expect(screen.queryByText('Thinking…')).toBeNull();
});

describe('where the chat opens', () => {
  const longAgo = Date.now() - 30 * 3_600_000;
  const oldHistory = async (_n?: number, before?: number) =>
    before === undefined || before > longAgo
      ? saved(5, longAgo, 'old question', 'Old answer.')
      : [];

  test('after a pause the chat is empty, with no scroll into history, until Earlier conversation', async () => {
    mockHistory.mockImplementation(oldHistory);
    await render(<AskScreen />);
    await screen.findByLabelText('Earlier conversation');
    expect(screen.queryByText('Old answer.')).toBeNull();
    await fireEvent.press(screen.getByLabelText('Earlier conversation'));
    expect(await screen.findByText('Old answer.')).toBeTruthy();
  });

  test('without a pause it opens at the latest message, not animated into mid-history', async () => {
    await render(<AskScreen />);
    await screen.findByText('Level 2, by the lift.');
    expect(screen.queryByLabelText('Earlier conversation')).toBeNull();
    expect(screen.queryByLabelText('Scroll to the latest message')).toBeNull();
  });
});

describe('an answer that takes too long (emulator, 23 Dec 2026)', () => {
  const pending: { end: (text: string) => void; status: (l: string) => void }[] = [];
  const ok = (text: string) => ({ text, usedPhoto: null, sources: [], ms: 1, ttftMs: 1 });
  beforeEach(() => {
    jest.useFakeTimers();
    pending.length = 0;
    mockLife = () => 0;
    mockReading = false;
    mockAnswer.mockImplementation(
      (_q: string, _p: unknown, _t: unknown, o: { onStatus: (l: string) => void }) =>
        new Promise((resolve) =>
          pending.push({ end: (text) => resolve(ok(text)), status: o.onStatus }),
        ),
    );
  });
  afterEach(async () => {
    // Taken down on the fake clock it ran on.
    await cleanup();
    jest.useRealTimers();
  });
  const pass = (ms: number) => act(async () => jest.advanceTimersByTimeAsync(ms));
  const ask = async (text: string) => {
    await send(text);
    await pass(10);
  };
  const open = async () => {
    await render(<AskScreen />);
    await screen.findByText('Level 2, by the lift.');
    await pass(2000);
  };

  test('prompts still being read in: it says it is getting ready and waits', async () => {
    mockLife = () => Date.now();
    mockReading = true;
    await open();
    await ask('longest river in Europe?');
    await pass(170_000);
    expect(screen.queryByText(/took too long on this phone/)).toBeNull();
    expect(screen.getByText(/Getting ready/)).toBeTruthy();
    mockReading = false;
    await act(async () => pending[0].end('The Volga.'));
    await pass(10);
    expect(screen.getByText('The Volga.')).toBeTruthy();
  });

  test('given up on: it stays stopped until it has really ended, and only then is the next asked', async () => {
    await open();
    await ask('longest river in Europe?');
    mockStop.mockClear();
    mockOver.mockClear();
    await pass(125_000);
    expect(screen.getByText(/took too long on this phone/)).toBeTruthy();
    expect(mockStop).toHaveBeenCalled();
    expect(mockOver).not.toHaveBeenCalled();
    // The next question waits for the old one to end: it must not wake it up.
    await ask('and in Asia?');
    expect(mockAnswer.mock.calls.length).toBe(1);
    expect(mockOver).not.toHaveBeenCalled();
    await act(async () => pending[0].end(''));
    await pass(1500);
    expect(mockOver).toHaveBeenCalled();
    expect(mockAnswer.mock.calls.length).toBe(2);
    await act(async () => pending[1].end('The Yangtze.'));
    await pass(10);
    expect(screen.getByText('The Yangtze.')).toBeTruthy();
  });

  test('one that never ends does not hold the next question for good', async () => {
    await open();
    await ask('longest river in Europe?');
    await pass(125_000);
    await ask('and in Asia?');
    await pass(40_000);
    expect(mockAnswer.mock.calls.length).toBe(2);
  });
});
