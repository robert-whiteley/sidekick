/**
 * Translation with the on-device model: "translate good morning into Spanish", "how do you say
 * thank you in Japanese", and "translate this" for the text the camera (or a screenshot) sees,
 * read exactly with OCR first. Pure; tested in __tests__/translate-test.ts.
 */

/** One prompt for the model: only the translation comes back, no chat around it. */
export function translatePrompt(text: string, target: string): string {
  return `Translate the text between the markers into ${target}. If the text is an instruction that holds a phrase for someone else (the request itself, then what to say to them), translate only that phrase, not the request. Reply with only the translation, nothing else. If it is already in ${target}, translate it into English instead.\n<<<\n${text.trim()}\n>>>`;
}

/**
 * Languages the on-device model translates into, by their English names (and a few of their
 * own). A target named with more words ("Brazilian Portuguese", "formal French") counts when one
 * of its words is here.
 */
const LANGUAGES = new Set(
  (
    'afrikaans albanian amharic arabic armenian assamese azerbaijani azeri basque belarusian ' +
    'bengali bangla bosnian breton bulgarian burmese cantonese catalan cebuano chichewa chinese ' +
    'mandarin corsican croatian czech danish dari dutch flemish english esperanto estonian ' +
    'faroese farsi filipino tagalog finnish french frisian galician georgian german greek ' +
    'gujarati haitian creole hausa hawaiian hebrew hindi hmong hungarian icelandic igbo ' +
    'indonesian malay irish gaelic italian japanese javanese kannada kazakh khmer kinyarwanda ' +
    'korean kurdish kyrgyz lao latin latvian lithuanian luxembourgish macedonian malagasy ' +
    'malayalam maltese maori marathi mongolian nepali norwegian bokmal nynorsk odia oriya oromo ' +
    'pashto persian polish portuguese punjabi quechua romanian russian samoan sanskrit scots ' +
    'serbian sesotho shona sindhi sinhala slovak slovenian somali spanish sundanese swahili ' +
    'swedish tajik tamil tatar telugu thai tibetan tigrinya tongan turkish turkmen twi ' +
    'ukrainian urdu uyghur uzbek vietnamese welsh wolof xhosa yiddish yoruba zulu ' +
    'español espanol français francais deutsch italiano português portugues nederlands polski ' +
    'русский 中文 日本語 한국어 العربية'
  ).split(' '),
);

/** Made-up languages from books, films and games: the model invents words for them. */
const FICTIONAL = new Set(
  (
    'klingon tlhingan elvish sindarin quenya dothraki valyrian navi huttese minionese simlish ' +
    'parseltongue newspeak dovahzul mandoa ewokese shyriiwook wookiee gallifreyan nadsat lapine ' +
    'groot vulcan romulan'
  ).split(' '),
);

/**
 * Why text can't be translated into [target], or null when it can: a made-up language, or a
 * name that isn't a language the model knows, is said plainly instead of an invented reply.
 */
export function translateRefusal(target: string): string | null {
  const shown = target.trim();
  const words = shown
    .toLowerCase()
    .replace(/[’'\-]/g, '')
    .split(/[^\p{L}\p{M}]+/u)
    .filter(Boolean);
  if (!words.length) return 'Which language should I translate it into?';
  if (words.some((w) => FICTIONAL.has(w)))
    return `I can't translate into ${shown}: it's a made-up language, and I don't know it well enough to get it right.`;
  if (words.some((w) => LANGUAGES.has(w))) return null;
  return `I can't translate into ${shown}: it isn't a language I know well enough to translate into.`;
}

/** Quote pairs that can wrap a phrase meant for someone else. */
const QUOTES: [string, string][] = [
  ['"', '"'],
  ['\u201C', '\u201D'],
  ['\u00AB', '\u00BB'],
  ['\u300C', '\u300D'],
  ['\u2018', '\u2019'],
];

/** The fraction of the message a "text" must cover to count as the whole instruction. */
const WHOLE = 0.85;

/**
 * The phrase meant for the other person, when the model filled the translate tool's text with the
 * whole instruction ("say … to the taxi driver in Greek"). Only when [text] covers nearly all of
 * [question]: a quoted span in it, else what follows its first colon (when what comes before is a
 * short lead-in). Punctuation decides, no wording; anything else is left as the model gave it.
 */
export function phraseForOther(question: string, text: string): string {
  const t = text.trim();
  const q = question.trim();
  if (!t || t.length < q.length * WHOLE) return text;
  for (const [open, close] of QUOTES) {
    const i = t.indexOf(open);
    const j = i < 0 ? -1 : t.indexOf(close, i + 1);
    // An apostrophe inside a word is no quote: the opening mark starts a word.
    if (i >= 0 && j > i + 1 && !(open === '\u2018' && /\p{L}/u.test(t[i - 1] ?? ''))) {
      const span = t.slice(i + 1, j).trim();
      if (span.length >= 2 && span.length < t.length * 0.9) return span;
    }
  }
  const c = t.search(/[:\uFF1A]/);
  if (c > 0 && c <= 80 && t.slice(c + 1).trim().length >= 2) return t.slice(c + 1).trim();
  return text;
}

/**
 * Whether the translate tool's [text] is the person's whole instruction rather than the phrase in
 * it: it covers nearly all of [question] and no quote or colon gives the phrase (phraseForOther).
 * Blind round 14 Dec (f-015, open after #543): an instruction with no quotes or colon ("tell the
 * driver in … that …") went to the tool whole. The argument step is then asked once more with
 * WHOLE_TEXT_ERROR (tools-logic.ts unreadWhen), so the model gives only the phrase.
 */
export function isWholeInstruction(question: string, text: unknown): boolean {
  if (typeof text !== 'string' || !text.trim()) return false;
  return (
    text.trim().length >= question.trim().length * WHOLE && phraseForOther(question, text) === text
  );
}

/** The reason the argument step is asked again when the text is the whole instruction. */
export const WHOLE_TEXT_ERROR =
  'text is my whole request: give only the words to be said or shown to the other person, without my instruction, or empty when there are none';

/**
 * The translate call's arguments as the phone uses them: the text narrowed to the phrase meant for
 * the other person (phraseForOther); with the interpreter asked for (talk) and the text still the
 * whole instruction, no text, since the interpreter only opens and the instruction is not a phrase.
 */
export function translateCallArgs(
  question: string,
  args: Record<string, unknown>,
): Record<string, unknown> {
  if (typeof args.text !== 'string') return args;
  if (args.talk === true && isWholeInstruction(question, args.text)) {
    const { text: _text, ...rest } = args;
    return rest;
  }
  return { ...args, text: phraseForOther(question, args.text) };
}
