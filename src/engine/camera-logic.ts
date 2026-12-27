import type { CameraConfig, CameraEvent } from '../../modules/sidekick-native';
import type { Tuning } from './device-profile';
import type { Notice } from './notices';

/** Video height per image-detail level. */
const HEIGHT = { low: 480, medium: 720, high: 1080 } as const;

/**
 * The low-power profile (live-video plan 2.1 #6): 480p at 600 kbit/s is about 0.27 GB an hour
 * (storage.ts VIDEO_BYTES_PER_HOUR '480p'), and at most one frame looked at a second.
 */
export const LOW_POWER = { videoHeight: 480, videoBitrate: 600_000, maxSampleFps: 1 } as const;

/** The live camera's settings from the values in force (Recommended unless changed). */
export function cameraConfigFor(
  t: Pick<Tuning, 'fps' | 'imageDetail' | 'videoKeepHours'>,
  whileLocked = true,
  lens: 'back' | 'front' | 'wide' | 'tele' = 'back',
  zoom = 1,
  lowPower = false,
) {
  const base = {
    source: 'auto',
    lens,
    zoom,
    sampleFps: t.fps,
    videoHeight: HEIGHT[t.imageDetail],
    keepVideoHours: t.videoKeepHours,
    whileLocked,
  } satisfies CameraConfig;
  if (!lowPower) return base;
  return {
    ...base,
    sampleFps: Math.min(t.fps, LOW_POWER.maxSampleFps),
    videoHeight: Math.min(base.videoHeight, LOW_POWER.videoHeight),
    videoBitrate: LOW_POWER.videoBitrate,
    lowPower: true,
  } satisfies CameraConfig;
}

/**
 * The iPhone's live camera (LiveCamera.swift): two frames a second, about 1,000 px on the long
 * side (what the chat model reads from a photo), the four newest on hand for "what do you see?".
 * No video; the keyframes it keeps while in front become memories ([keepFrames]: not off the
 * record). The rest of the settings do not apply.
 */
export function iphoneCameraConfig(lens: 'back' | 'front' = 'back', keepFrames = true) {
  return {
    source: 'phone',
    lens,
    sampleFps: 2,
    keyframeEdge: 1024,
    liveFrames: 4,
    keepFrames,
  } satisfies CameraConfig;
}

/**
 * The frame to hand the camera watches next: the newest one, unless it was handed over already
 * ([lastAt]) or there is none (Live off, the app was in the background).
 */
export function nextWatchFrame<T extends { at: number }>(latest: T[], lastAt: number): T | null {
  const f = latest.at(-1);
  return f && f.at > lastAt ? f : null;
}

/**
 * A frame changed less than this from the one before it is the same scene (the mean difference of
 * the brightness grids, times 5, as Android's motion: IndexPace.SAME_SCENE).
 */
export const SAME_SCENE = 0.02;
/** A scene that stays the same is still handed to the watches this often. */
export const REFEED_MS = 10_000;

/** How much the scene changed between two brightness grids (0..1); null when they can't be compared. */
export function sceneMotion(a: number[] | undefined, b: number[] | undefined): number | null {
  if (!a || !b || !a.length || a.length !== b.length) return null;
  let sum = 0;
  for (let i = 0; i < a.length; i++) sum += Math.abs(a[i] - b[i]);
  return Math.min(1, (sum / a.length) * 5);
}

/**
 * Whether [f] can be left out of the watches: the same scene as the frame handed over last, which
 * was handed over less than [REFEED_MS] ago. Reading a picture's vector takes the phone seconds, and
 * an unchanged picture has nothing new for a watch. A frame that can't be compared is never left out.
 */
export function unchangedSinceFed(
  f: { at: number; sig?: number[] },
  last: { at: number; sig?: number[] } | null,
): boolean {
  if (!last || f.at - last.at >= REFEED_MS) return false;
  const m = sceneMotion(last.sig, f.sig);
  return m != null && m < SAME_SCENE;
}

/**
 * Whether a start really took: the service can refuse the camera when asked from the background
 * (Android 14+, e.g. by voice with the phone locked), and then shows "Tap to turn it back on".
 */
export function cameraStartTook(
  accepted: boolean,
  runningNow: boolean,
  appActive: boolean,
): boolean {
  if (!accepted) return false;
  return runningNow || appActive;
}

/**
 * Whether the camera is shown (and said) as on. On Android the start and the camera opening are
 * apart: the first Live switch-on on a Pixel 5 said "Live camera on" while the device stayed
 * closed. So on only once a frame came ([seeing], or frames already seen); iPhone as before.
 */
export function liveShown(
  e: { running: boolean; seeing?: boolean },
  framesSeen: number,
  android: boolean,
): boolean {
  if (!e.running) return false;
  if (!android) return true;
  return !!e.seeing || framesSeen > 0;
}

const rate = (fps: number) =>
  fps >= 1
    ? `${Math.round(fps * 10) / 10} frame${fps === 1 ? '' : 's'} a second`
    : `1 frame every ${Math.round(1 / fps)} seconds`;

const WHY = {
  heat: 'Phone is hot',
  battery: 'Battery is low',
  memory: 'Phone memory is low',
} as const;

type NoticeDraft = Omit<Notice, 'at'>;

/** A camera event in plain words for the chat; null when there is nothing to say. */
export function cameraNotice(e: CameraEvent): NoticeDraft | null {
  if (e.kind === 'throttle') {
    if (e.reason == null)
      return { key: 'camera-throttle', kind: 'info', text: 'Camera back to normal speed.' };
    const why = WHY[e.reason];
    if (e.paused)
      return {
        key: 'camera-throttle',
        kind: 'info',
        text: `${why}: camera paused for now. It carries on by itself.`,
      };
    const video = e.videoTo === 0 && e.videoFrom > 0 ? ', video recording paused' : '';
    return {
      key: 'camera-throttle',
      kind: 'info',
      text: `${why}: camera slowed to ${rate(e.to)}${video}.`,
    };
  }
  if (e.kind === 'lost') {
    // Tried again a few times and still not opened (LiveCapture.openFailed).
    if (e.reason.startsWith('open failed'))
      return {
        key: 'camera-lost',
        kind: 'info',
        text: 'The live camera could not start: the camera is in use by another app or not available. Seeing is off; try again in a moment.',
      };
    return {
      key: 'camera-lost',
      kind: 'info',
      text:
        e.fallback !== 'phone'
          ? 'Live camera stopped: the camera is in use by something else or was closed.'
          : e.reason === 'usb no picture'
            ? 'The USB camera sends no picture (check its plug): switched to the phone camera.'
            : 'Camera unplugged: switched to the phone camera.',
    };
  }
  return null;
}
