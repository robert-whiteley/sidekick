/**
 * "Say who's calling" (caller-name.ts): the phone side is told whether it is on and the words to
 * say in the app's language, again when the setting changes, and not again when nothing did.
 * The call decisions themselves are Kotlin (CallAnnounceLogicTest).
 */
import { callerNameConfig, pushCallerName, startCallerName } from '@/engine/caller-name';
import { updateSettings } from '@/engine/settings';
import { setLanguageForTest } from '@/i18n';
import { Platform } from 'react-native';

const mockConfigure = jest.fn();
const mockStore: Record<string, string> = {};
jest.mock('../modules/sidekick-native', () => ({
  __esModule: true,
  default: {
    kvGet: (k: string) => mockStore[k] ?? null,
    kvSet: (k: string, v: string) => {
      mockStore[k] = v;
    },
  },
}));
jest.mock('@/integrations/native', () => ({
  integrationsNative: () => ({ callerNameConfigure: mockConfigure }),
}));

Platform.OS = 'android';

afterEach(() => setLanguageForTest(null));

test('the words come in the language asked, with the name left to the phone', () => {
  const [on, line, unknown, lang] = callerNameConfig(true, 'de', (s) => `<${s}>`);
  expect([on, lang]).toEqual([true, 'de']);
  expect(line).toBe('<Call from {name}>');
  expect(unknown).toBe('<Someone is calling>');
});

test('off by default, pushed once, and again only when the setting changes', () => {
  setLanguageForTest('de');
  startCallerName();
  expect(mockConfigure).toHaveBeenCalledTimes(1);
  expect(mockConfigure.mock.calls[0][0]).toBe(false);
  expect(mockConfigure.mock.calls[0][1]).toContain('{name}');
  expect(mockConfigure.mock.calls[0][1]).not.toBe('Call from {name}');
  pushCallerName();
  expect(mockConfigure).toHaveBeenCalledTimes(1);
  updateSettings({ sayCaller: true });
  expect(mockConfigure).toHaveBeenCalledTimes(2);
  expect(mockConfigure.mock.calls[1][0]).toBe(true);
});
