import { useContext, useEffect, useState } from 'react';
import { Keyboard, Platform } from 'react-native';
import { SafeAreaInsetsContext } from 'react-native-safe-area-context';

const NONE = { top: 0, right: 0, bottom: 0, left: 0 };

/**
 * The space the notch / Dynamic Island, status bar, home indicator, gesture or navigation bar
 * and (in landscape) the side cut-outs take. All zero where no provider is mounted (tests), so
 * a component can always use it. The root layout of expo-router mounts the provider.
 */
export function useInsets() {
  return useContext(SafeAreaInsetsContext) ?? NONE;
}

/** Whether the on-screen keyboard is up. iPhone announces it before it slides, Android after. */
export function useKeyboardUp(): boolean {
  const [up, setUp] = useState(false);
  useEffect(() => {
    const ios = Platform.OS === 'ios';
    const show = Keyboard.addListener(ios ? 'keyboardWillShow' : 'keyboardDidShow', () =>
      setUp(true),
    );
    const hide = Keyboard.addListener(ios ? 'keyboardWillHide' : 'keyboardDidHide', () =>
      setUp(false),
    );
    return () => {
      show.remove();
      hide.remove();
    };
  }, []);
  return up;
}

/**
 * The bottom inset for something docked at the bottom of the screen: the home indicator or
 * navigation bar, but none while the keyboard is up (it covers that bar, and the keyboard
 * avoidance already lifts the dock, so keeping the inset left a gap above the keys).
 */
export function useBottomInset(): number {
  const bottom = useInsets().bottom;
  return useKeyboardUp() ? 0 : bottom;
}
