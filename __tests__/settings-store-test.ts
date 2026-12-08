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

describe('privacy defaults and updates', () => {
  const reset = (init: Record<string, string> = {}) => {
    for (const k of Object.keys(mockStore)) delete mockStore[k];
    Object.assign(mockStore, init);
    resetSettingsCache();
  };

  test('a fresh install starts with Instructions only on and nothing listening', () => {
    reset();
    const s = getSettings();
    expect(s.instructionsOnly).toBe(true);
    expect(mockStore['listen.active']).toBeUndefined();
    // Reading settings never records a Listen choice.
    expect(mockStore).not.toHaveProperty('listen.active');
  });

  test('a fresh install stays private on every later start, even after the version is recorded', () => {
    reset();
    getSettings();
    mockStore['whatsNew.lastSeenVersion'] = '1.1.0';
    resetSettingsCache();
    expect(getSettings().instructionsOnly).toBe(true);
  });

  test('an update keeps Instructions only off for a user who never changed settings', () => {
    reset({ 'whatsNew.lastSeenVersion': '1.0.3' });
    expect(getSettings().instructionsOnly).toBe(false);
    resetSettingsCache();
    expect(getSettings().instructionsOnly).toBe(false);
  });

  test('an update keeps the values a user saved (off and on)', () => {
    reset({ 'settings.v1': JSON.stringify({ instructionsOnly: false, showConversation: false }) });
    let s = getSettings();
    expect([s.instructionsOnly, s.showConversation]).toEqual([false, false]);
    reset({ 'settings.v1': JSON.stringify({ instructionsOnly: true, showConversation: true }) });
    s = getSettings();
    expect([s.instructionsOnly, s.showConversation]).toEqual([true, true]);
  });

  test('an old saved copy without the setting keeps the old default; Listen state is untouched', () => {
    reset({ 'settings.v1': JSON.stringify({ speakAnswers: false }), 'listen.active': 'x' });
    expect(getSettings().instructionsOnly).toBe(false);
    expect(mockStore['listen.active']).toBe('x');
  });

  test('a user who turns it on or off later is never overridden', () => {
    reset({ 'whatsNew.lastSeenVersion': '1.0.3' });
    updateSettings({ instructionsOnly: true });
    resetSettingsCache();
    expect(getSettings().instructionsOnly).toBe(true);
    updateSettings({ instructionsOnly: false });
    resetSettingsCache();
    expect(getSettings().instructionsOnly).toBe(false);
  });

  test('an unreadable saved copy falls back to the private defaults and is not overwritten', () => {
    reset({ 'settings.v1': '{not json' });
    expect(getSettings().instructionsOnly).toBe(true);
    expect(mockStore['settings.v1']).toBe('{not json');
  });
});
