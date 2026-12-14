import { act, fireEvent, render, screen } from '@testing-library/react-native';

import { setLanguageForTest } from '@/i18n';
import { Tabs } from '@/ui/Tabs';

const TABS = [
  { id: 'a', label: 'Notes' },
  { id: 'b', label: 'Storage' },
  { id: 'c', label: 'Memory' },
] as const;

afterEach(() => setLanguageForTest(null));

const size = (node: unknown, width: number, height = 48) =>
  fireEvent(node as never, 'layout', { nativeEvent: { layout: { x: 0, y: 0, width, height } } });

test('the labels are in the language in use and a tab can be chosen', async () => {
  setLanguageForTest('de');
  const onChange = jest.fn();
  await render(<Tabs tabs={TABS} value="a" onChange={onChange} />);
  expect(screen.getByText('Notizen')).toBeTruthy();
  fireEvent.press(screen.getByText('Speicher'));
  expect(onChange).toHaveBeenCalledWith('b');
});

test('an edge fades where more tabs are hidden (large text clips them), and not when all fit', async () => {
  await render(<Tabs tabs={TABS} value="a" onChange={() => {}} />);
  const bar = screen.getByTestId('tabs-scroll');
  // Everything fits: no fade.
  await act(async () => {
    size(bar, 400);
    fireEvent(bar, 'contentSizeChange', 300, 48);
  });
  expect(screen.queryByTestId('tabs-fade-right')).toBeNull();
  expect(screen.queryByTestId('tabs-fade-left')).toBeNull();
  // 200% text: wider than the screen, at the start: more to the right only.
  await act(async () => {
    fireEvent(bar, 'contentSizeChange', 900, 48);
  });
  expect(screen.getByTestId('tabs-fade-right')).toBeTruthy();
  expect(screen.queryByTestId('tabs-fade-left')).toBeNull();
  // Scrolled to the end: more to the left only.
  await act(async () => {
    fireEvent.scroll(bar, { nativeEvent: { contentOffset: { x: 500, y: 0 } } });
  });
  expect(screen.getByTestId('tabs-fade-left')).toBeTruthy();
  expect(screen.queryByTestId('tabs-fade-right')).toBeNull();
});
