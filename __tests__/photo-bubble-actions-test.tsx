import { render, screen, waitFor } from '@testing-library/react-native';

import { MomentPlayer } from '@/features/media/MomentPlayer';

jest.mock('expo-symbols', () => ({ SymbolView: () => null }));
jest.mock('expo-sharing', () => ({ shareAsync: jest.fn() }));
jest.mock('expo-media-library', () => ({}));
jest.mock('expo', () => ({ ...jest.requireActual('expo'), useEventListener: jest.fn() }));
jest.mock('@/features/media/AudioClip', () => ({ AudioClip: () => null }));
jest.mock('expo-video', () => ({ useVideoPlayer: () => ({}), VideoView: () => null }));
jest.mock('@/memory/frames', () => ({
  videoSegments: async () => [],
  framesNear: async () => [],
}));
jest.mock('@/memory/media-files', () => ({ keptFile: (p?: string | null) => p ?? null }));

const at = 1_000_000;
const NOT_THERE = /Save to Pictures|Other folder|Save to Pictures\/Sidekick/;

describe('photo bubbles (items 5 and 18)', () => {
  test('the user’s own photo shows no Share, Save to Pictures or Other folder', async () => {
    await render(<MomentPlayer momentAt={at} kind="photo" path="/f/mine.jpg" actions={false} />);
    await waitFor(() => expect(screen.queryByLabelText('Open full screen')).toBeTruthy());
    expect(screen.queryByLabelText('Share')).toBeNull();
    expect(screen.queryByText(NOT_THERE)).toBeNull();
    expect(screen.queryByLabelText(NOT_THERE)).toBeNull();
  });

  test('a photo recalled from memory keeps one minimal action: Share, and never Save or Other folder', async () => {
    await render(<MomentPlayer momentAt={at} kind="photo" path="/f/recalled.jpg" />);
    await waitFor(() => expect(screen.getByLabelText('Share')).toBeTruthy());
    expect(screen.queryByText(NOT_THERE)).toBeNull();
    expect(screen.queryByText('Other folder')).toBeNull();
  });
});
