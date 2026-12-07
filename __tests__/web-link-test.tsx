import { act, fireEvent, render, screen } from '@testing-library/react-native';

import * as settings from '@/engine/settings';
import { LIGHT } from '@/features/ask/theme';
import { sourceMeta, SourcesChip } from '@/features/ask/SourcesChip';
import { OnlineBadge, onlineLabel, WebSearchLink } from '@/features/ask/WebLookupUi';

jest.mock('expo-network', () => ({ useNetworkState: () => ({}), getNetworkStateAsync: jest.fn() }));
jest.mock('@/memory/store', () => ({ listSpeakers: jest.fn(async () => []) }));
jest.mock('@/engine/settings', () => ({
  getSettings: jest.fn(() => ({ webLookup: false })),
  onSettingsChange: jest.fn(() => () => {}),
  updateSettings: jest.fn(),
}));
jest.mock('@/engine/llm', () => ({
  askLlmAside: jest.fn(),
  askLlmSide: jest.fn(),
  cancelLlm: jest.fn(),
  ensureLlm: jest.fn(),
}));

describe('Search the web in your browser', () => {
  test('uses the lookup’s words without asking again', async () => {
    const getQuery = jest.fn(async () => 'other');
    const open = jest.fn(async () => {});
    await render(
      <WebSearchLink
        question="What happened at COP31?"
        query="COP31 outcome"
        getQuery={getQuery}
        open={open}
      />,
    );
    await act(async () => fireEvent.press(screen.getByText('Search the web in your browser')));
    expect(getQuery).not.toHaveBeenCalled();
    expect(open).toHaveBeenCalledWith('https://www.google.com/search?q=COP31%20outcome');
  });

  test('no lookup ran: words are worked out on tap', async () => {
    const getQuery = jest.fn(async () => 'cat purring reasons');
    const open = jest.fn(async () => {});
    await render(
      <WebSearchLink question="Why does Sam's cat purr?" getQuery={getQuery} open={open} />,
    );
    expect(getQuery).not.toHaveBeenCalled(); // nothing computed (or sent) before the tap
    await act(async () => fireEvent.press(screen.getByText('Search the web in your browser')));
    expect(getQuery).toHaveBeenCalledWith("Why does Sam's cat purr?");
    expect(open).toHaveBeenCalledWith('https://www.google.com/search?q=cat%20purring%20reasons');
  });

  test('opens the engine chosen in Settings', async () => {
    const open = jest.fn(async () => {});
    await render(
      <WebSearchLink question="q" query="cat purring" engine="duckduckgo" open={open} />,
    );
    await act(async () => fireEvent.press(screen.getByText('Search the web in your browser')));
    expect(open).toHaveBeenCalledWith('https://duckduckgo.com/?q=cat%20purring');
  });

  test('no question: no link', async () => {
    await render(<WebSearchLink question="" />);
    expect(screen.queryByText('Search the web in your browser')).toBeNull();
  });

  test('sources are one small chip, closed until tapped', async () => {
    const s = { name: 'Wikipedia', title: 'Cats', url: 'https://x.example/c', text: 'Cats' };
    await render(
      <SourcesChip web={[s, { ...s, title: 'Dogs', url: 'https://x.example/d' }]} theme={LIGHT} />,
    );
    expect(screen.getByText('Sources · 2')).toBeTruthy();
    expect(screen.queryByText('Cats')).toBeNull();
    await fireEvent.press(screen.getByText('Sources · 2'));
    expect(screen.getByText('Cats')).toBeTruthy();
    expect(screen.getByText('Dogs')).toBeTruthy();
  });

  test('a source with a service address is named, with no link', async () => {
    const page = { name: 'Wikipedia', title: 'Cats', url: 'https://x.example/c', text: 'Cats' };
    const api = {
      name: 'MET Norway',
      title: 'Weather forecast',
      url: 'https://api.met.no/',
      text: 'x',
    };
    await render(<SourcesChip web={[page, api]} theme={LIGHT} />);
    await fireEvent.press(screen.getByText('Sources · 2'));
    expect(screen.getAllByRole('link')).toHaveLength(1);
    expect(screen.getByText('Weather forecast')).toBeTruthy();
  });

  test('source meta shows site and date', () => {
    expect(
      sourceMeta({
        name: 'GDELT',
        title: 'Talks collapse',
        url: 'https://x.example/a',
        text: 'Talks collapse',
        domain: 'x.example',
        date: '2026-11-23',
      }),
    ).toBe('x.example · 2026-11-23');
  });
});

describe('Online/Offline button', () => {
  it('shows Offline without internet even when lookup is on', () => {
    expect(onlineLabel(true, false)).toBe('Offline');
    expect(onlineLabel(false, true)).toBe('Offline');
    expect(onlineLabel(true, true)).toBe('Online');
  });
  it('turns online lookup on when tapped', async () => {
    await render(<OnlineBadge used={false} />);
    await fireEvent.press(screen.getByRole('switch'));
    expect(settings.updateSettings).toHaveBeenCalledWith({ webLookup: true });
  });
});
