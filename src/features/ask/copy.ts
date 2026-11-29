import * as Clipboard from 'expo-clipboard';

import { haptic } from '@/engine/hands-free';

/** Copy from the chat: to the clipboard, with a light tick (when haptics are on in Settings). */
export function copyText(text: string) {
  void Clipboard.setStringAsync(text).catch(() => {});
  haptic('tap');
}
