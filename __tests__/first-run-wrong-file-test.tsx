/** The setup page after a wrong file: it says so, stays stopped on every network change, and only Try again goes on. */
import { act, fireEvent, render } from '@testing-library/react-native';

import { downloadAll, WrongFileError } from '@/engine/downloads';
import { FirstRun } from '@/features/onboarding/FirstRun';

let mockNetworkChanged: () => void = () => {};
const mockMarked = { wrong: false };
const mockFix = { looks: 0, waiting: false, answer: null as Promise<void> | null };

jest.mock('../modules/sidekick-native', () => ({
  __esModule: true,
  default: { kvGet: () => '1', kvSet: () => {}, getDeviceInfo: () => ({ soc: '' }) },
}));
jest.mock('@/engine/llm-candidates', () => ({
  allRequiredFiles: () => [{ name: 'a.onnx', url: 'https://x/a', sha256: 'aa', bytes: 1 }],
}));
jest.mock('@/engine/quick-fixes', () => ({
  checkQuickFix: async (_now: number, onLook?: () => void) => {
    mockFix.looks += 1;
    if (mockFix.answer) onLook?.();
    await mockFix.answer;
  },
  quickFixState: () => ({ lastCheckAt: null, waiting: mockFix.waiting }),
}));
jest.mock('@/engine/storage-monitor', () => ({
  diskSpace: () => ({ free: 1e12 }),
  reserveBytes: () => 0,
}));
jest.mock('@/engine/settings', () => ({ getSettings: () => ({}) }));
jest.mock('@/features/onboarding/after-setup', () => ({}));
jest.mock('@/features/onboarding/IntegrationPicker', () => ({ IntegrationPicker: () => null }));
jest.mock('expo-network', () => ({
  addNetworkStateListener: (l: () => void) => {
    mockNetworkChanged = l;
    return { remove: () => {} };
  },
}));
jest.mock('@/engine/downloads', () => {
  class WrongFileError extends Error {
    name = 'WrongFileError';
  }
  return {
    WrongFileError,
    DownloadCancelled: class extends Error {},
    allowMobileDataOnce: () => {},
    arrivedWrong: () => mockMarked.wrong,
    connection: async () => ({ wifi: true, online: true, charging: false }),
    downloadAll: jest.fn(async () => {
      mockMarked.wrong = true;
      throw new WrongFileError();
    }),
    formatTimeLeft: () => '',
    isDownloaded: () => false,
  };
});

test('a wrong file stops setup until Try again', async () => {
  jest.spyOn(console, 'log').mockImplementation(() => {});
  const page = await render(<FirstRun onReady={() => {}} />);
  await act(async () => {});
  expect(page.getByText(/arrived damaged or changed/)).toBeTruthy();
  for (let i = 0; i < 5; i++) await act(async () => mockNetworkChanged());
  expect(downloadAll).toHaveBeenCalledTimes(1);
  expect(page.getByText(/arrived damaged or changed/)).toBeTruthy();
  await act(async () => fireEvent.press(page.getByText('Try again')));
  expect(downloadAll).toHaveBeenCalledTimes(2);
  expect(WrongFileError).toBeDefined();
});

test('after a wrong file it looks for a quick fix, and says when one waits', async () => {
  jest.spyOn(console, 'log').mockImplementation(() => {});
  Object.assign(mockFix, { looks: 0, waiting: true });
  mockMarked.wrong = true; // from an earlier start of the app
  const page = await render(<FirstRun onReady={() => {}} />);
  await act(async () => {});
  expect(mockFix.looks).toBe(1);
  expect(page.getByText(/Close Sidekick and open it again/)).toBeTruthy();
});

test('setup without a wrong file never looks for one', async () => {
  Object.assign(mockFix, { looks: 0, waiting: false });
  mockMarked.wrong = false;
  jest.mocked(downloadAll).mockImplementationOnce(() => new Promise(() => {}));
  await render(<FirstRun onReady={() => {}} />);
  for (let i = 0; i < 3; i++) await act(async () => mockNetworkChanged());
  expect(mockFix.looks).toBe(0);
});

test('while it asks for a fix the page says so, and not when it may not ask', async () => {
  jest.spyOn(console, 'log').mockImplementation(() => {});
  let answered = () => {};
  const answer = new Promise<void>((r) => (answered = r));
  Object.assign(mockFix, { looks: 0, waiting: false, answer });
  mockMarked.wrong = true;
  const page = await render(<FirstRun onReady={() => {}} />);
  await act(async () => {});
  expect(page.getByText('Looking for a fix…')).toBeTruthy();
  await act(async () => answered());
  expect(page.queryByText('Looking for a fix…')).toBeNull();
  // The switch off, no Wi-Fi, or asked within six hours: nothing is asked, nothing is said.
  mockFix.answer = null;
  await act(async () => mockNetworkChanged());
  expect(page.queryByText('Looking for a fix…')).toBeNull();
});
