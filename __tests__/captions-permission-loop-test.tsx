/**
 * Live captions and the microphone question: with the microphone already allowed, opening the
 * screen asks nothing (Android's permission screen would put the app behind, and the AppState
 * handler would stop and start captions in a loop). With it refused, the screen says so and
 * offers the phone's settings, and a refusal cannot loop either.
 */
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { AppState, Linking, Platform } from 'react-native';

import { captions, startCaptions, stopCaptions } from '@/engine/captions';
import {
  askingPermission,
  PERMISSION_GRACE_MS,
  resetPermissionGuard,
  whileAsking,
} from '@/engine/permission-guard';
import { CaptionsScreen } from '@/features/captions/CaptionsScreen';

const mockMic = { granted: true, canAskAgain: true, answer: { granted: true, canAskAgain: true } };
const mockGet = jest.fn(async () => ({
  granted: mockMic.granted,
  canAskAgain: mockMic.canAskAgain,
}));
const mockRequest = jest.fn(async () => mockMic.answer);
const mockStart = jest.fn();
const mockStop = jest.fn();
let mockLog: jest.SpyInstance;

jest.mock('../modules/sidekick-native', () => ({
  __esModule: true,
  default: {
    addListener: () => ({ remove: () => {} }),
    kvGet: () => null,
    kvSet: () => {},
    captionsStart: () => mockStart(),
    captionsStop: () => mockStop(),
    listenActive: () => false,
  },
}));
jest.mock('expo-keep-awake', () => ({ useKeepAwake: () => {} }));
jest.mock('expo-camera', () => ({
  Camera: {
    getMicrophonePermissionsAsync: () => mockGet(),
    requestMicrophonePermissionsAsync: () => mockRequest(),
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
jest.mock('@/engine/settings', () => ({ getSettings: () => ({ offTheRecord: false }) }));
jest.mock('@/memory/store', () => ({ knownVoices: async () => [] }));
jest.mock('@/memory/notes', () => ({ saveNote: async () => 1 }));

let appStateHandlers: ((s: string) => void)[] = [];
const goTo = async (s: string) => act(async () => appStateHandlers.forEach((h) => h(s)));
const logs = (re: RegExp) => mockLog.mock.calls.filter((c) => re.test(String(c[0]))).length;

beforeEach(() => {
  Platform.OS = 'android';
  Object.assign(mockMic, {
    granted: true,
    canAskAgain: true,
    answer: { granted: true, canAskAgain: true },
  });
  mockGet.mockClear();
  mockRequest.mockClear();
  mockStart.mockClear();
  mockStop.mockClear();
  mockLog = jest.spyOn(console, 'log').mockImplementation(() => {});
  captions.reset();
  stopCaptions();
  resetPermissionGuard();
  appStateHandlers = [];
  jest.spyOn(AppState, 'addEventListener').mockImplementation(((
    _: string,
    h: (s: string) => void,
  ) => {
    appStateHandlers.push(h);
    return { remove: () => (appStateHandlers = appStateHandlers.filter((x) => x !== h)) };
  }) as never);
});
afterEach(() => {
  jest.restoreAllMocks();
  Platform.OS = 'ios';
});

test('microphone already allowed: start, background, active asks nothing and never loops', async () => {
  const view = await render(<CaptionsScreen />);
  await waitFor(() => expect(mockStart).toHaveBeenCalledTimes(1));
  await goTo('background');
  await goTo('active');
  await waitFor(() => expect(mockStart).toHaveBeenCalledTimes(2));
  // Only the screen's own leave and return: one off, one more on, and no system question.
  expect(mockRequest).not.toHaveBeenCalled();
  expect(logs(/^\[captions\] on/)).toBe(2);
  expect(logs(/^\[captions\] off/)).toBe(1);
  await view.unmount();
});

test('the question itself puts the app behind: that changes nothing (no loop)', async () => {
  mockMic.granted = false;
  mockRequest.mockImplementationOnce(async () => {
    // Android's permission screen: the app goes behind and comes back while it is open.
    await goTo('inactive');
    await goTo('background');
    await goTo('active');
    return { granted: true, canAskAgain: true };
  });
  const view = await render(<CaptionsScreen />);
  await waitFor(() => expect(mockStart).toHaveBeenCalledTimes(1));
  expect(mockRequest).toHaveBeenCalledTimes(1);
  expect(logs(/^\[captions\] on/)).toBe(1);
  expect(logs(/^\[captions\] off/)).toBe(0);
  await view.unmount();
});

test('refused: says so, offers settings, asks once, starts nothing, cannot loop', async () => {
  mockMic.granted = false;
  mockMic.answer = { granted: false, canAskAgain: true };
  mockRequest.mockImplementationOnce(async () => {
    await goTo('background');
    await goTo('active');
    return mockMic.answer;
  });
  const open = jest.spyOn(Linking, 'openSettings').mockResolvedValue();
  const view = await render(<CaptionsScreen />);
  expect(await screen.findByText(/Microphone permission is needed for captions/)).toBeTruthy();
  await act(async () => fireEvent.press(screen.getByText('Open settings')));
  expect(open).toHaveBeenCalledTimes(1);
  expect(mockRequest).toHaveBeenCalledTimes(1);
  expect(mockStart).not.toHaveBeenCalled();
  expect(logs(/^\[captions\] (on|off)/)).toBe(0);
  await view.unmount();
});

test('"Don\'t ask again": nothing is requested at all, the settings button is shown', async () => {
  mockMic.granted = false;
  mockMic.canAskAgain = false;
  const view = await render(<CaptionsScreen />);
  expect(await screen.findByText(/allow it in the phone’s settings/)).toBeTruthy();
  expect(screen.getByText('Open settings')).toBeTruthy();
  expect(mockRequest).not.toHaveBeenCalled();
  await view.unmount();
});

test('two starts together ask once', async () => {
  mockMic.granted = false;
  await Promise.all([startCaptions(), startCaptions()]);
  expect(mockRequest).toHaveBeenCalledTimes(1);
  expect(mockStart).toHaveBeenCalledTimes(1);
  stopCaptions();
});

test('a start whose screen was left during the question starts nothing', async () => {
  mockMic.granted = false;
  mockRequest.mockImplementationOnce(async () => {
    stopCaptions();
    return { granted: true, canAskAgain: true };
  });
  expect(await startCaptions()).toBeNull();
  expect(mockStart).not.toHaveBeenCalled();
});

test('whileAsking marks the question as ours, and a little after it', async () => {
  expect(askingPermission()).toBe(false);
  let during = false;
  await whileAsking(async () => {
    during = askingPermission();
  });
  expect(during).toBe(true);
  expect(askingPermission()).toBe(true);
  expect(askingPermission(Date.now() + PERMISSION_GRACE_MS + 1)).toBe(false);
});
