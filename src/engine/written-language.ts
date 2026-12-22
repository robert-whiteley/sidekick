/**
 * The language a message is written in. The script settles most of the non-English cases by
 * itself (kana is Japanese, Hangul Korean, Han with no kana Chinese); a script shared by several
 * languages (Cyrillic, Arabic, Devanagari) is named as the script and the model, which knows the
 * language, is told to answer in it. A Latin-script message is read by the app's general reader
 * for heard lines (language-logic.ts, 25 languages), and only when it is sure (questionLanguage).
 * Pure; tested in __tests__/blind-fixes-1214-test.ts and __tests__/blind-fixes-1216-test.ts.
 */

import { detectLanguage, languageName, otherLanguageHinted } from './language-logic';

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
 * The language [question] is written in, when it is not English and can be told: by its script
 * (writtenIn), else, for Latin script, by the app's own language reader for heard lines
 * (language-logic.ts detectLanguage), only when it is sure. Null for English and for text it
 * cannot tell.
 *
 * Blind round 14 Dec (f-004, still open after #543): Spanish, German and French questions got
 * English answers. A Latin-script message was left to the system prompt, which opens with
 * "Answer in English", and that won (the lang bench saw the same: told "Answer in English", the
 * model answers a German question in English).
 */
export function questionLanguage(question: string): string | null {
  const w = writtenIn(question);
  if (w) return w.language ?? `the language written in ${w.script} script`;
  const d = detectLanguage(question);
  return d.confident && d.code !== 'en' ? languageName(d.code) : null;
}

/** The plain name of the question's language (null when only its script is known, or English). */
export function namedLanguage(question: string): string | null {
  const l = questionLanguage(question);
  return l && !l.startsWith('the language') ? l : null;
}

/**
 * The line for a question that may be in another language the app can't name (language-logic.ts
 * otherLanguageHinted): the model, which reads it whole, answers in the question's own language,
 * never in the language of the chat's earlier turns.
 */
export const OWN_LANGUAGE_LINE =
  'Write the answer in the language this question is written in, even if earlier messages used another.\n';

/**
 * A line for the answer prompt: reply in the language the person wrote in, with full content.
 * Empty for English and for text whose language cannot be told.
 */
export function languageLine(question: string): string {
  const where = questionLanguage(question);
  if (!where) return otherLanguageHinted(question) ? OWN_LANGUAGE_LINE : '';
  const say = namedLanguage(question) ?? 'that language';
  return `The question is written in ${where}: write the whole answer in ${say}, not English, as full as an English answer would be.\n`;
}

/**
 * The words whose language the answer to [question] is written in: its own when they give one,
 * else the whole request's ([whole]) it is a part or a step of. A request in several parts goes
 * through a plan whose steps the model writes, often in English: "… y cuanto es 7 por 8" came
 * back answered in English, while the same question alone was answered in Spanish (Pixel 5, 21
 * Dec). Nothing here reads which language: both go through [languageLine].
 */
export function languageSource(question: string, whole?: string): string {
  return !whole || languageLine(question) || !languageLine(whole) ? question : whole;
}

/**
 * Whether [reply] missed the language of [question]: the question's language is known and not
 * English, and the reply is plainly English (sure, by the same reader), or, for a question in a
 * script other than Latin, the reply is mostly in Latin letters. A reply that cannot be told is left.
 */
export function replyMissesLanguage(question: string, reply: string): boolean {
  if (!reply.trim() || !questionLanguage(question)) return false;
  if (writtenIn(question)) return !writtenIn(reply);
  const d = detectLanguage(reply);
  return d.code === 'en' && d.confident;
}
