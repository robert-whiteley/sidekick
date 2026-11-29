import * as Clipboard from 'expo-clipboard';
import { useCallback, useEffect, useRef, useState } from 'react';
import { AccessibilityInfo } from 'react-native';

/** How long a Copy button shows "Copied" (its checkmark) after a tap. */
export const COPIED_MS = 1500;

const toClipboard = (text: string) => void Clipboard.setStringAsync(text).catch(() => {});

/**
 * A Copy button's state: copy(text) puts it on the clipboard (or calls [onCopy], e.g. to add a
 * haptic tick), says "Copied" to screen readers and sets `copied` for a moment.
 */
export function useCopied(onCopy: (text: string) => void = toClipboard) {
  const [copied, setCopied] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current);
    },
    [],
  );
  const copy = useCallback(
    (text: string) => {
      onCopy(text);
      AccessibilityInfo.announceForAccessibility?.('Copied');
      setCopied(true);
      if (timer.current) clearTimeout(timer.current);
      timer.current = setTimeout(() => setCopied(false), COPIED_MS);
    },
    [onCopy],
  );
  return { copied, copy };
}
