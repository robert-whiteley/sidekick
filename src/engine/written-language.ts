/**
 * The language a message is written in, read from its letters, never from word lists. The script
 * settles most of the non-English cases by itself (kana is Japanese, Hangul Korean, Han with no
 * kana Chinese); a script shared by several languages (Cyrillic, Arabic, Devanagari) is named as
 * the script and the model, which knows the language, is told to answer in it. A Latin-script
 * message is left to the model's own detection (the system prompt asks for the question's
 * language): the same letters write English, German and Polish. Pure; tested in
 * __tests__/written-language-test.ts.
 */

type Script = { name: string; test: RegExp; language?: string };

// Order matters only for the tie-break below; each letter is counted once, by its own script.
const SCRIPTS: Script[] = [
  { name: 'Hiragana', test: /\p{Script=Hiragana}/u, language: 'Japanese' },
  { name: 'Katakana', test: /\p{Script=Katakana}/u, language: 'Japanese' },
  { name: 'Hangul', test: /\p{Script=Hangul}/u, language: 'Korean' },
  { name: 'Han', test: /\p{Script=Han}/u },
  { name: 'Cyrillic', test: /\p{Script=Cyrillic}/u },
  { name: 'Arabic', test: /\p{Script=Arabic}/u },
  { name: 'Hebrew', test: /\p{Script=Hebrew}/u, language: 'Hebrew' },
  { name: 'Greek', test: /\p{Script=Greek}/u, language: 'Greek' },
  { name: 'Thai', test: /\p{Script=Thai}/u, language: 'Thai' },
  { name: 'Devanagari', test: /\p{Script=Devanagari}/u },
  { name: 'Bengali', test: /\p{Script=Bengali}/u },
  { name: 'Tamil', test: /\p{Script=Tamil}/u, language: 'Tamil' },
  { name: 'Armenian', test: /\p{Script=Armenian}/u, language: 'Armenian' },
  { name: 'Georgian', test: /\p{Script=Georgian}/u, language: 'Georgian' },
];

/** Share of the message's letters that must be in one non-Latin script for it to count. */
export const SCRIPT_SHARE = 0.4;

export type WrittenIn = { script: string; language?: string };

/**
 * The non-Latin script most of [text]'s letters are in, with the language when the script alone
 * settles it; null for Latin-script text, for too few letters, or when no script has the share.
 */
export function writtenIn(text: string): WrittenIn | null {
  const counts = new Map<string, number>();
  let letters = 0;
  for (const ch of text) {
    if (!/\p{L}/u.test(ch)) continue;
    letters++;
    const s = SCRIPTS.find((x) => x.test.test(ch));
    if (s) counts.set(s.name, (counts.get(s.name) ?? 0) + 1);
  }
  if (letters < 3) return null;
  const n = (k: string) => counts.get(k) ?? 0;
  const kana = n('Hiragana') + n('Katakana');
  // Japanese writes Han with kana; Han alone is Chinese.
  if (kana / letters >= 0.1) return { script: 'Kana and Han', language: 'Japanese' };
  let best: [string, number] | null = null;
  for (const [k, v] of counts) if (!best || v > best[1]) best = [k, v];
  if (!best || best[1] / letters < SCRIPT_SHARE) return null;
  if (best[0] === 'Han') return { script: 'Han', language: 'Chinese' };
  const s = SCRIPTS.find((x) => x.name === best![0])!;
  return { script: s.name, language: s.language };
}

/**
 * A line for the answer prompt: reply in the language the person wrote in, with full content.
 * Empty for Latin-script text (the system prompt covers it) and for English.
 */
export function languageLine(question: string): string {
  const w = writtenIn(question);
  if (!w) return '';
  const where = w.language ? w.language : `the language written in ${w.script} script`;
  return `The question is written in ${where}: write the whole answer in that language, as full as an English answer would be.\n`;
}
