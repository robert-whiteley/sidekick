/**
 * Sidekick is English-only for now: questions, answers, screens and the wake word are English
 * (full localisation is recorded in ADR 0006 "Later: full localisation"). The one multilingual
 * feature is "Understand other languages around me" (off by default): Listen uses Parakeet v3
 * (25 European languages, CC BY 4.0) instead of v2 (English only), and lines heard in another
 * language get an English translation from Gemma. Pure logic, tested.
 *
 * - Parakeet TDT 0.6B v2: English 2.9% words wrong in quiet, 7.2% at 5 dB noise (laptop, 73
 *   LibriSpeech clips).
 * - Parakeet TDT 0.6B v3: 3.8% / 17.9% on the same clips, but also hears the other 24 languages.
 * Only one is downloaded at a time (~0.5 GB each).
 */

export type SpeechModelId = 'parakeet-v2' | 'parakeet-v3';

/** Parakeet v3 is used only while "Understand other languages around me" is on. */
export function speechModelFor(understandOthers: boolean): SpeechModelId {
  return understandOthers ? 'parakeet-v3' : 'parakeet-v2';
}

/**
 * The notice after the speech build was switched to [model], or null: only when it changed from
 * the build last told about ([last], kept across restarts). A fresh install starts on v2 without
 * a word; before, every start posted "listens in English only again" (nothing had changed).
 */
export function speechModelNotice(model: SpeechModelId, last: string | null): string | null {
  if (model === last || (last === null && model === 'parakeet-v2')) return null;
  return model === 'parakeet-v3'
    ? 'Sidekick now understands 25 languages around you and translates them into English'
    : 'Sidekick listens in English only again';
}

/** Languages Parakeet v3 hears (ISO 639-1), with their English names. */
export const SPEECH_LANGUAGES: { code: string; name: string }[] = [
  { code: 'en', name: 'English' },
  { code: 'bg', name: 'Bulgarian' },
  { code: 'hr', name: 'Croatian' },
  { code: 'cs', name: 'Czech' },
  { code: 'da', name: 'Danish' },
  { code: 'nl', name: 'Dutch' },
  { code: 'et', name: 'Estonian' },
  { code: 'fi', name: 'Finnish' },
  { code: 'fr', name: 'French' },
  { code: 'de', name: 'German' },
  { code: 'el', name: 'Greek' },
  { code: 'hu', name: 'Hungarian' },
  { code: 'it', name: 'Italian' },
  { code: 'lv', name: 'Latvian' },
  { code: 'lt', name: 'Lithuanian' },
  { code: 'mt', name: 'Maltese' },
  { code: 'pl', name: 'Polish' },
  { code: 'pt', name: 'Portuguese' },
  { code: 'ro', name: 'Romanian' },
  { code: 'ru', name: 'Russian' },
  { code: 'sk', name: 'Slovak' },
  { code: 'sl', name: 'Slovenian' },
  { code: 'es', name: 'Spanish' },
  { code: 'sv', name: 'Swedish' },
  { code: 'uk', name: 'Ukrainian' },
];

export function languageName(code: string): string {
  return SPEECH_LANGUAGES.find((l) => l.code === code)?.name ?? code;
}

// --- Which language a heard line is in ---
// Parakeet (a transducer) reports no language, so a cheap check: the script (Cyrillic, Greek),
// then common short words and letters only some languages use. Unsure lines are left alone
// (treated as English): a wrong "translation" of English is worse than a missed one.

const STOPWORDS: Record<string, string> = {
  en: 'the and is are was you to of it that in for on with this have what not do be we they my your can',
  de: 'der die das und ist nicht ich du sie wir ein eine mit auf für zu von den dem es auch noch wie',
  fr: 'le la les et est je tu il elle nous vous une des du pas que qui pour dans avec ce sur au mon ma mes ton ta tes sa ses ne se te moi toi où très peux veux suis avez sont cette ces leur aux être mais quand comme aussi',
  es: 'el la los las y es que de en un una no por con para lo se del al está muy pero mi mis su sus cómo qué puedo hay',
  it: 'il lo la gli le e è che di un una non per con sono ma questo anche come del della',
  pt: 'o a os as e é que de em um uma não por com para do da está muito mas você',
  nl: 'de het een en is niet ik je jij we zij van op met voor dat dit maar ook zijn heb',
  pl: 'i w nie na to jest się że z do jak co ale tak czy jestem mnie dla',
  sv: 'och är det att en ett jag du inte på med för som har vi de till av',
  da: 'og er det at en et jeg du ikke på med for som har vi de til af',
  fi: 'ja on ei se että minä sinä hän me te he mutta kun niin myös tämä',
  et: 'ja on ei see et mina sina tema me nad aga kui ka mis',
  cs: 'a je to že se na v ne jsem jak ale co tak pro',
  sk: 'a je to že sa na v nie som ako ale čo tak pre',
  sl: 'in je da se na v ne sem kako ampak kaj tako za',
  hr: 'i je da se na u ne sam kako ali što tako za',
  hu: 'a az és hogy nem van egy is de meg ez mi te én',
  ro: 'și este că de în un o nu pe cu pentru sunt dar ce',
  lv: 'un ir ka ar uz no es tu viņš mēs bet kā arī',
  lt: 'ir yra kad su į iš aš tu jis mes bet kaip taip',
  mt: 'u hu hi li ta fil għal ma jien int aħna dan',
};

const WORDS: Record<string, Set<string>> = Object.fromEntries(
  Object.entries(STOPWORDS).map(([k, v]) => [k, new Set(v.split(' '))]),
);

/**
 * The short words on more than one language's list above ("a", "is", "de", "en"): worked out from
 * the lists, not written out. They never settle a language on their own: a short English question
 * with a number in it (two short words and a year) read as Hungarian, the only other list holding
 * both words, and was answered in Hungarian (Pixel 5, 20 Dec).
 */
const SHARED: Set<string> = (() => {
  const seen = new Map<string, number>();
  for (const set of Object.values(WORDS)) for (const w of set) seen.set(w, (seen.get(w) ?? 0) + 1);
  return new Set([...seen].filter(([, n]) => n > 1).map(([w]) => w));
})();

/** Letters that point at a language (weight 2 each, once per letter kind). */
const LETTERS: [RegExp, string[]][] = [
  [/ß/, ['de']],
  [/[äöü]/, ['de', 'sv', 'fi', 'et', 'hu']],
  [/ñ/, ['es']],
  [/[¿¡]/, ['es']],
  [/[ãõ]/, ['pt', 'et']],
  [/ç/, ['fr', 'pt']],
  [/[èàù]/, ['fr', 'it']],
  [/[êûëïœ]/, ['fr']],
  [/[ìò]/, ['it']],
  [/[łąęśźżń]/, ['pl']],
  [/[řěů]/, ['cs']],
  [/[ľĺŕô]/, ['sk']],
  [/[őű]/, ['hu']],
  [/[șțăâî]/, ['ro']],
  [/[āēīūļņķģ]/, ['lv']],
  [/[ėųįū]/, ['lt']],
  [/[čšž]/, ['cs', 'sk', 'sl', 'hr', 'lv', 'lt', 'et']],
  [/đ/, ['hr']],
  [/[åø]/, ['sv', 'da']],
  [/æ/, ['da']],
  [/[ħġċ]/, ['mt']],
];

/**
 * A word cut short before a vowel at its start ("j'ai", "l'eau", "qu'il", "c'est"): French writes
 * its small words so (Italian l' and d' too), English never does (its apostrophes come after a
 * word's start: "don't", "it's"). Each one counts as a small word of those languages; the words
 * themselves were once read whole ("l'espace"), so a French question with them was not sure.
 */
const ELISIONS: [RegExp, string[]][] = [
  [/(?:^|[^\p{L}])(?:qu|[jmtscn])['’]\p{L}/gu, ['fr']],
  [/(?:^|[^\p{L}])[ld]['’]\p{L}/gu, ['fr', 'it']],
];

export type Detected = { code: string; confident: boolean };

/** The language of a heard line. English (not confident) when it can't tell. */
export function detectLanguage(text: string): Detected {
  const t = text.toLowerCase();
  const letters = t.replace(/[^\p{L}]/gu, '');
  if (!letters) return { code: 'en', confident: false };
  const cyr = (t.match(/\p{Script=Cyrillic}/gu) ?? []).length;
  const greek = (t.match(/\p{Script=Greek}/gu) ?? []).length;
  if (cyr / letters.length > 0.5) {
    if (/[іїєґ]/.test(t)) return { code: 'uk', confident: true };
    if (/[ыэё]/.test(t)) return { code: 'ru', confident: true };
    if (/ъ/.test(t) && !/[ыэ]/.test(t)) return { code: 'bg', confident: true };
    return { code: 'ru', confident: letters.length >= 8 };
  }
  if (greek / letters.length > 0.5) return { code: 'el', confident: true };
  const { score, own } = latinScores(t);
  const ranked = Object.entries(score).sort((a, b) => b[1] - a[1]);
  const [best, top] = ranked[0];
  const second = ranked[1][1];
  if (best === 'en' || top === 0) return { code: 'en', confident: score.en > 0 };
  // Another language must clearly beat English (and the runner-up) to count, with at least one
  // sign of its own: shared short words alone never name a language. Unsure is English here, and
  // the app's own language for an answer (written-language.ts).
  const confident = top >= 2 && top > score.en * 1.5 && top > second && own[best] > 0;
  return confident ? { code: best, confident } : { code: 'en', confident: false };
}

/**
 * Whether a Latin-script text may be in another language although [detectLanguage] can't name
 * which: it has none of English's short words, and two or more signs (words, letters) of others. Its short words are shared
 * by several languages ("es" and "un" are Spanish, German and Italian words), so no one language
 * is named; the model, which reads the whole question, answers in the question's own language.
 * A Spanish question with only such words was answered in German, the language of the chat's
 * earlier turns (Pixel 5, 21 Dec).
 */
export function otherLanguageHinted(text: string): boolean {
  const t = text.toLowerCase();
  if (!/\p{L}/u.test(t) || detectLanguage(text).confident) return false;
  const { score } = latinScores(t);
  const other = Math.max(...Object.entries(score).map(([c, n]) => (c === 'en' ? 0 : n)));
  // None of English's own short words, and two or more of another's: an English question with a
  // number ("is", "a" and a figure) is English's own and gets no line.
  return score.en === 0 && other >= 2;
}

/**
 * Whether [text] is surely English: two or more of English's short words, and more than any other
 * language has. [detectLanguage] calls one shared word enough ("me" in "Je vais me suicider").
 */
export function surelyEnglish(text: string): boolean {
  const { en, ...others } = latinScores(text.toLowerCase()).score;
  return en >= 2 && en > Math.max(...Object.values(others));
}

/** Each language's count of its short words and letters in [t] (lower case), and its own share. */
function latinScores(t: string): { score: Record<string, number>; own: Record<string, number> } {
  const words = t.split(/[^\p{L}]+/u).filter(Boolean);
  const score: Record<string, number> = {};
  /** Evidence only that language's list or letters give (a word no other list has). */
  const own: Record<string, number> = {};
  for (const [code, set] of Object.entries(WORDS)) {
    const hits = words.filter((w) => set.has(w));
    score[code] = hits.length;
    own[code] = hits.filter((w) => !SHARED.has(w)).length;
  }
  for (const [re, codes] of LETTERS)
    if (re.test(t))
      for (const c of codes) {
        score[c] += 2;
        own[c] += 1;
      }
  for (const [re, codes] of ELISIONS) {
    const n = (t.match(re) ?? []).length;
    for (const c of codes) {
      score[c] += n;
      own[c] += n;
    }
  }
  return { score, own };
}

/**
 * Whether a typed request is probably not English: another language confidently, or three words
 * or more with none of English's common short words. Tools that write a fixed English reply hand
 * their rows to the answer instead then, so it comes back in the asker's language.
 */
export function notEnglish(text: string): boolean {
  const d = detectLanguage(text);
  if (d.confident && d.code !== 'en') return true;
  const words = text
    .toLowerCase()
    .split(/[^\p{L}']+/u)
    .filter(Boolean);
  return words.length >= 3 && !words.some((w) => WORDS.en.has(w));
}

/**
 * Whether a typed request reads as English: plain Latin letters only (no accent, no other
 * script), and no other language's short words in it outnumber English's. A request with no
 * short word of any language ("Recap today") reads as English, and so does a tie ("a" is
 * Portuguese's word too; an Italian question whose one short word is "in"). For passes asked
 * only of requests in other languages: wrongly "English" leaves another language's request as
 * it was, wrongly "not English" costs an English request one short pass, so a tie is English.
 */
export function plainlyEnglish(text: string): boolean {
  const t = text.toLowerCase();
  if (/[^\p{ASCII}‘’“”…–—]/u.test(t)) return false;
  const { score } = latinScores(t.replace(/[‘’]/g, "'"));
  return Object.entries(score).every(([code, n]) => code === 'en' || n <= score.en);
}

// --- The English translation stored with a line ---
// Kept in the moment's own text (after a marker) so search, recall, notes, recaps and answers
// all see the English without any change; the original stays first, exactly as heard.

export const TRANSLATION_MARK = '\n→ English: ';

export function withTranslation(original: string, english: string): string {
  return `${splitTranslation(original).original}${TRANSLATION_MARK}${english.trim()}`;
}

export function splitTranslation(text: string): { original: string; english: string | null } {
  const i = text.indexOf(TRANSLATION_MARK);
  if (i < 0) return { original: text, english: null };
  return { original: text.slice(0, i), english: text.slice(i + TRANSLATION_MARK.length) };
}

/** One batch: numbered lines in, numbered English lines out. */
export function translationPrompt(lines: { text: string; code: string }[]): string {
  return (
    'Translate each numbered line into natural English. Reply with the same numbers, one line ' +
    'each, only the translation:\n' +
    lines.map((l, i) => `${i + 1}. (${languageName(l.code)}) ${l.text.slice(0, 300)}`).join('\n')
  );
}

/** The translations by position; missing or empty ones are null (tried again later). */
export function parseTranslations(reply: string, count: number): (string | null)[] {
  const out: (string | null)[] = Array.from({ length: count }, () => null);
  for (const raw of reply.split('\n')) {
    const m = /^\s*(\d+)[.):]\s*(.+)$/.exec(raw);
    if (!m) continue;
    const i = Number(m[1]) - 1;
    const text = m[2]
      .replace(/^\((?:[A-Za-z ]+)\)\s*/, '')
      .replace(/^["“]|["”]$/g, '')
      .trim();
    if (i >= 0 && i < count && text) out[i] = text;
  }
  return out;
}
