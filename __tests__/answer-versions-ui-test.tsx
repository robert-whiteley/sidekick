import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';

import { AskScreen } from '@/features/ask/AskScreen';
import type { ChatMessage } from '@/features/ask/chat-logic';
import { MessageBubble } from '@/features/ask/MessageBubble';
import { LIGHT } from '@/features/ask/theme';

const mockAnswer = jest.fn();
const mockStop = jest.fn();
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
const mockChoose = jest.fn(async (_o: unknown) => 21 as number | undefined);
jest.mock('@/engine/assistant', () => ({
  DEFAULT_PHOTO_QUESTION: 'What am I looking at?',
  answer: (...a: unknown[]) => mockAnswer(...a),
  leaveOffTheRecord: jest.fn(),
  startNewChat: () => mockNewChat(),
  forgetLastExchange: (...a: unknown[]) => mockForget(...(a as [])),
  chooseAnswerVersion: (o: unknown) => mockChoose(o),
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
  answerOver: jest.fn(),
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

const saved = [
  { id: 'h2q', role: 'user', text: 'where did I park?', at: 200, momentId: 2 },
  { id: 'h2a', role: 'assistant', text: 'Level 2, by the lift.', at: 200, momentId: 2 },
];

const replies = (...texts: string[]) => {
  mockAnswer.mockReset();
  for (const [i, t] of texts.entries())
    mockAnswer.mockImplementationOnce(
      async (_q: string, _p: unknown, onText: (x: string) => void) => {
        onText(t);
        return { text: t, usedPhoto: null, sources: [], ms: 1, ttftMs: 1, momentId: 10 + i };
      },
    );
};

beforeEach(() => {
  mockHistory.mockReset();
  mockHistory.mockImplementation(async (_n?: number, before?: number) =>
    before === undefined ? saved : [],
  );
  mockForget.mockClear();
  mockChoose.mockClear();
});

test('Try again keeps the earlier answer as a version; the one shown is the one kept', async () => {
  replies('Level 3, near the exit.', 'Level 4.');
  await render(<AskScreen />);
  await screen.findByText('Level 2, by the lift.');
  await fireEvent.press(screen.getByLabelText('Try again'));
  expect(await screen.findByText('Level 3, near the exit.')).toBeTruthy();
  expect(mockAnswer.mock.calls[0][0]).toBe('where did I park?');
  expect(mockForget).toHaveBeenLastCalledWith('Level 2, by the lift.', 2);
  // One question on screen, its answer showing 2/2 with the arrows.
  expect(screen.getAllByText('where did I park?')).toHaveLength(1);
  expect(screen.queryByText('Level 2, by the lift.')).toBeNull();
  expect(screen.getByLabelText('Version 2 of 2')).toBeTruthy();
  expect(screen.getByLabelText('Next version')).toBeDisabled();

  // Back to the first: shown, and it becomes the answer the chat and memory hold.
  await fireEvent.press(screen.getByLabelText('Previous version'));
  expect(await screen.findByText('Level 2, by the lift.')).toBeTruthy();
  expect(screen.queryByText('Level 3, near the exit.')).toBeNull();
  expect(screen.getByLabelText('Version 1 of 2')).toBeTruthy();
  expect(screen.getByLabelText('Previous version')).toBeDisabled();
  await waitFor(() => expect(mockChoose).toHaveBeenCalledTimes(1));
  expect(mockChoose).toHaveBeenLastCalledWith({
    question: 'where did I park?',
    at: expect.any(Number),
    from: { text: 'Level 3, near the exit.', momentId: 10 },
    to: 'Level 2, by the lift.',
  });

  // Trying again from the first takes back the one stored now (moment 21) and keeps both.
  await fireEvent.press(screen.getByLabelText('Try again'));
  expect(await screen.findByText('Level 4.')).toBeTruthy();
  expect(mockForget).toHaveBeenLastCalledWith('Level 2, by the lift.', 21);
  expect(screen.getByLabelText('Version 3 of 3')).toBeTruthy();
  await fireEvent.press(screen.getByLabelText('Previous version'));
  expect(await screen.findByText('Level 3, near the exit.')).toBeTruthy();
  await waitFor(() => expect(mockChoose).toHaveBeenCalledTimes(2));
  expect(mockChoose).toHaveBeenLastCalledWith(
    expect.objectContaining({ from: { text: 'Level 4.', momentId: 11 } }),
  );
});

test('a failed Try again still flips back to the earlier answer, which is saved again', async () => {
  mockAnswer.mockReset();
  mockAnswer.mockRejectedValueOnce(new Error('boom'));
  await render(<AskScreen />);
  await screen.findByText('Level 2, by the lift.');
  await fireEvent.press(screen.getByLabelText('Try again'));
  expect(await screen.findByText(/Something went wrong answering/)).toBeTruthy();
  expect(screen.getByLabelText('Version 2 of 2')).toBeTruthy();
  await fireEvent.press(screen.getByLabelText('Previous version'));
  expect(await screen.findByText('Level 2, by the lift.')).toBeTruthy();
  expect(screen.queryByText(/Something went wrong answering/)).toBeNull();
  await waitFor(() => expect(mockChoose).toHaveBeenCalledTimes(1));
  expect(mockChoose).toHaveBeenLastCalledWith(
    expect.objectContaining({ from: undefined, to: 'Level 2, by the lift.' }),
  );
});

describe('MessageBubble version arrows', () => {
  const m: ChatMessage = {
    id: 'a1',
    role: 'assistant',
    text: 'Two.',
    at: 1,
    momentId: 3,
    versions: [{ text: 'One.' }, { text: 'Two.' }, { text: 'Three.' }],
    version: 1,
  };

  test('‹ 2/3 › flips through onAction, and screen readers get the same actions', async () => {
    const onAction = jest.fn();
    await render(<MessageBubble m={m} theme={LIGHT} onAction={onAction} />);
    expect(screen.getByText('2/3')).toBeTruthy();
    await fireEvent.press(screen.getByLabelText('Previous version'));
    expect(onAction).toHaveBeenLastCalledWith(m, 'previous');
    await fireEvent.press(screen.getByLabelText('Next version'));
    expect(onAction).toHaveBeenLastCalledWith(m, 'next');
    const bubble = screen.getByHintText(/Long-press/);
    expect(bubble.props.accessibilityActions.map((a: { label: string }) => a.label)).toEqual(
      expect.arrayContaining(['Previous version', 'Next version']),
    );
    await fireEvent(bubble, 'accessibilityAction', { nativeEvent: { actionName: 'previous' } });
    expect(onAction).toHaveBeenLastCalledWith(m, 'previous');
  });

  test('no arrows for a single answer or while it is written', async () => {
    const { rerender } = await render(
      <MessageBubble m={{ ...m, versions: undefined }} theme={LIGHT} onAction={jest.fn()} />,
    );
    expect(screen.queryByLabelText('Previous version')).toBeNull();
    await rerender(
      <MessageBubble m={{ ...m, text: '', pending: true }} theme={LIGHT} onAction={jest.fn()} />,
    );
    expect(screen.queryByLabelText('Previous version')).toBeNull();
  });
});
