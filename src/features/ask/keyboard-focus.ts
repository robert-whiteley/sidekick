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
