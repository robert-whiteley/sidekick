import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { Platform } from 'react-native';

import { notices } from '@/engine/notices';
import { AskScreen } from '@/features/ask/AskScreen';

const mockAnswer = jest.fn();
const mockStop = jest.fn();
const mockShared = jest.fn();
const PDF = { kind: 'pdf', name: 'notes.pdf', at: 1, text: 'The notes.' };
const mockFile: { next: Record<string, unknown> } = { next: PDF };
const mockListeners: Record<string, (e: Record<string, unknown>) => void> = {};

jest.mock('@op-engineering/op-sqlite', () => ({ open: jest.fn() }));
const mockCamera = { granted: false };
jest.mock('expo-camera', () => {
  const { Component } = jest.requireActual('react');
  class CameraView extends Component {
    takePictureAsync = async () => ({ uri: 'file:///cache/shot.jpg' });
    render() {
      return null;
    }
  }
  return {
    CameraView,
    useCameraPermissions: () => [
      { granted: mockCamera.granted },
      jest.fn(async () => ({ granted: mockCamera.granted })),
    ],
  };
});
jest.mock('expo-symbols', () => ({ SymbolView: () => null }));
jest.mock('expo-router', () => ({ router: { push: jest.fn() }, useFocusEffect: jest.fn() }));
jest.mock('@/features/ask/chat-history', () => ({
  loadChatHistory: async () => [
    { id: 'h1q', role: 'user', text: 'where did I park?', at: 1 },
    { id: 'h1a', role: 'assistant', text: 'Level 2, by the lift.', at: 1 },
  ],
}));
jest.mock('@/engine/assistant', () => ({
  DEFAULT_PHOTO_QUESTION: 'What am I looking at?',
  answer: (...a: unknown[]) => mockAnswer(...a),
  leaveOffTheRecord: jest.fn(),
}));
jest.mock('@/engine/llm', () => ({
  ensureLlm: async () => ({ backend: 'cpu' }),
  cancelLlm: jest.fn(),
  stopAnswer: () => mockStop(),
  answerOver: jest.fn(),
  holdBackground: jest.fn(),
  releaseBackground: jest.fn(),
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
  attachmentFor: async () => mockFile.next,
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
    pttStart: () => mockPtt.start(),
    pttStop: () => mockPtt.stop(),
  },
}));
const mockPtt = {
  start: jest.fn(),
  stop: jest.fn(async () => ({ text: '', voice: null as number[] | null })),
};

beforeEach(() => {
  mockFile.next = PDF;
  mockCamera.granted = false;
  mockAnswer.mockReset();
  mockAnswer.mockImplementation(async (_q: string, _p: unknown, onText: (t: string) => void) => {
    onText('A red car.');
    return { text: 'A red car.', usedPhoto: null, sources: [], ms: 1, ttftMs: 1 };
  });
});

test('a ChatGPT-simple chat: no app name or status, history shown, mic until you type', async () => {
  await render(<AskScreen />);
  expect(await screen.findByText('Level 2, by the lift.')).toBeTruthy();
  expect(screen.queryByText('Sidekick')).toBeNull();
  expect(screen.queryByText(/Ready/)).toBeNull();
  expect(screen.queryByText('Speak')).toBeNull();
  expect(screen.getByPlaceholderText('Ask Sidekick')).toBeTruthy();
  expect(screen.getByLabelText('Talk')).toBeTruthy();
  expect(screen.queryByLabelText('Send')).toBeNull();
  await fireEvent.changeText(screen.getByPlaceholderText('Ask Sidekick'), 'what car?');
  expect(screen.getByLabelText('Send')).toBeTruthy();
});

test('sending adds the question and the answer to the chat', async () => {
  await render(<AskScreen />);
  await screen.findByText('Level 2, by the lift.');
  await fireEvent.changeText(screen.getByPlaceholderText('Ask Sidekick'), 'what car?');
  await fireEvent.press(screen.getByLabelText('Send'));
  expect(await screen.findByText('A red car.')).toBeTruthy();
  expect(screen.getByText('what car?')).toBeTruthy();
  expect(mockAnswer.mock.calls[0][3]).toMatchObject({ offTheRecord: false });
});

test('long-press send no longer goes Off the record (that is in the menu); Return is a new line', async () => {
  await render(<AskScreen />);
  await screen.findByText('Level 2, by the lift.');
  const box = screen.getByPlaceholderText('Ask Sidekick');
  expect(box.props.onSubmitEditing).toBeUndefined();
  expect(box.props.submitBehavior).toBeUndefined();
  await fireEvent.changeText(box, 'secret?');
  await fireEvent(screen.getByLabelText('Send'), 'longPress');
  expect(mockAnswer).not.toHaveBeenCalled();
  expect(screen.queryByText(/this chat won.t be saved/)).toBeNull();
  expect(screen.getByDisplayValue('secret?')).toBeTruthy();
});

const heard = (text: string) =>
  act(async () => mockListeners.onPartialTranscript({ text, source: 'ptt' }));
/** A quick press on the mic (its label changes while listening). */
const tapMic = async () => {
  const mic = screen.getByLabelText(/^(Talk|Listening, tap when done)$/);
  await fireEvent(mic, 'pressIn');
  await fireEvent(mic, 'pressOut');
};

test('tap the mic: the words stream into the box and stay there to edit or send; nothing is sent', async () => {
  mockPtt.start.mockClear();
  mockPtt.stop.mockResolvedValueOnce({ text: 'what is the weather today', voice: null });
  await render(<AskScreen />);
  await screen.findByText('Level 2, by the lift.');
  await tapMic();
  expect(mockPtt.start).toHaveBeenCalledTimes(1);
  expect(screen.getByLabelText('Listening, tap when done')).toBeTruthy();
  // No Send while listening: tap the mic to finish first.
  expect(screen.queryByLabelText('Send')).toBeNull();
  await heard('what is');
  expect(screen.getByDisplayValue('what is')).toBeTruthy();
  await heard('what is the weather');
  expect(screen.getByDisplayValue('what is the weather')).toBeTruthy();
  // Not shown twice: the words are in the box, not the status line.
  expect(screen.queryByText(/“what is the weather…”/)).toBeNull();
  await tapMic();
  expect(await screen.findByDisplayValue('what is the weather today')).toBeTruthy();
  expect(mockAnswer).not.toHaveBeenCalled();
  expect(screen.getByLabelText('Talk')).toBeTruthy();
  await fireEvent.press(screen.getByLabelText('Send'));
  expect(await screen.findByText('A red car.')).toBeTruthy();
  expect(mockAnswer.mock.calls[0][0]).toBe('what is the weather today');
});

test('hold the mic: let go and the words stay in the box after what was typed', async () => {
  let now = 1_000_000;
  const clock = jest.spyOn(Date, 'now').mockImplementation(() => now);
  try {
    mockPtt.stop.mockResolvedValueOnce({ text: 'and tomorrow', voice: null });
    await render(<AskScreen />);
    await screen.findByText('Level 2, by the lift.');
    await fireEvent.changeText(screen.getByPlaceholderText('Ask Sidekick'), 'weather today?');
    await fireEvent(screen.getByLabelText('Talk'), 'pressIn');
    await heard('and');
    expect(screen.getByDisplayValue('weather today? and')).toBeTruthy();
    now += 2000;
    await fireEvent(screen.getByLabelText('Listening, tap when done'), 'pressOut');
    expect(await screen.findByDisplayValue('weather today? and tomorrow')).toBeTruthy();
    expect(mockAnswer).not.toHaveBeenCalled();
  } finally {
    clock.mockRestore();
  }
});

test('typing while dictating is kept; later words go after it; nothing heard keeps the box', async () => {
  mockPtt.stop.mockResolvedValueOnce({ text: 'call mum tonight please', voice: null });
  await render(<AskScreen />);
  await screen.findByText('Level 2, by the lift.');
  await tapMic();
  await heard('call mom');
  await fireEvent.changeText(screen.getByDisplayValue('call mom'), 'call mum');
  await heard('call mom tonight');
  expect(screen.getByDisplayValue('call mum tonight')).toBeTruthy();
  await tapMic();
  expect(await screen.findByDisplayValue('call mum tonight please')).toBeTruthy();
  // A second dictation that hears nothing leaves the text alone.
  mockPtt.stop.mockResolvedValueOnce({ text: '', voice: null });
  await tapMic();
  await tapMic();
  expect(await screen.findByText("I didn't catch that.")).toBeTruthy();
  expect(screen.getByDisplayValue('call mum tonight please')).toBeTruthy();
  expect(mockAnswer).not.toHaveBeenCalled();
});

test('notices: info is a faint line, a decision is a card with buttons', async () => {
  await render(<AskScreen />);
  const onAction = jest.fn();
  await act(async () => {
    notices.post({ key: 'fps', kind: 'info', text: 'Frame rate lowered: phone is hot' });
    notices.post(
      {
        key: 'storage',
        kind: 'decision',
        text: 'Storage runs out in 3 days',
        actions: [{ label: 'Keep video 7 days', id: 'keep7' }],
      },
      onAction,
    );
  });
  expect(screen.getByText('Frame rate lowered: phone is hot')).toBeTruthy();
  await fireEvent.press(screen.getByText('Keep video 7 days'));
  expect(onAction).toHaveBeenCalledWith('keep7');
  expect(screen.queryByText('Storage runs out in 3 days')).toBeNull();
  await act(async () => notices.dismiss('fps'));
});

test('opening the chat turns listening back on if it was on before the app was killed', async () => {
  const { resumeListening } = jest.requireMock('@/engine/listen');
  resumeListening.mockClear();
  await render(<AskScreen />);
  expect(resumeListening).toHaveBeenCalledTimes(1);
});

test('the Listen button follows the real microphone when it is stopped from the notification', async () => {
  jest.useFakeTimers();
  Platform.OS = 'android';
  try {
    mockListening.on = true;
    await render(<AskScreen />);
    expect(await screen.findByText('Level 2, by the lift.')).toBeTruthy();
    const on = () =>
      screen.getByLabelText('Listen in the background').props.accessibilityState?.checked;
    expect(on()).toBe(true);
    mockListening.on = false; // Stop pressed in the notification
    await act(async () => {
      jest.advanceTimersByTime(3500);
    });
    expect(on()).toBe(false);
  } finally {
    mockListening.on = false;
    Platform.OS = 'ios';
    jest.useRealTimers();
  }
});

test('the iPhone has no background Listen button (hold the mic instead)', async () => {
  await render(<AskScreen />);
  expect(await screen.findByText('Level 2, by the lift.')).toBeTruthy();
  expect(screen.queryByLabelText('Listen in the background')).toBeNull();
});

test('typed while answering: queued in order, then each answered in turn', async () => {
  const finish: (() => void)[] = [];
  mockAnswer.mockImplementation(
    (q: string, _p: unknown, onText: (t: string) => void) =>
      new Promise((resolve) => {
        onText(`Writing about ${q}`);
        finish.push(() =>
          resolve({ text: `About ${q}.`, usedPhoto: null, sources: [], ms: 1, ttftMs: 1 }),
        );
      }),
  );
  await render(<AskScreen />);
  await screen.findByText('Level 2, by the lift.');
  const box = screen.getByPlaceholderText('Ask Sidekick');
  await fireEvent.changeText(box, 'one');
  await fireEvent.press(screen.getByLabelText('Send'));
  expect(await screen.findByText('Writing about one')).toBeTruthy();
  expect(screen.getByLabelText('Stop')).toBeTruthy();
  await fireEvent.changeText(box, 'two');
  await fireEvent.press(screen.getByLabelText('Send'));
  await fireEvent.changeText(box, 'three');
  await fireEvent.press(screen.getByLabelText('Send'));
  expect(screen.getByText('Next')).toBeTruthy();
  expect(screen.getByText('Queued')).toBeTruthy();
  // Removed before it starts: never asked.
  await fireEvent.press(screen.getAllByText('Remove')[1]);
  expect(screen.queryByText('three')).toBeNull();
  expect(mockAnswer).toHaveBeenCalledTimes(1);
  await act(async () => finish.shift()!());
  expect(await screen.findByText('Writing about two')).toBeTruthy();
  expect(screen.getByText('About one.')).toBeTruthy();
  expect(mockAnswer).toHaveBeenCalledTimes(2);
  await act(async () => finish.shift()!());
  expect(await screen.findByText('About two.')).toBeTruthy();
  expect(mockAnswer.mock.calls.map((c) => c[0])).toEqual(['one', 'two']);
});

test('Send now stops the answer (kept, marked stopped); an unanswered one is asked with it', async () => {
  mockStop.mockReset();
  const pending: ((text: string) => void)[] = [];
  mockAnswer.mockImplementation(
    (_q: string) =>
      new Promise((resolve) =>
        pending.push((text) => resolve({ text, usedPhoto: null, sources: [], ms: 1, ttftMs: 1 })),
      ),
  );
  await render(<AskScreen />);
  await screen.findByText('Level 2, by the lift.');
  const box = screen.getByPlaceholderText('Ask Sidekick');
  await fireEvent.changeText(box, 'weather?');
  await fireEvent.press(screen.getByLabelText('Send'));
  await fireEvent.changeText(box, 'and tomorrow?');
  await fireEvent.press(screen.getByLabelText('Send'));
  await fireEvent.press(screen.getByText('Send now'));
  expect(mockStop).toHaveBeenCalledTimes(1);
  // Stopped before any words: nothing written.
  await act(async () => pending.shift()!(''));
  expect(await screen.findByText('Stopped')).toBeTruthy();
  expect(mockAnswer.mock.calls[1][0]).toBe('weather?\n\nand tomorrow?');
  await act(async () => pending.shift()!('Sunny today and tomorrow.'));
  expect(await screen.findByText('Sunny today and tomorrow.')).toBeTruthy();
  expect(screen.getByText('weather?')).toBeTruthy();
  expect(screen.getByText('and tomorrow?')).toBeTruthy();
});

test('long-press send while answering sends now', async () => {
  mockStop.mockReset();
  const pending: ((text: string) => void)[] = [];
  mockAnswer.mockImplementation(
    (_q: string, _p: unknown, onText: (t: string) => void) =>
      new Promise((resolve) => {
        onText('Part of it');
        pending.push((text) => resolve({ text, usedPhoto: null, sources: [], ms: 1, ttftMs: 1 }));
      }),
  );
  await render(<AskScreen />);
  await screen.findByText('Level 2, by the lift.');
  const box = screen.getByPlaceholderText('Ask Sidekick');
  await fireEvent.changeText(box, 'long story?');
  await fireEvent.press(screen.getByLabelText('Send'));
  await fireEvent.changeText(box, 'short one');
  await fireEvent(screen.getByLabelText('Send'), 'longPress');
  expect(mockStop).toHaveBeenCalledTimes(1);
  await act(async () => pending.shift()!('Part of it'));
  expect(await screen.findByText('Stopped')).toBeTruthy();
  // Something was written: the new message is asked alone (the model has the part-answer).
  expect(mockAnswer.mock.calls[1][0]).toBe('short one');
  expect(mockAnswer.mock.calls[1][3]).toMatchObject({ offTheRecord: false });
  await act(async () => pending.shift()!('Done.'));
});

test('with a file attached the request is still sorted: a setting is changed, not answered about the file', async () => {
  mockShared.mockReset();
  mockShared.mockResolvedValue({ text: 'The file says hello.', ms: 1 });
  mockAnswer.mockImplementation(async (_q: string, _p: unknown, onText: (t: string) => void) => {
    onText('Spoken answers are off.');
    return { text: 'Spoken answers are off.', usedPhoto: null, sources: [], ms: 1, ttftMs: 1 };
  });
  await render(<AskScreen />);
  await screen.findByText('Level 2, by the lift.');
  await fireEvent.press(screen.getByLabelText('Attach a file'));
  expect(await screen.findByText(/notes\.pdf/)).toBeTruthy();
  const box = screen.getByPlaceholderText(/./);
  await fireEvent.changeText(box, 'turn off spoken answers');
  await fireEvent.press(screen.getByLabelText('Send'));
  expect(await screen.findByText('Spoken answers are off.')).toBeTruthy();
  expect(mockAnswer.mock.calls[0][3]).toMatchObject({ attached: true });
  expect(mockShared).not.toHaveBeenCalled();
  // No phone tool chosen: answered about the file.
  mockAnswer.mockImplementation(async () => ({
    text: '',
    usedPhoto: null,
    sources: [],
    ms: 0,
    ttftMs: 0,
    notTool: true,
  }));
  await fireEvent.changeText(box, 'what does it say?');
  await fireEvent.press(screen.getByLabelText('Send'));
  expect(await screen.findByText('The file says hello.')).toBeTruthy();
  expect(mockShared.mock.calls[0][1]).toBe('what does it say?');
});

test('an offline answer the model says needed the web gets the browser link', async () => {
  mockAnswer.mockImplementation(
    async (
      _q: string,
      _p: unknown,
      onText: (t: string) => void,
      o: { onWebOffer?: () => void },
    ) => {
      onText("I don't know when it opened.");
      setTimeout(() => o.onWebOffer?.(), 0);
      return {
        text: "I don't know when it opened.",
        usedPhoto: null,
        sources: [],
        ms: 1,
        ttftMs: 1,
      };
    },
  );
  await render(<AskScreen />);
  await screen.findByText('Level 2, by the lift.');
  await fireEvent.changeText(
    screen.getByPlaceholderText('Ask Sidekick'),
    'when did the bridge open?',
  );
  await fireEvent.press(screen.getByLabelText('Send'));
  expect(await screen.findByText("I don't know when it opened.")).toBeTruthy();
  expect(await screen.findByText('Search in your browser')).toBeTruthy();
});

test('an ordinary answer has no browser link', async () => {
  await render(<AskScreen />);
  await screen.findByText('Level 2, by the lift.');
  await fireEvent.changeText(screen.getByPlaceholderText('Ask Sidekick'), 'what car?');
  await fireEvent.press(screen.getByLabelText('Send'));
  expect(await screen.findByText('A red car.')).toBeTruthy();
  expect(screen.queryByText('Search in your browser')).toBeNull();
});

const waitingAnswers = () => {
  const pending: ((text: string) => void)[] = [];
  mockAnswer.mockImplementation(
    () =>
      new Promise((resolve) =>
        pending.push((text) => resolve({ text, usedPhoto: null, sources: [], ms: 1, ttftMs: 1 })),
      ),
  );
  return pending;
};

test('talked over, then nothing heard: the stopped answer says so instead of staying empty', async () => {
  jest.useFakeTimers({ doNotFake: ['Date'] });
  try {
    const pending = waitingAnswers();
    await render(<AskScreen />);
    await screen.findByText('Level 2, by the lift.');
    await act(async () => mockListeners.onQuestion({ text: 'time in Tokyo?', followUp: false }));
    await act(async () => mockListeners.onBargeIn({}));
    // Stopped before a word; the correction was cut off and never arrives.
    await act(async () => pending.shift()!(''));
    expect(screen.queryByText(/didn't catch what you said/)).toBeNull();
    await act(async () => {
      jest.advanceTimersByTime(16_000);
    });
    expect(screen.getByText(/didn't catch what you said/)).toBeTruthy();
  } finally {
    jest.useRealTimers();
  }
});

test('talked over, then the question comes: answered with the stopped one, no "didn\'t catch"', async () => {
  jest.useFakeTimers({ doNotFake: ['Date'] });
  try {
    const pending = waitingAnswers();
    await render(<AskScreen />);
    await screen.findByText('Level 2, by the lift.');
    await act(async () => mockListeners.onQuestion({ text: 'time in Tokyo?', followUp: false }));
    await act(async () => mockListeners.onBargeIn({}));
    await act(async () => pending.shift()!(''));
    await act(async () => mockListeners.onQuestion({ text: 'no, in Osaka', followUp: true }));
    expect(mockAnswer.mock.calls[1][0]).toBe('time in Tokyo?\n\nno, in Osaka');
    await act(async () => pending.shift()!('It is 9 pm in Osaka.'));
    await act(async () => {
      jest.advanceTimersByTime(16_000);
    });
    expect(screen.getByText('It is 9 pm in Osaka.')).toBeTruthy();
    expect(screen.queryByText(/didn't catch what you said/)).toBeNull();
  } finally {
    jest.useRealTimers();
  }
});

test('a picked picture waits in the composer (nothing asked) until Send, then goes as one message', async () => {
  mockFile.next = { kind: 'image', name: 'cat.jpg', at: 2, path: '/cache/cat.jpg' };
  await render(<AskScreen />);
  await screen.findByText('Level 2, by the lift.');
  await fireEvent.press(screen.getByLabelText('Attach a file'));
  expect(await screen.findByLabelText('Picture attached')).toBeTruthy();
  expect(mockAnswer).not.toHaveBeenCalled();
  // Send shows with no words: the picture can go on its own.
  expect(screen.getByLabelText('Send')).toBeTruthy();
  await fireEvent.changeText(screen.getByPlaceholderText(/./), 'what breed?');
  await fireEvent.press(screen.getByLabelText('Send'));
  expect(await screen.findByText('A red car.')).toBeTruthy();
  expect(mockAnswer).toHaveBeenCalledTimes(1);
  expect(mockAnswer.mock.calls[0].slice(0, 2)).toEqual(['what breed?', '/cache/cat.jpg']);
  expect(screen.getByText('what breed?')).toBeTruthy();
  expect(screen.queryByLabelText('Picture attached')).toBeNull();
});

test('the × removes a waiting picture; nothing is sent', async () => {
  mockFile.next = { kind: 'image', name: 'cat.jpg', at: 2, path: '/cache/cat.jpg' };
  await render(<AskScreen />);
  await screen.findByText('Level 2, by the lift.');
  await fireEvent.press(screen.getByLabelText('Attach a file'));
  await fireEvent.press(await screen.findByLabelText('Remove picture'));
  expect(screen.queryByLabelText('Picture attached')).toBeNull();
  expect(screen.queryByLabelText('Send')).toBeNull();
  expect(screen.getByLabelText('Talk')).toBeTruthy();
  expect(mockAnswer).not.toHaveBeenCalled();
});

test('the shutter puts the photo in the composer and closes the camera; Send asks about it', async () => {
  mockCamera.granted = true;
  await render(<AskScreen />);
  await screen.findByText('Level 2, by the lift.');
  await fireEvent.press(screen.getByLabelText('Camera'));
  await fireEvent.press(screen.getByLabelText('Take photo'));
  expect(await screen.findByLabelText('Photo attached')).toBeTruthy();
  expect(screen.queryByLabelText('Close camera')).toBeNull();
  expect(mockAnswer).not.toHaveBeenCalled();
  // Nothing typed: the plain photo question; the bubble shows just the photo.
  await fireEvent.press(screen.getByLabelText('Send'));
  expect(await screen.findByText('A red car.')).toBeTruthy();
  expect(mockAnswer.mock.calls[0].slice(0, 2)).toEqual([
    'What am I looking at?',
    '/cache/shot.jpg',
  ]);
  expect(screen.queryByText('What am I looking at?')).toBeNull();
});

test('a file from the paperclip waits as a chip; sent, the bubble shows it and it stays the topic', async () => {
  mockShared.mockReset();
  mockShared.mockResolvedValue({ text: 'It is about cats.', ms: 1 });
  mockAnswer.mockImplementation(async () => ({
    text: '',
    usedPhoto: null,
    sources: [],
    ms: 0,
    ttftMs: 0,
    notTool: true,
  }));
  await render(<AskScreen />);
  await screen.findByText('Level 2, by the lift.');
  await fireEvent.press(screen.getByLabelText('Attach a file'));
  expect(await screen.findByText('PDF · notes.pdf')).toBeTruthy();
  expect(screen.queryByLabelText('Stop asking about this')).toBeNull();
  expect(mockAnswer).not.toHaveBeenCalled();
  await fireEvent.changeText(screen.getByPlaceholderText(/./), 'what is it about?');
  await fireEvent.press(screen.getByLabelText('Send'));
  expect(await screen.findByText('It is about cats.')).toBeTruthy();
  expect(screen.getByLabelText('Attached: PDF · notes.pdf')).toBeTruthy();
  expect(screen.getByText('what is it about?')).toBeTruthy();
  expect(screen.queryByLabelText('Remove PDF · notes.pdf')).toBeNull();
  expect(screen.getByLabelText('Stop asking about this')).toBeTruthy();
});
