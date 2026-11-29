/**
 * Asking about a setting while looking at it: press and hold a row (or its accessibility action)
 * for a sheet with the registry's words and an "Ask Sidekick" field; and the copy rule (one short
 * sentence on the page, the rest behind the sheet or More).
 */
import { act, fireEvent, render, screen } from '@testing-library/react-native';

import { Row } from '@/features/settings/ui';
import { SettingHelpHint, SettingHelpHost } from '@/features/settings/SettingHelp';
import { helpEntry, helpPrompt, registrySetting } from '@/features/settings/setting-help';
import { firstSentence, hasMore } from '@/ui/text-logic';

const mockAsk = jest.fn(async (_prompt: string) => ({ text: 'It reads answers aloud.' }));
const mockKv = new Map<string, string | null>();
jest.mock('expo-symbols', () => ({ SymbolView: () => null }));
jest.mock('expo-router', () => ({ router: { push: jest.fn() }, Stack: { Screen: () => null } }));
jest.mock('../modules/sidekick-native', () => ({
  __esModule: true,
  default: {
    kvGet: (k: string) => mockKv.get(k) ?? null,
    kvSet: (k: string, v: string | null) => void mockKv.set(k, v),
  },
}));
jest.mock('@/engine/llm', () => ({
  ensureLlm: async () => ({}),
  askLlmInBackground: (prompt: string) => mockAsk(prompt),
}));

beforeEach(() => {
  mockKv.clear();
  mockAsk.mockClear();
});

describe('one short sentence on the page', () => {
  it('takes the first sentence; numbers and "e.g." do not end it', () => {
    expect(firstSentence('Keep photos you ask about. Later questions can look again.')).toBe(
      'Keep photos you ask about.',
    );
    expect(firstSentence('Needs a 0.5 GB download on Wi-Fi. Then it works.')).toBe(
      'Needs a 0.5 GB download on Wi-Fi.',
    );
    const eg = 'Speech is kept after they agree, e.g. you ask first. Not legal advice.';
    expect(firstSentence(eg)).toBe('Speech is kept after they agree, e.g. you ask first.');
    expect(firstSentence('No full stop')).toBe('No full stop');
    expect(hasMore('One. Two.')).toBe(true);
    expect(hasMore('One.')).toBe(false);
  });
});

describe('what the sheet says', () => {
  it('uses the registry description for a registry setting, with the row’s longer text as detail', () => {
    expect(registrySetting('Speak answers')?.id).toBe('speak_answers');
    expect(registrySetting('Get quick fixes (Recommended)')?.id).toBeDefined();
    const e = helpEntry({ title: 'Speak answers', text: 'Longer words from the screen.' });
    expect(e.desc).toBe('Say answers out loud.');
    expect(e.detail).toBe('Longer words from the screen.');
  });

  it('falls back to the row’s own text', () => {
    const e = helpEntry({ title: 'Something else', text: 'What it says about itself.' });
    expect(e).toMatchObject({ desc: 'What it says about itself.', detail: '' });
  });

  it('asks the model only from that setting’s entry', () => {
    const p = helpPrompt(helpEntry({ title: 'Speak answers' }), ' does it work in the car? ');
    expect(p).toContain('Setting: Speak answers');
    expect(p).toContain('What it does: Say answers out loud.');
    expect(p).toContain('Question: does it work in the car?');
    expect(p).toContain('only from what is written above');
  });
});

describe('in Settings', () => {
  const page = (
    <SettingHelpHost>
      <SettingHelpHint />
      <Row
        label="Speak answers"
        hint="Say answers out loud. More words that only the sheet shows."
        value
        onChange={() => {}}
      />
    </SettingHelpHost>
  );

  it('the row shows one sentence; press and hold opens the sheet; a follow-up is answered there', async () => {
    await render(page);
    expect(screen.getByText('Say answers out loud.')).toBeTruthy();
    expect(screen.queryByText(/only the sheet shows/)).toBeNull();
    expect(screen.getByText('Press and hold any setting to ask about it.')).toBeTruthy();
    await fireEvent(screen.getAllByRole('switch')[0], 'longPress');
    expect(screen.getByText(/only the sheet shows/)).toBeTruthy();
    await fireEvent.changeText(
      screen.getByLabelText('Ask Sidekick about this setting'),
      'what happens if I turn it off?',
    );
    await fireEvent.press(screen.getByText('Ask'));
    expect(await screen.findByText('It reads answers aloud.')).toBeTruthy();
    expect(mockAsk.mock.calls[0][0]).toContain('Setting: Speak answers');
    // Used once: the tip is not shown the next time Settings opens.
    await screen.unmount();
    await render(page);
    expect(screen.queryByText('Press and hold any setting to ask about it.')).toBeNull();
  });

  it('screen readers get the same help as an action on the row', async () => {
    await render(page);
    const row = screen.getAllByRole('switch')[0];
    expect(row.props.accessibilityActions).toEqual([{ name: 'help', label: 'What does this do?' }]);
    await act(async () => row.props.onAccessibilityAction({ nativeEvent: { actionName: 'help' } }));
    expect(screen.getByText(/only the sheet shows/)).toBeTruthy();
  });

  it('the tip can be closed and stays closed', async () => {
    await render(page);
    await fireEvent.press(screen.getByLabelText('Close this tip'));
    expect(screen.queryByText('Press and hold any setting to ask about it.')).toBeNull();
    await screen.unmount();
    await render(page);
    expect(screen.queryByText('Press and hold any setting to ask about it.')).toBeNull();
  });
});
