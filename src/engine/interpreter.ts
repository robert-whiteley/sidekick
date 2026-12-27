import { friendlyMessage } from './friendly-error';
import { router } from 'expo-router';
import * as Speech from 'expo-speech';
import { Platform } from 'react-native';

import SidekickNative from '../../modules/sidekick-native';
import { connection, downloadFile, isDownloaded, wifiOnlyDownloads } from './downloads';
import {
  androidSpeech,
  ASK_AGAIN,
  askAgainPrompt,
  type InterpretLanguage,
  interpretLanguage,
  interpretSystem,
  END_CHECK_MAX_TOKENS,
  endCheckPrompt,
  endConfirmed,
  interpreterControl,
  keptWith,
  lastKept,
  parseControlReply,
  type InterpretSide,
  type InterpretTurn,
  parseTurnReply,
  partialTranslation,
  namesLanguage,
  STT_DIRS,
  sttEngine,
  sttWarmUp,
  theirLanguage,
  TURN_MAX_TOKENS,
  turnLine,
  turnPrompt,
  turnSystem,
  voiceFromStatus,
  voiceRecheckDelay,
  type VoiceState,
} from './interpreter-logic';
import { heardNotTheirs } from './interpreter-heard';
import {
  askLlm,
  cancelLlm,
  ensureLlm,
  holdBackground,
  keepSidePrompt,
  llmLoadCount,
  releaseBackground,
} from './llm';
import { errorLabel } from './log';
import { askMicPermission } from './listen';
import { MODEL_FILES, modelFolder, type ModelFile } from './models';
import { pendingQuestions } from './pending-question';
import { getSettings, updateSettings } from './settings';
import { TranslationSpeech } from './interpreter-speech';

/**
 * The interpreter session ("help me talk to this taxi driver in Spanish"; ADR 0006 "Interpreter").
 * One conversation at a time, kept in memory only (nothing is saved). Each side taps its own mic:
 * the owner speaks English, the other person their language. What was heard is translated by
 * the chat model and shown on the other side, then spoken there in the phone's own offline voice
 * for that language. The model also decides, on the owner's turns, when the owner is talking to
 * Sidekick instead (stop, change language). The screen is src/features/interpreter.
 *
 * Speech-to-text, Android: the owner's English uses the usual model; the other person's language
 * uses Canary 180M flash (German, Spanish, French), Parakeet v3 (the other European languages),
 * Parakeet ja (Japanese), Dolphin small (Arabic) or Whisper small (the others), each downloaded
 * the first time it is needed. iPhone: Apple's on-device speech in that language.
 */

/** Whisper small (MIT), the int8 files of the sherpa-onnx export, pinned to a commit. */
const WHISPER =
  'https://huggingface.co/csukuangfj/sherpa-onnx-whisper-small/resolve/8f3c18b358db4d1f2fc1eae49d75cd20989e4309';
export const WHISPER_DIR = STT_DIRS.whisper;
export const WHISPER_FILES: ModelFile[] = [
  {
    name: `${WHISPER_DIR}/small-encoder.int8.onnx`,
    url: `${WHISPER}/small-encoder.int8.onnx`,
    sha256: '4cbe7b22fa9026b843b60a68640c747de05bafb1a11b57edc0e66c232d9f33a9',
    bytes: 112442483,
  },
  {
    name: `${WHISPER_DIR}/small-decoder.int8.onnx`,
    url: `${WHISPER}/small-decoder.int8.onnx`,
    sha256: 'acad50b5c782696e91b55914cc5ab4f756f1532f76e22aa6fc615f39fb69a8ee',
    bytes: 262226114,
  },
  {
    name: `${WHISPER_DIR}/small-tokens.txt`,
    url: `${WHISPER}/small-tokens.txt`,
    sha256: 'b34b360dbb493e781e479794586d661700670d65564001f23024971d1f2fa126',
    bytes: 816730,
  },
];

/**
 * Parakeet TDT-CTC 0.6B ja (NVIDIA, CC BY 4.0; trained on ReazonSpeech), the int8 CTC export
 * by sherpa-onnx, pinned to a commit. Japanese only.
 */
const PARAKEET_JA =
  'https://huggingface.co/csukuangfj/sherpa-onnx-nemo-parakeet-tdt_ctc-0.6b-ja-35000-int8/resolve/bef18eb066808c90bd0f5df5be685767b0732de8';
export const PARAKEET_JA_FILES: ModelFile[] = [
  {
    name: `${STT_DIRS['parakeet-ja']}/model.int8.onnx`,
    url: `${PARAKEET_JA}/model.int8.onnx`,
    sha256: '3addd00ef5bd1742078389e540b77394e4a508bdf2f4c9ad1b4a76d93e76598e',
    bytes: 655542604,
  },
  {
    name: `${STT_DIRS['parakeet-ja']}/tokens.txt`,
    url: `${PARAKEET_JA}/tokens.txt`,
    sha256: '732f64c53909f2620c713f4106b487d92e6f54a6915b3cd3d1dbd32f9f4f392a',
    bytes: 28557,
  },
];

/**
 * Dolphin small (DataoceanAI, Apache-2.0), the int8 CTC export by sherpa-onnx, pinned to a
 * commit. Used for Arabic (it also covers other Asian languages, not measured yet).
 */
const DOLPHIN =
  'https://huggingface.co/csukuangfj/sherpa-onnx-dolphin-small-ctc-multi-lang-int8-2025-04-02/resolve/c8b6689509acfcd744c04e5e169164f9ac4cae32';
export const DOLPHIN_FILES: ModelFile[] = [
  {
    name: `${STT_DIRS.dolphin}/model.int8.onnx`,
    url: `${DOLPHIN}/model.int8.onnx`,
    sha256: 'c1afcb9265de0ebd853eb8f570b371f399a6f9b2b9af9a3cb17c2e509171e697',
    bytes: 249658954,
  },
  {
    name: `${STT_DIRS.dolphin}/tokens.txt`,
    url: `${DOLPHIN}/tokens.txt`,
    sha256: 'c3788261a51df1899ea4b210b552cd42139204de72c0ad60f6cebb199078872e',
    bytes: 504662,
  },
];

/**
 * Canary 180M flash (NVIDIA, CC BY 4.0), the int8 export by sherpa-onnx: German, Spanish and
 * French (and English), told the language. 207 MB, pinned to a commit.
 */
export const CANARY_FILE: ModelFile = modelFolder(
  STT_DIRS.canary,
  'https://huggingface.co/csukuangfj/sherpa-onnx-nemo-canary-180m-flash-en-es-de-fr-int8/resolve/9077164e0d3dd1d5353743e89ceaa1d3a770838c',
  [
    {
      file: 'encoder.int8.onnx',
      sha256: '7a75b4e2a5857a6dcc0819503bbe3fad66943db4a3ccf21d3f27c633667d303f',
      bytes: 132678643,
    },
    {
      file: 'decoder.int8.onnx',
      sha256: 'e41a2ab9c0c2fe81a1e8ade5a45fb02a74bc4db7d1f91b89a54a25e2cf79cba2',
      bytes: 74437848,
    },
    {
      file: 'tokens.txt',
      sha256: '2dae6fc7815f9640645e0c765522b278ee0cef49b482d91f6913e334628d3e77',
      bytes: 53555,
    },
  ],
);

/** Files the other person's language needs on this phone (none on iPhone). */
export function sttFilesFor(l: InterpretLanguage): ModelFile[] {
  if (Platform.OS !== 'android' || l.code === 'en') return [];
  if (l.stt === 'whisper') return WHISPER_FILES;
  if (l.stt === 'parakeet-ja') return PARAKEET_JA_FILES;
  if (l.stt === 'dolphin') return DOLPHIN_FILES;
  if (l.stt === 'canary') return [CANARY_FILE];
  return [MODEL_FILES.speechToTextMulti];
}

export const sttBytes = (l: InterpretLanguage) => sttFilesFor(l).reduce((n, f) => n + f.bytes, 0);

export type { VoiceState };

export type InterpretState = {
  active: boolean;
  mine: InterpretLanguage;
  theirs: InterpretLanguage;
  turns: InterpretTurn[];
  /** The side whose mic is open. */
  listening: InterpretSide | null;
  /** What is happening now (shown on the speaker's side). */
  busy: 'hearing' | 'translating' | null;
  /** The translation as it streams in (for the side it is for). */
  live: string | null;
  /** Speech-to-text for the other language: ready, needs a download, downloading, or can't. */
  stt: 'ready' | 'download' | 'downloading' | 'unavailable';
  sttProgress: string | null;
  sttFraction: number;
  /** The phone's offline voices for both languages. */
  voices: Record<InterpretSide, VoiceState>;
  /** A plain message for the owner ("Spanish voice isn't installed…"), or null. */
  notice: string | null;
  /** Set when the model ended the session (STOP): the screen closes. */
  ended: boolean;
};

/**
 * For the speed bench (interpreter-bench.ts): [legacy] runs turns as they were before the turn
 * prompts were kept (the rules inside every question, nothing read in ahead, the model not held),
 * to time the two side by side. Off in the app.
 */
export const interpretTuning = { legacy: false };

const english = interpretLanguage('en')!;

let state: InterpretState = {
  active: false,
  mine: english,
  theirs: interpretLanguage('es')!,
  turns: [],
  listening: null,
  busy: null,
  live: null,
  stt: 'ready',
  sttProgress: null,
  sttFraction: 0,
  voices: { me: 'unknown', them: 'unknown' },
  notice: null,
  ended: false,
};

const listeners = new Set<(s: InterpretState) => void>();
function set(patch: Partial<InterpretState>) {
  state = { ...state, ...patch };
  for (const l of listeners) l(state);
}

export const interpreter = {
  get: () => state,
  subscribe(l: (s: InterpretState) => void): () => void {
    listeners.add(l);
    return () => listeners.delete(l);
  },
};

/** Starts (or switches) a session with [theirs]; returns false for a language we don't offer. */
export function startInterpreter(theirsCode: string): boolean {
  const theirs = interpretLanguage(theirsCode);
  if (!theirs || theirs.code === 'en') return false;
  set({
    active: true,
    ended: false,
    mine: english,
    theirs,
    turns: state.active && state.theirs.code === theirs.code ? state.turns : [],
    listening: null,
    busy: null,
    live: null,
    notice: null,
  });
  if (!interpretTuning.legacy) holdModel();
  void prepare();
  return true;
}

/** How often the hold on the model is renewed (the gate lets go by itself after 3 minutes). */
const HOLD_RENEW_MS = 60_000;
let holdTimer: ReturnType<typeof setInterval> | null = null;

/**
 * While a session is open the model is kept free for its turns: background passes and the
 * long reads of the sorter's and the chat's prompts (about 30 s on a Pixel 5, which cannot be
 * stopped midway) wait, so a turn never queues behind one.
 */
function holdModel() {
  holdBackground();
  holdTimer ??= setInterval(() => {
    if (state.active) holdBackground();
    else releaseModel();
  }, HOLD_RENEW_MS);
}

function releaseModel() {
  if (holdTimer) clearInterval(holdTimer);
  holdTimer = null;
  releaseBackground();
}

/**
 * The translate tool with `talk` (tools.ts): the model named the other person's language. Opens the interpreter
 * screen and returns what Sidekick says.
 */
export function openInterpreter(languageName: string): string {
  // Both may be named ("Japanese and English"): the one that isn't the owner's.
  const l = theirLanguage(languageName, state.mine.code);
  if (!l) return `I can't interpret ${languageName || 'that language'} offline yet.`;
  if (l.code === state.mine.code) return askTheirLanguage({ tool: 'translate', talk: true });
  startInterpreter(l.code);
  router.push('/interpret');
  return `Interpreting English and ${l.name}. Tap your mic to speak, and theirs for them.`;
}

/**
 * Asks which language the other person speaks, and keeps the question (pending-question.ts): the
 * reply goes back to [tool] as its language, not to the sorter.
 */
function askTheirLanguage(o: { tool: 'translate' | 'interpreter'; talk?: boolean }): string {
  pendingQuestions.ask({
    tool: o.tool,
    args: o.talk ? { talk: true } : {},
    arg: 'to',
    answers: (reply) => namesLanguage(reply, state.mine.code),
  });
  return 'Which language does the other person speak?';
}

/** The interpreter tool, asked in the chat: stop, or switch the other person's language. */
export function controlInterpreter(stop: boolean, languageName: string): string {
  const c = interpreterControl(state.active, stop, languageName);
  console.log(`[interpret] from the chat: ${c.kind}${state.active ? '' : ' (not open)'}`);
  if (c.kind === 'say' && c.asks) return askTheirLanguage({ tool: 'interpreter' });
  if (c.kind === 'say') return c.text;
  if (c.kind === 'open') return openInterpreter(c.language);
  set({ ended: true });
  stopInterpreter();
  return 'Interpreting stopped.';
}

/** Ends the session: frees the speech model, stops any voice. Nothing is kept. */
export function stopInterpreter() {
  stopSpeech();
  if (state.listening) void SidekickNative.interpretHeard?.('main', '', '').catch(() => {});
  void SidekickNative.interpretUnload?.().catch(() => {});
  releaseModel();
  set({ active: false, turns: [], listening: null, busy: null, live: null, notice: null });
}

/** Checks the speech model and voices for this pair, and loads the chat model in the meantime. */
async function prepare() {
  const theirs = state.theirs;
  voiceList = null;
  void ensureLlm().catch(() => {});
  if (!interpretTuning.legacy) keepTurnPrompts(state.mine, theirs);
  if (Platform.OS === 'ios') {
    const can = SidekickNative.interpretCanHear?.(theirs.tag) ?? false;
    set({ stt: can ? 'ready' : 'unavailable' });
  } else {
    const missing = sttFilesFor(theirs).filter((f) => !isDownloaded(f));
    set({ stt: missing.length ? 'download' : 'ready', sttProgress: null });
    if (!missing.length) keep(theirs);
    warmStt(theirs, !missing.length);
    if (missing.length) {
      const net = await connection().catch(() => ({ wifi: false, online: false }));
      // On Wi-Fi it just starts; on mobile data or offline the screen says what's needed.
      if (net.wifi) void downloadStt();
    }
  }
  const [me, them] = await Promise.all([voiceState(english), voiceState(theirs)]);
  if (state.theirs.code !== theirs.code) return;
  set({ voices: { me, them } });
  void recheckWhilePending();
}

/**
 * Reads both sides' turn prompts in as the screen opens (a few seconds, before anything else is
 * read), so a turn reads only its own words: the first words show about 2 s sooner on the
 * emulator, and a turn no longer waits behind a long read of the sorter's prompt.
 */
function keepTurnPrompts(mine: InterpretLanguage, theirs: InterpretLanguage) {
  void (async () => {
    const t0 = Date.now();
    for (const side of ['me', 'them'] as const) {
      const ok = await keepSidePrompt(turnSystem(mine, theirs, side)).catch(() => false);
      if (state.theirs.code !== theirs.code) return;
      console.log(
        `[interpret] turn prompt for the ${side === 'me' ? 'owner' : 'other person'} ${ok ? 'kept' : 'not kept'}, ${Date.now() - t0} ms`,
      );
    }
  })();
}

/**
 * Loads both sides' speech models while the screen opens (natively, on a thread of its own), so
 * the first turn is heard as fast as the later ones (interpreter-logic.ts sttWarmUp).
 */
function warmStt(theirs: InterpretLanguage, downloaded: boolean) {
  const w = sttWarmUp(theirs, { android: Platform.OS === 'android', downloaded });
  if (!w) return;
  try {
    SidekickNative.interpretWarm?.(w.kind, w.dir, w.language);
  } catch (e) {
    console.log(`[interpret] speech models not loaded ahead: ${errorLabel(e)}`);
  }
}

/** Bumped by each new voice check, so only the latest keeps asking. */
let recheckRun = 0;

/**
 * Asks about the voices again while the speech engine is still binding ("pending"), so the Get
 * voice prompt appears once it is known that the language's voice is really missing.
 */
async function recheckWhilePending() {
  const run = ++recheckRun;
  for (let attempt = 0; ; attempt++) {
    if (!state.active || run !== recheckRun) return;
    if (state.voices.me !== 'pending' && state.voices.them !== 'pending') return;
    const wait = voiceRecheckDelay(attempt);
    if (wait === null) {
      console.log('[interpret] speech engine still not bound; voices not known');
      return;
    }
    await new Promise((r) => setTimeout(r, wait));
    if (!state.active || run !== recheckRun) return;
    const { mine, theirs } = state;
    const [me, them] = await Promise.all([voiceState(mine), voiceState(theirs)]);
    if (run !== recheckRun || state.theirs.code !== theirs.code) return;
    set({ voices: { me, them } });
  }
}

/**
 * Remembers that [l]'s speech model belongs to the interpreter, so it isn't deleted. The one
 * used last is kept last (the Interpreter shortcut opens with it).
 */
function keep(l: InterpretLanguage) {
  const kept = getSettings().interpreterLanguages ?? [];
  const next = keptWith(kept, l.code);
  if (next !== kept) updateSettings({ interpreterLanguages: next });
}

/**
 * The app icon's Interpreter shortcut (no words come with it): opens the interpreter with the
 * language it was used with last, or asks which language when it has not been used yet.
 * Returns what Sidekick says in the chat.
 */
export function openInterpreterShortcut(): string {
  const last = lastKept(getSettings().interpreterLanguages ?? []);
  const l = last ? interpretLanguage(last) : null;
  if (state.active || !l) return controlOrAsk();
  return openInterpreter(l.name);
}

/** A session already open: back to its screen. None and no language known: ask which. */
function controlOrAsk(): string {
  if (!state.active) return askTheirLanguage({ tool: 'translate', talk: true });
  router.push('/interpret');
  return `Interpreting English and ${state.theirs.name}.`;
}

/** Downloads the other language's speech model (Wi-Fi only unless the owner allows data). */
export async function downloadStt(allowMobile = false) {
  const theirs = state.theirs;
  const files = sttFilesFor(theirs).filter((f) => !isDownloaded(f));
  if (!files.length || state.stt === 'downloading') return;
  set({ stt: 'downloading', sttProgress: null });
  try {
    for (const f of files)
      await downloadFile(
        f,
        (text, fraction) => set({ sttProgress: text, sttFraction: fraction }),
        allowMobile ? false : wifiOnlyDownloads(),
      );
    keep(theirs);
    if (state.theirs.code === theirs.code) {
      set({ stt: 'ready', sttProgress: null });
      warmStt(theirs, true);
    }
  } catch (e) {
    set({ stt: 'download', sttProgress: null, notice: `Download stopped. ${friendlyMessage(e)}` });
  }
}

/** The phone's offline voice for [l]. */
export async function voiceState(l: InterpretLanguage): Promise<VoiceState> {
  try {
    if (Platform.OS === 'android') {
      return voiceFromStatus(await SidekickNative.ttsVoiceStatus?.(l.tag));
    }
    const voices = await Speech.getAvailableVoicesAsync();
    return voices.some((v) => v.language.toLowerCase().startsWith(l.code)) ? 'ready' : 'missing';
  } catch {
    return 'unknown';
  }
}

/** Opens the phone's voice downloads (Android); false where that isn't possible. */
export function openVoiceDownloads(): boolean {
  return SidekickNative.ttsInstallVoices?.() ?? false;
}

/** Re-checks the voices (after the owner came back from installing one). */
export async function recheckVoices() {
  voiceList = null;
  const [me, them] = await Promise.all([voiceState(state.mine), voiceState(state.theirs)]);
  set({ voices: { me, them } });
  void recheckWhilePending();
}

const langOf = (side: InterpretSide) => (side === 'me' ? state.mine : state.theirs);

/** Opens [side]'s mic. Tapping it again (or the other side's) ends the turn. */
export async function listen(side: InterpretSide) {
  if (!state.active || state.busy) return;
  if (state.listening) return finishTurn();
  if (side === 'them' && state.stt !== 'ready') return;
  if (!(await askMicPermission())) {
    set({ notice: 'Sidekick needs the microphone to hear you.' });
    return;
  }
  stopSpeech();
  SidekickNative.interpretListen?.(langOf(side).tag);
  set({ listening: side, notice: null });
}

/** Ends the open turn: transcribe, translate, show and speak on the other side. */
export async function finishTurn() {
  const side = state.listening;
  if (!side) return;
  set({ listening: null, busy: 'hearing', live: null });
  const heardAt = Date.now();
  const from = langOf(side);
  let heard = '';
  try {
    const { kind, dir } = Platform.OS !== 'android' ? { kind: 'main', dir: '' } : sttEngine(from);
    heard = ((await SidekickNative.interpretHeard?.(kind, dir, from.code)) ?? '').trim();
  } catch (e) {
    set({
      busy: null,
      notice: `Couldn't hear that. ${friendlyMessage(e)}`,
    });
    return;
  }
  if (!heard) {
    set({ busy: null, notice: "Didn't catch that. Tap the mic and try again." });
    return;
  }
  await interpretText(side, heard, Date.now() - heardAt);
}

/**
 * A turn whose words are already text (speech-to-text gave them; the Speed test gives them
 * directly): translated, shown and spoken on the other side.
 */
export async function interpretText(side: InterpretSide, heard: string, hearMs = 0) {
  if (!state.active) return;
  const turn: InterpretTurn = { side, heard, said: null, at: Date.now() };
  const recent = state.turns;
  set({ turns: [...recent, turn], busy: 'translating', listening: null, live: null });
  await translateTurn(turn, recent, hearMs);
}

/** "Please say that again" in each language, translated once by the model (kept for the app's run). */
const askedAgain = new Map<string, string>();

/**
 * Asks the other person, in their language, to say it again: shown on their side as the owner's
 * line and spoken there. The model translates ASK_AGAIN the first time a language needs it.
 */
async function askThemAgain() {
  const { mine, theirs } = state;
  let said = askedAgain.get(theirs.code) ?? null;
  if (!said) {
    set({ busy: 'translating' });
    try {
      const reply = await askLlm(askAgainPrompt(mine, theirs), null, () => {}, {
        system: interpretSystem(mine, theirs),
        maxTokens: TURN_MAX_TOKENS,
        scratch: true,
      });
      said = parseTurnReply(reply.text, ASK_AGAIN);
    } catch {
      said = null;
    }
    if (!state.active || state.theirs.code !== theirs.code) return;
    set({ busy: null });
    // Not translated (the model echoed the English): nothing is said to them.
    if (!said || said === ASK_AGAIN) return;
    askedAgain.set(theirs.code, said);
  }
  set({ turns: [...state.turns, { side: 'me', heard: ASK_AGAIN, said, at: Date.now() }] });
  void speak(said, 'them');
}

/** Times of the last turn (logged; the Speed test reads them). */
export type TurnTiming = {
  hearMs: number;
  translateMs: number;
  /** From asking the model to the first words of the translation showing (null: none showed). */
  firstTextMs: number | null;
  /** From asking the model to the first sentence going to the voice (null: nothing spoken). */
  firstSpeechMs: number | null;
  /** Waiting for the model before the turn began (another read or answer holding it), ms. */
  queuedMs: number;
  /** What the model read and wrote for this turn (tokens). */
  prefillTokens: number;
  decodeTokens: number;
  /** The model had been freed and was loaded again for this turn (low memory). */
  reloaded: boolean;
};

async function translateTurn(turn: InterpretTurn, recent: InterpretTurn[], hearMs: number) {
  const { mine, theirs } = state;
  // Its own prompt per side, kept read in (keepTurnPrompts); the question is only the words.
  const legacy = interpretTuning.legacy;
  const system = legacy ? interpretSystem(mine, theirs) : turnSystem(mine, theirs, turn.side);
  const t0 = Date.now();
  const to: InterpretSide = turn.side === 'me' ? 'them' : 'me';
  const token = speechToken;
  let firstSpeechMs: number | null = null;
  let firstTextMs: number | null = null;
  if (!legacy) holdBackground();
  const loadsBefore = llmLoadCount();
  let queuedMs = 0;
  // Each sentence is spoken as soon as it is written; never while it may be for Sidekick.
  const voice = new TranslationSpeech(turn.side, (sentence) => {
    if (token !== speechToken || !state.active) return;
    const first = firstSpeechMs === null;
    if (first) firstSpeechMs = Date.now() - t0;
    // Logged as spoken only once the phone really started saying it.
    void speak(sentence, to, token).then((started) => {
      if (first && started)
        console.log(`[interpret] first sentence spoken after ${Date.now() - t0} ms`);
    });
  });
  try {
    const asked = await askLlm(
      legacy
        ? turnPrompt(mine, theirs, turn.side, turn.heard, recent)
        : turnLine(mine, theirs, turn.side, turn.heard, recent).trimEnd(),
      null,
      (full) => {
        const live = partialTranslation(full);
        if (live && firstTextMs === null) firstTextMs = Date.now() - t0;
        if (live && live !== state.live) set({ live });
        voice.update(full);
      },
      { system, maxTokens: TURN_MAX_TOKENS, scratch: true, cacheSystem: !legacy },
    );
    const reply = asked.text;
    queuedMs = asked.stats.queuedMs ?? 0;
    if (!state.active) return;
    // The owner may have been talking to Sidekick ("that's enough, thanks"): the same reply says.
    let c = turn.side === 'me' ? parseControlReply(reply) : null;
    // Ending is asked once more on its own, so a goodbye to the other person is still translated.
    if (c?.kind === 'stop') {
      const check = await askLlm(endCheckPrompt(theirs, turn.heard), null, () => {}, {
        system: interpretSystem(mine, theirs),
        maxTokens: END_CHECK_MAX_TOKENS,
        scratch: true,
      });
      if (!state.active) return;
      if (!endConfirmed(check.text)) c = null;
    }
    if (c) {
      const others = state.turns.filter((t) => t !== turn);
      if (c.kind === 'stop') {
        set({ turns: others, busy: null, live: null, ended: true });
        stopInterpreter();
        return;
      }
      const next = theirLanguage(c.language, state.mine.code);
      set({ turns: others, busy: null, live: null });
      if (next && next.code !== 'en' && next.code !== theirs.code) startInterpreter(next.code);
      else if (!next) set({ notice: `I can't interpret ${c.language} offline yet.` });
      return;
    }
    // Speech-to-text didn't get their language (English or nonsense words, the model judged in
    // the same reply): asked again, not translated as if they had said it (interpreter-heard.ts).
    if (turn.side === 'them' && heardNotTheirs(reply)) {
      console.log(`[interpret] heard as not ${theirs.code}: asking again`);
      set({
        turns: state.turns.filter((t) => t !== turn),
        busy: null,
        live: null,
        notice: `Didn't catch that in ${theirs.name} (it came out as "${turn.heard.slice(0, 80)}"). Asking them to say it again.`,
      });
      await askThemAgain();
      return;
    }
    const said = parseTurnReply(reply, turn.heard);
    const timing: TurnTiming = {
      hearMs,
      translateMs: Date.now() - t0,
      firstTextMs,
      firstSpeechMs,
      queuedMs,
      prefillTokens: asked.stats.prefillTokens,
      decodeTokens: asked.stats.decodeTokens,
      reloaded: llmLoadCount() !== loadsBefore,
    };
    lastTiming = timing;
    console.log(`[interpret] ${JSON.stringify({ side: turn.side, lang: theirs.code, ...timing })}`);
    const others = state.turns.filter((t) => t !== turn);
    if (!said) {
      set({ turns: others, busy: null, live: null, notice: "Couldn't translate that. Try again." });
      return;
    }
    set({ turns: [...others, { ...turn, said }], busy: null, live: null });
    // What the stream already spoke isn't said again; only the rest (often the last sentence).
    voice.finish(said);
  } catch (e) {
    set({ busy: null, live: null, notice: `Couldn't translate. ${friendlyMessage(e)}` });
  }
}

let lastTiming: TurnTiming | null = null;
export const lastTurnTiming = () => lastTiming;

/**
 * Bumped whenever the voice is stopped (stopInterpreter, a new turn): sentences of the turn
 * before, still waiting for the voice list, are then dropped instead of spoken.
 */
let speechToken = 0;
function stopSpeech() {
  speechToken++;
  if (nativeVoice()) SidekickNative.interpretSpeechStop?.();
  else Speech.stop().catch(() => {});
}

/** Android builds whose native module speaks the interpreter's sentences (InterpretSpeech.kt). */
const nativeVoice = () => Platform.OS === 'android' && !!SidekickNative.interpretSay;

/**
 * Speaks [text] for [side] in its language with the phone's own offline voice. Calls queue up
 * in order. Resolves true once the phone started saying it (Android, native voice), false if it
 * couldn't; elsewhere true once it was handed to expo-speech.
 */
async function speak(text: string, side: InterpretSide, token = speechToken): Promise<boolean> {
  if (state.voices[side] === 'missing') return false;
  const l = langOf(side);
  const rate = getSettings().speechRate ?? 1.0;
  if (nativeVoice()) {
    // Waits for the speech engine to bind, and makes a new one if it can't (InterpretSpeech.kt).
    const started = await SidekickNative.interpretSay!(text, l.tag, rate).catch(() => false);
    if (!started && token === speechToken) {
      console.log(`[interpret] not spoken: the ${l.code} voice didn't start`);
      set({ notice: `Couldn't speak that in ${l.name}: the phone's voice didn't start.` });
    }
    return started;
  }
  if (Platform.OS !== 'android') {
    Speech.speak(text, { language: l.tag, rate });
    return true;
  }
  const voices = await phoneVoices();
  if (token !== speechToken) return false;
  Speech.speak(text, { ...androidSpeech(l, voices), rate });
  return true;
}

let voiceList: Promise<Speech.Voice[]> | null = null;
/** The phone's voices, asked once per session (installing one means coming back to the screen). */
function phoneVoices(): Promise<Speech.Voice[]> {
  voiceList ??= Speech.getAvailableVoicesAsync().catch(() => []);
  return voiceList;
}

/** Says a turn again (tap on a translation). */
export function repeat(turn: InterpretTurn) {
  if (!turn.said) return;
  void speak(turn.said, turn.side === 'me' ? 'them' : 'me');
}

/** Clears the notice line. */
export function dismissNotice() {
  set({ notice: null });
}

/** For the Done button and leaving the screen. */
export function cancelTurn() {
  if (state.busy === 'translating') cancelLlm();
}
