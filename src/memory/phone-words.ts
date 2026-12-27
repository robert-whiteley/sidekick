/**
 * Words the JavaScript engine on the phone does not have, from the phone's own locale data through
 * the native module (LocaleWords.kt, LocaleWords.swift). Hermes has no Intl.RelativeTimeFormat, no
 * Intl.supportedValuesOf, no Intl.DisplayNames, no words for the parts of the day, and marks a unit's word as plain
 * text. JSON, or null where the phone cannot say. The tests put the same data behind this file
 * (jest/phone-engine.js).
 */
type Native = typeof import('../../modules/sidekick-native').default;

function native(): Native {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  return (require('../../modules/sidekick-native') as { default: Native }).default;
}

function read<T>(f: () => string | null | undefined): T | null {
  try {
    return JSON.parse(f() ?? 'null') as T | null;
  } catch {
    return null;
  }
}

/**
 * What the platform's locale data says for a language beyond names of days and months. An entry
 * with a number in it ("in 2 days") is no word: the reader leaves it out.
 */
export type LocaleWords = {
  /** Today, tomorrow, the day after. */
  days: string[];
  /** Yesterday and the day before; this and last week, month and year. */
  past: Record<'day' | 'week' | 'month' | 'year', string[]>;
  /** Next week, as the language says it ("来週" has none of its unit's word, "週間"). */
  nextWeek: string;
  /** The part of the day each hour from 0 to 23 is in. */
  periods: string[];
  /** The unit's word for 1, 2 and 5 of it. */
  units: Record<'hour' | 'minute' | 'day' | 'week', string[]>;
};

const NO_WORDS: LocaleWords = {
  days: [],
  past: { day: [], week: [], month: [], year: [] },
  nextWeek: '',
  periods: [],
  units: { hour: [], minute: [], day: [], week: [] },
};

/** The words for [locale]; none of any kind when the phone has none for it. */
export const localeWords = (locale: string): LocaleWords =>
  read<LocaleWords>(() => native().localeWords?.(locale)) ?? NO_WORDS;

/** Every unit of measure's word for one and for several in [locale]. */
export const measureWords = (locale: string): string[] =>
  read<string[]>(() => native().measureWords?.(locale)) ?? [];

/** The currencies' ISO codes. */
export const currencyCodes = (): string[] => read<string[]>(() => native().currencyCodes?.()) ?? [];

/** The countries' names in [locale], by ISO code. */
export const countryNames = (locale: string): Record<string, string[]> =>
  read<Record<string, string[]>>(() => native().countryNames?.(locale)) ?? {};
