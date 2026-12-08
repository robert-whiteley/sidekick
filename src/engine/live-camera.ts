import { AppState, Platform } from 'react-native';

import SidekickNative, {
  type CameraLensInfo,
  type ClipFile,
  type FrameRef,
} from '../../modules/sidekick-native';
import {
  cameraConfigFor,
  cameraNotice,
  cameraStartTook,
  iphoneCameraConfig,
  liveShown,
} from './camera-logic';
import { liveLens } from './ask-camera-logic';
import { currentTuning } from './device-profile';
import { isDownloaded, modelPath } from './downloads';
import { fastVisionReady, fetchFastEmbedderInBackground } from './fast-embed';
import { EMBEDDER_FILE, FAST_EMBED_FILES, OCR_FILES } from './models';
import { notices } from './notices';
import { getSettings, onSettingsChange } from './settings';
import { EMBED_DIMS } from '@/memory/db';
import { feedLiveFrame, ingestFrames } from '@/memory/frames';
import { errorLabel } from './log';
import { noteFeedStarted, noteFeedStopped } from './recent-view';
import { FEED_TAIL_FRAMES } from './recent-view-logic';

/**
 * Live camera memory: the native recorder (in the listening service) samples frames, embeds
 * them and keeps rolling video, also with the app closed. Here: start/stop, settings, holding
 * frame work while an answer runs, moving frames into memory, and notices for its events.
 *
 * iPhone: the live camera runs only while Sidekick is in front (LiveCamera.swift). Its newest
 * frames answer "what do you see?" and feed camera watches (frames.ts feedLiveFrame); nothing is
 * filmed, and the keyframes it kept while in front become memories like Android's (drained here
 * every 30 s, given a vector by the idle pass).
 */

const android = Platform.OS === 'android';
const ios = Platform.OS === 'ios';
/** Android and iPhone have a live camera (the web build has none). */
const supported = android || ios;
const INGEST_MS = 30_000;

let ingestTimer: ReturnType<typeof setInterval> | null = null;
/** iPhone: the newest frame to the camera watches every 2 s (its kept frames have no vector yet). */
let watchTimer: ReturnType<typeof setInterval> | null = null;
const listeners = new Set<(live: boolean) => void>();

export function liveCameraOn(): boolean {
  if (!supported) return false;
  try {
    return SidekickNative.cameraStatus().running;
  } catch {
    return false;
  }
}

/** Camera watches need frames within seconds, not every 30 s (see focus-watch.ts). */
const FAST_INGEST_MS = 2_000;
let fast = false;
let ingestEvery = 0;

/** Drains frames every 2 s while a camera watch runs, else every 30 s. */
export function setFastIngest(on: boolean) {
  fast = on;
  if (ios) return setWatchFeed(on && liveCameraOn());
  if (ingestTimer) {
    clearInterval(ingestTimer);
    ingestTimer = null;
    setIngest(true);
  }
}

function setIngest(on: boolean) {
  // iPhone: kept frames are drained every 30 s; a running watch gets the newest frame every 2 s.
  if (ios) setWatchFeed(on && fast);
  const every = fast && !ios ? FAST_INGEST_MS : INGEST_MS;
  if (on && ingestTimer && ingestEvery !== every) {
    clearInterval(ingestTimer);
    ingestTimer = null;
  }
  if (on && !ingestTimer) {
    ingestEvery = every;
    ingestTimer = setInterval(() => void ingestFrames().catch(() => 0), every);
  }
  if (!on && ingestTimer) {
    clearInterval(ingestTimer);
    ingestTimer = null;
    void ingestFrames().catch(() => 0);
  }
}

/** iPhone: the newest frame goes to the watches while one runs and Live is on. */
function setWatchFeed(on: boolean) {
  if (on && !watchTimer)
    watchTimer = setInterval(() => void feedLiveFrame().catch(() => 0), FAST_INGEST_MS);
  if (!on && watchTimer) {
    clearInterval(watchTimer);
    watchTimer = null;
  }
}

/** The recorder's settings plus the on-phone models it embeds and reads text with. */
function config() {
  if (ios)
    return iphoneCameraConfig(
      getSettings().cameraLens === 'front' ? 'front' : 'back',
      !getSettings().offTheRecord,
    );
  const ocr =
    isDownloaded(OCR_FILES.det) && isDownloaded(OCR_FILES.rec) && isDownloaded(OCR_FILES.dict);
  return {
    ...cameraConfigFor(
      currentTuning(),
      getSettings().cameraWhileLocked !== false,
      liveLens(getSettings()),
      getSettings().cameraLens === 'front' ? 1 : (getSettings().cameraZoom ?? 1),
      getSettings().cameraLowPower === true,
    ),
    embedModelPath: isDownloaded(EMBEDDER_FILE) ? modelPath(EMBEDDER_FILE) : null,
    dims: EMBED_DIMS,
    fastVisionPath: fastVisionReady() ? modelPath(FAST_EMBED_FILES.vision) : null,
    ocrDetPath: ocr ? modelPath(OCR_FILES.det) : null,
    ocrRecPath: ocr ? modelPath(OCR_FILES.rec) : null,
    ocrDictPath: ocr ? modelPath(OCR_FILES.dict) : null,
  };
}

/** Frames the camera has seen since it started (0 when unknown). */
function framesSeenNow(): number {
  try {
    return SidekickNative.cameraStatus().framesSeen ?? 0;
  } catch {
    return 0;
  }
}

/** Starts live camera memory. Needs the camera permission already granted; false if it can't. */
export function startLiveCamera(): boolean {
  if (!supported) return false;
  fetchFastEmbedderInBackground(() => {
    if (!liveCameraOn()) return;
    try {
      SidekickNative.cameraConfigure(config());
      console.log('[frame] fast model ready: camera told');
    } catch (e) {
      console.log(`[camera] configure failed: ${errorLabel(e)}`);
    }
  });
  try {
    const accepted = SidekickNative.cameraStart(config());
    let running = false;
    try {
      running = SidekickNative.cameraStatus().running;
    } catch {
      // Status unavailable: trust the start.
    }
    const ok = cameraStartTook(accepted, running, AppState.currentState === 'active');
    setIngest(ok);
    if (ok) noteFeedStarted();
    // Shown as on only once a frame came (the status event with `seeing`), not on the start.
    const shown = ok && liveShown({ running: true }, framesSeenNow(), android);
    if (!ok || shown) listeners.forEach((l) => l(shown));
    else console.log('[camera] started: waiting for the first frame');
    return ok;
  } catch (e) {
    console.log(`[camera] start failed: ${errorLabel(e)}`);
    return false;
  }
}

/** The feed's last seconds are kept in the app's own storage for a follow-up (recent-view.ts). */
function keepFeedTail() {
  try {
    noteFeedStopped(SidekickNative.cameraLatestFrames(FEED_TAIL_FRAMES * 3));
  } catch (e) {
    console.log(`[view] feed tail not kept: ${errorLabel(e)}`);
  }
}

export function stopLiveCamera() {
  if (!supported) return;
  keepFeedTail();
  try {
    SidekickNative.cameraStop();
  } catch {
    // Not running.
  }
  setIngest(false);
  listeners.forEach((l) => l(false));
}

/** Pause / resume filming (the camera is released while paused; memory and service stay on). */
export function pauseLiveCamera(paused: boolean) {
  if (!supported) return;
  try {
    SidekickNative.cameraPause(paused);
  } catch {
    // Not running.
  }
}

/** Hold frame embedding while an answer runs (frames are still saved, embedded after). */
export function holdLiveCamera(hold: boolean) {
  if (!android) return;
  try {
    SidekickNative.cameraHold(hold);
  } catch {
    // Camera module missing: nothing to hold.
  }
}

/**
 * The frames a question is about: about [n] from around when it was asked (the wake word, or
 * push-to-talk), not from when the answer starts. [atMs] 0 = the last wake. From the last 30 s
 * of frames while the camera runs, else the nearest stored keyframes; [] when there are none.
 */
export function framesForQuestion(n: number, atMs = 0): FrameRef[] {
  if (!android || n <= 0) return [];
  try {
    return SidekickNative.cameraFramesAt(atMs, n);
  } catch {
    return [];
  }
}

/** Up to [n] frames spread over [fromMs, toMs] of the last 30 s (for a look back a few seconds). */
export function recentFrames(fromMs: number, toMs: number, n: number): FrameRef[] {
  if (!android || n <= 0) return [];
  try {
    return SidekickNative.cameraRingFrames(fromMs, toMs, n);
  } catch {
    return [];
  }
}

/** The lenses this phone really offers the live camera ([] on iPhone or when it can't say). */
export function cameraLenses(): CameraLensInfo[] {
  if (!android) return [];
  try {
    return SidekickNative.cameraLenses();
  } catch {
    return [];
  }
}

/**
 * One video file of what happened between two times, from [padBeforeMs] before to a couple of
 * seconds after; null when no video covers it any more (play the keyframes instead). Check
 * `partial` before saying the whole span is there.
 */
export async function clipBetween(
  fromMs: number,
  toMs: number,
  padBeforeMs = 4_000,
): Promise<ClipFile | null> {
  if (!android) return null;
  try {
    return await SidekickNative.cameraClipBetween(fromMs, toMs, padBeforeMs);
  } catch {
    return null;
  }
}

/** Live on/off changes (from here or the recorder itself); returns an unsubscribe. */
export function onLiveCamera(l: (live: boolean) => void): () => void {
  listeners.add(l);
  return () => listeners.delete(l);
}

/**
 * Follows the recorder's events and the settings; call once at start-up. Returns a stop
 * function (the camera itself keeps running).
 */
export function watchLiveCamera(): () => void {
  if (!supported) return () => {};
  setIngest(liveCameraOn());
  let last = JSON.stringify(config());
  const stopSettings = onSettingsChange(() => {
    const cfg = config();
    const now = JSON.stringify(cfg);
    if (now === last) return;
    last = now;
    try {
      SidekickNative.cameraConfigure(cfg);
    } catch (e) {
      console.log(`[camera] configure failed: ${errorLabel(e)}`);
    }
  });
  const sub = SidekickNative.addListener('onCamera', (e) => {
    if (e.kind === 'status') {
      if (!e.running) keepFeedTail();
      setIngest(e.running);
      const shown = liveShown(e, framesSeenNow(), android);
      // Running but no frame yet: nothing to say until the first one ("seeing").
      if (shown || !e.running) listeners.forEach((l) => l(shown));
      return;
    }
    const n = cameraNotice(e);
    if (n) notices.post({ ...n, app: true });
  });
  return () => {
    stopSettings();
    sub.remove();
  };
}
