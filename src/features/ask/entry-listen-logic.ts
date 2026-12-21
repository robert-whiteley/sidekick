/**
 * The listening that opens by itself when Sidekick is entered from outside (the phone's assist
 * key, tile, widget). Nobody pressed the mic, so it is tentative: words go into the field like a
 * dictation, and they are asked on their own only after a real utterance followed by a pause.
 * Pure; tested in __tests__/entry-listen-test.ts.
 *
 * Why (phone, Pixel 5, 15 Dec): opened by the assist key, the mic heard a stray word, and the
 * hands-free end sent it as a message before the typed question.
 */

/** A real utterance is auto-asked once no new word has come for this long. */
export const ENTRY_PAUSE_MS = 1400;
/** Nothing real heard for this long (from the start, or from the last stray word): it ends quietly. */
export const ENTRY_GIVE_UP_MS = 6000;
/** Speech-to-text not in memory after this long (never downloaded, or it failed): no more waiting for it. */
export const ENTRY_READY_MAX_MS = 15000;
/** Whatever happens, an entry's listening ends by itself after this long. */
export const ENTRY_MAX_MS = 30000;
/** Words that then sat unchanged this long are finished: what comes next is a new utterance. */
export const ENTRY_FRAGMENT_GAP_MS = 900;
/** A single word counts as speech only when it has this many letters and held on this long. */
export const ENTRY_WORD_MIN_LETTERS = 4;
export const ENTRY_WORD_MIN_SPAN_MS = 400;

const wordsOf = (t: string) => t.trim().split(/\s+/).filter(Boolean);

export type EntryHeard = {
  startedAt: number;
  /** When the first word appeared; null while nothing was heard. */
  firstWordAt: number | null;
  /** When the words last changed. */
  lastWordAt: number | null;
  /** Everything the recognizer has heard so far (stray leading fragments included). */
  text: string;
  /** How many leading words were finished fragments (a stray "Yeah."); not part of the utterance. */
  leadWords?: number;
  /**
   * When the microphone last heard a voice (its level well above the room's, [voiceLevel]), words
   * or not: the recognizer's words come a while after the sound.
   */
  lastVoiceAt?: number | null;
  /**
   * When speech-to-text was in memory for this listening; null while it still loads (it is let
   * go after a quiet while). Not given: ready from the start.
   */
  readyAt?: number | null;
};

/** The words after the finished leading fragments: what the person is saying now. */
export function entryUtterance(h: Pick<EntryHeard, 'text' | 'leadWords'>): string {
  return wordsOf(h.text)
    .slice(h.leadWords ?? 0)
    .join(' ');
}

/** The text without its first `lead` words (the final transcript of the whole audio). */
export const dropLeadWords = (text: string, lead: number): string =>
  lead > 0 ? wordsOf(text).slice(lead).join(' ') : text.trim();

/**
 * Folds the recognizer's newest words into what was heard. The recognizer keeps the whole audio,
 * so a stray fragment stays at the front of every later transcript. When the words so far sat
 * still for a gap and were not a real utterance, they are finished: they become the leading
 * fragment, and the person's next words start a fresh utterance (with its own timing) that
 * supersedes it. Timing and size only; no word lists.
 */
export function entryHeardNext(prev: EntryHeard, text: string, now: number): EntryHeard {
  if (text === prev.text) return prev;
  let lead = prev.leadWords ?? 0;
  let first = prev.firstWordAt;
  const prevWords = wordsOf(prev.text).length;
  if (
    prevWords > lead &&
    prev.lastWordAt !== null &&
    now - prev.lastWordAt >= ENTRY_FRAGMENT_GAP_MS &&
    !isRealUtterance({
      firstWordAt: prev.firstWordAt,
      lastWordAt: prev.lastWordAt,
      text: entryUtterance(prev),
    })
  ) {
    lead = prevWords;
    first = now;
  }
  return { ...prev, text, leadWords: lead, firstWordAt: first ?? now, lastWordAt: now };
}

/**
 * Whether what was heard is a real utterance rather than a noise fragment. The recognizer gives
 * no confidence, so this goes by size and duration: two or more words, or one longer word that
 * stayed in the transcript for a moment. A short blip that appears once (a click, a breath
 * decoded as "the") is not one.
 */
export function isRealUtterance(
  h: Pick<EntryHeard, 'firstWordAt' | 'lastWordAt' | 'text'>,
): boolean {
  const words = wordsOf(h.text);
  if (words.length >= 2) return true;
  if (words.length === 0 || h.firstWordAt === null || h.lastWordAt === null) return false;
  const letters = words[0].replace(/[^\p{L}\p{N}]/gu, '').length;
  return (
    letters >= ENTRY_WORD_MIN_LETTERS && h.lastWordAt - h.firstWordAt >= ENTRY_WORD_MIN_SPAN_MS
  );
}

export type EntryListenStep =
  | 'wait' // keep listening
  | 'send' // a real utterance and a pause: ask it
  | 'keep' // stop; whatever was heard stays in the field, unsent
  | 'drop'; // stop; nothing worth keeping

/**
 * What the entry listening does now. Never 'send' once the person has touched the field.
 * A stray fragment never ends the listening early (the person may start 3 s after the key): the
 * window stays open until a real utterance and a pause, or until nothing new has come for the
 * give-up time.
 */
export function entryListenStep(o: {
  heard: EntryHeard;
  now: number;
  /** The person typed in, or focused, the field. */
  engaged: boolean;
}): EntryListenStep {
  const { heard, now } = o;
  const hasWords = wordsOf(heard.text).length > 0;
  if (o.engaged) return hasWords ? 'keep' : 'drop';
  const quietFor = now - (heard.lastWordAt ?? heard.startedAt);
  const utterance = { ...heard, text: entryUtterance(heard) };
  if (isRealUtterance(utterance) && quietFor >= ENTRY_PAUSE_MS) return 'send';
  if (now - heard.startedAt >= ENTRY_MAX_MS) return hasWords ? 'keep' : 'drop';
  // Giving up waits for the voice too: a person who starts a few seconds after the key is still
  // speaking when the recognizer's first words are due, and the listening ended under them, so the
  // question was cut and only a mis-heard part of it reached the field (Pixel 5, 21 Dec: "entry
  // listening end: drop").
  // Nor before the recognizer can hear at all: let go after a quiet while, it took 5.8 s to load
  // again, the 6 s ran out 0.2 s later, and the question said meanwhile (recorded, not yet read)
  // was dropped (Pixel 5, 21 Dec, second run). The give-up time counts from when it is ready.
  if (heard.readyAt === null && now - heard.startedAt < ENTRY_READY_MAX_MS) return 'wait';
  const from = Math.max(heard.startedAt, heard.readyAt ?? 0);
  const silentFor = Math.min(
    now - (heard.lastWordAt ?? from),
    now - Math.max(heard.lastVoiceAt ?? from, from),
  );
  if (silentFor >= ENTRY_GIVE_UP_MS) return hasWords ? 'keep' : 'drop';
  return 'wait';
}

/** A level at or above this is a voice near the microphone, whatever the room (onMicLevel, 0 to 1). */
export const ENTRY_VOICE_LEVEL = 0.08;
/** And it must be this many times the quietest level heard since the microphone opened. */
export const ENTRY_VOICE_OVER_FLOOR = 3;

/**
 * Whether the microphone's [level] is a voice: well above the quietest level heard so far
 * ([floor]) and above a level room noise does not reach. Levels only; nothing heard is read.
 */
export function voiceLevel(level: number, floor: number): boolean {
  return level >= Math.max(ENTRY_VOICE_LEVEL, floor * ENTRY_VOICE_OVER_FLOOR);
}

/**
 * The microphone's own level (onMicLevel, 0 to 1) below which a stretch is digital silence: a
 * real microphone always hears some room noise above it, even in a quiet room. Android hands an
 * app that opened the microphone while it was not yet in the foreground silenced audio (zeros),
 * which the recognizer turns into a stray word or nothing: opened by the assist key, the field
 * held only "Okay." and the question spoken after it was never heard (Pixel 5, 20 Dec).
 */
export const SILENT_LEVEL = 0.0002;
/** How long the entry's microphone is watched for silenced audio before it is trusted. */
export const ENTRY_SILENT_CHECK_MS = 1200;
/** Level readings needed before the stretch counts (they come about every 80 ms). */
export const ENTRY_SILENT_READINGS = 6;

/**
 * Whether the entry's microphone gave only digital silence since it opened [openedMs] ago, so it
 * is reopened (once) now that the app is in front. Levels only; nothing heard is read.
 */
export function micSilenced(levels: number[], openedMs: number): boolean {
  return (
    openedMs >= ENTRY_SILENT_CHECK_MS &&
    levels.length >= ENTRY_SILENT_READINGS &&
    levels.every((l) => l < SILENT_LEVEL)
  );
}

/**
 * Resolves once the app is in the foreground ([state] says 'active'), or after [maxMs] whatever
 * it says: an entry's microphone opens only then, so Android gives it the room's real sound, not
 * the silenced audio of an app still coming forward.
 */
export function whenInFront(
  state: () => string,
  onChange: (cb: (s: string) => void) => { remove: () => void },
  maxMs = 3000,
): Promise<void> {
  if (state() === 'active') return Promise.resolve();
  return new Promise((resolve) => {
    const done = () => {
      clearTimeout(timer);
      sub.remove();
      resolve();
    };
    const sub = onChange((s) => s === 'active' && done());
    const timer = setTimeout(done, maxMs);
  });
}
