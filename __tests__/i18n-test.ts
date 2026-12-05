import { appStrings, stringsIn } from '../scripts/i18n-strings';
import { systemPrompt } from '@/engine/prompts';
import { setLanguageForTest, t } from '@/i18n';
import {
  englishName,
  fill,
  type Lang,
  languageOfLocale,
  pickLanguage,
  placeholders,
  TRANSLATED,
} from '@/i18n/language-logic';

/* eslint-disable @typescript-eslint/no-require-imports */
const table = (lang: Lang): Record<string, string> =>
  (require(`@/i18n/locales/${lang}`) as { default: Record<string, string> }).default;
/* eslint-enable @typescript-eslint/no-require-imports */

describe('the strings layer', () => {
  const strings = appStrings();

  it('finds the strings the app sends through it', () => {
    expect(strings.length).toBeGreaterThan(250);
    expect(strings).toEqual(expect.arrayContaining(['Send', 'Settings', 'Language', 'Passphrase']));
    expect(
      stringsIn(
        `x = t('Don\\'t'); <Section title="Voice">; t(\n  'Two {a} {b}', { a, b }); st('voice'); list('no')`,
      ),
    ).toEqual(["Don't", 'Two {a} {b}', 'Voice']);
  });

  it.each(TRANSLATED)('%s has every string, with the same placeholders', (lang) => {
    const tr = table(lang);
    const missing = strings.filter((s) => !tr[s]?.trim());
    if (missing.length)
      throw new Error(
        `${lang} has no translation for:\n  ${missing.join('\n  ')}\n` +
          `Add each to src/i18n/locales/${lang}.ts as 'English text': 'translation'.`,
      );
    const differ = strings.filter((s) => placeholders(s).join() !== placeholders(tr[s]).join());
    expect(differ).toEqual([]);
  });

  it.each(TRANSLATED)('%s has no entry that nothing uses', (lang) => {
    const used = new Set(strings);
    expect(Object.keys(table(lang)).filter((k) => !used.has(k))).toEqual([]);
  });

  it.each(TRANSLATED)('%s keeps a translation on one line, without stray spaces', (lang) => {
    const bad = Object.values(table(lang)).filter((v) => v !== v.trim() || /\n| {2}/.test(v));
    expect(bad).toEqual([]);
  });

  it('shows the language in use and falls back to English', () => {
    setLanguageForTest('de');
    expect(t('Settings')).toBe('Einstellungen');
    expect(t('Ask about “{subject}”', { subject: 'Kamera' })).toBe('Zu „Kamera“ fragen');
    expect(t('A text nobody translated')).toBe('A text nobody translated');
    setLanguageForTest('ja');
    expect(t('Cancel')).toBe('キャンセル');
    setLanguageForTest('en');
    expect(t('Settings')).toBe('Settings');
    expect(t('Saved {n} of {m}', { n: 1, m: 2 })).toBe('Saved 1 of 2');
    setLanguageForTest(null);
  });
});

describe('which language', () => {
  it('follows the phone unless the user chose one', () => {
    expect(pickLanguage('auto', 'de-AT')).toBe('de');
    expect(pickLanguage('auto', 'pt_BR')).toBe('pt');
    expect(pickLanguage('auto', 'ja-JP-u-ca-japanese')).toBe('ja');
    expect(pickLanguage('auto', 'sv-SE')).toBe('en');
    expect(pickLanguage('auto', null)).toBe('en');
    expect(pickLanguage('fr', 'de-DE')).toBe('fr');
    expect(pickLanguage('xx', 'nl-NL')).toBe('nl');
    expect(languageOfLocale('PL')).toBe('pl');
  });

  it('fills placeholders and leaves unknown ones', () => {
    expect(fill('{a} and {b}', { a: 1 })).toBe('1 and {b}');
    expect(placeholders('{b} {a} {a}')).toEqual(['a', 'a', 'b']);
  });
});

describe('the answer language', () => {
  it('leaves the English prompt as it was and names another language', () => {
    for (const os of ['android', 'ios'] as const) {
      expect(systemPrompt(os, 'English')).toBe(systemPrompt(os));
      expect(systemPrompt(os)).toContain('Answer in English,');
      const de = systemPrompt(os, englishName('de'));
      expect(de).toContain('Answer in German,');
      expect(de).not.toContain('English');
      expect(de.length).toBe(systemPrompt(os).length - 1);
    }
  });
});
