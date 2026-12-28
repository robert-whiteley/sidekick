import { AppState, Platform } from 'react-native';

import { t } from '@/i18n';
import SidekickNative from '../../modules/sidekick-native';
import {
  type BackgroundKind,
  backgroundPassAllowed,
  backgroundPassRan,
  DEFERRABLE_KINDS,
  memoryWorkAllowed,
  thermalLevel,
} from './background-budget';
import { batteryState } from './battery';
import { ForegroundGate } from './foreground-gate';
import { noteQuestion, watchQuestions } from './quiet-time';
import { LlmQueue } from './llm-queue';
import type {
  GenerateOptions,
  LlmBackend,
  LlmLoadResult,
  LlmStats,
  LlmTuning,
} from '../../modules/sidekick-native';
import {
  CALIBRATION_MAX_TOKENS,
  CALIBRATION_PROMPT,
  type Measurement,
  choiceFrom,
  orderBySaved,
  parseChoice,
  pickFastest,
  typicalMs,
} from './backend-choice';
import { type ChatStart, chatReadEnds } from './conversation';
import { llmCandidates } from './llm-candidates';
import { modelsDir } from './paths';
import { SYSTEM_PROMPT } from './prompts';
import { errorLabel } from './log';
import { catalogModel } from './model-catalog';
import { startTimes } from './start-times';

// v2 holds a JSON record with the chip and model it was measured on (backend-choice.ts). v1 held
// the bare backend name, measured when the GPU could not load on a Pixel 5; it is not read again.
const SAVED_KEY = 'llm.backend.v2';
const OLD_SAVED_KEY = 'llm.backend.v1';

let loaded: LlmLoadResult | null = null;
let loading: Promise<LlmLoadResult> | null = null;
/** Bumped each time the model loads: a chat from an earlier load is gone. */
let loads = 0;
/** What the next fresh chat starts with: its system prompt and the chat's last turns. */
let chatStartNow: ChatStart = { system: SYSTEM_PROMPT, turns: [] };

let chatStartSource: (() => ChatStart) | null = null;

/** Where a load finds the current chat's start (set by the assistant), to read it in early. */
export function setChatStartSource(source: () => ChatStart) {
  chatStartSource = source;
}

let keptSource: (() => string[]) | null = null;

/**
 * The side passes' system prompts to keep read in (the request sorter's first, then its reply
 * pass's; set by the assistant). After each load they are read in the background (see
 * [warmUp]): the sorter's before the chat's, as every request is sorted before it is answered.
 * The phone keeps three (LlmEngine MAX_BASES): the chat's and these two. Read when first asked
 * instead, the sorter's took 30–35 s on a Pixel 5 (1.0.3).
 * Android only: the iPhone keeps one prepared chat (Llm.swift prepare would swap the chat's
 * prompt out for these) and reads a side pass's prompt each time. Only with llmPrepareAside (a
 * build after 1.0.3): llmPrepare runs on the thread all native async calls share, and holding it
 * ~30 s after each load held up everything else (a shared file's reading, emulator file_types).
 * The sorter's is also kept for the next start (keepAtStart): the phone reads it in right after
 * the model loads there (EarlyLoad.kt), before the JS has asked for the model.
 */
export function setKeptPromptsSource(
  source: () => string[],
  checks?: () => string[],
  /**
   * For the sorter prompt of the version before ([sorterStandIn]): [may] says whether it may
   * sort in place of this version's (decide-logic.ts sorterCanStandIn: the same words to choose
   * from and the same lines for a person at risk and for what is declined); [ours] whether a
   * prompt is one of this version's own (the sorter's other state: kept, never cleared).
   */
  standIns?: { may: (old: string, now: string) => boolean; ours: (system: string) => boolean },
) {
  keptSource = source;
  if (checks) checksSource = checks;
  if (standIns) standInRules = standIns;
  prepareKept();
  if (checks && loaded && SidekickNative.llmIsLoaded()) void readInBackground(checkSteps());
}

/**
 * Off: the short sorter prompt sorted 183/209 against the full one's 197 (decide-cold bench,
 * 1 Dec), so a cold first request waits for the full prompt instead of risking the wrong tool.
 * Then side reads aren't held for a question about to be asked either: the sorter's prompt is read
 * in first, from the load on, so a question asked soon after a start waits only for what's left
 * (vc18: held, it was read only when the question asked for it, "[decide] … in 29956 ms").
 */
export const SHORT_PROMPT_WHEN_COLD = false;

/** Whether this phone keeps side prompts read in (Android builds after 1.0.3). */
const keepsSidePrompts = () =>
  Platform.OS === 'android' && !!SidekickNative.llmPrepareAside && !!keptSource;

/**
 * A background read: [run] reads a prompt in. [side]: a side pass's kept prompt (the sorter's
 * is ~2,540 tokens, ~30 s on a Pixel 5), which waits while a question is about to be asked
 * ([holdSideReads]); the chat's start doesn't.
 */
type Step = {
  run: () => Promise<unknown>;
  side: boolean;
  /**
   * A check's prompt, read ahead for some later request: never while a message is being typed or
   * answered, nor while a card waits for its tap (the next message comes then). It can't be cut
   * short, and a question asked meanwhile waited for all of it (Pixel 5, 27 Dec: 7.8 s).
   */
  check?: boolean;
  /**
   * Waited for before the step is queued (false: the step is dropped): a wait inside [run] would
   * hold the model's queue, and with it every question, for as long as it lasts.
   */
  when?: () => Promise<boolean>;
};

/** Side prompts read in since the load, and the one being read (where the phone can't say). */
const keptHere = new Set<string>();
let readingHere: string | null = null;
/** When the read of [readingHere] started here. */
let readingSince = 0;
/** Tokens a second this phone last read a prompt at (an answer's own measure); 0: not known. */
let readTps = 0;
/** A Pixel 5 reads about 75 tokens a second (22 Dec: 15,110 characters in 51 s). */
const READ_TPS_GUESS = 75;

/**
 * About how long a question asked with the side prompt [system] now still waits for it to be
 * read in, in ms: its size at this phone's reading speed, less the time the read has run. Null
 * when it is kept (nothing to wait for) or the phone keeps no side prompts. An estimate, for the
 * line the chat shows while it waits (progress.ts gettingReady), never a promise.
 */
export function sideReadLeftMs(system: string): number | null {
  const state = sidePromptState(system);
  if (state !== 'reading' && state !== 'none') return null;
  const total = (system.length / 4 / (readTps || READ_TPS_GUESS)) * 1000;
  const run = state === 'reading' && readingHere === system ? Date.now() - readingSince : 0;
  return Math.max(0, Math.round(total - run));
}

/** The sorter's prompt last kept for the next start (llmKeepAtStart), so it is written once. */
let keptAtStart: string | null = null;

/**
 * Keeps the sorter's prompt ([system], the first kept one) to be read in natively at the next
 * start, right after the model loads there (EarlyLoad.kt), ahead of the JS: started from here, the
 * read began only once the JS's load call came back, and a question asked soon after a cold start
 * waited for all of it (vc21: model loaded at +3 s, "[decide] answer (answer) in 30675 ms").
 */
function keepAtStart(system: string) {
  if (system === keptAtStart || !SidekickNative.llmKeepAtStart) return;
  try {
    SidekickNative.llmKeepAtStart(system);
    keptAtStart = system;
  } catch (e) {
    console.log(`[llm] sorter prompt not kept for the start: ${errorLabel(e)}`);
  }
}

/**
 * The sorter prompt of the version before, sorting requests until this version's has been read
 * in (null: none, the usual state). After an app update the sorter's prompt has new words and
 * the phone has no saved state for it: reading it in takes about 50 s on a Pixel 5 and can't be
 * cut short, and the first question after the update waited for all of it (22 Dec: `base read
 * chars=15110`, the card at 58 s). The old version's prompt is still saved on this phone (its
 * text kept for the start, StartPrompt; its state in a file, KvPersist) and loads in a second or
 * two, so requests are sorted with it meanwhile: the same tools but for what the update changed,
 * and every pick is still checked as always. This version's prompt is read in when no question
 * has been asked for a while ([QUIET_MS]), or by the task that runs after an update while the
 * phone lies idle (warm-task.ts); from then on it sorts, and it is kept for the next start.
 */
let standIn: string | null = null;
/** Which older prompt may stand in, and which prompts are this version's (setKeptPromptsSource). */
let standInRules: {
  may: (old: string, now: string) => boolean;
  ours: (system: string) => boolean;
} | null = null;

/**
 * Deletes the saved state of a sorter prompt of an older version ([old]), once it sorts no more:
 * the largest of the saved states (about 140 MB), of no use to this version. Never this
 * version's own prompts (the sorter's other state, Smart home on or off).
 */
function clearOlder(old: string | null | undefined) {
  try {
    if (!old || !standInRules || standInRules.ours(old)) return;
    if (SidekickNative.llmDropSavedState?.(old))
      console.log(`[llm] saved state of the older sorter prompt cleared (${old.length} chars)`);
  } catch {
    // Stays until the phone's room for saved states runs short (KvPersist.prune).
  }
}
/** The prompt [standIn] stands in for. */
let standsFor: string | null = null;

/** No question for this long: a read that can't be cut short may start (the new sorter prompt). */
export const QUIET_MS = 120_000;

/** When a question last reached the model (not a background pass). */
let lastAskedAt = 0;

/**
 * The prompt to sort with in place of [system] (the sorter's kept prompt), or null: [system]
 * itself. Only while the stand-in is read in and [system] is not (see [standIn]).
 */
export function sorterStandIn(system: string): string | null {
  if (!standIn || standsFor !== system) return null;
  if (sidePromptState(system) !== 'none') return null;
  return sidePromptState(standIn) === 'kept' ? standIn : null;
}

/**
 * Chooses the stand-in for [sorter] (this version's sorter prompt), where the phone can tell
 * that an older version's prompt is saved and this one's is not. Null on builds that can't say,
 * on a first install (nothing is saved: the prompt is read in after setup), and at every start
 * after this version's prompt has been read once.
 */
function chooseStandIn(sorter: string): string | null {
  try {
    const before = SidekickNative.llmStartPromptBefore?.();
    if (!SidekickNative.llmHasSavedState || !before || before === sorter) return null;
    // Only a prompt with the same words to choose from and the same lines for a person at risk
    // and for what is declined: any other is never asked again, and its saved state goes. With
    // no rule given (a test, another caller) none stands in.
    if (!standInRules?.may(before, sorter)) {
      if (SidekickNative.llmHasSavedState(sorter)) clearOlder(before);
      return null;
    }
    if (sidePromptState(sorter) !== 'none') return null;
    if (SidekickNative.llmHasSavedState(sorter)) {
      clearOlder(before);
      return null;
    }
    if (!SidekickNative.llmHasSavedState(before)) return null;
    return before;
  } catch {
    return null;
  }
}

/**
 * Resolves once no question has reached the model for [QUIET_MS], none is being answered and
 * the app is open (false: the model was unloaded or loaded again meanwhile).
 */
async function quiet(load: number): Promise<boolean> {
  // From now at the earliest: an app just opened has asked nothing yet, and is opened to ask.
  const from = Date.now();
  for (;;) {
    await readTurn();
    if (load !== loads || !loaded) return false;
    const left = Math.max(lastAskedAt, from) + QUIET_MS - Date.now();
    // Not with the app put away: Android may freeze it there, and a read frozen midway holds
    // the model until the person is back, in front of their next question.
    const away = AppState.currentState === 'background';
    if (left <= 0 && !away && !foreground.busy && !asking.busy) return true;
    await new Promise((r) => setTimeout(r, Math.max(1000, left)));
  }
}

/** Reading one kept side prompt in, as a background step ([i]: its place, for the log). */
function keptStep(system: string, i: number, load: number): Step {
  return {
    side: true,
    run: async () => {
      // Logged with what the phone says before: "kept" costs nothing, "reading" waits for the read
      // under way (the sorter's, started at the app's start), "none" reads all of it now.
      const before = sidePromptState(system) ?? '?';
      const t0 = Date.now();
      if (before !== 'kept')
        console.log(`[llm] prefill side prompt ${i + 1} start (${system.length} chars, ${before})`);
      readingHere = system;
      readingSince = t0;
      try {
        const ok = await SidekickNative.llmPrepareAside!.call(SidekickNative, system);
        if (ok && load === loads) keptHere.add(system);
        if (ok && i === 0) startTimes.mark('sorter prompt ready');
        if (before !== 'kept')
          console.log(
            `[llm] prefill side prompt ${i + 1} ${ok ? 'done' : 'skipped'} in ${Date.now() - t0} ms`,
          );
        return ok;
      } finally {
        if (readingHere === system) readingHere = null;
      }
    },
  };
}

/**
 * The kept side prompts as background reads, in their order (none where they aren't kept).
 * [now]: this version's sorter prompt is read at once even where an older one could stand in
 * (the task after an update, with nobody waiting).
 */
function keptSteps(now = false): Step[] {
  if (!keepsSidePrompts() || !SidekickNative.llmPrepareAside || !keptSource) return [];
  let prompts: string[];
  try {
    prompts = keptSource();
  } catch (e) {
    console.log(`[llm] kept prompts unavailable: ${errorLabel(e)}`);
    return [];
  }
  const load = loads;
  const sorter = prompts[0];
  // Their saved states are kept longest when the phone's room runs short, in this order: the
  // sorter's, the first check's (the risk check), what every answer asks, then the other checks.
  try {
    const checks = checksSource?.() ?? [];
    SidekickNative.llmKeepSavedFirst?.([
      ...prompts.slice(0, 1),
      ...checks.slice(0, 1),
      ...prompts.slice(1),
      ...checks.slice(1),
    ]);
  } catch {
    // Unnamed: least recently used out.
  }
  const old = sorter && !now ? chooseStandIn(sorter) : null;
  if (!old) {
    if (standsFor !== sorter || now) standIn = standsFor = null;
    if (sorter && !standIn) keepAtStart(sorter);
    if (!standIn) return prompts.map((system, i) => keptStep(system, i, load));
  } else {
    standIn = old;
    standsFor = sorter;
    console.log(
      `[llm] sorter prompt changed with the update (${sorter.length} chars, not saved yet): ` +
        `sorting with the one before (${old.length} chars, saved) until it is read in`,
    );
  }
  // The stand-in first (loaded from its saved state), then the others; this version's sorter
  // prompt is read by [laterSteps], once nothing has been asked for a while.
  return [standIn!, ...prompts.slice(1)].map((system, i) => keptStep(system, i, load));
}

/**
 * This version's sorter prompt, read in after the stand-in has served ([standIn]): a step that
 * first waits until no question has been asked for [QUIET_MS], so the one read that can't be cut
 * short starts when a question is least likely. A question asked during it waits for the rest
 * and is told so with the time left ([sideReadLeftMs]). Then it is kept for the next start.
 */
function laterSteps(): Step[] {
  const sorter = standsFor;
  if (!standIn || !sorter) return [];
  const load = loads;
  const read = keptStep(sorter, 0, load);
  return [
    {
      side: true,
      when: async () => (await quiet(load)) && standsFor === sorter,
      run: async () => {
        const ok = await read.run();
        if (ok && load === loads && standsFor === sorter) {
          const old = standIn;
          standIn = standsFor = null;
          keepAtStart(sorter);
          clearOlder(old);
          console.log('[llm] sorter prompt of this version read in: it sorts from now on');
        }
        return ok;
      },
    },
  ];
}

/**
 * Whether the side prompt [system] is kept read in ("kept": a question with it reads only its own
 * words), being read in now ("reading": a question waits for that read, never reads it again), or
 * neither ("none": a question would read all of it first). Null where side prompts aren't kept
 * (iPhone, builds up to 1.0.3). From the phone where it can say; else from what was read here.
 */
export function sidePromptState(system: string): 'kept' | 'reading' | 'none' | null {
  if (!keepsSidePrompts()) return null;
  try {
    const state = SidekickNative.llmKeptState?.(system);
    if (state) return state;
  } catch {
    // An older build: what was read in here says it.
  }
  if (keptHere.has(system)) return 'kept';
  return readingHere === system ? 'reading' : 'none';
}

/**
 * Whether asking with the side prompt [system] now would first read all of it in: a prompt this
 * phone keeps, not kept yet and not being read in (decide.ts then sorts with a short prompt of
 * its own instead of waiting ~30 s for the sorter's on a Pixel 5). False where side prompts are
 * read with every question anyway (iPhone, builds up to 1.0.3).
 */
export function sidePromptCold(system: string): boolean {
  return sidePromptState(system) === 'none';
}

/**
 * Reads [system] in now and keeps it (a side pass asked with `cacheSystem` then reads only its own
 * words): a short background job, ahead of the sorter's long read. False where side prompts
 * aren't kept (iPhone, older builds) or the read failed; such a pass reads it itself.
 */
export async function keepSidePrompt(system: string): Promise<boolean> {
  const aside = SidekickNative.llmPrepareAside;
  if (Platform.OS !== 'android' || !aside) return false;
  await ensureLlm();
  const load = loads;
  const ok = await queue.run(true, () => aside.call(SidekickNative, system));
  if (ok && load === loads) keptHere.add(system);
  return ok;
}

/**
 * The fixed prompts of the short checks that are asked from their saved state on disk
 * (`diskSystem`: the narrow questions; given with the kept prompts, setKeptPromptsSource), most
 * used first.
 * The first pass with such a prompt after an install or an update reads all of it in front of the
 * answer (Pixel 5, 22 Dec: `pass=asked prepare=17317ms` before a sum ran, `pass=need
 * prepare=7850ms` before a first word); every later one loads its saved state. So each is read in
 * once in the background, after the kept prompts and the chat's start and only while nothing is
 * being answered, and noted as saved ([CHECKS_READ_KEY]) so no later start reads or loads it for
 * nothing. Android on the CPU only: no other backend saves a prompt's state (KvPersist.BACKEND).
 */
let checksSource: (() => string[]) | null = null;

/** The check prompts noted as read in and saved, for the model as loaded: {model, ids}. */
const CHECKS_READ_KEY = 'llm.checkPromptsRead';

/** A short stable name for a prompt's text (FNV-1a and its length). */
function promptId(system: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < system.length; i++) h = Math.imul(h ^ system.charCodeAt(i), 0x01000193) >>> 0;
  return `${system.length}.${h.toString(36)}`;
}

const checksModel = () => (loaded ? `${loaded.backend}:${loaded.modelPath}` : '');

function checksRead(): Set<string> {
  try {
    const raw = SidekickNative.kvGet(CHECKS_READ_KEY);
    const saved = raw ? (JSON.parse(raw) as { model?: string; ids?: string[] }) : null;
    return new Set(saved && saved.model === checksModel() ? (saved.ids ?? []) : []);
  } catch {
    return new Set();
  }
}

/** The note beside a prompt's own: read a second time, after its saved state was pushed out. */
const againId = (system: string) => `${promptId(system)}+`;

/**
 * Whether [system] was read ahead twice and its saved state is gone again: this phone has no room
 * for it, and reading it at every start only pushes out another (a question waits behind each
 * read). The pass that needs it reads it.
 */
const noRoomFor = (system: string) => checksRead().has(againId(system));

function noteCheckRead(system: string, ahead = false) {
  try {
    const ids = checksRead();
    const id = ids.has(promptId(system)) && ahead ? againId(system) : promptId(system);
    if (ids.has(id)) return;
    ids.add(id);
    // The newest few dozen: prompts of older versions drop out.
    SidekickNative.kvSet(
      CHECKS_READ_KEY,
      JSON.stringify({ model: checksModel(), ids: [...ids].slice(-128) }),
    );
  } catch {
    // Not noted: it is read or loaded once more at the next start.
  }
}

const savesCheckPrompts = () => keepsSidePrompts() && loaded?.backend === 'cpu';

/**
 * Whether a pass with the check prompt [system] would now read all of it in before it answers:
 * one of the checks' prompts, not read in on this phone since it was installed or its text
 * changed. The decision then says it is getting ready, and leaves out a check that is no safety
 * check (decide.ts). False where prompts' states aren't saved (iPhone, the GPU): there every pass
 * reads its prompt anyway.
 */
export function checkPromptUnread(system: string): boolean {
  if (!savesCheckPrompts() || !checksSource) return false;
  try {
    if (!checksSource().includes(system)) return false;
    // The phone says whether the state is saved, where it can: a file noted here as read may
    // have been pushed out since by other prompts' files (KvPersist's limits; Pixel 5, 22 Dec:
    // the crisis check's prompt read again for 6.9 s in front of a first word, unannounced).
    const saved = SidekickNative.llmHasSavedState?.(system);
    if (saved != null) return !saved;
    return !checksRead().has(promptId(system));
  } catch {
    return false;
  }
}

/**
 * The check prompts not read in yet, as background reads that keep nothing in memory
 * (llmReadToDisk). On a build without it they go through the phone's few kept prompts, least
 * recently used out, so after the last one the kept prompts and the chat's start are read in again.
 */
function checkSteps(first = false): Step[] {
  const toDisk = SidekickNative.llmReadToDisk;
  const read = toDisk ?? SidekickNative.llmPrepareAside;
  if (!savesCheckPrompts() || !read || !checksSource) return [];
  let prompts: string[];
  try {
    // [first]: only the first of them (the crisis check's), read right behind the sorter's
    // prompt: a message from a person at risk asks the sorter and then that check, and its
    // reply waits for nothing else (Pixel 5, 22 Dec: a support reply at 61 s after a start).
    // It is read ahead at every start it is not saved, whatever the room.
    const all = checksSource();
    prompts = (first ? all.slice(0, 1) : all).filter(
      (p, i) => checkPromptUnread(p) && (i === 0 || !noRoomFor(p)),
    );
  } catch (e) {
    console.log(`[llm] check prompts unavailable: ${errorLabel(e)}`);
    return [];
  }
  if (!prompts.length) return [];
  const load = loads;
  const steps: Step[] = prompts.map((system, i) => ({
    side: true,
    check: true,
    run: async () => {
      if (!checkPromptUnread(system)) return true;
      const t0 = Date.now();
      const ok = await read.call(SidekickNative, system);
      if (ok && load === loads) noteCheckRead(system, true);
      console.log(
        `[llm] check prompt ${i + 1}/${prompts.length} (${system.length} chars) ${ok ? 'read in and saved' : 'skipped'} in ${Date.now() - t0} ms`,
      );
      return ok;
    },
  }));
  return first || toDisk ? steps : [...steps, ...keptSteps(), ...chatSteps(chatStartNow)];
}

/** Reads the kept side prompts in, in the background (a prompt already kept costs nothing). */
export function prepareKept() {
  if (!loaded || !SidekickNative.llmIsLoaded()) return;
  void readInBackground(keptSteps()).then(readLater);
}

/**
 * What a load leaves to read in, in the order a question needs it: the sorter's kept prompt
 * (the first pass of every request), the other kept side prompts (each loaded from its saved
 * state, a fraction of a second), then the chat's start. The load itself waits for none of it.
 * Before, a question sent while the model loaded waited for the chat's prompt before it was even
 * sorted, and then for all of the sorter's, queued behind it (about 30 s on a Pixel 5: "[decide]
 * … in 31030 ms", vc16). The chat's history is read a few exchanges at a time ([chatSteps]), so
 * a request waits for one step at most, not for the whole history (phone, 21 Dec: a 24-turn
 * history took 17.8 s and the first card after a start came at about 29 s).
 * While a question is about to be asked ([holdSideReads]) the side prompts wait and the chat's
 * start goes first: that question is sorted with a short prompt (decide.ts, sidePromptCold).
 */
function warmUp() {
  void warmed();
}

/** [warmUp]'s reads, resolved when the last is done ([now]: see [keptSteps]). */
async function warmed(now = false) {
  const kept = keptSteps(now);
  await readInBackground([
    // The sorter's and the check for a person at risk, which every message is asked before it.
    ...kept.slice(0, 2),
    ...checkSteps(true),
    ...kept.slice(2),
    ...chatSteps(chatStartNow),
  ]);
  await readInBackground(checkSteps());
  // Last, and only after a quiet while: this version's sorter prompt where an older one stands
  // in; then the others once more from their saved states (the long read may have pushed them
  // out of the few the phone keeps in memory).
  await readLater();
}

/** [laterSteps], then the kept prompts and the chat's start again. */
async function readLater() {
  const later = laterSteps();
  if (!later.length) return;
  await readInBackground(later);
  await readInBackground([...keptSteps(), ...chatSteps(chatStartNow)]);
}

/**
 * Loads the model and reads every prompt in with nobody waiting, this version's sorter prompt at
 * once: the task that runs after an app update while the phone lies idle (warm-task.ts). The
 * first question after the update then finds every prompt saved. Resolves when all are read.
 */
export async function warmAfterUpdate(): Promise<void> {
  await ensureLlm();
  await warmed(true);
}

/** How much of the chat's start is read in now (since this load), as far as this side knows. */
let chatRead: ChatStart | null = null;

/** Whether [a]'s turns begin [b]'s, with the same system prompt. */
const startsWith = (b: ChatStart, a: ChatStart) =>
  a.system === b.system &&
  a.turns.length <= b.turns.length &&
  a.turns.every((t, i) => t.role === b.turns[i].role && t.text === b.turns[i].text);

/** Turns of [start] already read in here (its system prompt alone counts as 0); -1 for none. */
function chatReadOf(start: ChatStart): number {
  return chatRead && startsWith(start, chatRead) ? chatRead.turns.length : -1;
}

/**
 * The chat's start [start] read in as background steps: its system prompt first, then its
 * earlier turns a few whole exchanges at a time (conversation.ts chatReadEnds), each growing the
 * one before it (LlmEngine grows a kept start by the turns after it). A request goes ahead of
 * every step not yet started: one for a tool never waits for the history, and an answer reads
 * only what is left itself. A step already covered (an answer read the rest) or for a start
 * that is no longer the chat's is skipped.
 */
function chatSteps(start: ChatStart): Step[] {
  const load = loads;
  const from = chatReadOf(start);
  // Only Android grows a kept start by its new turns (LlmEngine); the iPhone keeps one prepared
  // chat, so a step there would read every turn before it again: read in one step, as before.
  const ends =
    Platform.OS === 'android'
      ? chatReadEnds(start.turns, Math.max(0, from))
      : from >= start.turns.length
        ? []
        : [start.turns.length];
  return ends.map((n) => ({
    side: false,
    run: async () => {
      if (load !== loads || start !== chatStartNow || chatReadOf(start) >= n) return false;
      const turns = start.turns.slice(0, n);
      const ok = await SidekickNative.llmPrepare(start.system, turns);
      if (ok && load === loads) noteChatRead({ system: start.system, turns });
      if (ok && n === start.turns.length) startTimes.mark('chat prompt ready');
      return ok;
    },
  }));
}

/** [start] is read in (a step above, or an answer that started the chat with it). */
function noteChatRead(start: ChatStart) {
  if (!chatRead || !startsWith(start, chatRead) || start.turns.length > chatRead.turns.length)
    chatRead = start;
}

/** Longest one prompt may take to read in before it counts as hung (99 s on an emulator). */
export const READ_MAX_MS = 5 * 60_000;
/** When the prompt being read in now began (0: none is), and when the model last did something. */
let promptReadSince = 0;
let lastLifeAt = 0;

/** Runs [read], which reads a prompt in: the model is at work until it ends. */
async function whileReading<T>(read: () => Promise<T>): Promise<T> {
  promptReadSince = Date.now();
  try {
    return await read();
  } finally {
    promptReadSince = 0;
    lastLifeAt = Date.now();
  }
}

/** A prompt is being read in now, and not for so long that it must be hung. */
export const readingPromptIn = (now: number): boolean =>
  promptReadSince > 0 && now - promptReadSince < READ_MAX_MS;

/**
 * When the model last showed it was working: now while it reads a prompt in, else when a read or
 * a pass last ended (or a read that hangs began). The chat gives up on an answer when nothing has
 * happened for a while (answer-watch.ts), and a question asked right after set-up waits for reads
 * that can take longer than that on a slow phone.
 */
export const lastSignOfLife = (now: number): number =>
  readingPromptIn(now) ? now : Math.max(lastLifeAt, promptReadSince);

/** Whether a pass with [opts] first reads all of its kept prompt in itself. */
const readsOwnPrompt = (opts?: GenerateOptions): boolean =>
  !!opts?.scratch &&
  !!opts.system &&
  ((!!opts.cacheSystem && sidePromptState(opts.system) === 'none') ||
    (!!opts.diskSystem && checkPromptUnread(opts.system)));

/** Whether the request being answered only waits for the person's tap on a card (approvals.ts). */
let waitingOnTap: () => boolean = () => false;
/** Prompt reads waiting for their turn ([readTurn]): woken when a card starts to wait. */
const tapWaiters = new Set<() => void>();

/**
 * How the model's queue learns that a request only waits for a tap (set by the assistant:
 * a card is up and nothing more is asked of the model beside it). Returns what to call when that
 * may have become so.
 */
export function setWaitingOnTap(probe: () => boolean): () => void {
  waitingOnTap = probe;
  return () => {
    if (waitingOnTap()) [...tapWaiters].forEach((wake) => wake());
  };
}

/**
 * Resolves when a prompt may be read in: nothing is being answered, or the request being
 * answered only waits for the person's tap on its card. A request is not over until its card is
 * tapped, so the chat's start was never read in while a card waited: a person who leaves cards
 * up and writes the next message (which closes the card and starts at once) gave the reads no
 * turn at all, and the first plain answer read the whole history itself (Pixel 5, 21 Dec:
 * `pass=answer kept=miss prepare=3633ms` after a cold-start alarm whose card still waited).
 */
function readTurn(): Promise<void> {
  if (!foreground.busy || waitingOnTap()) return Promise.resolve();
  return new Promise((resolve) => {
    const wake = () => {
      if (tapWaiters.delete(wake)) resolve();
    };
    tapWaiters.add(wake);
    void foreground.idle().then(wake);
  });
}

/** Whether [s] waits for a message being typed or answered to be over ([Step.check], [Step.side]). */
const heldBack = (s: Step): boolean =>
  s.check ? asking.busy || foreground.busy : s.side && !!SHORT_PROMPT_WHEN_COLD && asking.busy;

/**
 * Runs [steps] one after another as background model jobs, each only once nothing is being
 * answered (the foreground gate) or the request only waits for a tap ([readTurn]), so a question
 * goes ahead of every step not yet started. A step
 * already started finishes first: reading a prompt in can't be stopped midway (and the question
 * would read the same prompt itself). While a question is about to be asked, the next step that
 * isn't a side prompt goes first, or none. Stops when the model is unloaded or loaded again.
 */
async function readInBackground(steps: Step[]) {
  const load = loads;
  const left = [...steps];
  while (left.length) {
    await readTurn();
    if (load !== loads || !loaded || !SidekickNative.llmIsLoaded()) return;
    const i = left.findIndex((s) => !heldBack(s));
    if (i < 0) {
      await asking.idle();
      if (left.every((s) => s.check)) await foreground.idle();
      continue;
    }
    const [step] = left.splice(i, 1);
    if (step.when && !(await step.when())) continue;
    if (load !== loads || !loaded || !SidekickNative.llmIsLoaded()) return;
    let early = false;
    await queue
      .run(true, async () => {
        // Asked again as it starts: a step queued behind a running read while nobody asked went
        // in between two passes of a question that came meanwhile, and held it for all of itself.
        if ((foreground.busy && !waitingOnTap()) || heldBack(step)) {
          early = true;
          return;
        }
        await whileReading(step.run);
      })
      .catch((e) => console.log(`[llm] prepare failed: ${errorLabel(e)}`));
    if (early) left.unshift(step);
  }
}

/** How many times the model has loaded (a chat started under another count no longer exists). */
export const llmLoadCount = () => loads;

/** Which backend this phone settled on, if it has calibrated. */
export function savedBackend(): LlmBackend | null {
  const raw = SidekickNative.kvGet(SAVED_KEY);
  if (!raw) return null;
  try {
    return (JSON.parse(raw) as { backend: LlmBackend }).backend ?? null;
  } catch {
    return null;
  }
}

/** Forget the calibration so the next load measures every chip again. */
export function resetBackendChoice() {
  SidekickNative.kvSet(SAVED_KEY, null);
  SidekickNative.kvSet(OLD_SAVED_KEY, null);
}

/**
 * Loads the model on the fastest chip that works on this phone. The first time, every chip that
 * loads is timed on a fixed prompt and the winner is remembered; after that it loads directly
 * (falling back to the others only if the saved one stops working, e.g. after a driver update).
 */
const loadListeners = new Set<(r: LlmLoadResult) => void>();
/** Called after each model load (model updates confirm a switch from it). */
export function onLlmLoaded(l: (r: LlmLoadResult) => void): () => void {
  loadListeners.add(l);
  return () => loadListeners.delete(l);
}

export function ensureLlm(onStatus?: (s: string) => void): Promise<LlmLoadResult> {
  if (loaded && SidekickNative.llmIsLoaded()) return Promise.resolve(loaded);
  loaded = null;
  if (!loading) {
    loading = load(onStatus).then(
      (r) => {
        loads++;
        keptHere.clear();
        readingHere = null;
        chatRead = null;
        try {
          if (chatStartSource) chatStartNow = chatStartSource();
        } catch (e) {
          console.log(`[llm] chat prompt unavailable: ${errorLabel(e)}`);
        }
        loaded = r;
        loading = null;
        startTimes.mark('model ready');
        console.log(
          `[llm] loaded for the JS (${r.backend}, load ${r.initMs} ms); reading prompts in`,
        );
        // The prompts are read in behind the load (the sorter's first); a question doesn't wait.
        warmUp();
        for (const l of loadListeners) {
          try {
            l(r);
          } catch (e) {
            console.log(`[llm] load listener failed: ${errorLabel(e)}`);
          }
        }
        return r;
      },
      (e) => {
        loading = null;
        throw e;
      },
    );
  }
  return loading;
}

async function load(onStatus?: (s: string) => void): Promise<LlmLoadResult> {
  const { soc } = SidekickNative.getDeviceInfo();
  const cands = llmCandidates(soc, modelsDir());
  const raw = SidekickNative.kvGet(SAVED_KEY);
  const saved = parseChoice(raw, soc, cands);
  if (saved) {
    onStatus?.(t('Loading model…'));
    const speeds = saved.tried.map((t) => `${t.backend} ${t.read}/${t.write}`).join(' ');
    console.log(`[llm] saved choice ${saved.backend} (read/s write/s: ${speeds})`);
    return SidekickNative.llmLoad(orderBySaved(cands, saved.backend));
  }
  if (raw) console.log('[llm] saved chip choice is for another phone or model; testing again');
  const results: Measurement[] = [];
  for (const c of cands) {
    if (!SidekickNative.fileExists(c.modelPath)) continue;
    onStatus?.(t('Testing {chip} (first run only)…', { chip: c.backend.toUpperCase() }));
    try {
      await SidekickNative.llmLoad([c]);
      const stats = await SidekickNative.llmGenerate('calibrate', CALIBRATION_PROMPT, null, {
        maxTokens: CALIBRATION_MAX_TOKENS,
      });
      results.push({ candidate: c, stats });
      console.log(
        `[llm] ${c.backend}: read ${stats.prefillTokensPerSec.toFixed(0)}/s write ${stats.decodeTokensPerSec.toFixed(1)}/s typical ${Math.round(typicalMs(stats))} ms`,
      );
    } catch (e) {
      console.log(`[llm] ${c.backend} unusable: ${errorLabel(e)}`);
    }
    await SidekickNative.llmUnload();
  }
  const best = pickFastest(results);
  if (!best) throw new Error('No chip on this phone could run the model.');
  SidekickNative.kvSet(SAVED_KEY, JSON.stringify(choiceFrom(results, best, soc, Date.now())));
  const tried = results.map((r) => r.candidate.backend).join(' ');
  console.log(`[llm] chosen ${best.candidate.backend} of ${tried}`);
  onStatus?.(t('Loading model…'));
  return SidekickNative.llmLoad(orderBySaved(cands, best.candidate.backend));
}

/**
 * After the model failed twice in a row (llm-recovery.ts): loads it again on the CPU, or, when it
 * already runs there, the smaller model if its file is on the phone. Lasts until the next start
 * (the saved chip choice is untouched). False when there is nothing else to run on.
 */
export async function reloadOnCpu(): Promise<boolean> {
  const { soc } = SidekickNative.getDeviceInfo();
  const here = loaded;
  const small = `${modelsDir().replace(/\/$/, '')}/${catalogModel('gemma-4-e2b').generic.name}`;
  const cpu = llmCandidates(soc, modelsDir()).filter((c) => c.backend === 'cpu');
  const smallCpu = { modelPath: small, backend: 'cpu' as const };
  const options = [...(here?.backend === 'cpu' ? [] : cpu), smallCpu].filter(
    (c, i, all) =>
      SidekickNative.fileExists(c.modelPath) &&
      all.findIndex((x) => x.modelPath === c.modelPath) === i &&
      !(here?.backend === 'cpu' && c.modelPath === here.modelPath),
  );
  if (!options.length) return false;
  loaded = null;
  keptHere.clear();
  const r = await SidekickNative.llmLoad(options);
  loads++;
  chatRead = null;
  loaded = r;
  console.log(`[llm] reloaded on ${r.backend} after a failure`);
  warmUp();
  return true;
}

/** Sets speed knobs (for the bench). Unload and reload for threads/speculative/maxTokens. */
export function setLlmTuning(tuning: LlmTuning) {
  SidekickNative.llmSetTuning(tuning);
}

export async function unloadLlm() {
  loaded = null;
  keptHere.clear();
  chatRead = null;
  await SidekickNative.llmUnload();
}

let seq = 0;
const queue = new LlmQueue(() => SidekickNative.llmCancel());

const foreground = new ForegroundGate();
/** The owner is being answered (written or spoken): background passes wait. */
export const holdBackground = () => foreground.hold();
/** The answer is over: background passes may run again. */
export const releaseBackground = () => {
  if (foreground.busy) noteQuestion();
  foreground.release();
};

/**
 * A question is about to be asked: typed in the chat, being said, or sent while the model loads.
 * A side prompt not yet read in waits (at most FOREGROUND_MAX_MS): read now, it would hold that
 * question up for as long as it takes, which can't be cut short (~30 s for the sorter's on a
 * Pixel 5; vc17: typed at once after a cold start, "[decide] … 30.9 s"). Held, the question is
 * sorted with a short prompt instead (decide.ts) and the side prompts are read after its answer.
 */
const asking = new ForegroundGate();
export const holdSideReads = () => asking.hold();
export const releaseSideReads = () => asking.release();
// Slow work on photos and notes waits for a quiet spell after either (quiet-time.ts).
watchQuestions(() => foreground.busy || asking.busy);

/** Something (an answer, fact pass, photo description…) is using the model right now. */
export function llmBusy(): boolean {
  return queue.busy;
}

/** Asks the model; streams text through [onText] and resolves with timing stats. */
export async function askLlm(
  prompt: string,
  imagePath: string | null,
  onText: (full: string) => void,
  opts?: GenerateOptions,
  background = false,
  /**
   * A background pass: [drops] is [backgroundDrops] when it was asked (dropped if it changed
   * since); [kind] a pass that can wait, checked against the budget as it reaches the model.
   */
  pass?: { drops: number; kind?: BackgroundKind },
): Promise<{ text: string; stats: LlmStats }> {
  // The answer was stopped: the steps it would still take (routing, filling a tool, the lookup's
  // second pass) get nothing, so no action runs and nothing more is written after Stop.
  if (stopping && !background) return { text: '', stats: NO_STATS };
  const loadAt = Date.now();
  await ensureLlm();
  const loadMs = Date.now() - loadAt;
  const queuedAt = Date.now();
  if (!background) lastAskedAt = Date.now();
  return queue.run(background, async () => {
    if (!background) lastAskedAt = Date.now();
    const queuedMs = Date.now() - queuedAt;
    // Waits the phone's own per-pass line (SidekickPerf) cannot see: the model loading for this
    // pass, and the queue behind another pass. Numbers only.
    if (loadMs > 200 || queuedMs > 200)
      console.log(
        `[perf] pass=${opts?.pass ?? (opts?.scratch ? 'side' : 'answer')} waited for model load ${loadMs} ms, queue ${queuedMs} ms${background ? ' (background)' : ''}`,
      );
    // Dropped while it waited in the queue: it gives the model up unread.
    if (pass && pass.drops !== backgroundDrops) throw new BackgroundCancelled();
    // Checked again right before it starts: its caller asked when it queued, but passes queued
    // together then ran back to back after that one check (vc23: a names pass ended at 91 of
    // 90 s, and a follow-ups pass queued behind it started anyway, ending at 101).
    if (pass?.kind && !backgroundPassAllowed(pass.kind)) throw new BackgroundDeferred();
    const t0 = Date.now();
    try {
      const ask = () => generateOrReload(prompt, imagePath, onText, opts);
      const r = await (!background && readsOwnPrompt(opts) ? whileReading(ask) : ask());
      r.stats = { ...r.stats, queuedMs };
      // Counted before the queue lets the next job in, so that job's check sees this one.
      if (pass) {
        const end = Date.now();
        // The model's own time when it gave one (not the wait in the queue behind an answer).
        const ms = r.stats.totalMs > 0 ? Math.min(r.stats.totalMs, end - t0) : end - t0;
        backgroundPassRan(pass.kind ?? 'other', end - ms, end, {
          prefill: r.stats.prefillTokens,
          decode: r.stats.decodeTokens,
        });
      }
      return r;
    } catch (e) {
      if (pass) backgroundPassRan(pass.kind ?? 'other', t0, Date.now(), undefined, false);
      throw e;
    } finally {
      lastLifeAt = Date.now();
    }
  });
}

async function generateOrReload(
  prompt: string,
  imagePath: string | null,
  onText: (full: string) => void,
  opts?: GenerateOptions,
): Promise<{ text: string; stats: LlmStats }> {
  try {
    return await generate(prompt, imagePath, onText, opts);
  } catch (e) {
    // Freed for low memory between loading and asking (MemoryWatch): load again, ask once more.
    if (!/not loaded/i.test(String(e)) || SidekickNative.llmIsLoaded()) throw e;
    await ensureLlm();
    return generate(prompt, imagePath, onText, opts);
  }
}

/** A background pass dropped by [cancelLlm] before it reached the model. */
export class BackgroundCancelled extends Error {
  constructor() {
    super('background pass cancelled');
    this.name = 'BackgroundCancelled';
  }
}

/** How many times waiting background passes have been dropped ([cancelLlm]). */
let backgroundDrops = 0;
/** Background passes waiting for the answer to end (the foreground gate): woken to give up. */
const gateWaiters = new Set<() => void>();

/**
 * Waits until nothing is being answered, or until [cancelLlm] drops the passes still waiting.
 * A question holds the gate and then stops the background passes and waits for them to end
 * (AskScreen): a pass still waiting here never ended, so the question sat on "Thinking…" until
 * the gate's 3-minute safety release (phone, vc17: slow speech, no [decide] for over 2 min).
 */
function backgroundTurn(): Promise<void> {
  if (!foreground.busy) return Promise.resolve();
  return new Promise((resolve) => {
    const wake = () => {
      if (!gateWaiters.delete(wake)) return;
      resolve();
    };
    gateWaiters.add(wake);
    void foreground.idle().then(wake);
  });
}

function dropWaitingBackground() {
  backgroundDrops++;
  const waiting = [...gateWaiters];
  waiting.forEach((wake) => wake());
}

/**
 * A background pass that can wait was not started: the phone is hot (thermal status severe or
 * worse), or the budget left doesn't cover it as it reached the model. Its caller tries again on
 * a later tick, as after [BackgroundCancelled].
 */
export class BackgroundDeferred extends BackgroundCancelled {
  constructor() {
    super();
    this.message = 'background pass deferred';
    this.name = 'BackgroundDeferred';
  }
}

/**
 * A background pass (facts, follow-ups, photo descriptions): waits its turn, yields to questions.
 * [kind]: a pass that can wait (background-budget.ts): not started while the phone is hot, and
 * checked against the budget right before it reaches the model. Every pass is counted against the
 * background budget and logged with its time and size.
 */
export async function askLlmInBackground(
  prompt: string,
  imagePath: string | null,
  opts?: GenerateOptions,
  kind?: BackgroundKind,
): Promise<{ text: string; stats: LlmStats }> {
  const drops = backgroundDrops;
  // Not while an answer is written or spoken: it would slow the answer's first spoken word.
  await backgroundTurn();
  if (drops !== backgroundDrops) throw new BackgroundCancelled();
  if (kind && thermalLevel() === 'hot') throw new BackgroundDeferred();
  // Memory work nobody waits for runs on the charger only, with the app put away (DEFERRABLE_KINDS):
  // on the battery a model pass costs charge, and with the app open it is a pass no request asked
  // for that the next request's first word waits behind.
  if (kind && DEFERRABLE_KINDS.has(kind) && !memoryWorkAllowed((await batteryState()).charging))
    throw new BackgroundDeferred();
  // Its own throwaway chat: a spoken follow-up must never continue a background prompt's chat.
  // Counted against the budget and logged as it ends (askLlm), before the next job starts.
  return askLlm(prompt, imagePath, () => {}, { ...opts, scratch: true }, true, { drops, kind });
}

async function generate(
  prompt: string,
  imagePath: string | null,
  onText: (full: string) => void,
  opts?: GenerateOptions,
): Promise<{ text: string; stats: LlmStats }> {
  const id = `ask-${++seq}`;
  let text = '';
  // Time to the first text of THIS pass, measured here: the runtime's own figure is kept per chat
  // (set by the chat's first turn), so every later turn repeated it (phone check, 29 Nov).
  const t0 = Date.now();
  let ttftMs = 0;
  const sub = SidekickNative.addListener('onLlmText', (e) => {
    if (e.requestId !== id) return;
    if (!text && e.text) ttftMs = Math.round(Date.now() - t0);
    text += e.text;
    onText(text);
  });
  try {
    const load = loads;
    const stats = await SidekickNative.llmGenerate(id, prompt, imagePath, opts);
    // This phone's reading speed, from a pass that read enough to tell (for [sideReadLeftMs]).
    if (stats?.prefillTokens >= 100 && stats.prefillTokensPerSec > 0)
      readTps = stats.prefillTokensPerSec;
    // A side prompt asked to be kept is kept read in now (where the phone can't say so itself).
    if (opts?.scratch && opts.cacheSystem && opts.system && load === loads)
      keptHere.add(opts.system);
    // A check asked before its prompt was read in the background has read and saved it itself.
    if (opts?.scratch && opts.diskSystem && opts.system && load === loads && checksSource)
      if (checkPromptUnread(opts.system)) noteCheckRead(opts.system);
    // A chat started again with its turns holds them all now: the steps reading them are done.
    if (!opts?.scratch && !opts?.offRecord && opts?.turns && opts.system != null && load === loads)
      noteChatRead({ system: opts.system, turns: opts.turns });
    // Android times the first text itself, from the same start as totalMs; elsewhere the time
    // measured here, never more than the pass took (setting up a fresh chat is not in totalMs).
    const own = stats.firstTextMs || Math.min(ttftMs, stats.totalMs || ttftMs);
    return { text, stats: { ...stats, ttftMs: Math.round(own) } };
  } catch (e) {
    // Stop or Send now while it writes: LiteRT-LM ends a cancelled pass with an error ("Task
    // cancelled"), not as done. The answer keeps what it wrote, so it is shown, saved and
    // remembered by the chat like any other (phone check, 27 Nov: the next question had lost it).
    if (stopping) return { text, stats: { ...NO_STATS, ttftMs } };
    throw e;
  } finally {
    sub.remove();
  }
}

/**
 * A short side task (e.g. writing search words) in its own throwaway chat with the usual system
 * prompt: the spoken conversation's history is kept, and none of it is seen. Only when the model
 * is already loaded and idle; otherwise it fails at once.
 */
export async function askLlmAside(prompt: string, maxTokens: number): Promise<string> {
  if (!SidekickNative.llmIsLoaded() || queue.busy) throw new Error('model busy or not loaded');
  const { text } = await askLlm(prompt, null, () => {}, {
    system: SYSTEM_PROMPT,
    maxTokens,
    scratch: true,
  });
  return text;
}

/**
 * A short side step of the answer being written (the lookup's search words): its own throwaway
 * chat with [system], ahead of background passes (they yield to it), unlike [askLlmAside].
 */
export async function askLlmSide(
  prompt: string,
  system: string,
  maxTokens: number,
  /** The system prompt is one of the fixed prompts kept on disk (decide.ts CHECK_PROMPTS). */
  diskSystem = false,
): Promise<string> {
  const { text } = await askLlm(prompt, null, () => {}, {
    system,
    maxTokens,
    scratch: true,
    ...(diskSystem ? { diskSystem } : {}),
  });
  return text;
}

/**
 * The next fresh chat starts with [start]: read it in now, in the background (after any answer),
 * a few exchanges a step, so that question doesn't wait for it and no request waits for all of it.
 */
export function prepareChat(start: ChatStart) {
  chatStartNow = start;
  if (!loaded || !SidekickNative.llmIsLoaded()) return;
  void readInBackground(chatSteps(start));
}

/** Background passes stopped by a question so far. */
export const backgroundPreemptions = () => queue.preemptions;

/** Drops the last chat turn sent with `undoable` (e.g. a "LOOKUP" reply); false if none. */
export function undoLastTurn(): boolean {
  return SidekickNative.llmUndoLast();
}

/**
 * Stops the model pass running now, and drops the background passes still waiting for their
 * turn (they end with [BackgroundCancelled]; their callers try again later).
 */
export function cancelLlm() {
  dropWaitingBackground();
  SidekickNative.llmCancel();
}

const NO_STATS: LlmStats = {
  ttftMs: 0,
  prefillTokens: 0,
  prefillTokensPerSec: 0,
  decodeTokens: 0,
  decodeTokensPerSec: 0,
  totalMs: 0,
};
let stopping = false;

/**
 * Stop (or Send now) on the chat's answer: the model pass running now ends with what it wrote,
 * and every later foreground pass of that answer returns nothing at once, until [answerOver].
 */
export function stopAnswer() {
  stopping = true;
  SidekickNative.llmCancel();
}

/** The chat's answer has ended (or a new one starts): the model answers normally again. */
export function answerOver() {
  stopping = false;
}

/** Stop was pressed on the answer being written. */
export const answerStopped = () => stopping;
