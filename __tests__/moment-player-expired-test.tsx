import { render, screen, waitFor } from '@testing-library/react-native';

import { MomentPlayer } from '@/features/media/MomentPlayer';

jest.mock('expo-symbols', () => ({ SymbolView: () => null }));
jest.mock('expo-sharing', () => ({ shareAsync: jest.fn() }));
jest.mock('expo-media-library', () => ({}));
jest.mock('expo', () => ({ ...jest.requireActual('expo'), useEventListener: jest.fn() }));
jest.mock('@/features/media/save-to-gallery', () => ({ saveToGallery: jest.fn() }));
jest.mock('@/features/media/AudioClip', () => ({ AudioClip: () => null }));
jest.mock('expo-video', () => ({
  useVideoPlayer: () => ({
    replaceAsync: async () => {},
    play: () => {},
    pause: () => {},
    currentTime: 0,
    timeUpdateEventInterval: 0,
  }),
  VideoView: () => null,
}));
const mockSegs = jest.fn();
const mockNear = jest.fn();
jest.mock('@/memory/frames', () => ({
  videoSegments: (...a: unknown[]) => mockSegs(...a),
  framesNear: (...a: unknown[]) => mockNear(...a),
}));
const mockIphone = jest.fn(() => false);
jest.mock('@/engine/platform-text', () => ({
  ...jest.requireActual('@/engine/platform-text'),
  onIphone: () => mockIphone(),
}));
jest.mock('@/memory/media-files', () => ({ keptFile: (p?: string | null) => p ?? null }));

const at = 1_000_000;

beforeEach(() => jest.clearAllMocks());

test('the video has expired: the saved pictures show and the card says why', async () => {
  mockSegs.mockResolvedValue([]);
  mockNear.mockResolvedValue([
    { at: at - 1000, path: '/f/1.jpg' },
    { at: at + 1000, path: '/f/2.jpg' },
  ]);
  await render(<MomentPlayer momentAt={at} kind="video" path="/f/1.jpg" />);
  await waitFor(() =>
    expect(
      screen.getByText('The video is no longer kept. These are the pictures saved from then.'),
    ).toBeTruthy(),
  );
  expect(screen.getAllByLabelText('Open full screen').length).toBeGreaterThan(0);
});

test('neither the video nor any picture is kept: it says what is left', async () => {
  mockSegs.mockResolvedValue([]);
  mockNear.mockResolvedValue([]);
  await render(<MomentPlayer momentAt={at} kind="video" />);
  await waitFor(() =>
    expect(screen.getByText(/video and its pictures are no longer kept/)).toBeTruthy(),
  );
});

test('video far from the clip counts as expired too; a clip with video plays with no note', async () => {
  // Stored video exists, but only from long after the moment.
  mockSegs.mockResolvedValue([{ path: '/v/9.mp4', startMs: at + 600_000, endMs: at + 603_000 }]);
  mockNear.mockResolvedValue([{ at, path: '/f/1.jpg' }]);
  await render(
    <MomentPlayer
      momentAt={at}
      kind="video"
      path="/f/1.jpg"
      startAt={at - 3000}
      endAt={at + 6000}
    />,
  );
  await waitFor(() => expect(screen.getByText(/no longer kept/)).toBeTruthy());
});

test('a clip whose video is stored shows the player, with no expired note', async () => {
  mockSegs.mockResolvedValue([{ path: '/v/1.mp4', startMs: at - 10_000, endMs: at + 10_000 }]);
  mockNear.mockResolvedValue([]);
  await render(
    <MomentPlayer
      momentAt={at}
      kind="video"
      path="/f/1.jpg"
      startAt={at - 3000}
      endAt={at + 6000}
    />,
  );
  await waitFor(() => expect(screen.getByLabelText('Play')).toBeTruthy());
  expect(screen.queryByText(/no longer kept/)).toBeNull();
});

test('half the clip is gone: it plays and says part of the video is not kept', async () => {
  mockSegs.mockResolvedValue([{ path: '/v/1.mp4', startMs: at, endMs: at + 20_000 }]);
  mockNear.mockResolvedValue([]);
  await render(
    <MomentPlayer
      momentAt={at}
      kind="video"
      path="/f/1.jpg"
      startAt={at - 6000}
      endAt={at + 6000}
    />,
  );
  await waitFor(() =>
    expect(screen.getByText('Part of the video is no longer kept.')).toBeTruthy(),
  );
  expect(screen.getByLabelText('Play')).toBeTruthy();
});

test('on the iPhone, which records no video, the pictures are shown and it says so', async () => {
  mockIphone.mockReturnValue(true);
  mockSegs.mockResolvedValue([]);
  mockNear.mockResolvedValue([{ at, path: '/f/1.jpg' }]);
  await render(<MomentPlayer momentAt={at} kind="video" path="/f/1.jpg" />);
  await waitFor(() => expect(screen.getByText(/iPhone does not record video/)).toBeTruthy());
  mockIphone.mockReturnValue(false);
});
