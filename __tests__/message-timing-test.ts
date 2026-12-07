import { messageActions } from '@/features/ask/MessageBubble';
import type { ChatMessage } from '@/features/ask/chat-logic';
import { showDialog } from '@/ui';

jest.mock('expo-symbols', () => ({ SymbolView: () => null }));
jest.mock('expo-clipboard', () => ({ setStringAsync: jest.fn(async () => true) }));
jest.mock('expo-router', () => ({ router: { push: jest.fn() } }));
jest.mock('@/features/ask/share-chat', () => ({ shareAsPdf: jest.fn() }));
jest.mock('@/memory/gallery', () => ({ openOriginal: jest.fn() }));
jest.mock('@/features/ask/MediaMoment', () => ({ MediaMoment: () => null }));
jest.mock('@/features/ask/picture-report', () => ({ reportPicture: jest.fn() }));
jest.mock('@/features/ask/WebLookupUi', () => ({ WebSearchLink: () => null }));
jest.mock('@/engine/hands-free', () => ({ haptic: jest.fn() }));
jest.mock('@/ui', () => ({ ...jest.requireActual('@/ui'), showDialog: jest.fn() }));

const answer: ChatMessage = {
  id: 'a',
  role: 'assistant',
  text: 'Hi',
  at: 0,
  timing: { thoughtMs: 7_000, answerMs: 12_000 },
};

test('long-pressing an answer shows when it thought and how long it took, once', () => {
  messageActions(answer, false);
  expect(showDialog).toHaveBeenCalledWith(
    'Answer',
    'Thought 7 s · answered in 12 s',
    expect.any(Array),
  );
});

test('your own question has no timing line', () => {
  messageActions({ ...answer, role: 'user' }, false);
  expect(showDialog).toHaveBeenLastCalledWith('Your question', undefined, expect.any(Array));
});
