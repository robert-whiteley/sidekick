import { fireEvent, render, screen } from '@testing-library/react-native';

import { RowActions } from '@/ui';

jest.mock('expo-symbols', () => ({ SymbolView: () => null }));

test('the first action is a button and the rest sit in one overflow', async () => {
  const a = jest.fn();
  const b = jest.fn();
  await render(
    <RowActions
      actions={[
        { title: 'Approve', onPress: a },
        { title: 'Edit', onPress: b },
        { title: 'Hidden', hidden: true, onPress: jest.fn() },
      ]}
    />,
  );
  expect(screen.queryByText('Edit')).toBeNull();
  await fireEvent.press(screen.getByText('Approve'));
  expect(a).toHaveBeenCalled();
  await fireEvent.press(screen.getByLabelText('More'));
  await fireEvent.press(screen.getByText('Edit'));
  expect(b).toHaveBeenCalled();
  expect(screen.queryByText('Hidden')).toBeNull();
});

test('one action alone has no overflow', async () => {
  await render(<RowActions actions={[{ title: 'Delete', onPress: jest.fn() }]} />);
  expect(screen.queryByLabelText('More')).toBeNull();
});
