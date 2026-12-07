import { getSettings, resetSettingsCache, updateSettings } from '@/engine/settings';
import { REGISTRY } from '@/engine/settings-registry';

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

test('off the record is never saved', () => {
  updateSettings({ offTheRecord: true, fps: 1 });
  expect(getSettings().offTheRecord).toBe(true);
  expect(JSON.parse(mockStore['settings.v1'])).not.toHaveProperty('offTheRecord');
  resetSettingsCache();
  expect(getSettings().offTheRecord).toBe(false);
  expect(getSettings().fps).toBe(1);
});

test('an old install with the removed "Quiet at night" setting loads, and the setting is dropped', () => {
  mockStore['settings.v1'] = JSON.stringify({
    quietSpeech: true,
    quietHours: true,
    quietStart: 60,
  });
  resetSettingsCache();
  const s = getSettings();
  expect(s).not.toHaveProperty('quietSpeech');
  expect(s.quietHours).toBe(true);
  expect(s.quietStart).toBe(60);
  updateSettings({ quietEnd: 120 });
  expect(JSON.parse(mockStore['settings.v1'])).not.toHaveProperty('quietSpeech');
  expect(REGISTRY.some((d) => d.id === 'quiet_at_night')).toBe(false);
  expect(REGISTRY.some((d) => d.id === 'quiet_hours')).toBe(true);
});

test('an old install with the removed "How Sidekick answers" text loads, and the text is dropped', () => {
  mockStore['settings.v1'] = JSON.stringify({ answerStyle: 'keep it short', speakAnswers: false });
  resetSettingsCache();
  const s = getSettings();
  expect(s).not.toHaveProperty('answerStyle');
  expect(s.speakAnswers).toBe(false);
  updateSettings({ speakAnswers: true });
  expect(JSON.parse(mockStore['settings.v1'])).not.toHaveProperty('answerStyle');
  expect(REGISTRY.some((d) => d.id === 'answer_style')).toBe(false);
});
