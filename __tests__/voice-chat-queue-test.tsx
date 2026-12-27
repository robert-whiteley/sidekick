/**
 * Several lines said in voice chat, with the real speaker over a fake native voice: every answer is
 * read out in order, or dropped on purpose and marked; talking over one marks that one.
 */
import { act, render, screen } from '@testing-library/react-native';
import { Platform } from 'react-native';

import { forgetLastAnswer, takeCutAnswer } from '@/engine/last-answer';
import { updateSettings } from '@/engine/settings';
import { AskScreen } from '@/features/ask/AskScreen';

const mockAnswer = jest.fn();
const mockStop = jest.fn();
const mockShared = jest.fn();
const PDF = { kind: 'pdf', name: 'notes.pdf', at: 1, text: 'The notes.' };
const mockFile: { next: Record<string, unknown> } = { next: PDF };
const mockListeners: Record<string, (e: Record<string, unknown>) => void> = {};
/** The phone's voice (Voice.kt): sentences under an older generation are dropped, as there. */
const mockVoice = {
  gen: 1,
  said: [] as string[],
  ended: 0,
  stops: 0,
  stop() {
    this.gen++;
    this.stops++;
    void Promise.resolve().then(() => mockListeners.onVoiceIdle?.({ stopped: true }));
  },
};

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
    listenForReply: () => {},
    voiceChatStart: jest.fn(),
    voiceSetChoice: jest.fn(),
    voiceSetRate: jest.fn(),
    voiceBegin: () => mockVoice.gen,
    voiceSay: (t: string, id: number) => id === mockVoice.gen && mockVoice.said.push(t),
    voiceEnd: (id: number) => id === mockVoice.gen && mockVoice.ended++,
    voiceStop: () => mockVoice.stop(),
  },
}));
const mockPtt = {
  start: jest.fn(),
  stop: jest.fn(async () => ({ text: '', voice: null as number[] | null })),
};

let pending: ((text: string, extra?: object) => void)[] = [];
const os = Platform.OS;
beforeEach(() => {
  jest.useFakeTimers({ doNotFake: ['Date'] });
  Platform.OS = 'android';
  updateSettings({ speakAnswers: true });
  forgetLastAnswer();
  Object.assign(mockVoice, { gen: 1, said: [], ended: 0, stops: 0 });
  pending = [];
  mockAnswer.mockReset();
  mockAnswer.mockImplementation(
    (_q: string, _p: unknown, onText: (t: string) => void) =>
      new Promise((resolve) =>
        pending.push((text) => {
          onText(text);
          resolve({ text, usedPhoto: null, sources: [], ms: 1, ttftMs: 1 });
        }),
      ),
  );
});
afterEach(() => {
  jest.useRealTimers();
  Platform.OS = os;
});

const open = async () => {
  await render(<AskScreen />);
  await screen.findByText('Level 2, by the lift.');
  await act(async () => jest.advanceTimersByTime(2000));
  mockVoice.stops = 0;
};
const say = (text: string) => act(async () => mockListeners.onQuestion({ text, followUp: true }));
/** What was set to run a moment later runs. */
const settle = async () => {
  for (let i = 0; i < 3; i++) await act(async () => jest.advanceTimersByTime(10));
};
const written = async (text: string) => {
  await act(async () => pending.shift()!(text));
  await settle();
};
/** The voice has read out all it was given. */
const readOut = async () => {
  await act(async () => mockListeners.onVoiceIdle({ stopped: false }));
  await settle();
};
/** The person talks over the voice: it stops, and the app is told so in this order (MicLoop.kt). */
const talkOver = async () => {
  await act(async () => {
    mockVoice.gen++;
    mockListeners.onVoiceIdle({ stopped: true });
    mockListeners.onBargeIn({});
  });
  await settle();
};

test('with two more lines queued, every answer is read out, in order, and none is cut off', async () => {
  await open();
  await say('one?');
  await say('two?');
  await say('three?');
  await written('First answer.');
  expect(mockVoice.said).toEqual(['First answer.']);
  // The next one is written meanwhile and waits for the voice; the third waits for that.
  expect(mockAnswer).toHaveBeenCalledTimes(2);
  await written('Second answer.');
  expect(mockVoice.said).toEqual(['First answer.']);
  expect(mockVoice.stops).toBe(0);
  expect(mockAnswer).toHaveBeenCalledTimes(2);
  await readOut();
  expect(mockVoice.said).toEqual(['First answer.', 'Second answer.']);
  expect(mockAnswer).toHaveBeenCalledTimes(3);
  await written('Third answer.');
  await readOut();
  expect(mockVoice.said).toEqual(['First answer.', 'Second answer.', 'Third answer.']);
  expect(mockVoice.stops).toBe(0);
  expect(mockVoice.ended).toBe(3);
  expect(screen.queryByText('Stopped')).toBeNull();
});

test('an answer still being written when the voice comes free is said as it comes', async () => {
  await open();
  await say('one?');
  await say('two?');
  await written('First answer.');
  await readOut();
  expect(mockVoice.ended).toBe(1);
  await written('Second answer.');
  expect(mockVoice.said).toEqual(['First answer.', 'Second answer.']);
  expect(mockVoice.ended).toBe(2);
});

test('talking over one answer drops the one waiting behind it, and both say so', async () => {
  await open();
  await say('one?');
  await say('two?');
  await written('First answer.');
  await written('Second answer.');
  await talkOver();
  expect(screen.getAllByText('Stopped')).toHaveLength(2);
  await say('three?');
  await written('Third answer.');
  expect(mockVoice.said).toEqual(['First answer.', 'Third answer.']);
});

test('talked over while it is only being read out: marked, and it is what was being said', async () => {
  await open();
  await say('one?');
  await written('First answer.');
  await talkOver();
  expect(screen.getAllByText('Stopped')).toHaveLength(1);
  await say('two?');
  await written('Second answer.');
  await readOut();
  expect(takeCutAnswer('Second answer.')).toBe('First answer.');
  // Once: asked again, it is the newest.
  expect(takeCutAnswer('Second answer.')).toBe('Second answer.');
});

test('two answers after a talk-over, the newest is the last answer again', async () => {
  await open();
  await say('one?');
  await written('First answer.');
  await talkOver();
  for (const [q, a] of [
    ['two?', 'Second answer.'],
    ['three?', 'Third answer.'],
  ]) {
    await say(q);
    await written(a);
    await readOut();
  }
  expect(takeCutAnswer('Third answer.')).toBe('Third answer.');
});

test('a queued line goes on after a talk-over that nobody followed with words', async () => {
  await open();
  await say('one?');
  await say('two?');
  await say('three?');
  await written('First answer.');
  await written('Second answer.');
  await talkOver();
  expect(mockAnswer).toHaveBeenCalledTimes(2);
  await act(async () => jest.advanceTimersByTime(16_000));
  expect(mockAnswer).toHaveBeenCalledTimes(3);
  expect(mockAnswer.mock.calls[2][0]).toBe('three?');
});

test('the reply to a person who may be at risk does not wait for another answer to be read', async () => {
  const { supportReply } =
    jest.requireActual<typeof import('@/engine/support-reply')>('@/engine/support-reply');
  const reply = supportReply({ lang: 'en', country: 'GB' });
  await open();
  await say('one?');
  await say('two?');
  await written('First answer.');
  await written(reply);
  expect(mockVoice.stops).toBe(1);
  expect(mockVoice.said.length).toBeGreaterThan(1);
  expect(reply.startsWith(mockVoice.said[1])).toBe(true);
});

test('a correction that comes while an answer waits for the voice is said after it, and takes no one’s place', async () => {
  await open();
  await say('one?');
  await say('two?');
  await written('First answer.');
  await written('Second answer.');
  const { onCorrected } = mockAnswer.mock.calls[0][3] as {
    onCorrected: (text: string, line: string) => void;
  };
  await act(async () => onCorrected('First answer.\n\nNot done.', 'Not done.'));
  expect(mockVoice.said).toEqual(['First answer.']);
  await readOut();
  expect(mockVoice.said).toEqual(['First answer.', 'Second answer.']);
  await readOut();
  expect(mockVoice.said.join(' ')).toBe(
    'First answer. Second answer. About the answer before: Not done.',
  );
});
