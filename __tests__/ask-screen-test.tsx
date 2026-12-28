import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { Platform } from 'react-native';
import { handOffPage } from '@/engine/browser-handoff';
import { offerNewChat } from '@/engine/new-chat';

import { continueAfter, resetContinue } from '@/engine/continue-request';
import { notices } from '@/engine/notices';
import { updateSettings } from '@/engine/settings';
import { AskScreen } from '@/features/ask/AskScreen';
import { chatBridge } from '@/features/ask/chat-bridge';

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
    { id: 'h1q', role: 'user', text: 'where did I park?', at: Date.now() - 60_000 },
    { id: 'h1a', role: 'assistant', text: 'Level 2, by the lift.', at: Date.now() - 60_000 },
  ],
}));
jest.mock('@/engine/assistant', () => ({
  DEFAULT_PHOTO_QUESTION: 'What am I looking at?',
  answer: (...a: unknown[]) => mockAnswer(...a),
  leaveOffTheRecord: jest.fn(),
  startNewChat: jest.fn(),
}));
jest.mock('@/engine/llm', () => ({
  ensureLlm: async () => ({ backend: 'cpu' }),
  cancelLlm: jest.fn(),
  stopAnswer: () => mockStop(),
  answerOver: jest.fn(),
  lastSignOfLife: () => 0,
  readingPromptIn: () => false,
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
const mockMic = { ask: jest.fn(async () => true) };
jest.mock('@/engine/listen', () => ({
  configureListening: jest.fn(),
  isListening: () => mockListening.on,
  askMicPermission: () => mockMic.ask(),
  startListening: async () => null,
  stopListening: jest.fn(),
  resumeListening: jest.fn(async () => false),
}));
const mockSpeakerMade = jest.fn();
const mockSpeakerFinish = jest.fn();
jest.mock('@/engine/speaker', () => ({
  StreamingSpeaker: class {
    mockOn: boolean;
    constructor(on: boolean) {
      this.mockOn = on;
      mockSpeakerMade(on);
    }
    update() {}
    finish(text: string) {
      if (this.mockOn) mockSpeakerFinish(text);
    }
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
  saveShown: (...a: unknown[]) => mockSaveShown(...a),
  dropShownOffers: async () => {},
}));
const mockSaveShown = jest.fn(async (..._a: unknown[]) => {});
jest.mock('@/features/ask/LiveConversation', () => ({ LiveConversation: () => null }));
const mockOpenSearch = jest.fn(async (_query: string, _question: string) => {});
jest.mock('@/features/ask/WebLookupUi', () => ({
  openSearchWindow: (q: string, asked: string) => mockOpenSearch(q, asked),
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
    listenForReply: () => mockReplyWindow(),
  },
}));
const mockReplyWindow = jest.fn();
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

test('what the answer showed is kept with the saved exchange: sources, search, file buttons', async () => {
  const web = [{ name: 'Wikipedia', title: 'Lima', url: 'https://w.example', text: 'Long' }];
  const base = { usedPhoto: null, sources: [], ms: 1, ttftMs: 1 };
  mockAnswer.mockResolvedValueOnce({ ...base, text: 'Lima.', web, webLink: true, momentId: 41 });
  // A file's answer: saved, but not one Try again can take back.
  const links = [{ label: 'Save', open: 'savedoc:x' }];
  mockAnswer.mockResolvedValueOnce({ ...base, text: 'Made.', links, local: true, savedId: 42 });
  mockSaveShown.mockClear();
  await render(<AskScreen />);
  await screen.findByText('Level 2, by the lift.');
  for (const [q, a] of [
    ['capital of Peru?', 'Lima.'],
    ['make a file', 'Made.'],
  ]) {
    await fireEvent.changeText(screen.getByPlaceholderText('Ask Sidekick'), q);
    await fireEvent.press(screen.getByLabelText('Send'));
    await screen.findByText(a);
  }
  await waitFor(() => expect(mockSaveShown).toHaveBeenCalledTimes(2));
  expect(mockSaveShown.mock.calls).toEqual([
    [41, { web: [{ ...web[0], text: '' }], webAsk: { question: 'capital of Peru?' } }],
    [42, { links }],
  ]);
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
/** A quick press on the mic (dictating, it is the Send arrow). */
const tapMic = async () => {
  const mic =
    screen.queryByLabelText('Talk') ?? screen.getByLabelText(/^(Send|Listening, tap when done)$/);
  await fireEvent(mic, 'pressIn');
  await fireEvent(mic, 'pressOut');
};
const stopDictating = () => fireEvent.press(screen.getByLabelText('Stop dictating'));
/** The final text from the recogniser, given when the test says so. */
const finalLater = () => {
  let give: (text: string) => void = () => {};
  mockPtt.stop.mockImplementationOnce(
    () => new Promise((res) => (give = (text) => res({ text, voice: null }))),
  );
  return (text: string) => act(async () => give(text));
};

test('tap the mic: the words stream in, and the Send arrow it turned into sends them all, the last ones too', async () => {
  mockPtt.start.mockClear();
  const final = finalLater();
  await render(<AskScreen />);
  await screen.findByText('Level 2, by the lift.');
  await tapMic();
  expect(mockPtt.start).toHaveBeenCalledTimes(1);
  // The mic is now the Send arrow, with Stop dictating just left of it.
  expect(screen.queryByLabelText('Talk')).toBeNull();
  expect(screen.getAllByLabelText('Send')).toHaveLength(1);
  expect(screen.getByLabelText('Stop dictating')).toBeTruthy();
  expect(screen.getByText('Tap Send when done')).toBeTruthy();
  await heard('what is');
  expect(screen.getByDisplayValue('what is')).toBeTruthy();
  await heard('what is the weather');
  expect(screen.getByDisplayValue('what is the weather')).toBeTruthy();
  // Not shown twice: the words are in the box, not the status line.
  expect(screen.queryByText(/“what is the weather…”/)).toBeNull();
  await tapMic();
  // Words still coming after the tap, then the recogniser's final text: all of it is sent.
  await heard('what is the weather today');
  expect(screen.getByDisplayValue('what is the weather today')).toBeTruthy();
  expect(mockAnswer).not.toHaveBeenCalled();
  await final('what is the weather today in Leeds');
  expect(await screen.findByText('A red car.')).toBeTruthy();
  expect(mockAnswer).toHaveBeenCalledTimes(1);
  expect(mockAnswer.mock.calls[0][0]).toBe('what is the weather today in Leeds');
  expect(screen.getByLabelText('Talk')).toBeTruthy();
});

test('the final text slow to come: after a short wait, everything heard so far is sent', async () => {
  jest.useFakeTimers();
  try {
    finalLater();
    await render(<AskScreen />);
    await screen.findByText('Level 2, by the lift.');
    await tapMic();
    await heard('buy milk');
    await tapMic();
    await heard('buy milk and eggs');
    await act(async () => {
      jest.advanceTimersByTime(4000);
    });
    expect(mockAnswer).not.toHaveBeenCalled();
    // Send pressed again meanwhile: nothing is sent twice.
    await fireEvent.press(screen.getByLabelText('Send'));
    await act(async () => {
      jest.advanceTimersByTime(1500);
    });
    expect(await screen.findByText('A red car.')).toBeTruthy();
    expect(mockAnswer).toHaveBeenCalledTimes(1);
    expect(mockAnswer.mock.calls[0][0]).toBe('buy milk and eggs');
  } finally {
    jest.useRealTimers();
  }
});

test('Stop dictating: the words stay in the box to edit; then the normal Send sends them', async () => {
  mockPtt.stop.mockResolvedValueOnce({ text: 'remind me at six', voice: null });
  await render(<AskScreen />);
  await screen.findByText('Level 2, by the lift.');
  await tapMic();
  await heard('remind me at');
  await stopDictating();
  expect(await screen.findByDisplayValue('remind me at six')).toBeTruthy();
  expect(mockAnswer).not.toHaveBeenCalled();
  expect(screen.queryByLabelText('Stop dictating')).toBeNull();
  expect(screen.getByLabelText('Talk')).toBeTruthy();
  await fireEvent.changeText(screen.getByDisplayValue('remind me at six'), 'remind me at seven');
  await fireEvent.press(screen.getByLabelText('Send'));
  expect(await screen.findByText('A red car.')).toBeTruthy();
  expect(mockAnswer.mock.calls[0][0]).toBe('remind me at seven');
});

test('a screen reader double-taps the mic to start and the Send arrow to send', async () => {
  mockPtt.stop.mockResolvedValueOnce({ text: 'call Sam', voice: null });
  await render(<AskScreen />);
  await screen.findByText('Level 2, by the lift.');
  const activate = { nativeEvent: { actionName: 'activate' } };
  await fireEvent(screen.getByLabelText('Talk'), 'accessibilityAction', activate);
  expect(screen.getByLabelText('Stop dictating')).toBeTruthy();
  await fireEvent(screen.getByLabelText('Send'), 'accessibilityAction', activate);
  expect(await screen.findByText('A red car.')).toBeTruthy();
  expect(mockAnswer.mock.calls[0][0]).toBe('call Sam');
});

/** A held press on the mic: down at (0, 0), let go [ms] later at (x, 0). */
const holdMic = async (ms: number, words: string[], x = 0) => {
  let now = 1_000_000;
  const clock = jest.spyOn(Date, 'now').mockImplementation(() => now);
  try {
    await fireEvent(screen.getByLabelText('Talk'), 'pressIn', {
      nativeEvent: { pageX: 0, pageY: 0 },
    });
    for (const w of words) await heard(w);
    now += ms;
    await fireEvent(screen.getByLabelText('Send'), 'pressOut', {
      nativeEvent: { pageX: x, pageY: 0 },
    });
  } finally {
    clock.mockRestore();
  }
};

test('hold the mic and let go: what was said is sent, after what was typed', async () => {
  mockPtt.stop.mockResolvedValueOnce({ text: 'and tomorrow', voice: null });
  await render(<AskScreen />);
  await screen.findByText('Level 2, by the lift.');
  await fireEvent.changeText(screen.getByPlaceholderText('Ask Sidekick'), 'weather today?');
  await holdMic(2000, ['and']);
  expect(await screen.findByText('A red car.')).toBeTruthy();
  expect(mockAnswer.mock.calls[0][0]).toBe('weather today? and tomorrow');
});

test('sent by the mic (hold and let go): the answer is spoken, as for any voice question', async () => {
  mockPtt.stop.mockResolvedValueOnce({ text: 'what time is it', voice: null });
  await render(<AskScreen />);
  await screen.findByText('Level 2, by the lift.');
  mockSpeakerMade.mockClear();
  await holdMic(2000, ['what']);
  expect(await screen.findByText('A red car.')).toBeTruthy();
  expect(mockSpeakerMade).toHaveBeenCalledWith(true);
});

test('a spoken answer put right afterwards: the correction is spoken too', async () => {
  let putRight: ((text: string, line: string) => void) | undefined;
  mockAnswer.mockImplementationOnce(
    async (
      _q: string,
      _p: unknown,
      onText: (t: string) => void,
      o: { onCorrected?: typeof putRight },
    ) => {
      putRight = o.onCorrected;
      onText('I have muted the group.');
      return { text: 'I have muted the group.', usedPhoto: null, sources: [] };
    },
  );
  mockAnswer.mockResolvedValueOnce({ text: 'Next.', usedPhoto: null, sources: [] });
  mockPtt.stop.mockResolvedValueOnce({ text: 'hush the group', voice: null });
  await render(<AskScreen />);
  await screen.findByText('Level 2, by the lift.');
  mockSpeakerFinish.mockClear();
  await holdMic(2000, ['hush']);
  expect(await screen.findByText('I have muted the group.')).toBeTruthy();
  await act(async () => putRight!('I have muted the group.\n\nNot done.', 'Not done.'));
  expect(mockSpeakerFinish.mock.calls.map((c) => c[0])).toEqual([
    'I have muted the group.',
    'Not done.',
  ]);
  // One that comes after the next answer (a look through the pictures) says which it is about.
  await fireEvent.changeText(screen.getByPlaceholderText('Ask Sidekick'), 'and the next');
  await fireEvent.press(screen.getByLabelText('Send'));
  await screen.findAllByText('Next.');
  mockSpeakerFinish.mockClear();
  await act(async () => putRight!('Seven geese.', 'Seven geese.'));
  expect(mockSpeakerFinish.mock.calls.map((c) => c[0])).toEqual([
    'About the answer before: Seven geese.',
  ]);
});

test('typed and sent: not spoken back', async () => {
  await render(<AskScreen />);
  await screen.findByText('Level 2, by the lift.');
  mockSpeakerMade.mockClear();
  await fireEvent.changeText(screen.getByPlaceholderText('Ask Sidekick'), 'what time is it');
  await fireEvent.press(screen.getByLabelText('Send'));
  expect(await screen.findByText('A red car.')).toBeTruthy();
  expect(mockSpeakerMade).toHaveBeenCalledWith(false);
});

test('hold the mic, slide away and let go: nothing is sent; what was heard stays in the box', async () => {
  mockPtt.stop.mockResolvedValueOnce({ text: 'never mind that', voice: null });
  await render(<AskScreen />);
  await screen.findByText('Level 2, by the lift.');
  await holdMic(2000, ['never mind'], 200);
  expect(await screen.findByDisplayValue('never mind that')).toBeTruthy();
  expect(mockAnswer).not.toHaveBeenCalled();
  expect(screen.getByLabelText('Talk')).toBeTruthy();
});

test('a hold with nothing said sends nothing, not even what was typed', async () => {
  mockPtt.stop.mockResolvedValueOnce({ text: '', voice: null });
  await render(<AskScreen />);
  await screen.findByText('Level 2, by the lift.');
  await fireEvent.changeText(screen.getByPlaceholderText('Ask Sidekick'), 'half a thought');
  await holdMic(1000, []);
  expect(await screen.findByText("I didn't catch that.")).toBeTruthy();
  expect(screen.getByDisplayValue('half a thought')).toBeTruthy();
  expect(mockAnswer).not.toHaveBeenCalled();
});

test('the mic shows listening the moment it is pressed; only the first press waits for the permission', async () => {
  mockPtt.start.mockClear();
  mockMic.ask.mockClear();
  let allow: (ok: boolean) => void = () => {};
  mockMic.ask.mockImplementationOnce(() => new Promise<boolean>((res) => (allow = res)));
  await render(<AskScreen />);
  await screen.findByText('Level 2, by the lift.');
  await tapMic();
  // The permission prompt is still up: the button already shows listening, with how to end it.
  expect(screen.getByLabelText('Stop dictating')).toBeTruthy();
  expect(screen.getByText('Tap Send when done')).toBeTruthy();
  expect(mockPtt.start).not.toHaveBeenCalled();
  await act(async () => allow(true));
  expect(mockPtt.start).toHaveBeenCalledTimes(1);
  await stopDictating();
  expect(await screen.findByLabelText('Talk')).toBeTruthy();
  // The next press starts the microphone in the same step: nothing is asked again.
  await fireEvent(screen.getByLabelText('Talk'), 'pressIn');
  expect(mockPtt.start).toHaveBeenCalledTimes(2);
  expect(mockMic.ask).toHaveBeenCalledTimes(1);
  await fireEvent(screen.getByLabelText('Send'), 'pressOut');
  await stopDictating();
  expect(await screen.findByLabelText('Talk')).toBeTruthy();
});

test('the mic tapped off while the permission is still being asked: nothing starts later', async () => {
  mockPtt.start.mockClear();
  mockPtt.stop.mockClear();
  let allow: (ok: boolean) => void = () => {};
  mockMic.ask.mockImplementationOnce(() => new Promise<boolean>((res) => (allow = res)));
  await render(<AskScreen />);
  await screen.findByText('Level 2, by the lift.');
  await tapMic();
  await tapMic();
  expect(screen.getByLabelText('Talk')).toBeTruthy();
  await act(async () => allow(true));
  expect(mockPtt.start).not.toHaveBeenCalled();
  expect(mockPtt.stop).not.toHaveBeenCalled();
  expect(screen.getByLabelText('Talk')).toBeTruthy();
});

test('the microphone refused: the button goes back, says why, and the next tap asks again', async () => {
  mockPtt.start.mockClear();
  mockMic.ask.mockClear();
  mockMic.ask.mockResolvedValueOnce(false);
  await render(<AskScreen />);
  await screen.findByText('Level 2, by the lift.');
  await tapMic();
  expect(await screen.findByText('Microphone permission is needed.')).toBeTruthy();
  expect(screen.getByLabelText('Talk')).toBeTruthy();
  expect(mockPtt.start).not.toHaveBeenCalled();
  await tapMic();
  expect(mockMic.ask).toHaveBeenCalledTimes(2);
  expect(mockPtt.start).toHaveBeenCalledTimes(1);
  expect(screen.getByLabelText('Stop dictating')).toBeTruthy();
  await stopDictating();
});

test('a tapped mic keeps listening through a pause, and ends by itself when it stays quiet (the words stay)', async () => {
  jest.useFakeTimers();
  try {
    mockPtt.stop.mockClear();
    mockPtt.stop.mockResolvedValue({ text: 'buy milk', voice: null });
    await render(<AskScreen />);
    await screen.findByText('Level 2, by the lift.');
    await tapMic();
    await heard('buy');
    // 1.0.1 ended a tapped mic after 12 s, cutting spoken messages off mid-sentence: 20 s is fine.
    await act(async () => {
      jest.advanceTimersByTime(20_000);
    });
    expect(screen.getByLabelText('Stop dictating')).toBeTruthy();
    expect(mockPtt.stop).not.toHaveBeenCalled();
    // A dictation nobody ends stops on its own once quiet (8 Dec: one ran 10 minutes in a room).
    await act(async () => {
      jest.advanceTimersByTime(15_000);
    });
    expect(mockPtt.stop).toHaveBeenCalledTimes(1);
    expect(screen.queryByLabelText('Stop dictating')).toBeNull();
  } finally {
    jest.useRealTimers();
  }
});

test('with "Stop listening by itself when I pause" on, a tapped mic ends after a pause and the words stay; nothing is sent', async () => {
  jest.useFakeTimers();
  try {
    mockPtt.stop.mockClear();
    mockPtt.stop.mockResolvedValue({ text: 'buy milk', voice: null });
    updateSettings({ micStopsOnPause: true });
    await render(<AskScreen />);
    await screen.findByText('Level 2, by the lift.');
    await tapMic();
    await heard('buy');
    await act(async () => {
      jest.advanceTimersByTime(2000);
    });
    await heard('buy milk');
    await act(async () => {
      jest.advanceTimersByTime(3000);
    });
    // Still talking 3 s ago: not a pause yet.
    expect(mockPtt.stop).not.toHaveBeenCalled();
    await act(async () => {
      jest.advanceTimersByTime(2000);
    });
    expect(mockPtt.stop).toHaveBeenCalledTimes(1);
    expect(await screen.findByDisplayValue('buy milk')).toBeTruthy();
    expect(screen.getByLabelText('Talk')).toBeTruthy();
    expect(screen.queryByLabelText('Stop dictating')).toBeNull();
    expect(mockAnswer).not.toHaveBeenCalled();
  } finally {
    updateSettings({ micStopsOnPause: false });
    mockPtt.stop.mockResolvedValue({ text: '', voice: null });
    jest.useRealTimers();
  }
});

test('asked from another page (the docked bar): it is this chat’s next message, and the bar sees the answer', async () => {
  await render(<AskScreen />);
  await screen.findByText('Level 2, by the lift.');
  expect(chatBridge.available).toBe(true);
  chatBridge.askAbout('Online lookup');
  await act(async () => void chatBridge.send(''));
  expect(await screen.findByText('A red car.')).toBeTruthy();
  expect(screen.getByText('About “Online lookup”: What does this do?')).toBeTruthy();
  expect(mockAnswer.mock.calls[0][0]).toBe('About “Online lookup”: What does this do?');
  expect(chatBridge.tail).toMatchObject({
    question: { text: 'About “Online lookup”: What does this do?' },
    reply: { text: 'A red car.' },
  });
});

test('asked on a page opened by a link, before the chat screen was mounted: delivered when it mounts', async () => {
  expect(chatBridge.available).toBe(false);
  expect(chatBridge.send('How much space is free?')).toBe(true);
  expect(chatBridge.undelivered).toBe(1);
  await render(<AskScreen />);
  expect(await screen.findByText('How much space is free?')).toBeTruthy();
  expect(await screen.findByText('A red car.')).toBeTruthy();
  expect(mockAnswer.mock.calls[0][0]).toBe('How much space is free?');
  expect(chatBridge.undelivered).toBe(0);
});

test('the first-run tips go once a message is sent, and do not come back', async () => {
  await render(<AskScreen />);
  await screen.findByText('Level 2, by the lift.');
  await act(async () => {
    notices.post({
      key: 'intro',
      kind: 'decision',
      text: 'Hello. Three things to try:',
      actions: [{ label: 'What did I do yesterday?', id: '0' }],
    });
  });
  expect(screen.getByText('Not now')).toBeTruthy();
  await fireEvent.changeText(screen.getByPlaceholderText('Ask Sidekick'), 'what car?');
  await fireEvent.press(screen.getByLabelText('Send'));
  expect(await screen.findByText('A red car.')).toBeTruthy();
  expect(screen.queryByText('Hello. Three things to try:')).toBeNull();
  expect(screen.queryByText('Not now')).toBeNull();
});

// A fresh install starts with Instructions only on, so the first notice says so.
test('the first press on Listen explains it once, above the chat; a message sent then is answered', async () => {
  Platform.OS = 'android';
  try {
    await render(<AskScreen />);
    await screen.findByText('Level 2, by the lift.');
    await fireEvent.press(screen.getByLabelText(/^Context: hearing off/));
    await fireEvent.press(screen.getByLabelText('Hearing'));
    expect(await screen.findByText(/^Listen is on with Instructions only: /)).toBeTruthy();
    // Fixed above the chat, not among the messages.
    const drawn = JSON.stringify(screen.toJSON(), (k, v) => (k === '_owner' ? undefined : v));
    expect(drawn.indexOf('Listen is on with Instructions only: ')).toBeLessThan(
      drawn.indexOf('Level 2, by the lift.'),
    );
    await fireEvent.changeText(
      screen.getByPlaceholderText('Ask Sidekick'),
      'is that where conversations are recorded?',
    );
    await fireEvent.press(screen.getByLabelText('Send'));
    expect(await screen.findByText('A red car.')).toBeTruthy();
    await fireEvent.press(screen.getByText('Got it'));
    expect(screen.queryByText(/^Listen is on with Instructions only: /)).toBeNull();
  } finally {
    Platform.OS = 'ios';
  }
});

test('the camera opens full screen (a modal over the chat)', async () => {
  mockCamera.granted = true;
  await render(<AskScreen />);
  await screen.findByText('Level 2, by the lift.');
  await fireEvent.press(screen.getByLabelText('Camera'));
  expect(screen.getByLabelText('Take photo')).toBeTruthy();
  expect(screen.getByLabelText('Close camera')).toBeTruthy();
});

test('said to Sidekick while it is answering: it waits its turn and is answered, nothing is stopped', async () => {
  mockStop.mockReset();
  const finish: ((text: string) => void)[] = [];
  mockAnswer.mockImplementation(
    (_q: string, _p: unknown, onText: (t: string) => void) =>
      new Promise((resolve) => {
        onText('Part of it');
        finish.push((text) => resolve({ text, usedPhoto: null, sources: [], ms: 1, ttftMs: 1 }));
      }),
  );
  await render(<AskScreen />);
  await screen.findByText('Level 2, by the lift.');
  await fireEvent.changeText(screen.getByPlaceholderText('Ask Sidekick'), 'long story?');
  await fireEvent.press(screen.getByLabelText('Send'));
  expect(await screen.findByText('Part of it')).toBeTruthy();
  await act(async () => mockListeners.onQuestion({ text: 'and the weather', followUp: false }));
  expect(mockStop).not.toHaveBeenCalled();
  await act(async () => finish.shift()!('The whole story.'));
  expect(await screen.findByText('The whole story.')).toBeTruthy();
  expect(screen.queryByText('Stopped')).toBeNull();
  expect(mockAnswer.mock.calls[1][0]).toBe('and the weather');
  await act(async () => finish.shift()!('Sunny.'));
  expect(await screen.findByText('Sunny.')).toBeTruthy();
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
  await stopDictating();
  expect(await screen.findByDisplayValue('call mum tonight please')).toBeTruthy();
  // A second dictation that hears nothing leaves the text alone.
  mockPtt.stop.mockResolvedValueOnce({ text: '', voice: null });
  await tapMic();
  await stopDictating();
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
    const on = () => !!screen.queryByLabelText(/^Context: hearing on/);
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

test('the iPhone has no Hearing switch in Context (hold the mic instead)', async () => {
  await render(<AskScreen />);
  expect(await screen.findByText('Level 2, by the lift.')).toBeTruthy();
  expect(screen.queryByLabelText(/hearing/)).toBeNull();
  expect(screen.getByLabelText(/^Context: seeing/)).toBeTruthy();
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

/** An answer that stays open until the test ends it: `finish.shift()!('the answer')`. */
const slowAnswers = () => {
  const finish: ((text: string) => void)[] = [];
  mockAnswer.mockImplementation(
    (_q: string, _p: unknown, onText: (t: string) => void) =>
      new Promise((resolve) => {
        onText('Part of it');
        finish.push((text) => resolve({ text, usedPhoto: null, sources: [], ms: 1, ttftMs: 1 }));
      }),
  );
  return finish;
};

test('a long press on Send while answering is an ordinary send: it waits, the answer is not stopped', async () => {
  mockStop.mockReset();
  const finish = slowAnswers();
  await render(<AskScreen />);
  await screen.findByText('Level 2, by the lift.');
  const box = screen.getByPlaceholderText('Ask Sidekick');
  await fireEvent.changeText(box, 'long story?');
  await fireEvent.press(screen.getByLabelText('Send'));
  await fireEvent.changeText(box, 'short one');
  // A press held a little too long used to be "Send now": it stopped the answer being written.
  await fireEvent(screen.getByLabelText('Send'), 'longPress');
  await fireEvent.press(screen.getByLabelText('Send'));
  expect(mockStop).not.toHaveBeenCalled();
  expect(screen.getByText('Next')).toBeTruthy();
  expect(mockAnswer).toHaveBeenCalledTimes(1);
  await act(async () => finish.shift()!('The whole story.'));
  expect(await screen.findByText('The whole story.')).toBeTruthy();
  expect(screen.queryByText('Stopped')).toBeNull();
  expect(mockAnswer.mock.calls[1][0]).toBe('short one');
  await act(async () => finish.shift()!('Done.'));
  expect(await screen.findByText('Done.')).toBeTruthy();
});

test('dictated while answering, then sent: it waits its turn and is answered; nothing is stopped or lost', async () => {
  mockStop.mockReset();
  mockPtt.stop
    .mockResolvedValueOnce({ text: 'and what', voice: null })
    .mockResolvedValueOnce({ text: 'about tomorrow', voice: null });
  const finish = slowAnswers();
  await render(<AskScreen />);
  await screen.findByText('Level 2, by the lift.');
  await fireEvent.changeText(screen.getByPlaceholderText('Ask Sidekick'), 'weather today?');
  await fireEvent.press(screen.getByLabelText('Send'));
  expect(await screen.findByText('Part of it')).toBeTruthy();
  // The mic while the answer is being written: the words go into the box, the answer goes on.
  // Stop (the answer) and Stop dictating are two different buttons.
  await tapMic();
  expect(screen.getByLabelText('Stop')).toBeTruthy();
  expect(screen.getByLabelText('Stop dictating')).toBeTruthy();
  await heard('and what');
  await stopDictating();
  expect(await screen.findByDisplayValue('and what')).toBeTruthy();
  expect(mockStop).not.toHaveBeenCalled();
  expect(screen.getByLabelText('Stop')).toBeTruthy();
  // Dictating more and tapping the Send arrow: it waits its turn.
  await tapMic();
  await heard('about');
  await tapMic();
  expect(await screen.findByText('Next')).toBeTruthy();
  expect(screen.queryByDisplayValue(/about/)).toBeNull();
  expect(mockStop).not.toHaveBeenCalled();
  expect(screen.getByText('Next')).toBeTruthy();
  await act(async () => finish.shift()!('Sunny.'));
  expect(await screen.findByText('Sunny.')).toBeTruthy();
  expect(screen.queryByText('Stopped')).toBeNull();
  expect(mockAnswer.mock.calls[1][0]).toBe('and what about tomorrow');
  await act(async () => finish.shift()!('Rain.'));
  expect(await screen.findByText('Rain.')).toBeTruthy();
});

test('Stop with a message waiting: the answer is marked stopped and the waiting message is still answered', async () => {
  mockStop.mockReset();
  const finish = slowAnswers();
  await render(<AskScreen />);
  await screen.findByText('Level 2, by the lift.');
  const box = screen.getByPlaceholderText('Ask Sidekick');
  await fireEvent.changeText(box, 'long story?');
  await fireEvent.press(screen.getByLabelText('Send'));
  await fireEvent.changeText(box, 'short one');
  await fireEvent.press(screen.getByLabelText('Send'));
  await fireEvent.press(screen.getByLabelText('Stop'));
  expect(mockStop).toHaveBeenCalledTimes(1);
  await act(async () => finish.shift()!('Part of it'));
  expect(await screen.findByText('Stopped')).toBeTruthy();
  expect(mockAnswer.mock.calls[1][0]).toBe('short one');
  await act(async () => finish.shift()!('Short answer.'));
  expect(await screen.findByText('Short answer.')).toBeTruthy();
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
  // The file's own words go with it, so a question can be read against them (docked-logic.ts).
  expect(mockAnswer.mock.calls[0][3].fileGist('what does it say?')).toMatchObject({
    name: 'notes.pdf',
    begins: expect.stringMatching(/./),
  });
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

test('a page opened in the search window is answered straight away, with its question, no Send', async () => {
  mockShared.mockReset();
  mockShared.mockResolvedValue({ text: 'Otters live about twelve years.', ms: 1 });
  mockAnswer.mockImplementation(async () => ({
    text: '',
    usedPhoto: null,
    sources: [],
    ms: 0,
    ttftMs: 0,
    notTool: true,
  }));
  mockFile.next = {
    kind: 'page',
    name: 'Otter',
    at: 3,
    url: 'https://en.wikipedia.org/wiki/Otter',
    text: 'Otters live about twelve years.',
  };
  await render(<AskScreen />);
  await screen.findByText('Level 2, by the lift.');
  await act(async () =>
    handOffPage({
      url: 'https://en.wikipedia.org/wiki/Otter',
      title: 'Otter',
      text: 'Otters live about twelve years.',
      question: 'How long do otters live?',
    }),
  );
  expect(await screen.findByText('Otters live about twelve years.')).toBeTruthy();
  expect(mockAnswer.mock.calls[0][0]).toBe('How long do otters live?');
  expect(mockAnswer.mock.calls[0][3]).toMatchObject({ attached: true });
  expect(mockShared.mock.calls[0][0]).toMatchObject({ kind: 'page', url: expect.any(String) });
  expect(mockShared.mock.calls[0][1]).toBe('How long do otters live?');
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

test('Online on: an answer the check says needed the web opens the search window by itself', async () => {
  mockOpenSearch.mockClear();
  updateSettings({ webLookup: true });
  try {
    mockAnswer.mockImplementation(
      async (
        _q: string,
        _p: unknown,
        onText: (t: string) => void,
        o: { onWebOffer?: (x?: { query?: string }) => void },
      ) => {
        onText('The sources I found do not give the opening time.');
        setTimeout(() => o.onWebOffer?.({ query: 'Tate Modern Sunday closing time' }), 0);
        return {
          text: 'The sources I found do not give the opening time.',
          usedPhoto: null,
          sources: [],
          ms: 1,
          ttftMs: 1,
          webQuery: 'Tate Modern Sunday closing time',
          webLink: true,
        };
      },
    );
    await render(<AskScreen />);
    await screen.findByText('Level 2, by the lift.');
    await fireEvent.changeText(
      screen.getByPlaceholderText('Ask Sidekick'),
      'when does the Tate Modern close on Sunday?',
    );
    await fireEvent.press(screen.getByLabelText('Send'));
    expect(
      await screen.findByText('The sources I found do not give the opening time.'),
    ).toBeTruthy();
    await waitFor(() =>
      expect(mockOpenSearch).toHaveBeenCalledWith(
        'Tate Modern Sunday closing time',
        'when does the Tate Modern close on Sunday?',
      ),
    );
    // Once only, and the link stays under the answer to open it again.
    expect(mockOpenSearch).toHaveBeenCalledTimes(1);
    expect(await screen.findByText('Search in your browser')).toBeTruthy();
  } finally {
    updateSettings({ webLookup: false });
  }
});

test('Online off: the same answer only gets the link; nothing opens by itself', async () => {
  mockOpenSearch.mockClear();
  updateSettings({ webLookup: false });
  mockAnswer.mockImplementation(
    async (
      _q: string,
      _p: unknown,
      onText: (t: string) => void,
      o: { onWebOffer?: (x?: { query?: string }) => void },
    ) => {
      onText("I don't know when it closes.");
      setTimeout(() => o.onWebOffer?.(), 0);
      return {
        text: "I don't know when it closes.",
        usedPhoto: null,
        sources: [],
        ms: 1,
        ttftMs: 1,
      };
    },
  );
  await render(<AskScreen />);
  await screen.findByText('Level 2, by the lift.');
  await fireEvent.changeText(screen.getByPlaceholderText('Ask Sidekick'), 'when does it close?');
  await fireEvent.press(screen.getByLabelText('Send'));
  expect(await screen.findByText('Search in your browser')).toBeTruthy();
  expect(mockOpenSearch).not.toHaveBeenCalled();
});

test('"search the web for …": the in-app browser opens on the search at once, and the link stays', async () => {
  mockOpenSearch.mockClear();
  mockAnswer.mockImplementation(async (_q: string, _p: unknown, onText: (t: string) => void) => {
    const text = 'Here is the web search for cheap train tickets to Leeds.';
    onText(text);
    return {
      text,
      usedPhoto: null,
      sources: [],
      ms: 1,
      ttftMs: 1,
      local: true,
      browserQuery: 'cheap train tickets to Leeds',
      openBrowser: true,
    };
  });
  await render(<AskScreen />);
  await screen.findByText('Level 2, by the lift.');
  await fireEvent.changeText(
    screen.getByPlaceholderText('Ask Sidekick'),
    'search the web for cheap train tickets to Leeds',
  );
  await fireEvent.press(screen.getByLabelText('Send'));
  expect(await screen.findByText('Search in your browser')).toBeTruthy();
  expect(mockOpenSearch).toHaveBeenCalledWith(
    'cheap train tickets to Leeds',
    'search the web for cheap train tickets to Leeds',
  );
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
    // The model's warm-up starts when the app is idle (at most 1.5 s after opening).
    await act(async () => jest.advanceTimersByTime(2000));
    await act(async () => mockListeners.onQuestion({ text: 'time in Tokyo?', followUp: false }));
    await act(async () => mockListeners.onBargeIn({}));
    // Stopped before a word; the correction was cut off and never arrives.
    await act(async () => pending.shift()!(''));
    expect(screen.queryByText(/didn't catch what you said/)).toBeNull();
    const asked = mockAnswer.mock.calls.length;
    await act(async () => {
      jest.advanceTimersByTime(16_000);
    });
    // Nobody spoke after the interruption: the stopped question is answered, never dropped.
    expect(mockAnswer.mock.calls.length).toBe(asked + 1);
    expect(mockAnswer.mock.calls[asked][0]).toContain('time in Tokyo?');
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
    // The model's warm-up starts when the app is idle (at most 1.5 s after opening).
    await act(async () => jest.advanceTimersByTime(2000));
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
  // The shot waits for Use photo or Retake before it goes to the message box.
  expect(await screen.findByLabelText('Use photo')).toBeTruthy();
  expect(screen.queryByLabelText('Photo attached')).toBeNull();
  await fireEvent.press(screen.getByLabelText('Use photo'));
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

test('New chat leaves the attachment behind', async () => {
  // The old file stayed and unrelated questions were answered from it (phone, vc17).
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
  await fireEvent.changeText(screen.getByPlaceholderText(/./), 'what is it about?');
  await fireEvent.press(screen.getByLabelText('Send'));
  expect(await screen.findByText('It is about cats.')).toBeTruthy();
  expect(screen.getByLabelText('Stop asking about this')).toBeTruthy();
  // New chat is no longer in the menu: it is the card the new_chat tool offers.
  await act(async () => {
    offerNewChat();
  });
  await fireEvent.press(await screen.findByText('New chat'));
  expect(screen.queryByLabelText('Stop asking about this')).toBeNull();
  expect(screen.queryByText(/notes\.pdf/)).toBeNull();
  mockAnswer.mockClear();
  await fireEvent.changeText(screen.getByPlaceholderText(/./), 'what time is it?');
  await fireEvent.press(screen.getByLabelText('Send'));
  expect(mockAnswer.mock.calls[0][3]).not.toMatchObject({ attached: true });
});

describe('a spoken request that leaves a card waiting for a yes or no', () => {
  const CARD =
    'Delete 2 reminders from your to-do list: “water the test plants”, “water the test plants (2)”? This can’t be undone.';
  beforeEach(() => {
    Platform.OS = 'android';
    mockReplyWindow.mockClear();
    mockSpeakerFinish.mockClear();
    mockAnswer.mockImplementation(async (_q: string, _p: unknown, onText: (t: string) => void) => {
      continueAfter({
        key: 'reminders-delete',
        text: CARD,
        label: 'Delete 2',
        approval: true,
        noRerun: true,
        byVoice: true,
        run: async () => true,
      });
      const text = 'That is 2 reminders in your to-do list. Tap Delete below to remove them.';
      onText(text);
      return { text, usedPhoto: null, sources: [], ms: 0, ttftMs: 0, local: true };
    });
  });
  afterEach(async () => {
    Platform.OS = 'ios';
    await act(async () => {
      resetContinue();
      notices.newChat();
    });
    updateSettings({ speakAnswers: true });
  });

  test("says the card's question; the reply window opens when the voice ends", async () => {
    await render(<AskScreen />);
    await screen.findByText('Level 2, by the lift.');
    await act(async () =>
      mockListeners.onQuestion({
        text: 'delete my to-do to water the test plants',
        followUp: false,
      }),
    );
    expect(await screen.findByText(/Tap Delete below/)).toBeTruthy();
    expect(mockSpeakerFinish).toHaveBeenLastCalledWith(CARD);
    // The voice's end opens it (natively), as after any spoken answer.
    expect(mockReplyWindow).not.toHaveBeenCalled();
  });

  test('nothing said (spoken answers off): the reply window opens now', async () => {
    updateSettings({ speakAnswers: false });
    await render(<AskScreen />);
    await screen.findByText('Level 2, by the lift.');
    await act(async () =>
      mockListeners.onQuestion({
        text: 'delete my to-do to water the test plants',
        followUp: false,
      }),
    );
    expect(await screen.findByText(/Tap Delete below/)).toBeTruthy();
    expect(mockSpeakerFinish).not.toHaveBeenCalled();
    expect(mockReplyWindow).toHaveBeenCalledTimes(1);
  });

  test('typed: no reply window, nothing said', async () => {
    await render(<AskScreen />);
    await screen.findByText('Level 2, by the lift.');
    await fireEvent.changeText(
      screen.getByPlaceholderText('Ask Sidekick'),
      'delete my plants to-do',
    );
    await fireEvent.press(screen.getByLabelText('Send'));
    expect(await screen.findByText(/Tap Delete below/)).toBeTruthy();
    expect(mockReplyWindow).not.toHaveBeenCalled();
    expect(mockSpeakerFinish).not.toHaveBeenCalled();
  });

  test('a card from before this request is not said again', async () => {
    continueAfter({
      key: 'reminders-delete',
      text: CARD,
      label: 'Delete 2',
      noRerun: true,
      byVoice: true,
      run: async () => true,
    });
    mockAnswer.mockImplementation(async (_q: string, _p: unknown, onText: (t: string) => void) => {
      onText('It is 3 pm.');
      return { text: 'It is 3 pm.', usedPhoto: null, sources: [], ms: 1, ttftMs: 1 };
    });
    await render(<AskScreen />);
    await screen.findByText('Level 2, by the lift.');
    await act(async () => mockListeners.onQuestion({ text: 'what time is it', followUp: false }));
    expect(await screen.findByText('It is 3 pm.')).toBeTruthy();
    expect(mockSpeakerFinish).toHaveBeenLastCalledWith('It is 3 pm.');
    expect(mockReplyWindow).not.toHaveBeenCalled();
  });

  describe('any answer, not only a card', () => {
    const plain = () =>
      mockAnswer.mockImplementation(
        async (_q: string, _p: unknown, onText: (t: string) => void) => {
          onText('It is 3 pm.');
          return { text: 'It is 3 pm.', usedPhoto: null, sources: [], ms: 1, ttftMs: 1 };
        },
      );
    afterEach(() => {
      mockListening.on = false;
    });

    test('asked aloud and only shown: the reply window opens now', async () => {
      updateSettings({ speakAnswers: false });
      plain();
      await render(<AskScreen />);
      await screen.findByText('Level 2, by the lift.');
      await act(async () => mockListeners.onQuestion({ text: 'what time is it', followUp: false }));
      expect(await screen.findByText('It is 3 pm.')).toBeTruthy();
      expect(mockReplyWindow).toHaveBeenCalledTimes(1);
    });

    test('typed with Listen on: the reply window opens; with Listen off the mic stays off', async () => {
      updateSettings({ speakAnswers: false });
      plain();
      await render(<AskScreen />);
      await screen.findByText('Level 2, by the lift.');
      await fireEvent.changeText(screen.getByPlaceholderText('Ask Sidekick'), 'what time is it');
      await fireEvent.press(screen.getByLabelText('Send'));
      expect(await screen.findByText('It is 3 pm.')).toBeTruthy();
      expect(mockReplyWindow).not.toHaveBeenCalled();
      mockListening.on = true;
      await fireEvent.changeText(screen.getByPlaceholderText('Ask Sidekick'), 'and now?');
      await fireEvent.press(screen.getByLabelText('Send'));
      await waitFor(() => expect(mockReplyWindow).toHaveBeenCalledTimes(1));
    });

    test('a line in the window with no name reaches the sorter as a heard line', async () => {
      plain();
      await render(<AskScreen />);
      await screen.findByText('Level 2, by the lift.');
      mockAnswer.mockClear();
      await act(async () =>
        mockListeners.onQuestion({
          text: 'and tomorrow',
          heard: 'and tomorrow',
          followUp: true,
          called: false,
          voice: 'owner',
        }),
      );
      await waitFor(() => expect(mockAnswer).toHaveBeenCalled());
      expect(mockAnswer.mock.calls[0][3]).toMatchObject({
        heard: { line: 'and tomorrow', voice: 'owner', reply: true },
      });
    });
  });
});
