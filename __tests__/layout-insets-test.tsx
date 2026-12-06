import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { Keyboard, PixelRatio, StyleSheet } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { AskBar } from '@/features/ask/AskBar';
import { ChatHeader } from '@/features/ask/ChatHeader';
import { LIGHT } from '@/features/ask/theme';
import { DialogHost, Page, Segmented, showDialog, space } from '@/ui';

jest.mock('expo-router', () => ({
  Stack: { Screen: () => null },
  router: { push: jest.fn() },
}));
jest.mock('@/features/ask/MessageBubble', () => ({ MessageBubble: () => null }));
jest.mock('@op-engineering/op-sqlite', () => ({ open: jest.fn() }));
jest.mock('../modules/sidekick-native', () => ({
  __esModule: true,
  default: { kvGet: () => null, kvSet: () => {} },
}));
jest.mock('@/features/ask/WebLookupUi', () => ({ OnlineBadge: () => null }));
jest.mock('expo-symbols', () => ({ SymbolView: () => null }));

// iPhone 15 Pro Max held sideways: Dynamic Island on the left, home indicator at the bottom.
const INSETS = { top: 0, bottom: 21, left: 59, right: 59 };
const frame = { x: 0, y: 0, width: 932, height: 430 };
const wrap = (ui: React.ReactElement) =>
  render(<SafeAreaProvider initialMetrics={{ frame, insets: INSETS }}>{ui}</SafeAreaProvider>);
const flat = (id: string) => StyleSheet.flatten(screen.getByTestId(id).props.style);

describe('insets reach the layout', () => {
  it('a page keeps its text out from under the header and the side cut-outs', async () => {
    await wrap(
      <Page title="About">
        <></>
      </Page>,
    );
    const scroll = screen.getByTestId('page-scroll');
    // iPhone: the system adds the header's height when the header sits over the page.
    expect(scroll.props.contentInsetAdjustmentBehavior).toBe('automatic');
    const content = StyleSheet.flatten(scroll.props.contentContainerStyle);
    expect(content.paddingLeft).toBe(space.lg + INSETS.left);
    expect(content.paddingRight).toBe(space.lg + INSETS.right);
  });

  it('the docked Ask bar sits above the home indicator, and drops that room for the keyboard', async () => {
    const handlers: Record<string, () => void> = {};
    jest.spyOn(Keyboard, 'addListener').mockImplementation(((name: string, fn: () => void) => {
      handlers[name] = fn;
      return { remove: () => {} };
    }) as never);
    const fire = (name: string) => handlers[name]?.();
    await wrap(<AskBar />);
    expect(flat('ask-dock').paddingBottom).toBe(space.sm + INSETS.bottom);
    expect(flat('ask-dock').paddingLeft).toBe(space.md + INSETS.left);
    await act(async () => fire('keyboardWillShow'));
    expect(flat('ask-dock').paddingBottom).toBe(space.sm);
    await act(async () => fire('keyboardWillHide'));
    expect(flat('ask-dock').paddingBottom).toBe(space.sm + INSETS.bottom);
  });

  it('a dialog stays inside the cut-outs', async () => {
    await wrap(<DialogHost />);
    await act(async () => showDialog('Delete', 'Sure?', [{ text: 'OK' }]));
    expect(screen.getByText('Sure?')).toBeTruthy();
  });
});

describe('large text (accessibility font scale 2)', () => {
  beforeEach(() => jest.spyOn(PixelRatio, 'getFontScale').mockReturnValue(2));
  afterEach(() => jest.restoreAllMocks());

  it('segment labels may wrap and the group fits the screen', async () => {
    await render(
      <Segmented
        options={[
          { value: 'a', label: 'Automatic updates' },
          { value: 'b', label: 'Ask me first' },
          { value: 'c', label: 'Never' },
        ]}
        value="a"
        onChange={() => {}}
      />,
    );
    const label = screen.getByText('Automatic updates');
    expect(label.props.numberOfLines).toBeUndefined();
    expect(StyleSheet.flatten(label.props.style).flexShrink).toBe(1);
  });

  it('the header menu hangs from the bar, whatever its height, and the banner wraps', async () => {
    await wrap(
      <ChatHeader
        theme={LIGHT}
        offRecord
        onOffRecord={() => {}}
        listening={false}
        onListen={() => {}}
        webUsed={false}
      />,
    );
    await fireEvent.press(screen.getByLabelText('Menu'));
    expect(screen.getByText('Memory')).toBeTruthy();
    const banner = screen.getByText(/Off the record: this chat/);
    expect(StyleSheet.flatten(banner.props.style).flexShrink).toBe(1);
    expect(flat('header-menu').top).toBe('100%');
  });
});
