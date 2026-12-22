/**
 * One of the app's own names (a setting's) in every language the app has, from the same tables
 * the screens read (locales/<code>.ts): a request may name a setting as its own language's
 * Settings screen shows it, whatever language the app is set to (a voice request in German on an
 * English phone). The tables are loaded only when a name is asked for here (a settings request
 * whose setting the argument pass left out), never at start-up.
 */
import { TRANSLATED, type Lang } from './language-logic';

type Table = Readonly<Record<string, string>>;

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

/** [english] and its translation in each of the app's languages (those that have one). */
export function namesInEveryLanguage(english: string): string[] {
  const out = [english];
  for (const l of TRANSLATED) {
    const said = load(l)?.[english];
    if (said && !out.includes(said)) out.push(said);
  }
  return out;
}

/** [english] as the app's own tables say it in [lang]; the English itself for English, or with none. */
export function inLanguage(english: string, lang: Lang): string {
  return (lang === 'en' ? undefined : load(lang)?.[english]) ?? english;
}
