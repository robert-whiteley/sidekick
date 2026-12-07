import { useEffect, useLayoutEffect, useRef } from 'react';
import { Keyboard } from 'react-native';

/**
 * Props that make a text field save what was typed when the person is done with it, not only on
 * Enter: leaving the field (blur), the keyboard closing while the field has focus (Android's back
 * gesture closes the keyboard without a blur), Enter, and leaving the screen mid-edit. On the
 * phone (7 Dec 2026) a quiet-hours time was kept only after Enter; closing the keyboard put the old
 * time back. `save` must be safe to call more than once for the same text (blur, end-editing and
 * submit all fire for one Enter) and must show a bad value itself, in place, rather than revert it.
 */
export function useSaveOnBlur(save: () => void) {
  const latest = useRef(save);
  const focused = useRef(false);
  // The newest save, so a late event never runs the closure of an older render.
  useLayoutEffect(() => {
    latest.current = save;
  });

  useEffect(() => {
    const sub = Keyboard.addListener('keyboardDidHide', () => {
      if (focused.current) latest.current();
    });
    return () => {
      sub.remove();
      if (focused.current) latest.current();
    };
  }, []);

  return {
    onFocus: () => {
      focused.current = true;
    },
    onBlur: () => {
      focused.current = false;
      latest.current();
    },
    onEndEditing: () => latest.current(),
    onSubmitEditing: () => latest.current(),
  };
}
