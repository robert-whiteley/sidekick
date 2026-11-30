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

test('with Listen off the panel is gone, even with lines heard before', async () => {
  await render(<LiveConversation listening={false} />);
  expect(screen.queryByText('Instructions only')).toBeNull();
  expect(screen.queryByText('Show conversation')).toBeNull();
  expect(screen.queryByText(/What time is it/)).toBeNull();
});
