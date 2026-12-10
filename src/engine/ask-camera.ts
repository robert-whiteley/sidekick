/**
 * Sidekick's own camera (the preview on the Ask screen): its state, the phone calls behind it,
 * and the changes asked for by voice or typing (ask-camera-logic.ts works them out). The side,
 * lens and zoom are saved settings, so the live camera films through the same ones; the light,
 * flash, brightness and self-timer last while the app runs.
 */
import SidekickNative from '../../modules/sidekick-native';
import { asSidekick } from './activity';
import {
  BASIC_ABILITIES,
  type CameraAbilities,
  type CameraAsk,
  type CameraSetup,
  clampZoom,
  DEFAULT_SETUP,
  EXPOSURE_STEPS,
  type Lens,
  planCamera,
  settle,
  type ShotAsk,
} from './ask-camera-logic';
import { errorLabel } from './log';
import { getSettings, updateSettings } from './settings';

export type AskCameraState = {
  setup: CameraSetup;
  /** What the camera said it can do; the basics until it has (and while it is closed). */
  can: CameraAbilities;
  /** The preview is showing. */
  open: boolean;
};

const saved = (): Pick<CameraSetup, 'facing' | 'lens' | 'zoom'> => {
  const s = getSettings();
  const facing = s.cameraLens === 'front' ? 'front' : 'back';
  return {
    facing,
    lens: facing === 'front' ? 'main' : (s.cameraBackLens ?? 'main'),
    zoom: facing === 'front' ? 1 : (s.cameraZoom ?? 1),
  };
};

/** A swapped lens is showing after about this long. */
const RESETTLE_MS = 700;

let state: AskCameraState | null = null;
const listeners = new Set<() => void>();
let shooter: ((ask: ShotAsk) => void) | null = null;

export function askCameraState(): AskCameraState {
  state ??= { setup: { ...DEFAULT_SETUP, ...saved() }, can: BASIC_ABILITIES, open: false };
  return state;
}

export function onAskCamera(l: () => void): () => void {
  listeners.add(l);
  return () => listeners.delete(l);
}

function set(next: Partial<AskCameraState>) {
  state = { ...askCameraState(), ...next };
  listeners.forEach((l) => l());
}

/** The side, lens and zoom kept for next time and for the live camera. */
function save(setup: CameraSetup) {
  const s = getSettings();
  const patch = {
    cameraLens: setup.facing,
    // The front has one lens: the back's choice stays for when it faces back again.
    ...(setup.facing === 'back' ? { cameraBackLens: setup.lens, cameraZoom: setup.zoom } : {}),
  };
  if (
    s.cameraLens === patch.cameraLens &&
    (patch.cameraBackLens ?? s.cameraBackLens) === s.cameraBackLens &&
    (patch.cameraZoom ?? s.cameraZoom) === s.cameraZoom
  )
    return;
  asSidekick(() => updateSettings(patch));
}

const front = (s: CameraSetup) => s.facing === 'front';

/** Zoom and brightness reach the camera here; the rest are the preview's own props. */
function apply(setup: CameraSetup) {
  if (!askCameraState().open) return;
  void SidekickNative.askCameraApply?.(
    front(setup),
    setup.lens,
    setup.zoom,
    setup.exposure,
    EXPOSURE_STEPS,
  )?.catch((e: unknown) => console.log(`[camera] not applied: ${errorLabel(e)}`));
}

/** Asks the phone what the camera now showing can do, and fits the setup to it. */
async function learn() {
  const before = askCameraState().setup;
  let can: CameraAbilities | null = null;
  try {
    const got = await SidekickNative.askCameraInfo?.(front(before), before.lens);
    if (got) can = { ...got, lenses: got.lenses as Lens[] };
  } catch (e) {
    console.log(`[camera] abilities unknown: ${errorLabel(e)}`);
  }
  const now = askCameraState();
  // Changed again while the phone was asked: that change asks for itself.
  if (!now.open || now.setup.facing !== before.facing || now.setup.lens !== before.lens) return;
  const setup = settle(now.setup, can ?? BASIC_ABILITIES);
  set({ can: can ?? BASIC_ABILITIES, setup });
  save(setup);
  apply(setup);
}

/**
 * The preview is ready (after it opened, and again after the side or lens changed): the camera
 * is asked what it can do and given the zoom and brightness.
 */
export function askCameraReady() {
  const s = askCameraState();
  const lit = torchAsked && torchAsked.on && Date.now() - torchAsked.at < TORCH_CARRY_MS;
  torchAsked = null;
  set({ open: true, setup: lit ? { ...s.setup, torch: s.setup.facing === 'back' } : s.setup });
  void learn();
}

/** The preview closed: the light goes out with it. */
export function askCameraClosed() {
  const s = askCameraState();
  set({ open: false, can: BASIC_ABILITIES, setup: { ...s.setup, torch: false } });
}

function put(setup: CameraSetup) {
  const before = askCameraState().setup;
  set({ setup });
  save(setup);
  // A new side or lens is a new camera: the preview reopens it and says when it is ready.
  if (setup.facing === before.facing && setup.lens === before.lens) apply(setup);
  // (iPhone swaps the lens without a new "ready": asked again once it has settled.)
  else if (askCameraState().open) setTimeout(() => void learn(), RESETTLE_MS);
}

/**
 * A change asked for by voice or typing, or by a button: done, and what to say. While the
 * camera is closed it is kept for when it opens. Null when nothing usable was asked.
 */
export function changeAskCamera(ask: CameraAsk): string | null {
  const s = askCameraState();
  const plan = planCamera(s.setup, s.open ? s.can : null, ask);
  if (!plan) return null;
  put(plan.setup);
  return plan.reply;
}

/** Zoom by fingers: no words. */
export function zoomAskCamera(zoom: number) {
  const s = askCameraState();
  const z = clampZoom(zoom, s.can);
  if (z !== s.setup.zoom) put({ ...s.setup, zoom: z });
}

/** A tap on the preview ([x], [y] from its top left, 0 to 1): focus and measure the light there. */
export function focusAskCamera(x: number, y: number) {
  const s = askCameraState();
  // A new spot is measured afresh: the brightness slider starts from the camera's own choice.
  if (s.setup.exposure !== 0) put({ ...s.setup, exposure: 0 });
  if (!s.open || !s.can.focus) return;
  void SidekickNative.askCameraFocus?.(front(s.setup), s.setup.lens, x, y)?.catch(() => false);
}

/** The brightness slider: [step] steps from the camera's own choice (-3 to 3). */
export function setAskExposure(step: number) {
  const s = askCameraState();
  const can = s.open ? s.can : null;
  if (can && !can.exposure) return;
  const exposure = Math.min(EXPOSURE_STEPS, Math.max(-EXPOSURE_STEPS, Math.round(step)));
  if (exposure !== s.setup.exposure) put({ ...s.setup, exposure });
}

/** The Ask screen takes the shots: it says how here while it is showing. */
export function setShooter(take: ((ask: ShotAsk) => void) | null) {
  shooter = take;
}

/** A photo or clip asked for by voice or typing; false when no camera screen can take it. */
export function takeShot(ask: ShotAsk): boolean {
  if (!shooter) return false;
  shooter(ask);
  return true;
}

/** For tests. */
export function resetAskCamera() {
  state = null;
  shooter = null;
  torchAsked = null;
  listeners.clear();
}

/** What the shutter takes: a photo or a short video (the button on the preview). */
export function setAskShot(shot: CameraSetup['shot']) {
  set({ setup: { ...askCameraState().setup, shot } });
}

/** A torch asked for this long ago still counts for a camera opened now. */
const TORCH_CARRY_MS = 60_000;
let torchAsked: { on: boolean; at: number } | null = null;

/**
 * The phone's torch asked on or off ([on] null: the other way). With the preview open the camera
 * holds the light, so it is switched there and the reply comes back; otherwise null (the phone's
 * own torch is used), and the wish is kept for a camera opened straight after ("turn the torch
 * on and take a photo": opening the camera puts the phone's torch out).
 */
export function askCameraTorch(on: boolean | null): string | null {
  const s = askCameraState();
  if (!s.open) {
    torchAsked = on === null ? null : { on, at: Date.now() };
    return null;
  }
  return changeAskCamera({ torch: on ?? !s.setup.torch });
}
