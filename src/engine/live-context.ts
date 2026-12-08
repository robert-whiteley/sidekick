import { Platform } from 'react-native';

import SidekickNative from '../../modules/sidekick-native';
import { liveCameraOn } from './live-camera';
import { errorLabel } from './log';
import { currentTuning } from './device-profile';
import { getSettings } from './settings';
import { liveTranscript } from './live-transcript';
import {
  heardAround,
  linesAround,
  markAlive,
  pickWakeFrames,
  type HeardLine,
  type TimedFrame,
} from './live-context-logic';
import { labelFor } from '@/memory/people-logic';
import { listSpeakers } from '@/memory/store';

/**
 * The live camera's view at the moment a question is asked. `markAsk` is called when the wake
 * word is heard (or push-to-talk starts): it notes the time and fetches the pictures from then
 * while the owner is still speaking, so the answer does not wait on the camera after the
 * question ends. `askContext` hands those pictures, with the words said
 * around then, to the answer; `endAsk` drops them when the ask is over. Android only (iPhone has
 * no live camera memory).
 */

const android = Platform.OS === 'android';

export type LiveContext = {
  /** When the question was asked (ms). */
  at: number;
  /** Up to the tier's frame window, oldest first; paths on the phone. Empty: the camera is off. */
  frames: TimedFrame[];
  /** What was said within 30 s of it, kept lines only. */
  lines: HeardLine[];
  /** The same lines as a few prompt lines. */
  heard: string;
};

type Deps = {
  now: () => number;
  frameWindow: () => number;
  /** Frames near a time, from the recorder's ring (or its keyframes). */
  framesNear: (at: number, n: number) => Promise<TimedFrame[]>;
  /** The running camera's newest frames now (a typed question: what is in view when Send is pressed). */
  framesNow: (n: number) => Promise<TimedFrame[]>;
  /** Tell the recorder to keep the sharp frame at this time (when it can). */
  mark: (at: number) => void;
  lines: () => Parameters<typeof linesAround>[0];
  speaker: (l: { isOwner: boolean; speakerId: number | null }) => Promise<string | null>;
};

type Native = {
  cameraMarkWake?: (atMs: number) => void;
  cameraFramesAt?: (atMs: number, n: number) => Promise<TimedFrame[]> | TimedFrame[];
};

const defaults: Deps = {
  now: () => Date.now(),
  frameWindow: () => getSettings().frameWindow ?? currentTuning().frameWindow,
  framesNear: async (at, n) => {
    // Camera off: its keyframes are old, and a question is not about them.
    if (!android || !liveCameraOn()) return [];
    const native = SidekickNative as unknown as Native;
    // The recorder's own ring buffer, where this build has one.
    if (typeof native.cameraFramesAt === 'function') {
      const r = await native.cameraFramesAt(at, n);
      if (r?.length) return r;
    }
    // Else its keyframes around that time: up to 2n, each side, a second apart.
    const near = await SidekickNative.cameraFramesAround(at, n * 2, 1_000);
    if (near.length) return near;
    return SidekickNative.cameraLatestFrames(n);
  },
  framesNow: async (n) => {
    if (!android || !liveCameraOn()) return [];
    return SidekickNative.cameraLatestFrames(n);
  },
  mark: (at) => {
    const native = SidekickNative as unknown as Native;
    if (android && typeof native.cameraMarkWake === 'function') native.cameraMarkWake(at);
  },
  lines: () => liveTranscript.all,
  speaker: async (l) => {
    if (l.isOwner) return 'You';
    if (l.speakerId == null) return null;
    const people = new Map((await listSpeakers()).map((p) => [p.id, p]));
    return labelFor(l.speakerId, people, 'Someone');
  },
};

type Mark = { at: number; frames: Promise<TimedFrame[]> };
let current: Mark | null = null;

/** The question is being asked now: note the time and fetch the pictures from it. */
export function markAsk(at?: number, deps: Partial<Deps> = {}, typed = false): void {
  const d = { ...defaults, ...deps };
  const when = at ?? d.now();
  let frames: Promise<TimedFrame[]> = Promise.resolve([]);
  try {
    d.mark(when);
    const n = Math.max(1, d.frameWindow());
    // Spoken: the frames around the wake word, some of them still to come while the question is
    // said. Typed: the question is already written, so the camera's newest frames now; the frames
    // "around" the send were filled from older ones when none came after it, and a typed question
    // after a bare wake word missed PERMIT HOLDERS ONLY on screen (Pixel 5, feat-vid-media step
    // 13, 7 Dec).
    frames = (typed ? d.framesNow(n) : d.framesNear(when, n))
      .then((f) => pickWakeFrames(f, when, n))
      .catch((e) => {
        console.log(`[wake] frames failed: ${errorLabel(e)}`);
        return [];
      });
  } catch (e) {
    console.log(`[wake] mark failed: ${errorLabel(e)}`);
  }
  current = { at: when, frames };
}

/**
 * The pictures and words from when the question was asked; null when no ask is marked or the
 * mark is stale. Does not clear the mark: `endAsk` does.
 */
export async function askContext(deps: Partial<Deps> = {}): Promise<LiveContext | null> {
  const d = { ...defaults, ...deps };
  const m = current;
  if (!m || !markAlive(m.at, d.now())) return null;
  const frames = await m.frames;
  const raw = d.lines();
  const speakers = new Map<string, string | null>();
  for (const l of raw) {
    const k = `${l.isOwner}:${l.speakerId}`;
    if (!speakers.has(k) && Math.abs(l.at - m.at) <= 30_000)
      speakers.set(k, await d.speaker(l).catch(() => null));
  }
  const lines = linesAround(raw, m.at, (l) => speakers.get(`${l.isOwner}:${l.speakerId}`) ?? null);
  console.log(`[wake] ask context frames=${frames.length} lines=${lines.length}`);
  return { at: m.at, frames, lines, heard: heardAround(lines, m.at) };
}

/** The newest picture from when the question was asked, or null (then use the camera's newest). */
export async function askFramePath(deps: Partial<Deps> = {}): Promise<string | null> {
  const c = await askContext(deps);
  return c?.frames.at(-1)?.path ?? null;
}

/** The ask is over (answered, cancelled or failed): forget the mark. */
export function endAsk(): void {
  current = null;
}

/**
 * A typed question is sent now: an older mark (a wake word heard a while ago) is dropped and the
 * moment of sending is marked instead, so the answer looks at what the camera saw when Send was
 * pressed, not at whatever it sees after the sorter has run (seconds later on a slow phone).
 * With the live camera off there is nothing to mark.
 */
export function markTypedAsk(at?: number, deps: Partial<Deps> = {}): void {
  endAsk();
  if (android && !liveCameraOn()) return;
  markAsk(at, deps, true);
}

/** For tests. */
export const askMarkedAt = (): number | null => current?.at ?? null;
