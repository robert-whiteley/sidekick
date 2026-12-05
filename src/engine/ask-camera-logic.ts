/**
 * Sidekick's own camera (the preview on the Ask screen), controlled by its buttons and by asking
 * ("switch to the wide camera", "zoom in 3x", "take a photo in 5 seconds"): the lens, zoom,
 * light, brightness, self-timer and what the shutter takes. The tool router picks the change
 * (camera, camera_setting, and the phone's torch while the camera is open); this works out the
 * new state and what to say, from what the phone's camera can do. Pure; tested in
 * __tests__/ask-camera-test.ts. The state itself and the phone calls are in ask-camera.ts.
 */

/** Which way the camera faces. */
export type Facing = 'back' | 'front';
/** The lens behind the view: the main one, the ultra-wide or the telephoto. */
export type Lens = 'main' | 'wide' | 'tele';
export type Flash = 'off' | 'on' | 'auto';
/** What the shutter takes. */
export type ShotKind = 'photo' | 'video';

export type CameraSetup = {
  facing: Facing;
  lens: Lens;
  /** Zoom on top of the lens (1 = the lens's own view). */
  zoom: number;
  torch: boolean;
  flash: Flash;
  /** Brightness in steps from the camera's own choice (0), each a third of the range. */
  exposure: number;
  /** Seconds the shutter waits (0 = at once). */
  timer: number;
  shot: ShotKind;
};

export const DEFAULT_SETUP: CameraSetup = {
  facing: 'back',
  lens: 'main',
  zoom: 1,
  torch: false,
  flash: 'off',
  exposure: 0,
  timer: 0,
  shot: 'photo',
};

/**
 * What this phone's camera can do, as the phone reports it for the side now facing
 * (askCameraInfo). On Android the lenses are one camera's zoom range (below 1× is the
 * ultra-wide, [teleZoom] where the telephoto takes over); on iPhone each is a camera of its own.
 */
export type CameraAbilities = {
  /** Lenses on the back; the front has only its main one. */
  lenses: Lens[];
  /** Zoom range on top of the lens now chosen. */
  minZoom: number;
  maxZoom: number;
  torch: boolean;
  /** Whether brightness can be changed, and a point be focused on. */
  exposure: boolean;
  focus: boolean;
};

/** Until the phone has said what it can do: the main lens, no zoom past what any phone has. */
export const BASIC_ABILITIES: CameraAbilities = {
  lenses: ['main'],
  minZoom: 1,
  maxZoom: 1,
  torch: true,
  exposure: false,
  focus: false,
};

/** The longest clip one shutter press records, and the default when none is asked. */
export const MAX_CLIP_S = 30;
export const DEFAULT_CLIP_S = 10;
/** The longest self-timer. */
export const MAX_TIMER_S = 30;
/** Brightness steps either side of the camera's own choice. */
export const EXPOSURE_STEPS = 3;

/** What was asked for; any mix. */
export type CameraAsk = {
  /** A side, a lens, or the other side. `macro`: the closest-focusing lens there is. */
  lens?: 'front' | 'back' | 'flip' | 'wide' | 'tele' | 'main' | 'macro';
  /** A factor ("3" for 3×), or a step in or out, or back to 1×. */
  zoom?: number | 'in' | 'out' | 'reset';
  torch?: boolean;
  flash?: Flash;
  exposure?: 'brighter' | 'darker' | 'normal';
  /** Self-timer seconds (0 = off). */
  timer?: number;
};

const LENS_NAME: Record<Lens, string> = {
  main: 'main',
  wide: 'wide',
  tele: 'telephoto',
};

const round1 = (n: number) => Math.round(n * 10) / 10;
/** "3×", "0.5×", "2.5×". */
export const zoomLabel = (z: number) => `${round1(z)}×`;

/** [zoom] kept inside what the lens can do. */
export function clampZoom(zoom: number, can: CameraAbilities): number {
  if (!Number.isFinite(zoom)) return 1;
  return round1(Math.min(can.maxZoom, Math.max(can.minZoom, zoom)));
}

/** One "zoom in" / "zoom out": twice or half, as the lens buttons of a camera app step. */
function stepZoom(zoom: number, dir: 'in' | 'out'): number {
  return dir === 'in' ? zoom * 2 : zoom / 2;
}

/**
 * The setup after a change and what to say. [can]: what the camera reports now (null while it
 * is closed: the lens and zoom asked for are kept and checked when it opens, [settle]).
 */
export function planCamera(
  cur: CameraSetup,
  can: CameraAbilities | null,
  ask: CameraAsk,
): { setup: CameraSetup; reply: string } | null {
  const next = { ...cur };
  const said: string[] = [];

  if (ask.lens) {
    if (ask.lens === 'front' || ask.lens === 'back' || ask.lens === 'flip') {
      const facing: Facing =
        ask.lens === 'flip' ? (cur.facing === 'back' ? 'front' : 'back') : ask.lens;
      said.push(
        facing === cur.facing && cur.lens === 'main'
          ? `Already using the ${facing} camera.`
          : `Using the ${facing} camera.`,
      );
      next.facing = facing;
      next.lens = 'main';
      next.zoom = 1;
      // The front has no light of its own.
      if (facing === 'front') next.torch = false;
    } else {
      // A lens is on the back.
      const macro = ask.lens === 'macro';
      const lens: Lens = ask.lens === 'macro' ? 'wide' : ask.lens;
      if (can && !can.lenses.includes(lens) && cur.facing === 'back') {
        said.push(
          macro
            ? 'This phone gives apps no macro camera. Move closer and tap the picture to focus.'
            : `This phone gives apps no ${LENS_NAME[lens]} camera.`,
        );
      } else {
        next.facing = 'back';
        next.lens = lens;
        next.zoom = 1;
        said.push(
          macro
            ? 'No separate macro camera here: using the wide camera, which focuses closest.'
            : lens === cur.lens && cur.facing === 'back'
              ? `Already using the ${LENS_NAME[lens]} camera.`
              : `Using the ${LENS_NAME[lens]} camera.`,
        );
      }
    }
  }

  if (ask.zoom !== undefined) {
    const want =
      ask.zoom === 'reset'
        ? 1
        : ask.zoom === 'in' || ask.zoom === 'out'
          ? stepZoom(next.zoom, ask.zoom)
          : ask.zoom;
    if (typeof want === 'number' && Number.isFinite(want) && want > 0) {
      const zoom = can ? clampZoom(want, can) : round1(want);
      const short = can && Math.abs(zoom - want) > 0.05;
      next.zoom = zoom;
      said.push(
        short ? `Zoom ${zoomLabel(zoom)}, as far as this lens goes.` : `Zoom ${zoomLabel(zoom)}.`,
      );
    }
  }

  if (ask.torch !== undefined) {
    if (ask.torch && next.facing === 'front') said.push('The front camera has no light.');
    else if (ask.torch && can && !can.torch) said.push('This camera has no light.');
    else {
      next.torch = ask.torch;
      said.push(ask.torch ? 'Light on.' : 'Light off.');
    }
  }

  if (ask.flash) {
    next.flash = ask.flash;
    said.push(
      ask.flash === 'auto'
        ? 'Flash when it is dark.'
        : ask.flash === 'on'
          ? 'Flash on.'
          : 'Flash off.',
    );
  }

  if (ask.exposure) {
    if (can && !can.exposure) said.push("This camera's brightness can't be changed.");
    else {
      const step = ask.exposure === 'normal' ? -cur.exposure : ask.exposure === 'brighter' ? 1 : -1;
      const exposure = Math.min(EXPOSURE_STEPS, Math.max(-EXPOSURE_STEPS, cur.exposure + step));
      if (exposure === cur.exposure && ask.exposure !== 'normal')
        said.push(
          ask.exposure === 'brighter'
            ? 'Already as bright as it goes.'
            : 'Already as dark as it goes.',
        );
      else {
        next.exposure = exposure;
        said.push(
          exposure === 0
            ? 'Brightness back to normal.'
            : `Picture ${exposure > 0 ? 'brighter' : 'darker'}.`,
        );
      }
    }
  }

  if (ask.timer !== undefined && Number.isFinite(ask.timer)) {
    const timer = Math.min(MAX_TIMER_S, Math.max(0, Math.round(ask.timer)));
    next.timer = timer;
    said.push(timer ? `Self-timer ${timer} seconds.` : 'Self-timer off.');
  }

  if (!said.length) return null;
  return { setup: next, reply: said.join(' ') };
}

/**
 * A setup made to fit what the camera turned out to have when it opened: a lens it lacks
 * becomes the main one, zoom is kept in range, the light goes off where there is none.
 */
export function settle(setup: CameraSetup, can: CameraAbilities): CameraSetup {
  const lens = setup.facing === 'front' || !can.lenses.includes(setup.lens) ? 'main' : setup.lens;
  return {
    ...setup,
    lens,
    zoom: clampZoom(setup.zoom, can),
    torch: setup.torch && can.torch && setup.facing === 'back',
    exposure: can.exposure ? setup.exposure : 0,
  };
}

/** The zoom buttons under the preview, as a camera app shows them: each lens, then 2×. */
export function zoomStops(
  setup: CameraSetup,
  can: CameraAbilities,
): { label: string; lens: Lens; zoom: number; on: boolean }[] {
  if (setup.facing === 'front') return [];
  const stops: { label: string; lens: Lens; zoom: number }[] = [];
  if (can.lenses.includes('wide')) stops.push({ label: 'Wide', lens: 'wide', zoom: 1 });
  stops.push({ label: '1×', lens: 'main', zoom: 1 });
  if (can.lenses.includes('tele')) stops.push({ label: 'Tele', lens: 'tele', zoom: 1 });
  else if (can.maxZoom >= 2 && setup.lens === 'main')
    stops.push({ label: '2×', lens: 'main', zoom: 2 });
  if (stops.length < 2) return [];
  return stops.map((s) => ({
    ...s,
    on: s.lens === setup.lens && Math.abs(s.zoom - setup.zoom) < 0.05,
  }));
}

/** The zoom while two fingers pinch: the zoom when they touched, times how far they spread. */
export function pinchZoom(startZoom: number, startGap: number, gap: number, can: CameraAbilities) {
  if (!(startGap > 0) || !(gap > 0)) return clampZoom(startZoom, can);
  return clampZoom(startZoom * (gap / startGap), can);
}

/** A clip's length asked for, kept within what one press records. */
export function clipSeconds(asked: number | undefined): number {
  if (asked === undefined || !Number.isFinite(asked) || asked <= 0) return DEFAULT_CLIP_S;
  return Math.min(MAX_CLIP_S, Math.max(2, Math.round(asked)));
}

/** The countdown shown while the self-timer runs: 3, 2, 1. */
export function countdown(timer: number, elapsedMs: number): number {
  return Math.max(0, Math.ceil(timer - elapsedMs / 1000));
}

/** The router's zoom argument: a number ("3", "3x", 2.5) or a direction. */
export function zoomAsk(v: unknown): CameraAsk['zoom'] | undefined {
  if (typeof v === 'number') return Number.isFinite(v) && v > 0 ? v : undefined;
  if (typeof v !== 'string') return undefined;
  const t = v.trim().toLowerCase();
  if (t === 'in' || t === 'out' || t === 'reset') return t;
  const n = parseFloat(t);
  return Number.isFinite(n) && n > 0 ? n : undefined;
}

/** The saved side and back lens as the live camera's one lens name (CaptureConfig.kt). */
export function liveLens(s: {
  cameraLens: Facing;
  cameraBackLens?: Lens;
}): 'back' | 'front' | 'wide' | 'tele' {
  if (s.cameraLens === 'front') return 'front';
  return s.cameraBackLens === 'wide' || s.cameraBackLens === 'tele' ? s.cameraBackLens : 'back';
}

/** iPhone's name for each lens, as expo-camera's `selectedLens` takes it. */
export const IPHONE_LENS: Record<Lens, string> = {
  main: 'AVCaptureDeviceTypeBuiltInWideAngleCamera',
  wide: 'AVCaptureDeviceTypeBuiltInUltraWideCamera',
  tele: 'AVCaptureDeviceTypeBuiltInTelephotoCamera',
};

/** A shot asked for: what the shutter takes, after how long, and a clip's length. */
export type ShotAsk = { kind: ShotKind; timer?: number; seconds?: number };

/** The flash button steps round: off, when dark, on. */
export const nextFlash = (f: Flash): Flash => (f === 'off' ? 'auto' : f === 'auto' ? 'on' : 'off');

/** The self-timer button steps round: off, 3, 10 seconds. */
export const nextTimer = (t: number): number => (t <= 0 ? 3 : t < 10 ? 10 : 0);

/** A filmed clip's name in the chat: "Clip 5 Dec 14.03.mp4". */
export function clipName(at: Date): string {
  const month = at.toLocaleString('en-GB', { month: 'short' });
  const two = (n: number) => String(n).padStart(2, '0');
  return `Clip ${at.getDate()} ${month} ${two(at.getHours())}.${two(at.getMinutes())}.mp4`;
}

/** The router's camera_setting arguments as a change to the camera (lens, zoom, flash, brightness, timer). */
export function cameraAskFor(a: Record<string, unknown>): CameraAsk {
  const word = (v: unknown) => (typeof v === 'string' ? v.trim().toLowerCase() : '');
  const ask: CameraAsk = {};
  const lens = word(a.lens);
  if (['front', 'back', 'flip', 'main', 'wide', 'tele', 'macro'].includes(lens))
    ask.lens = lens as CameraAsk['lens'];
  const zoom = zoomAsk(a.zoom);
  if (zoom !== undefined) ask.zoom = zoom;
  const flash = word(a.flash);
  if (flash === 'on' || flash === 'off' || flash === 'auto') ask.flash = flash;
  const brightness = word(a.brightness);
  if (brightness === 'brighter' || brightness === 'darker' || brightness === 'normal')
    ask.exposure = brightness;
  if (typeof a.timer === 'number' && Number.isFinite(a.timer)) ask.timer = a.timer;
  return ask;
}
