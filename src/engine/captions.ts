/**
 * Live captions (the captions screen, route /captions): starts and stops the hearing for it and
 * holds the session the screen shows (captions-logic.ts). Works with Listen on or off. Nothing
 * is saved unless the user taps Keep, which writes the text shown as a note.
 *
 * Android: the microphone loop sends every line (`onCaption`) and the line being said
 * (`onPartialTranscript`, source "captions"); speakers are told apart on screen, in memory.
 * iPhone: Apple's on-device speech through the push-to-talk path, one running text; an iPhone
 * app can't tell the speakers apart, and can't caption once it leaves the screen.
 */
import { router } from 'expo-router';
import { Platform } from 'react-native';

import { tx } from '@/i18n';
import SidekickNative from '../../modules/sidekick-native';
import { CaptionSession, keptTitle, savedSize } from './captions-logic';
import { captionsOn, setCaptionsHeard, setCaptionsOn } from './captions-state';
import { errorLabel } from './log';
import { ensureMicrophone, whileAsking } from './permission-guard';
import { getSettings } from './settings';
import { speechModelsReady } from './language';
import { saveNote } from '@/memory/notes';
import { knownVoices } from '@/memory/store';

/** The one session the screen shows. */
export const captions = new CaptionSession();
setCaptionsHeard(() => ({ text: captions.transcript(), lastAt: captions.lastAt }));

let subs: { remove: () => void }[] = [];
let startedAt = 0;
let starting: Promise<string | null> | null = null;
/** Counts stops, so a start that was waiting on a question knows the screen was left. */
let stops = 0;

const SIZE_KEY = 'captions.size';
const CONTRAST_KEY = 'captions.contrast';

/** The text size and contrast last used on the captions screen. */
export function captionPrefs(): { size: number; highContrast: boolean } {
  return {
    size: savedSize(SidekickNative.kvGet(SIZE_KEY)),
    highContrast: SidekickNative.kvGet(CONTRAST_KEY) !== 'off',
  };
}

export function saveCaptionPrefs(p: { size: number; highContrast: boolean }) {
  SidekickNative.kvSet(SIZE_KEY, String(p.size));
  SidekickNative.kvSet(CONTRAST_KEY, p.highContrast ? 'on' : 'off');
}

/** Opens the captions screen (the header menu, or asked for in the chat). */
export function openCaptions(): string {
  router.push('/captions');
  return Platform.OS === 'ios'
    ? 'Live captions are open. They stop when you leave that screen.'
    : 'Live captions are open: what is said shows as large text. Nothing is saved unless you tap Keep.';
}

/**
 * Starts hearing for the screen. Null when it started; otherwise why not, in plain words.
 * Must be called from the visible screen (the microphone needs the app in front).
 */
export async function startCaptions(): Promise<string | null> {
  // One start at a time: a second call waits for the first (and its question) instead of asking again.
  while (starting) await starting.catch(() => null);
  if (captionsOn()) return null;
  const run = begin();
  starting = run;
  try {
    return await run;
  } finally {
    if (starting === run) starting = null;
  }
}

/** What the screen says when the microphone is refused, and offers the phone's settings for. */
export const MIC_REFUSED = tx('Microphone permission is needed for captions.');
export const MIC_BLOCKED = tx(
  'Microphone permission is needed for captions. Android won’t ask again: allow it in the phone’s settings.',
);

/** True for the lines above: the screen then offers the phone's settings. */
export const needsSettings = (problem: string | null) =>
  problem === MIC_REFUSED || problem === MIC_BLOCKED;

async function begin(): Promise<string | null> {
  const stopsBefore = stops;
  // Looks first; asks only when it is not given (the question puts the app behind for a moment).
  const mic = await ensureMicrophone();
  if (mic !== 'granted') return mic === 'blocked' ? MIC_BLOCKED : MIC_REFUSED;
  // The screen was left while the question was open: nothing starts for a screen that is gone.
  if (stops !== stopsBefore) return null;
  if (Platform.OS === 'ios') {
    const ok = await whileAsking(async () =>
      SidekickNative.speechRequestAccess?.().catch(() => false),
    );
    if (ok === false) return tx('Speech Recognition permission is needed for captions.');
    captions.reset();
    subs = [
      SidekickNative.addListener('onPartialTranscript', (e) => {
        if (e.source === 'ptt') captions.setRunning(e.text);
      }),
    ];
    SidekickNative.pttStart();
  } else {
    if (!speechModelsReady()) return tx('Speech models are not downloaded yet.');
    if (!SidekickNative.captionsStart) return tx('Captions need a newer version of the app.');
    // Known voices are read once, so a line is labelled without a database read.
    const known = await knownVoices().catch((e) => {
      console.log(`[captions] known voices not read: ${errorLabel(e)}`);
      return [];
    });
    if (stops !== stopsBefore) return null;
    captions.reset(known);
    subs = [
      SidekickNative.addListener('onCaption', (e) => captions.add(e)),
      SidekickNative.addListener('onPartialTranscript', (e) => {
        if (e.source === 'captions') captions.partial(e.text, e.at ?? Date.now());
      }),
    ];
    SidekickNative.captionsStart();
  }
  setCaptionsOn(true);
  startedAt = Date.now();
  console.log(`[captions] on (Listen ${SidekickNative.listenActive() ? 'on' : 'off'})`);
  return null;
}

/** Stops hearing for the screen. What was shown stays until the next start. */
export function stopCaptions() {
  stops++;
  if (!captionsOn()) return;
  setCaptionsOn(false);
  subs.forEach((s) => s.remove());
  subs = [];
  if (Platform.OS === 'ios') void SidekickNative.pttStop().catch(() => null);
  else SidekickNative.captionsStop?.();
  console.log(`[captions] off after ${Math.round((Date.now() - startedAt) / 1000)} s`);
}

/**
 * Keeps the captions shown as a note (the user's own choice). Null when there is nothing to
 * keep or the chat is Off the record.
 */
export async function keepCaptions(now = Date.now()): Promise<number | null> {
  const text = captions.transcript();
  if (!text || getSettings().offTheRecord) return null;
  const id = await saveNote(keptTitle(startedAt || now), text, now);
  console.log(`[captions] kept as a note (${text.length} characters)`);
  return id;
}
