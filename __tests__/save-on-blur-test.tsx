import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { Keyboard, Platform } from 'react-native';

import { getSettings, resetSettingsCache, updateSettings } from '@/engine/settings';
import { AutoPauseSection } from '@/features/settings/AutoPauseSection';
import { ListeningSection } from '@/features/settings/ListeningSection';
import { OnlineSection } from '@/features/settings/OnlineSection';

const mockStore: Record<string, string> = {};
jest.mock('../modules/sidekick-native', () => ({
  __esModule: true,
  default: {
    kvGet: (k: string) => mockStore[k] ?? null,
    kvSet: (k: string, v: string) => {
      mockStore[k] = v;
    },
    readBase64: () => null,
    listenConfigure: () => {},
  },
}));
jest.mock('@op-engineering/op-sqlite', () => ({ open: jest.fn() }));
jest.mock('@/engine/places', () => ({
  addPausePlaceHere: jest.fn(),
  pushPauseRules: jest.fn(),
  removePausePlace: jest.fn(),
}));
jest.mock('@/engine/listen', () => ({
  configureListening: jest.fn(),
  // Letters and spaces only, as the keyword list can spell.
  wakeLine: (p: string) => ({ line: '', phrase: /^[a-z ]+$/i.test(p) ? p : 'Hey Sidekick' }),
}));
jest.mock('@/memory/store', () => ({
  forgetOwnerVoice: async () => {},
  ownerVoice: async () => null,
}));

beforeEach(() => {
  // These boxes are Android's (nothing listens in the background on iPhone).
  Platform.OS = 'android';
  for (const k of Object.keys(mockStore)) delete mockStore[k];
  resetSettingsCache();
  updateSettings({ quietHours: true, quietStart: 22 * 60, quietEnd: 7 * 60 });
});

const startBox = () => screen.getByPlaceholderText('22:00');
const endBox = () => screen.getByPlaceholderText('07:00');

describe('Quiet hours time boxes', () => {
  test('a valid time typed and left (blur) is saved, with no Enter', async () => {
    await render(<AutoPauseSection />);
    await fireEvent(startBox(), 'focus');
    await fireEvent.changeText(startBox(), '23:30');
    await fireEvent(startBox(), 'blur');
    expect(getSettings().quietStart).toBe(23 * 60 + 30);
    expect(getSettings().quietEnd).toBe(7 * 60);
    expect(startBox().props.value).toBe('23:30');
  });

  test('closing the keyboard while the box has focus saves it (Android back, no blur)', async () => {
    const hide = jest.spyOn(Keyboard, 'addListener');
    await render(<AutoPauseSection />);
    await fireEvent(endBox(), 'focus');
    await fireEvent.changeText(endBox(), '6:15');
    const cb = hide.mock.calls.find((c) => c[0] === 'keyboardDidHide')![1] as () => void;
    await act(async () => cb());
    expect(getSettings().quietEnd).toBe(6 * 60 + 15);
    expect(endBox().props.value).toBe('06:15');
    hide.mockRestore();
  });

  test('Enter still saves', async () => {
    await render(<AutoPauseSection />);
    await fireEvent.changeText(startBox(), '21');
    await fireEvent(startBox(), 'submitEditing');
    expect(getSettings().quietStart).toBe(21 * 60);
  });

  test('a bad time is shown inline, kept as typed, and not saved', async () => {
    await render(<AutoPauseSection />);
    await fireEvent(startBox(), 'focus');
    await fireEvent.changeText(startBox(), '25:99');
    await fireEvent(startBox(), 'blur');
    expect(screen.getByText(/Start time not saved/)).toBeTruthy();
    expect(startBox().props.value).toBe('25:99');
    expect(getSettings().quietStart).toBe(22 * 60);
    // Typing again clears the complaint.
    await fireEvent.changeText(startBox(), '2');
    expect(screen.queryByText(/not saved/)).toBeNull();
  });

  test('one good and one bad box: the good one is saved, the bad one is flagged', async () => {
    await render(<AutoPauseSection />);
    await fireEvent.changeText(startBox(), '20:00');
    await fireEvent.changeText(endBox(), 'late');
    await fireEvent(endBox(), 'blur');
    expect(getSettings().quietStart).toBe(20 * 60);
    expect(getSettings().quietEnd).toBe(7 * 60);
    expect(screen.getByText(/End time not saved/)).toBeTruthy();
    expect(endBox().props.value).toBe('late');
  });
});

describe('Wake word box', () => {
  const box = () => screen.getByPlaceholderText('Hey Sidekick');

  test('a valid phrase is saved on blur', async () => {
    await render(<ListeningSection part="assistant" />);
    await fireEvent.changeText(box(), 'Hello Robot');
    await fireEvent(box(), 'blur');
    expect(getSettings().wakePhrase).toBe('Hello Robot');
    expect(screen.getByText(/Wake word set to "Hello Robot"/)).toBeTruthy();
  });

  test('an unusable phrase is explained and kept as typed, not put back', async () => {
    await render(<ListeningSection part="assistant" />);
    await fireEvent.changeText(box(), 'Héy 123');
    await fireEvent(box(), 'blur');
    expect(screen.getByText(/can't be used as a wake word/)).toBeTruthy();
    expect(box().props.value).toBe('Héy 123');
    expect(getSettings().wakePhrase).toBe('Hey Sidekick');
  });
});

describe('Online lookup boxes', () => {
  test('the SearXNG address is saved on blur; a feed address is added on blur', async () => {
    updateSettings({ webLookup: true });
    await render(<OnlineSection />);
    const server = screen.getByPlaceholderText('https://searx.example.org');
    await fireEvent.changeText(server, 'https://searx.example.org');
    await fireEvent(server, 'blur');
    expect(getSettings().searxngUrl).toBe('https://searx.example.org');
    const feed = screen.getByPlaceholderText('https://example.org/feed.xml');
    await fireEvent.changeText(feed, 'https://example.org/feed.xml');
    await fireEvent(feed, 'blur');
    expect(getSettings().newsFeeds).toContain('https://example.org/feed.xml');
  });
});
