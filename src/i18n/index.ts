/**
 * The strings layer. A piece of the app's own text is written in English where it is shown and
 * wrapped in t(): `t('Send')`, or with values, `t('Ask about “{subject}”', { subject })`. The English text is the
 * key; each other language has one table (locales/<code>.ts) from English to its translation.
 * __tests__/i18n-test.ts fails for a t() string that is missing in any language, for
 * placeholders that differ, and for a table entry nothing uses.
 *
 * Start-up cost: nothing is loaded until the first t() call, English needs no table at all, and
 * only the one language in use is ever loaded (each table is its own module, required on demand).
 *
 * Not translated on purpose: what goes to the model (prompts, tool descriptions, the settings
 * registry's descriptions) stays English; only the chat prompt's "Answer in …" names the
 * language (prompts.ts).
 */
import { useSyncExternalStore } from 'react';

import type { Settings } from '@/engine/settings';
import { fill, type Lang, languageOfLocale, pickLanguage } from './language-logic';

type Table = Readonly<Record<string, string>>;

let lang: Lang | null = null;
let table: Table | null = null;
const listeners = new Set<() => void>();

/* eslint-disable @typescript-eslint/no-require-imports */
function load(l: Lang): Table | null {
  switch (l) {
    case 'de':
      return (require('./locales/de') as { default: Table }).default;
    case 'fr':
      return (require('./locales/fr') as { default: Table }).default;
    case 'es':
      return (require('./locales/es') as { default: Table }).default;
    case 'it':
      return (require('./locales/it') as { default: Table }).default;
    case 'pt':
      return (require('./locales/pt') as { default: Table }).default;
    case 'nl':
      return (require('./locales/nl') as { default: Table }).default;
    case 'pl':
      return (require('./locales/pl') as { default: Table }).default;
    case 'ja':
      return (require('./locales/ja') as { default: Table }).default;
    default:
      return null;
  }
}
/* eslint-enable @typescript-eslint/no-require-imports */

/* eslint-disable @typescript-eslint/no-require-imports */
type Native = { default: { phoneLocale?: () => string } };
type SettingsStore = {
  getSettings: () => Settings;
  onSettingsChange: (l: (s: Settings) => void) => () => void;
};
// Asked for when first needed, not when this file loads: the component library uses t(), and
// it must load (in tests too) where there is no native module or settings store.
const native = () => (require('../../modules/sidekick-native') as Native).default;
const settingsStore = () => require('@/engine/settings') as SettingsStore;
/* eslint-enable @typescript-eslint/no-require-imports */

/** The phone's own language setting ("de-AT"). */
export function phoneLocale(): string {
  try {
    const own = native().phoneLocale?.();
    if (own) return own;
  } catch {
    // Older build: ask the JavaScript engine.
  }
  try {
    return Intl.DateTimeFormat().resolvedOptions().locale;
  } catch {
    return 'en';
  }
}

function switchTo(next: Lang) {
  if (next === lang) return;
  lang = next;
  table = load(next);
  listeners.forEach((l) => l());
}

let listening = false;
let lastChoice: unknown;
let lastLocale = '';

function ensure(): Lang {
  let choice: unknown = 'auto';
  try {
    const store = settingsStore();
    choice = store.getSettings().appLanguage;
    if (!listening) {
      listening = true;
      // The setting changes the language at once, on every screen that shows text.
      store.onSettingsChange(() => void ensure());
    }
  } catch {
    // No settings store (tests of pure code): the phone's language.
  }
  if (lang && choice === lastChoice) return lang;
  lastChoice = choice;
  // The phone's language can't change while the app runs without restarting it: asked once.
  lastLocale ||= phoneLocale();
  switchTo(pickLanguage(choice, lastLocale));
  return lang ?? 'en';
}

/**
 * The locale for dates and numbers shown to the user: the phone's own (region and all) while the
 * app is in the phone's language, else the app's language, so a German app on an English phone
 * does not print "Mon 3 Nov".
 */
export function dateLocale(): string | undefined {
  const l = ensure();
  lastLocale ||= phoneLocale();
  return languageOfLocale(lastLocale) === l ? undefined : l;
}

/** The language the app's text is in now. */
export const currentLanguage = (): Lang => ensure();

/** The text in the user's language (English when there is no translation). */
export function t(text: string, params?: Record<string, string | number>): string {
  ensure();
  const s = table?.[text] ?? text;
  return params ? fill(s, params) : s;
}

/** The text in [l], whatever language the app is in (a reply to words written in [l]). */
export const tIn = (l: Lang, text: string): string => load(l)?.[text] ?? text;

/**
 * Marks a piece of English that sits in a table or a constant and is shown later through t(value):
 * `{ title: tx('Your data') }`, shown as `t(item.title)`. It returns the text as it is; the mark is
 * what lets __tests__/i18n-test.ts find it and hold every language to a translation.
 */
export const tx = (text: string): string => text;

/** Re-renders the screen that calls it when the language changes. */
export function useLanguage(): Lang {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    currentLanguage,
    currentLanguage,
  );
}

/** Tests: a language set by hand, or back to "not chosen yet". */
export function setLanguageForTest(l: Lang | null) {
  lang = null;
  table = null;
  lastChoice = undefined;
  lastLocale = l ?? '';
  if (l) {
    lastChoice = (() => {
      try {
        return settingsStore().getSettings().appLanguage;
      } catch {
        return 'auto';
      }
    })();
    switchTo(l);
  }
}
