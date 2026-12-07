/**
 * The captions screen: it hears only while it is open, shows each line with who said it, lets
 * the text grow, and keeps nothing unless Keep is tapped.
 */
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { Platform } from 'react-native';

import { captions } from '@/engine/captions';
import { CaptionsScreen } from '@/features/captions/CaptionsScreen';

const mockListeners: Record<string, (e: unknown) => void> = {};
const mockKv: Record<string, string | null> = {};
const mockStart = jest.fn();
const mockStop = jest.fn();
const mockSaveNote = jest.fn(async (..._a: unknown[]) => 5);
const mockSettings = { offTheRecord: false };
const mockKeepAwake = jest.fn();

jest.mock('../modules/sidekick-native', () => ({
  __esModule: true,
  default: {
    addListener: (name: string, l: (e: unknown) => void) => {
      mockListeners[name] = l;
      return { remove: () => delete mockListeners[name] };
    },
    kvGet: (k: string) => mockKv[k] ?? null,
    kvSet: (k: string, v: string | null) => {
      mockKv[k] = v;
    },
    captionsStart: () => mockStart(),
    captionsStop: () => mockStop(),
    listenActive: () => false,
  },
}));
jest.mock('expo-keep-awake', () => ({ useKeepAwake: () => mockKeepAwake() }));
jest.mock('expo-camera', () => ({
  Camera: {
    getMicrophonePermissionsAsync: async () => ({ granted: true }),
    requestMicrophonePermissionsAsync: async () => ({ granted: true }),
  },
}));
jest.mock('expo-router', () => ({
  router: { push: jest.fn(), back: jest.fn(), canGoBack: () => true, replace: jest.fn() },
  Stack: { Screen: () => null },
}));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));
jest.mock('@/engine/language', () => ({ speechModelsReady: () => true }));
jest.mock('@/engine/settings', () => ({ getSettings: () => mockSettings }));
jest.mock('@/memory/store', () => ({
  knownVoices: async () => [{ id: 1, centroid: [1, 0, 0, 0], isOwner: true, label: 'You' }],
}));
jest.mock('@/memory/notes', () => ({ saveNote: (...a: unknown[]) => mockSaveNote(...a) }));

const line = (at: number, text: string, voice: number[] | null) => ({
  at,
  durationMs: 3000,
  text,
  voice,
  question: false,
  kept: false,
});

beforeEach(() => {
  Platform.OS = 'android';
  mockStart.mockClear();
  mockStop.mockClear();
  mockSaveNote.mockClear();
  mockSettings.offTheRecord = false;
  captions.reset();
});
afterEach(() => {
  Platform.OS = 'ios';
});

test('hears while it is open, keeps the screen awake, and stops when it closes', async () => {
  const view = await render(<CaptionsScreen />);
  await waitFor(() => expect(mockStart).toHaveBeenCalledTimes(1));
  expect(mockKeepAwake).toHaveBeenCalled();
  expect(screen.getByText('Listening…')).toBeTruthy();
  expect(screen.getByText(/Nothing is saved unless you tap Keep/)).toBeTruthy();
  await view.unmount();
  expect(mockStop).toHaveBeenCalledTimes(1);
});

test('shows each line with who is talking, and the line being said', async () => {
  await render(<CaptionsScreen />);
  await waitFor(() => expect(mockListeners.onCaption).toBeTruthy());
  await act(async () => {
    mockListeners.onCaption(line(1000, 'Shall we start?', [1, 0, 0, 0]));
    mockListeners.onCaption(line(5000, 'Yes, go ahead.', [0, 1, 0, 0]));
    mockListeners.onPartialTranscript({ text: 'I have the', source: 'captions', at: 9000 });
  });
  expect(screen.getByText('You')).toBeTruthy();
  expect(screen.getByText('Shall we start?')).toBeTruthy();
  expect(screen.getByText('Speaker 2')).toBeTruthy();
  expect(screen.getByText('Yes, go ahead.')).toBeTruthy();
  // Hidden from screen readers while its words can still change.
  expect(screen.getByText('I have the', { includeHiddenElements: true })).toBeTruthy();
});

test('the text size is the user’s, and is remembered', async () => {
  await render(<CaptionsScreen />);
  await act(async () => fireEvent.press(screen.getByLabelText('Larger text')));
  expect(mockKv['captions.size']).toBe('46');
  await act(async () => fireEvent.press(screen.getByLabelText('High contrast, on')));
  expect(mockKv['captions.contrast']).toBe('off');
  expect(screen.getByLabelText('High contrast, off')).toBeTruthy();
});

test('nothing is saved until Keep, which saves what is shown as a note', async () => {
  await render(<CaptionsScreen />);
  await waitFor(() => expect(mockListeners.onCaption).toBeTruthy());
  await act(async () => mockListeners.onCaption(line(1000, 'The gate code is on the door.', null)));
  expect(mockSaveNote).not.toHaveBeenCalled();
  await act(async () => fireEvent.press(screen.getByLabelText('Keep these captions as a note')));
  await waitFor(() => expect(mockSaveNote).toHaveBeenCalledTimes(1));
  expect(mockSaveNote.mock.calls[0][0]).toMatch(/^Captions, /);
  expect(mockSaveNote.mock.calls[0][1]).toBe('The gate code is on the door.');
  expect(await screen.findByText('Kept in Notes')).toBeTruthy();
});

test('Off the record: nothing can be kept', async () => {
  mockSettings.offTheRecord = true;
  await render(<CaptionsScreen />);
  await waitFor(() => expect(mockListeners.onCaption).toBeTruthy());
  await act(async () => mockListeners.onCaption(line(1000, 'Hello.', null)));
  expect(screen.queryByLabelText('Keep these captions as a note')).toBeNull();
  expect(screen.getByText(/can’t be kept/)).toBeTruthy();
});
