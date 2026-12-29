import { fireEvent, render, screen } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';

import { OfferLine } from '@/features/ask/OfferLine';
import { TextButton } from '@/ui';

const words = 'Shared to Sidekick. Keep it to ask about later?';

test('the offer above the composer wraps its buttons under its words', async () => {
  const keep = jest.fn();
  const no = jest.fn();
  await render(
    <OfferLine color="#000" text={words}>
      <TextButton title="Remember this" onPress={keep} />
      <TextButton title="Not now" onPress={no} />
    </OfferLine>,
  );
  const line = StyleSheet.flatten(screen.getByTestId('offer-line').props.style);
  expect(line.flexWrap).toBe('wrap');
  const said = screen.getByText(words);
  const style = StyleSheet.flatten(said.props.style);
  // A width of their own, never squeezed to what the buttons leave.
  expect(style.flexBasis).toBeGreaterThanOrEqual(200);
  expect(style.flex).toBeUndefined();
  expect(said.props.numberOfLines).toBeUndefined();
  await fireEvent.press(screen.getByText('Remember this'));
  await fireEvent.press(screen.getByText('Not now'));
  expect(keep).toHaveBeenCalled();
  expect(no).toHaveBeenCalled();
});
