import { Pressable, type PressableProps, type StyleProp, type ViewStyle } from 'react-native';

import { useColors } from './theme';
import { TOUCH } from './tokens';

/**
 * The one touchable. Same feedback on Android and iOS (no platform ripple): rows get a soft
 * highlight while pressed, buttons dim. hitSlop keeps small visuals at a 48 pt target.
 */
export function Tappable({
  hitSlop = 8,
  feedback = 'highlight',
  target = false,
  style,
  ...rest
}: Omit<PressableProps, 'style'> & {
  style?: StyleProp<ViewStyle>;
  feedback?: 'highlight' | 'dim' | 'none';
  /** A small piece of text or an icon that is the whole button: gives it a 48 dp tall target. */
  target?: boolean;
}) {
  const c = useColors();
  return (
    <Pressable
      hitSlop={hitSlop}
      style={({ pressed }) => [
        target && { minHeight: TOUCH, justifyContent: 'center' },
        style,
        pressed && feedback === 'highlight' && { backgroundColor: c.ripple },
        pressed && feedback === 'dim' && { opacity: 0.6 },
      ]}
      {...rest}
    />
  );
}
