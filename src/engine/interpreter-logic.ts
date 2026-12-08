/**
 * Two-way interpreter ("help me talk to this taxi driver in Spanish"): each person speaks their
 * own language; Sidekick shows and speaks the translation on the other side, turn by turn. Pure
 * logic (languages, the turn prompt, parsing the reply), tested in __tests__/interpreter-test.ts;
 * the session lives in interpreter.ts and the screen in src/features/interpreter.
 *
 * The model decides everything about meaning: the router picks the translate tool with
 * `talk` and the language; on the owner's turns the same reply that translates says whether the
 * owner was talking to Sidekick instead ("stop", "switch to French"). No word lists.
 *
 * Kept free of app imports so the bench (bench/interpreter) runs it under plain Node.
 */
import { heardNotTheirs } from './interpreter-heard';

/** Which on-device speech-to-text hears a language (Android). iPhone: Apple's on-device Speech. */
export type InterpretStt = 'canary' | 'parakeet-v3' | 'parakeet-ja' | 'dolphin' | 'whisper';

/** sherpa-onnx model folders (under the models folder) for each speech-to-text build. */
export const STT_DIRS: Record<InterpretStt, string> = {
  canary: 'sherpa-onnx-nemo-canary-180m-flash-en-es-de-fr-int8',
  'parakeet-v3': 'sherpa-onnx-nemo-parakeet-tdt-0.6b-v3-int8',
  'parakeet-ja': 'sherpa-onnx-nemo-parakeet-tdt_ctc-0.6b-ja-35000-int8',
  dolphin: 'sherpa-onnx-dolphin-small-ctc-multi-lang-int8-2025-04-02',
  whisper: 'sherpa-onnx-whisper-small',
};

/**
 * What the native side loads for a language (Android, SidekickNativeModule interpretHeard):
 * "main" (the usual English model), "canary" (told the language), "parakeet" (a NeMo
 * transducer), "nemo_ctc" (a NeMo CTC model), "dolphin" (a Dolphin CTC model) or "whisper" (told
 * the language), with the folder.
 */
export function sttEngine(l: { code: string; stt: InterpretStt }): { kind: string; dir: string } {
  if (l.code === 'en') return { kind: 'main', dir: '' };
  const kind = {
    canary: 'canary',
    'parakeet-v3': 'parakeet',
    'parakeet-ja': 'nemo_ctc',
    dolphin: 'dolphin',
    whisper: 'whisper',
  }[l.stt];
  return { kind, dir: STT_DIRS[l.stt] };
}

/**
 * What to load as the interpreter opens, so the first turn doesn't wait for its speech models
 * (Pixel 5, 4 Dec: the first line heard took 7.1 s, later ones 1.6–2.1 s): the other language's
 * engine, with the owner's own speech-to-text beside it. Null when there is nothing to load yet
 * (the model still to download) or nothing of ours to load (iPhone: Apple's recogniser).
 */
export function sttWarmUp(
  l: { code: string; stt: InterpretStt },
  s: { android: boolean; downloaded: boolean },
): { kind: string; dir: string; language: string } | null {
  if (!s.android || !s.downloaded) return null;
  return { ...sttEngine(l), language: l.code };
}

export type InterpretLanguage = {
  /** ISO 639-1. */
  code: string;
  /** English name (what the model and the screen use). */
  name: string;
  /** The language's own name, shown on the other person's side. */
  own: string;
  /** BCP-47 tag for the phone's voice and Apple Speech. */
  tag: string;
  stt: InterpretStt;
};

const L = (code: string, name: string, own: string, tag: string, stt: InterpretStt) => ({
  code,
  name,
  own,
  tag,
  stt,
});

/**
 * Languages the interpreter offers. Canary 180M flash (NVIDIA, CC BY 4.0) hears German,
 * Spanish and French, told which one to expect; Parakeet v3 (CC BY 4.0) the other European ones,
 * Parakeet TDT-CTC 0.6B ja (CC BY 4.0) Japanese, Dolphin small (Apache-2.0) Arabic, and Whisper
 * small (MIT) the others; each is downloaded the first time one of its languages is needed.
 * Japanese and Arabic moved off Whisper small on 28 Nov: as accurate or better on clean speech,
 * fewer errors with room echo and noise, 4× (Japanese) and 9× (Arabic) faster on the laptop
 * (docs/BENCH.md "Speech for Japanese and the other languages").
 * German, Spanish and French moved off Parakeet v3 on 4 Dec: Parakeet can't be told the
 * language and, unsure of a voice through a speaker across a room, writes English words (phone,
 * vc21: 2 of 3 German clips); Canary told "de" stayed German and was more accurate at every
 * noise level on the laptop (docs/BENCH.md "Interpreter: German heard as English").
 */
export const INTERPRET_LANGUAGES: InterpretLanguage[] = [
  L('en', 'English', 'English', 'en-US', 'parakeet-v3'),
  L('es', 'Spanish', 'Español', 'es-ES', 'canary'),
  L('fr', 'French', 'Français', 'fr-FR', 'canary'),
  L('de', 'German', 'Deutsch', 'de-DE', 'canary'),
  L('it', 'Italian', 'Italiano', 'it-IT', 'parakeet-v3'),
  L('pt', 'Portuguese', 'Português', 'pt-PT', 'parakeet-v3'),
  L('nl', 'Dutch', 'Nederlands', 'nl-NL', 'parakeet-v3'),
  L('pl', 'Polish', 'Polski', 'pl-PL', 'parakeet-v3'),
  L('el', 'Greek', 'Ελληνικά', 'el-GR', 'parakeet-v3'),
  L('ru', 'Russian', 'Русский', 'ru-RU', 'parakeet-v3'),
  L('uk', 'Ukrainian', 'Українська', 'uk-UA', 'parakeet-v3'),
  L('sv', 'Swedish', 'Svenska', 'sv-SE', 'parakeet-v3'),
  L('da', 'Danish', 'Dansk', 'da-DK', 'parakeet-v3'),
  L('fi', 'Finnish', 'Suomi', 'fi-FI', 'parakeet-v3'),
  L('cs', 'Czech', 'Čeština', 'cs-CZ', 'parakeet-v3'),
  L('sk', 'Slovak', 'Slovenčina', 'sk-SK', 'parakeet-v3'),
  L('hu', 'Hungarian', 'Magyar', 'hu-HU', 'parakeet-v3'),
  L('ro', 'Romanian', 'Română', 'ro-RO', 'parakeet-v3'),
  L('bg', 'Bulgarian', 'Български', 'bg-BG', 'parakeet-v3'),
  L('hr', 'Croatian', 'Hrvatski', 'hr-HR', 'parakeet-v3'),
  L('sl', 'Slovenian', 'Slovenščina', 'sl-SI', 'parakeet-v3'),
  L('et', 'Estonian', 'Eesti', 'et-EE', 'parakeet-v3'),
  L('lv', 'Latvian', 'Latviešu', 'lv-LV', 'parakeet-v3'),
  L('lt', 'Lithuanian', 'Lietuvių', 'lt-LT', 'parakeet-v3'),
  L('mt', 'Maltese', 'Malti', 'mt-MT', 'parakeet-v3'),
  L('ja', 'Japanese', '日本語', 'ja-JP', 'parakeet-ja'),
  L('zh', 'Chinese', '中文', 'zh-CN', 'whisper'),
  L('ko', 'Korean', '한국어', 'ko-KR', 'whisper'),
  L('ar', 'Arabic', 'العربية', 'ar-SA', 'dolphin'),
  L('tr', 'Turkish', 'Türkçe', 'tr-TR', 'whisper'),
  L('hi', 'Hindi', 'हिन्दी', 'hi-IN', 'whisper'),
  L('th', 'Thai', 'ไทย', 'th-TH', 'whisper'),
  L('vi', 'Vietnamese', 'Tiếng Việt', 'vi-VN', 'whisper'),
  L('id', 'Indonesian', 'Bahasa Indonesia', 'id-ID', 'whisper'),
  L('no', 'Norwegian', 'Norsk', 'nb-NO', 'whisper'),
  L('he', 'Hebrew', 'עברית', 'he-IL', 'whisper'),
];

export const interpretLanguage = (code: string) =>
  INTERPRET_LANGUAGES.find((l) => l.code === code) ?? null;

/**
 * The Android voice check (ttsVoiceStatus) → the screen's voice state. "pending": the phone's
 * speech engine wasn't bound yet (Google's speech process can be frozen when the interpreter
 * opens), so the answer isn't known and is asked again; it is never read as "no voice" or "no
 * engine". "none" (no speech engine at all) and anything unexpected are "unknown".
 */
export function voiceFromStatus(s: string | null | undefined): VoiceState {
  return s === 'ready' || s === 'download' || s === 'missing' || s === 'pending' ? s : 'unknown';
}

export type VoiceState = 'ready' | 'download' | 'missing' | 'pending' | 'unknown';

/** Waits (ms) before asking about the voices again while the speech engine is still binding. */
export const VOICE_RECHECK_MS = [2000, 4000, 8000, 15000];

/** The wait before re-check number [attempt] (from 0), or null: stop asking. */
export const voiceRecheckDelay = (attempt: number): number | null =>
  VOICE_RECHECK_MS[attempt] ?? null;

/**
 * What expo-speech needs to speak [l] on Android (only on builds whose native module has no
 * interpretSay yet; InterpretSpeech.kt picks the voice itself). It builds the locale
 * with `Locale.Builder().setLanguage()`, which rejects a full tag ("es-ES") and falls back to the
 * phone's own language: the other person heard Spanish read by the English voice (seen on the
 * phone). So: the language code, plus an offline voice for the exact region when there is one.
 */
export function androidSpeech(
  l: InterpretLanguage,
  voices: { identifier: string; language: string }[],
): { language: string; voice?: string } {
  const tag = l.tag.toLowerCase();
  const same = voices.filter((v) => v.language.toLowerCase() === tag);
  const voice = (same.find((v) => !/network/i.test(v.identifier)) ?? same[0])?.identifier;
  return voice ? { language: l.code, voice } : { language: l.code };
}

/**
 * The language the model named ("Spanish", "spanish", "es", "Español", "Brazilian Portuguese")
 * → one we offer, or null. Only a name lookup: which language is meant is the model's call.
 */
export function languageFromName(raw: string): InterpretLanguage | null {
  const s = raw
    .trim()
    .toLowerCase()
    .replace(/[^\p{L} -]/gu, '')
    .trim();
  if (!s) return null;
  for (const l of INTERPRET_LANGUAGES)
    if (s === l.code || s === l.name.toLowerCase() || s === l.own.toLowerCase()) return l;
  // "brazilian portuguese", "mandarin chinese", "castilian spanish": the last word names it.
  const words = s.split(/\s+/);
  for (const w of [...words].reverse())
    for (const l of INTERPRET_LANGUAGES) if (w === l.name.toLowerCase()) return l;
  const extra: Record<string, string> = {
    mandarin: 'zh',
    cantonese: 'zh',
    castilian: 'es',
    farsi: 'fa',
    bokmal: 'no',
    flemish: 'nl',
  };
  for (const w of words) {
    const c = extra[w];
    if (c) return interpretLanguage(c);
  }
  return null;
}

/**
 * The other person's language from what the model wrote, which may name both ("Japanese and
 * English", "English to Japanese"): the one that isn't the owner's ([mine]). With only the
 * owner's own language named, that one (the caller then asks which the other person speaks).
 * Null: no language we offer. A name lookup like languageFromName, which alone kept the last
 * name it found: "Japanese and English" opened nothing and asked again (phone, vc16, 1 Dec).
 */
export function theirLanguage(raw: string, mine = 'en'): InterpretLanguage | null {
  const parts = raw
    .split(/\s*(?:[,;/&+-]|\b(?:and|or|to|into|from|with)\b)\s*/i)
    .map((p) => languageFromName(p))
    .filter((l): l is InterpretLanguage => l !== null);
  const whole = languageFromName(raw);
  const named = parts.length ? parts : whole ? [whole] : [];
  return named.find((l) => l.code !== mine) ?? named[0] ?? null;
}

/**
 * Whether a person's reply names a language we offer (the reply to "Which language does the
 * other person speak?"). A bare code is not a name here: "no" would be Norwegian.
 */
export function namesLanguage(reply: string, mine = 'en'): boolean {
  const l = theirLanguage(reply, mine);
  return !!l && reply.trim().toLowerCase() !== l.code;
}

/**
 * The interpreter's kept languages with [code] as the one used last (it goes to the end). The
 * same array comes back when nothing changes, so nothing is saved for it.
 */
export function keptWith(kept: string[], code: string): string[] {
  if (kept.at(-1) === code) return kept;
  return [...kept.filter((c) => c !== code), code];
}

/** The language the interpreter was used with last, or null when it has not been used. */
export const lastKept = (kept: string[]): string | null => kept.at(-1) ?? null;

export type InterpretSide = 'me' | 'them';

export type InterpretTurn = {
  side: InterpretSide;
  /** What was heard, in the speaker's language. */
  heard: string;
  /** The translation into the other language (null while it is being made, or if it failed). */
  said: string | null;
  at: number;
};

/** The model's instructions for an interpreting session. */
export function interpretSystem(mine: InterpretLanguage, theirs: InterpretLanguage): string {
  return (
    `You are a live interpreter between ${mine.name} (the phone's owner) and ${theirs.name} ` +
    '(the person they are talking to). Translate faithfully and naturally, as the speaker would ' +
    'say it: keep names, numbers, prices and times exact; add nothing, explain nothing.'
  );
}

/** Earlier turns given for context (names, "it", formality); each costs reading time. */
export const CONTEXT_TURNS = 2;

/**
 * One turn, translated. The answer comes as "SAY: …" so a stray note or echo is easy to drop.
 * The owner's turns also start with "SIDEKICK:": the same call says whether the line was an
 * instruction to Sidekick (stop / use another language) rather than said to the other person;
 * no word list. The other person's turns start with "HEARD:": the same call says whether
 * speech-to-text got their language at all, or wrote English or nonsense words instead
 * (interpreter-heard.ts); then they are asked again instead. An END gets a second look (endCheckPrompt). Wording chosen on the bench
 * (bench/interpreter, docs/BENCH.md "Interpreter"): framed as "who is it said to", Gemma 4 E2B
 * almost never left translating; without "requests to them" it also stopped on "please stop
 * there".
 */
export function turnPrompt(
  mine: InterpretLanguage,
  theirs: InterpretLanguage,
  side: InterpretSide,
  heard: string,
  recent: InterpretTurn[] = [],
): string {
  return turnLine(mine, theirs, side, heard, recent) + turnRules(mine, theirs, side);
}

/**
 * The system prompt a side's turns are asked with: who is interpreting, then the rules and the
 * reply format ([turnRules]). It never changes within a session, so the phone keeps it read in
 * (a turn then reads only its own words, [turnLine]: 229 tokens became 34 on the emulator) and
 * [turnLine] is the whole of the turn's question.
 */
export function turnSystem(
  mine: InterpretLanguage,
  theirs: InterpretLanguage,
  side: InterpretSide,
): string {
  return `${interpretSystem(mine, theirs)}\n\n${turnRules(mine, theirs, side)}`;
}

/** The part of a turn that changes: earlier turns for context, and the line itself. */
export function turnLine(
  mine: InterpretLanguage,
  theirs: InterpretLanguage,
  side: InterpretSide,
  heard: string,
  recent: InterpretTurn[] = [],
): string {
  const from = side === 'me' ? mine : theirs;
  const to = side === 'me' ? theirs : mine;
  const ctx = recent
    .filter((t) => t.said)
    .slice(-CONTEXT_TURNS)
    .map(
      (t) =>
        `${t.side === 'me' ? 'Owner' : 'Other person'}: ${t.heard.slice(0, 200)} → ${t.said!.slice(0, 200)}`,
    );
  const before = ctx.length ? `Conversation so far:\n${ctx.join('\n')}\n\n` : '';
  const who = side === 'me' ? 'Owner' : 'Other person';
  return (
    `${before}Translate from ${from.name} into ${to.name}. Speech recognition may have small ` +
    `errors.\n${who} (${from.name}): ${heard.slice(0, 600)}\n\n`
  );
}

/** The part of a turn that never changes for a pair and a side: what to decide and the reply format. */
export function turnRules(
  mine: InterpretLanguage,
  theirs: InterpretLanguage,
  side: InterpretSide,
): string {
  const from = side === 'me' ? mine : theirs;
  const to = side === 'me' ? theirs : mine;
  if (side === 'them')
    return (
      `Did speech recognition get their ${from.name}? When it can't make out a voice, it ` +
      `sometimes writes English words or words that make no sense together instead.\n` +
      `YES = it is ${from.name}, also with small errors, a name or a word from another language.\n` +
      `NO = it is not ${from.name}: English, or words that make no sense together.\n\n` +
      `Reply\nHEARD: <YES or NO>\nSAY: <what they said, in ${to.name}, one line>`
    );
  return (
    'Is the owner giving you, the interpreter (Sidekick), an instruction about the ' +
    'interpreting itself?\n' +
    'NO = it is for the other person (also requests to them like "stop at the corner", ' +
    'goodbyes, or "is English OK?").\n' +
    'END = they ask you, the interpreter, to stop interpreting. Ending their talk with the ' +
    'other person ("bye, that was all") is NO: you translate it.\n' +
    'LANGUAGE: <language in English> = they ask you to use another language with the other ' +
    'person.\n\n' +
    `Reply\nSIDEKICK: <NO, END or LANGUAGE: <language>>\nSAY: <what they said, in ${to.name}>`
  );
}

/**
 * What the owner's side says when the other person's words didn't come through in their
 * language (interpreter-heard.ts): translated once per language by the model, then spoken.
 */
export const ASK_AGAIN = "Sorry, I didn't catch that. Could you say it again, please?";

/** The model's prompt for ASK_AGAIN in [theirs]; read with parseTurnReply. */
export function askAgainPrompt(mine: InterpretLanguage, theirs: InterpretLanguage): string {
  return (
    `Translate from ${mine.name} into ${theirs.name}.\n` +
    `Owner (${mine.name}): ${ASK_AGAIN}\n\n` +
    `Reply\nSAY: <what they said, in ${theirs.name}>\nOne line only.`
  );
}

/** What the interpreter tool does, asked in the chat (tools.ts). */
export type InterpreterControl =
  /** asks: the text is a question for the other person's language (its reply comes back). */
  | { kind: 'say'; text: string; asks?: boolean }
  | { kind: 'open'; language: string }
  | { kind: 'stop' };

export const INTERPRETER_NOT_OPEN =
  "The interpreter isn't open. To start it, ask me to help you talk with someone and say their language.";

/**
 * Stop, or switch the other person's language, asked in the chat ([active]: a session is open).
 * With none open, a named language opens it (the model read it as wanted); otherwise the reply
 * says plainly that there is nothing to stop or switch.
 */
export function interpreterControl(
  active: boolean,
  stop: boolean,
  language: string,
): InterpreterControl {
  const l = language.trim();
  if (!active)
    return !stop && l ? { kind: 'open', language: l } : { kind: 'say', text: INTERPRETER_NOT_OPEN };
  if (stop) return { kind: 'stop' };
  if (!l) return { kind: 'say', text: 'Which language does the other person speak?', asks: true };
  return { kind: 'open', language: l };
}

export type ControlReply = { kind: 'stop' } | { kind: 'switch'; language: string } | null;

/**
 * The "SIDEKICK:" line of an owner's turn → stop, switch, or null (for the other person:
 * translate it). Anything unreadable or missing is null, so the turn is translated as normal.
 */
export function parseControlReply(reply: string): ControlReply {
  const m = /(?:^|\n)\s*\**SIDEKICK\s*\**\s*:\s*\**\s*([^\n]*)/i.exec(reply.replace(/`/g, ''));
  if (!m) return null;
  const t = m[1].replace(/\*/g, '').trim();
  if (/^(END|STOP)\b/i.test(t)) return { kind: 'stop' };
  const sw = /^(?:LANGUAGE|SWITCH)\s*:?\s*(.+)$/i.exec(t);
  if (sw) {
    const language = sw[1].replace(/[."<>]+/g, '').trim();
    return language && !/^language$/i.test(language) ? { kind: 'switch', language } : null;
  }
  return null;
}

/**
 * A second look, only when the turn reply said END: is the line really said to Sidekick? Asked
 * on its own and framed as "who is this said to" with OTHER first, Gemma 4 E2B keeps a goodbye
 * to the other person ("thank you, that's all for today") as OTHER, which the turn reply alone
 * read as END in 6 of 6 cases (bench/interpreter, docs/BENCH.md "Interpreter").
 */
export function endCheckPrompt(theirs: InterpretLanguage, heard: string): string {
  return (
    `You are Sidekick, a live interpreter between the phone's owner (English) and someone who ` +
    `speaks ${theirs.name}. The owner just said:\n"${heard.slice(0, 400)}"\n\n` +
    'Who is this said to?\n' +
    'OTHER = to the other person; it will be translated. This is almost always the case, also ' +
    'when it asks them to stop something or mentions a language.\n' +
    'END = to you: stop interpreting, the conversation is over.\n' +
    'LANGUAGE: <language> = to you: switch to or use another language with the other person.\n' +
    'Reply with one of: OTHER, END, LANGUAGE: <language>.'
  );
}

export const END_CHECK_MAX_TOKENS = 12;

/** The reply to endCheckPrompt → true only for END; anything else (or unreadable) translates. */
export function endConfirmed(reply: string): boolean {
  return /^\W*(END|STOP)\b/i.test(reply.trim());
}

/** Tokens for one reply: a long sentence in a wordy language, plus the "SIDEKICK:" and "SAY:" lines. */
export const TURN_MAX_TOKENS = 160;

const same = (a: string, b: string) =>
  a.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '') ===
  b.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '');

/**
 * The model's reply → the translation, or null. A bare line without "SAY:" counts; a line that
 * only repeats what was heard (the model sometimes echoes it before the translation) is skipped.
 */
export function parseTurnReply(reply: string, heard = ''): string | null {
  const text = reply
    .replace(/```[a-z]*\n?/g, '')
    .replace(/<[^>]*>/g, ' ')
    .replace(/[ \t]+/g, ' ')
    .trim();
  if (!text) return null;
  const say = /\bSAY\s*\**\s*:\s*\**\s*([^\n]+)/i.exec(text);
  const lines = say
    ? [say[1]]
    : text
        .split('\n')
        .map((l) => l.trim())
        .filter((l) => l && !/^\**SIDEKICK\s*\**\s*:/i.test(l));
  // ("Taxi!" or a name can be the same in both languages: a lone echo stays.)
  const pick = lines.find((l) => !heard || !same(l, heard)) ?? lines[0] ?? '';
  return pick.replace(/^["“«「]+|["”»」]+$/g, '').trim() || null;
}

/** The streamed reply so far → the translation text to show while it is still coming. */
export function partialTranslation(reply: string): string | null {
  // Not shown while the owner's line is for Sidekick ("SIDEKICK: END" comes before "SAY:"), nor
  // when speech-to-text didn't get the other person's language ("HEARD: NO").
  if (parseControlReply(reply) || heardNotTheirs(reply)) return null;
  const m = /\bSAY\s*\**\s*:\s*\**\s*([^\n]*)/i.exec(reply);
  if (!m) return null;
  return m[1].replace(/^["“«「]+/, '').trim() || null;
}
