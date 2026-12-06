/**
 * What the screen shows right now besides the chat: the status line, banners, error text, open
 * sheets and dialogs. Each piece registers its words while it is drawn (`useOnScreen`) and
 * removes them when it goes. The model reads the list through the help tool's `screen` part
 * (app-status.ts), on demand, never as standing context. In memory only: nothing is kept.
 * Tested in __tests__/on-screen-test.ts, which also fails when a new banner, sheet, dialog or
 * error text is added without one.
 */
import { useEffect } from 'react';

export const ON_SCREEN_LINE_MAX = 160;
/** Pieces kept; the oldest go first (a screen holds a handful). */
export const ON_SCREEN_MAX = 24;

const cut = (s: string) => {
  const t = s.replace(/\s+/g, ' ').trim();
  return t.length > ON_SCREEN_LINE_MAX ? `${t.slice(0, ON_SCREEN_LINE_MAX - 1).trimEnd()}…` : t;
};

export class OnScreen {
  private items = new Map<string, string>();
  private path: string | null = null;

  /** A piece appears (or changes) with its words; null or empty takes it away. */
  set(key: string, text: string | null | undefined): void {
    const t = text ? cut(text) : '';
    if (!t) {
      this.items.delete(key);
      return;
    }
    if (this.items.get(key) === t) return;
    this.items.delete(key);
    this.items.set(key, t);
    while (this.items.size > ON_SCREEN_MAX) this.items.delete(this.items.keys().next().value!);
  }

  clear(): void {
    this.items.clear();
    this.path = null;
  }

  /** The route now open (usePathname). */
  setPath(path: string | null | undefined): void {
    this.path = path ?? null;
  }

  get route(): string | null {
    return this.path;
  }

  /** Oldest first. */
  lines(): string[] {
    return [...this.items.values()];
  }
}

/** The app's one list. */
export const onScreen = new OnScreen();

/**
 * Registers [text] under [key] while the component is drawn and it is not empty. Several pieces
 * of one kind (two sheets) use different keys.
 */
export function useOnScreen(key: string, text: string | null | undefined | false): void {
  const t = text || null;
  useEffect(() => {
    onScreen.set(key, t);
    return () => onScreen.set(key, null);
  }, [key, t]);
}
