import { act, fireEvent, render, screen } from '@testing-library/react-native';

import { videoReading } from '@/engine/video-reading';
import { LiveStatus, VideoReadingRows } from '@/features/ask/LiveStatus';
import { cameraName, liveStatus, readingText } from '@/features/ask/live-status-logic';

jest.mock('expo-symbols', () => ({ SymbolView: () => null }));
const mockStatus = jest.fn();
jest.mock('../modules/sidekick-native', () => ({
  __esModule: true,
  default: { cameraStatus: () => mockStatus() },
}));

const base = {
  running: true,
  paused: false,
  userPaused: false,
  lockPaused: false,
  reason: null,
  videoBlockedForSpace: false,
  activeSource: 'phone' as const,
};

test('watching, paused, slowed and off say so, with the camera in use', () => {
  expect(liveStatus(base, 'back')).toEqual({ state: 'watching', text: 'Watching. Back camera' });
  expect(liveStatus(base, 'front').text).toBe('Watching. Front camera');
  expect(liveStatus({ ...base, activeSource: 'usb' }, 'back').text).toBe('Watching. USB camera');
  expect(liveStatus({ ...base, userPaused: true, paused: true }, 'back').state).toBe('paused');
  expect(liveStatus({ ...base, lockPaused: true, paused: true }).text).toMatch(/phone is locked/);
  expect(liveStatus({ ...base, reason: 'heat' }, 'back')).toEqual({
    state: 'slowed',
    text: 'Slowed down: the phone is warm. Back camera',
  });
  expect(liveStatus({ ...base, reason: 'battery' }).text).toMatch(/save battery/);
  expect(liveStatus({ ...base, videoBlockedForSpace: true }).text).toMatch(/storage is low/);
  expect(liveStatus({ ...base, running: false }).state).toBe('off');
});

test('lens names', () => {
  expect(cameraName(null, undefined)).toBe('Back camera');
  expect(cameraName('phone', 'wide')).toBe('Wide camera');
  expect(cameraName('usb', 'front')).toBe('USB camera');
});

test('the reading line names the video and its progress', () => {
  expect(readingText({ id: 1, title: 'A walk', progress: 0.4 })).toBe('Reading “A walk”… 40%');
  expect(readingText({ id: 1 })).toBe('Reading a video link…');
  expect(readingText({ id: 1, progress: 2 })).toBe('Reading a video link… 100%');
});

test('the status pill reads the recorder; nothing when the camera is off or unreadable', async () => {
  mockStatus.mockReturnValue(base);
  const on = await render(<LiveStatus />);
  expect(screen.getByLabelText('Watching. Back camera')).toBeTruthy();
  await on.unmount();
  mockStatus.mockReturnValue({ ...base, running: false });
  const off = await render(<LiveStatus />);
  expect(off.toJSON()).toBeNull();
  await off.unmount();
  mockStatus.mockImplementation(() => {
    throw new Error('no camera module');
  });
  const broken = await render(<LiveStatus />);
  expect(broken.toJSON()).toBeNull();
  await broken.unmount();
});

test('a link video being read shows a row with progress, and Stop reaches the reader', async () => {
  const stop = jest.fn();
  await render(<VideoReadingRows />);
  expect(screen.queryByTestId('video-reading-row')).toBeNull();
  await act(async () => videoReading.put({ id: 7, title: 'A walk', progress: 0.25 }, stop));
  expect(screen.getByText('Reading “A walk”… 25%')).toBeTruthy();
  await act(async () => videoReading.put({ id: 7, progress: 0.5 }));
  expect(screen.getByText('Reading “A walk”… 50%')).toBeTruthy();
  await fireEvent.press(screen.getByText('Stop'));
  expect(stop).toHaveBeenCalledTimes(1);
  expect(screen.queryByTestId('video-reading-row')).toBeNull();
});

test('finished reading removes the row', async () => {
  await render(<VideoReadingRows />);
  await act(async () => videoReading.put({ id: 9, title: 'x' }));
  expect(screen.getByTestId('video-reading-row')).toBeTruthy();
  await act(async () => videoReading.done(9));
  expect(screen.queryByTestId('video-reading-row')).toBeNull();
});
