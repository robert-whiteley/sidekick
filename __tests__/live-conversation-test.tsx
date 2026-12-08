/**
 * The Listen panel over the chat (switches and "Someone" lines) shows only while Listen is on:
 * on the phone (1.0.3) it stayed on screen after Listen was turned off.
 */
import { render, screen } from '@testing-library/react-native';

import { liveTranscript } from '@/engine/live-transcript';
import { LiveConversation } from '@/features/ask/LiveConversation';

jest.mock('../modules/sidekick-native', () => ({
  __esModule: true,
  default: { addListener: () => ({ remove: () => {} }), kvGet: () => null, kvSet: () => {} },
}));
jest.mock('@/engine/listen', () => ({ configureListening: () => {} }));
jest.mock('@/engine/name-inference', () => ({ inferNamesIfIdle: async () => {} }));
jest.mock('@/memory/store', () => ({
  ingestJournal: async () => 0,
  listSpeakers: async () => [],
  nameSpeaker: async () => {},
  unsavedPeople: () => [],
}));

beforeEach(() => {
  liveTranscript.clear();
  liveTranscript.put({
    at: 1,
    text: 'What time is it?',
    speakerId: null,
    isOwner: false,
    saved: false,
  });
});

test('while listening, the switches and the heard lines show', async () => {
  await render(<LiveConversation listening />);
  expect(screen.getByText('Instructions only')).toBeTruthy();
  expect(screen.getByText('Show conversation')).toBeTruthy();
});

test('lines show when they were said, with a divider between conversations', async () => {
  // Midday: within 30 minutes after midnight a new day's heading replaces the divider (by design,
  // conversation-times-logic.ts), and this failed on every PR from 00:00 to 00:30 (8 Dec 2026).
  const noon = new Date();
  noon.setHours(12, 0, 0, 0);
  const now = noon.getTime();
  jest.spyOn(Date, 'now').mockReturnValue(now);
  liveTranscript.clear();
  liveTranscript.put({
    at: now - 30 * 60_000,
    text: 'Kick-off at three',
    speakerId: null,
    isOwner: false,
    saved: true,
  });
  liveTranscript.put({
    at: now - 2 * 60_000,
    text: 'Shall we eat?',
    speakerId: null,
    isOwner: true,
    saved: true,
  });
  await render(<LiveConversation listening />);
  expect(screen.getByText('30 min ago', { includeHiddenElements: true })).toBeTruthy();
  expect(screen.getByText('28 min later')).toBeTruthy();
  expect(screen.getByLabelText('New conversation, 28 minutes later')).toBeTruthy();
  // TalkBack hears who, when and what for every line.
  expect(screen.getByLabelText('You, 2 minutes ago: Shall we eat?')).toBeTruthy();
});

test('with Listen off the panel is gone, even with lines heard before', async () => {
  await render(<LiveConversation listening={false} />);
  expect(screen.queryByText('Instructions only')).toBeNull();
  expect(screen.queryByText('Show conversation')).toBeNull();
  expect(screen.queryByText(/What time is it/)).toBeNull();
});

afterEach(() => jest.restoreAllMocks());
