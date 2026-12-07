/**
 * The app's own text in other languages: which languages there are and which one is used. Pure.
 * The strings layer is index.ts; the translations are locales/<code>.ts.
 */

/** English is the language the app is written in; the others each have a table in locales/. */
export const LANGUAGES = [
  { code: 'en', name: 'English', english: 'English' },
  { code: 'de', name: 'Deutsch', english: 'German' },
  { code: 'fr', name: 'Français', english: 'French' },
  { code: 'es', name: 'Español', english: 'Spanish' },
  { code: 'it', name: 'Italiano', english: 'Italian' },
  { code: 'pt', name: 'Português', english: 'Portuguese' },
  { code: 'nl', name: 'Nederlands', english: 'Dutch' },
  { code: 'pl', name: 'Polski', english: 'Polish' },
  { code: 'ja', name: '日本語', english: 'Japanese' },
] as const;

export type Lang = (typeof LANGUAGES)[number]['code'];
/** The setting: follow the phone, or one of the languages. */
export type LanguageChoice = 'auto' | Lang;

export const TRANSLATED: Lang[] = LANGUAGES.map((l) => l.code).filter((c) => c !== 'en');

export const isLang = (code: unknown): code is Lang =>
  typeof code === 'string' && LANGUAGES.some((l) => l.code === code);

/** The language of a phone locale ("de-AT", "pt_BR", "ja-JP-u-ca-japanese"), if the app has it. */
export function languageOfLocale(locale: string | null | undefined): Lang {
  const code = (locale ?? '').trim().toLowerCase().split(/[-_]/)[0];
  return isLang(code) ? code : 'en';
}

/** The language in use: the user's choice, else the phone's language, else English. */
export function pickLanguage(choice: unknown, phoneLocale: string | null | undefined): Lang {
  return isLang(choice) ? choice : languageOfLocale(phoneLocale);
}

export const englishName = (lang: Lang) => LANGUAGES.find((l) => l.code === lang)!.english;

/** The names in a string's {placeholders}, sorted (the test compares them across languages). */
export function placeholders(text: string): string[] {
  return [...text.matchAll(/\{([a-zA-Z][a-zA-Z0-9]*)\}/g)].map((m) => m[1]).sort();
}

/** Puts values into a string's {placeholders}; an unknown one is left as written. */
export function fill(text: string, params: Record<string, string | number>): string {
  return text.replace(/\{([a-zA-Z][a-zA-Z0-9]*)\}/g, (whole, name: string) =>
    name in params ? String(params[name]) : whole,
  );
}
