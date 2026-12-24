/** The setup page after a wrong file: it says so, stays stopped on every network change, and only Try again goes on. */
import { act, fireEvent, render } from '@testing-library/react-native';

import { downloadAll, WrongFileError } from '@/engine/downloads';
import { FirstRun } from '@/features/onboarding/FirstRun';

let mockNetworkChanged: () => void = () => {};
const mockMarked = { wrong: false };

jest.mock('../modules/sidekick-native', () => ({
  __esModule: true,
  default: { kvGet: () => '1', kvSet: () => {}, getDeviceInfo: () => ({ soc: '' }) },
}));
jest.mock('@/engine/llm-candidates', () => ({
  allRequiredFiles: () => [{ name: 'a.onnx', url: 'https://x/a', sha256: 'aa', bytes: 1 }],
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
