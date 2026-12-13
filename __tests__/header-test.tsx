import { render, screen } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';

import { ChatHeader } from '@/features/ask/ChatHeader';
import { LIGHT } from '@/features/ask/theme';

jest.mock('expo-router', () => ({ Stack: { Screen: () => null }, router: { push: jest.fn() } }));
jest.mock('expo-symbols', () => ({ SymbolView: () => null }));
jest.mock('@op-engineering/op-sqlite', () => ({ open: jest.fn() }));
jest.mock('../modules/sidekick-native', () => ({
  __esModule: true,
  default: { kvGet: () => null, kvSet: () => {} },
}));
jest.mock('@/features/ask/WebLookupUi', () => ({
  OnlineBadge: () => {
    const { Text } = jest.requireActual('react-native');
    return <Text testID="online-pill">Online</Text>;
  },
}));

const header = (offRecord: boolean) => (
  <ChatHeader
    theme={LIGHT}
    offRecord={offRecord}
    onOffRecord={() => {}}
    listening={false}
    onListen={() => {}}
    webUsed={false}
  />
);

test('the Online pill comes right after the Off the record button, on its right', async () => {
  await render(header(false));
  const json = JSON.stringify(screen.toJSON());
  const off = json.indexOf('Off the record');
  const online = json.indexOf('online-pill');
  expect(off).toBeGreaterThan(-1);
  expect(online).toBeGreaterThan(off);
});

test('Off the record has one exit, the header toggle: the banner is not a button', async () => {
  await render(header(true));
  expect(screen.queryByText('Leave')).toBeNull();
  const banner = screen.getByText('Off the record: not saved, and gone when you leave');
  expect(StyleSheet.flatten(banner.props.style).flexShrink).toBe(1);
  expect(screen.queryByLabelText(/Tap to leave/)).toBeNull();
});
