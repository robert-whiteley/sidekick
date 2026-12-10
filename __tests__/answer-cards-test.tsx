import { act, fireEvent, render, screen } from '@testing-library/react-native';

import type { ChatMedia } from '@/features/media/answer-media';
import { ClipStrip } from '@/features/ask/ClipStrip';
import { MediaMoment } from '@/features/ask/MediaMoment';
import { SeenCard } from '@/features/ask/SeenCard';
import { VideoSourceCard } from '@/features/ask/VideoSourceCard';

jest.mock('expo-symbols', () => ({ SymbolView: () => null }));
jest.mock('expo-clipboard', () => ({ setStringAsync: jest.fn(async () => true) }));
jest.mock('@/features/media/MomentPlayer', () => {
  const { Text } = jest.requireActual('react-native');
  return {
    MomentPlayer: (p: { kind: string; momentAt: number; path?: string; endAt?: number }) => (
      <Text testID="player">{`${p.kind}|${p.momentAt}|${p.path ?? ''}|${p.endAt ?? ''}`}</Text>
    ),
  };
});
const mockDelete = jest.fn(async (_id: number) => {});
jest.mock('@/memory/store', () => ({ deleteMoment: (id: number) => mockDelete(id) }));
const mockDialog = jest.fn();
jest.mock('@/ui/Dialog', () => ({
  ...jest.requireActual('@/ui/Dialog'),
  showDialog: (...a: unknown[]) => mockDialog(...a),
}));

const at = new Date(2026, 11, 5, 14, 32).getTime();

beforeEach(() => jest.clearAllMocks());

test('a photo of a moment shows when and where, and the screen reader hears the same', async () => {
  const m: ChatMedia = { momentAt: at, kind: 'photo', path: '/f/a.jpg', place: 'Kitchen' };
  await render(<SeenCard media={m} />);
  expect(screen.getByLabelText(/^Photo from .*Kitchen$/)).toBeTruthy();
  expect(screen.getByText(/14:32, Kitchen$/)).toBeTruthy();
  expect(screen.getByTestId('player').props.children).toBe(`photo|${at}|/f/a.jpg|`);
  // Nothing to choose between and nothing to delete: no buttons.
  expect(screen.queryByText('Not this one')).toBeNull();
  expect(screen.queryByText('Delete this moment')).toBeNull();
});

test('a clip opens the player with its end, and is labelled as a clip', async () => {
  const m: ChatMedia = {
    momentAt: at,
    kind: 'video',
    path: '/f/a.jpg',
    startAt: at - 3000,
    endAt: at + 9000,
  };
  await render(<SeenCard media={m} />);
  expect(screen.getByLabelText(/^Clip from/)).toBeTruthy();
  expect(screen.getByTestId('player').props.children).toBe(`video|${at}|/f/a.jpg|${at + 9000}`);
});

test('"Not this one" shows the next candidate, then runs out', async () => {
  const b: ChatMedia = { momentAt: at + 60_000, kind: 'photo', path: '/f/b.jpg' };
  const a: ChatMedia = { momentAt: at, kind: 'photo', path: '/f/a.jpg', alternates: [b] };
  await render(<SeenCard media={a} />);
  await fireEvent.press(screen.getByLabelText('More'));
  await fireEvent.press(screen.getByText('Not this one'));
  expect(screen.getByTestId('player').props.children).toBe(`photo|${at + 60_000}|/f/b.jpg|`);
  expect(screen.queryByText('Not this one')).toBeNull();
});

test('Delete this moment asks first, then removes it and says so', async () => {
  const m: ChatMedia = { momentAt: at, kind: 'photo', path: '/f/a.jpg', momentId: 42 };
  await render(<SeenCard media={m} />);
  await fireEvent.press(screen.getByLabelText('More'));
  await fireEvent.press(screen.getByText('Delete this moment'));
  expect(mockDialog).toHaveBeenCalledTimes(1);
  expect(mockDelete).not.toHaveBeenCalled();
  const buttons = mockDialog.mock.calls[0][2] as { text: string; onPress?: () => void }[];
  await act(async () => {
    buttons.find((b) => b.text === 'Delete')!.onPress!();
  });
  expect(mockDelete).toHaveBeenCalledWith(42);
  expect(screen.getByText('Deleted that moment.')).toBeTruthy();
});

test('a strip lists its pictures with their times and opens one on tap', async () => {
  const f = (h: number, m: number) => ({
    at: new Date(2026, 11, 5, h, m).getTime(),
    path: `/f/${h}${m}.jpg`,
  });
  const m: ClipStripMedia = { momentAt: 0, kind: 'strip', frames: [f(12, 1), f(12, 5), f(12, 9)] };
  await render(<ClipStrip media={m} />);
  expect(screen.getByText('3 pictures, 12:01 to 12:09')).toBeTruthy();
  // A few wrap in a row, never a sideways list inside the chat's scroll.
  expect(screen.getByTestId('clip-row')).toBeTruthy();
  expect(screen.getByLabelText('Picture from 12:05:00')).toBeTruthy();
  expect(screen.queryByTestId('player')).toBeNull();
  await fireEvent.press(screen.getByLabelText('Picture from 12:05:00'));
  expect(screen.getByTestId('player').props.children).toContain('/f/125.jpg');
  await fireEvent.press(screen.getByLabelText('Picture from 12:05:00'));
  expect(screen.queryByTestId('player')).toBeNull();
});
type ClipStripMedia = ChatMedia;

test('many pictures are a grid, newest first, a page at a time', async () => {
  const frames = Array.from({ length: 30 }, (_, i) => ({
    at: new Date(2026, 11, 5, 9, i).getTime(),
    path: `/f/${i}.jpg`,
  }));
  await render(<ClipStrip media={{ momentAt: 0, kind: 'strip', frames }} />);
  expect(screen.getByTestId('clip-grid')).toBeTruthy();
  expect(screen.getByText('30 pictures, 09:00 to 09:29')).toBeTruthy();
  // The newest is first and the oldest is not on the first page.
  expect(screen.getByLabelText('Picture from 09:29:00')).toBeTruthy();
  expect(screen.queryByLabelText('Picture from 09:00:00')).toBeNull();
  expect(screen.getAllByLabelText(/^Picture from/)).toHaveLength(12);
  await fireEvent.press(screen.getByText('Show 12 more'));
  expect(screen.getAllByLabelText(/^Picture from/)).toHaveLength(24);
  await fireEvent.press(screen.getByText('Show 6 more'));
  expect(screen.getAllByLabelText(/^Picture from/)).toHaveLength(30);
  expect(screen.queryByText(/more$/)).toBeNull();
});

const link = (over: Partial<NonNullable<ChatMedia['link']>> = {}): ChatMedia => ({
  momentAt: 0,
  kind: 'link',
  link: {
    url: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
    title: 'A walk to school',
    channel: 'Test channel',
    tSec: 52,
    passage: 'Remember to buy oat milk, and call Priya at five o’clock.',
    ...over,
  },
});

test('a link video passage shows its time and passage and opens the video at that second', async () => {
  const onOpen = jest.fn();
  await render(<VideoSourceCard media={link()} onOpen={onOpen} />);
  expect(screen.getByText('A walk to school')).toBeTruthy();
  expect(screen.getByText('Test channel')).toBeTruthy();
  expect(screen.getByText('At 0:52')).toBeTruthy();
  expect(screen.getByText(/oat milk/)).toBeTruthy();
  await fireEvent.press(screen.getByText('Open at 0:52'));
  expect(onOpen).toHaveBeenCalledWith('https://youtu.be/dQw4w9WgXcQ?t=52');
});

test('Copy link copies the link at that second', async () => {
  const Clipboard = jest.requireMock('expo-clipboard') as { setStringAsync: jest.Mock };
  await render(<VideoSourceCard media={link()} />);
  await fireEvent.press(screen.getByLabelText('More'));
  await fireEvent.press(screen.getByText('Copy link'));
  expect(Clipboard.setStringAsync).toHaveBeenCalledWith('https://youtu.be/dQw4w9WgXcQ?t=52');
  await fireEvent.press(screen.getByLabelText('More'));
  expect(screen.getByText('Copied')).toBeTruthy();
});

test('a video with no captions says so; one still being read shows progress and Stop', async () => {
  const onStop = jest.fn();
  await render(
    <VideoSourceCard media={link({ captions: 'none', progress: 0.4 })} onStop={onStop} />,
  );
  expect(screen.getByText(/no captions/)).toBeTruthy();
  expect(screen.getByText('Reading the video… 40%')).toBeTruthy();
  await fireEvent.press(screen.getByLabelText('More'));
  await fireEvent.press(screen.getByText('Stop'));
  expect(onStop).toHaveBeenCalledTimes(1);
  expect(screen.queryByText('Reading the video… 40%')).toBeNull();
});

test('Forget this video is only offered when the caller can do it', async () => {
  const onForget = jest.fn();
  const view = await render(<VideoSourceCard media={link()} />);
  expect(screen.queryByText('Forget this video')).toBeNull();
  await view.rerender(<VideoSourceCard media={link()} onForget={onForget} />);
  await fireEvent.press(screen.getByLabelText('More'));
  await fireEvent.press(screen.getByText('Forget this video'));
  expect(onForget).toHaveBeenCalledTimes(1);
});

test('MediaMoment picks the card by what the moment is; a picture the user sent has no label', async () => {
  const photo: ChatMedia = { momentAt: at, kind: 'photo', path: '/f/a.jpg' };
  const view = await render(<MediaMoment media={photo} />);
  expect(screen.getByTestId('seen-card')).toBeTruthy();
  await view.rerender(<MediaMoment media={photo} plain />);
  expect(screen.queryByTestId('seen-card')).toBeNull();
  expect(screen.getByTestId('player')).toBeTruthy();
  await view.rerender(<MediaMoment media={link()} />);
  expect(screen.getByTestId('video-source-card')).toBeTruthy();
  await view.rerender(
    <MediaMoment media={{ momentAt: 0, kind: 'strip', frames: [{ at: 1, path: 'p' }] }} />,
  );
  expect(screen.getByTestId('clip-strip')).toBeTruthy();
});

test('item 23: a recalled photo has one overflow, not a wrapping row of text buttons', async () => {
  const b: ChatMedia = { momentAt: at + 60_000, kind: 'photo', path: '/f/b.jpg' };
  const m: ChatMedia = {
    momentAt: at,
    kind: 'photo',
    path: '/f/a.jpg',
    momentId: 1,
    alternates: [b],
  };
  await render(<SeenCard media={m} />);
  expect(screen.getAllByLabelText('More')).toHaveLength(1);
  expect(screen.queryByText('Not this one')).toBeNull();
  await fireEvent.press(screen.getByLabelText('More'));
  for (const row of ['Share', 'Not this one', 'Delete this moment'])
    expect(screen.getByText(row)).toBeTruthy();
  expect(screen.queryByText(/Save to Pictures|Other folder/)).toBeNull();
});
