/**
 * The composer lets go of its focus when the keyboard closes (Back, the keyboard's own hide
 * button, a swipe down). A focused field with no keyboard only blinks its caret: on Android each
 * blink redraws the whole window (twice a second, about 6 s of CPU a minute on a Pixel 5 while
 * the app just sits there). A tap on the field focuses it and opens the keyboard again, as in
 * ChatGPT, so nothing changes for the person.
 */

/** What this needs from the field (a TextInput ref). */
export type Blurrable = { isFocused?: () => boolean; blur?: () => void };

/** What this needs from React Native's Keyboard. */
export type KeyboardEvents = {
  addListener: (event: 'keyboardDidHide', fn: () => void) => { remove: () => void };
};

/** Blur the field each time the keyboard hides; returns the unsubscribe. */
export function blurWhenKeyboardHides(
  keyboard: KeyboardEvents,
  field: () => Blurrable | null | undefined,
): () => void {
  const sub = keyboard.addListener('keyboardDidHide', () => {
    const f = field();
    if (f?.isFocused?.() ?? false) f?.blur?.();
  });
  return () => sub.remove();
}

/** What [focusWhenSheetGone] needs from the field (a TextInput ref). */
export type Focusable = Blurrable & { focus?: () => void };

/**
 * About how long a closing sheet (React Native's Modal, sliding away) takes to go. Focus asked
 * for while it is still there goes with it: the field never got the keyboard after "Ask about
 * this" (phone, vc16).
 */
export const SHEET_GONE_MS = 450;

/**
 * Focuses the field once a sheet that is closing has gone, so the keyboard opens; returns the
 * cancel. A field already typed in (focused, keyboard up) is left alone; one that kept its focus
 * but lost the keyboard with the sheet is let go first, as focusing a focused field opens nothing.
 */
export function focusWhenSheetGone(
  field: () => Focusable | null | undefined,
  keyboardUp: () => boolean,
  wait: (fn: () => void, ms: number) => unknown = setTimeout,
  cancel: (t: unknown) => void = (t) => clearTimeout(t as ReturnType<typeof setTimeout>),
): () => void {
  const t = wait(() => {
    const f = field();
    if (!f) return;
    const focused = f.isFocused?.() ?? false;
    if (focused && keyboardUp()) return;
    if (focused) f.blur?.();
    f.focus?.();
  }, SHEET_GONE_MS);
  return () => cancel(t);
}
