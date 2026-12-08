/**
 * Reads a video link in the hidden on-phone player (native VideoPlayer, Android WebView and iPhone
 * WKWebView), without downloading the video: its captions (the ladder in ladder.ts), a few
 * pictures, and, for a video with no captions, its sound. The page only ever answers when asked:
 * this file starts it, runs one of the fixed steps in player-script.ts, reads back what the page
 * queued, and stops it. Nothing the user has goes to the page: only the video's own address, a
 * fixed generic browser name, step names and times.
 */
import { Platform } from 'react-native';

import { errorLabel } from '@/engine/log';
import SidekickNative from '../../modules/sidekick-native';
import type { Cue } from './captions';
import { captionLadder, type CaptionResult } from './ladder';
import { PLAYER_SCRIPT, type PlayerEvent, type PlayerStep } from './player-script';
import { sampleTimes } from './timeline';
import { RENDER_USER_AGENT } from '@/web/render';

export const PLAYER_LIMITS = {
  /** The whole read may take this long (the ingestion budget); the page is destroyed then. */
  totalMs: 6 * 60_000,
  /** The player gets this long to be ready. */
  readyMs: 25_000,
  /** Captions through the player's own request. */
  captionMs: 14_000,
  /** No pictures for a video longer than this (captions only). */
  framesMaxSeconds: 3 * 3600,
  /** No spoken-word capture for a video longer than this: it plays at twice the speed. */
  audioMaxSeconds: 20 * 60,
  /** Pictures taken: at most this many, at least this far apart. */
  maxFrames: 12,
  everyMs: 15_000,
  /** The pictures pass is given this long. */
  framesMs: 70_000,
} as const;

/** Why a video could not be read, for the answer to say plainly. */
export type VideoWhy = 'no-player' | 'live' | 'consent' | 'signin' | 'unavailable' | 'timeout';

export type VideoRead =
  | {
      ok: true;
      title: string;
      author: string;
      seconds: number;
      captions: CaptionResult;
      frames: { t: number; path: string }[];
      /** The video's sound as a 16 kHz mono WAV, when it had no captions and the sound could be had. */
      audio?: { path: string; seconds: number };
    }
  | { ok: false; why: VideoWhy };

export const videoProblem = (why: VideoWhy): string =>
  ({
    'no-player': "This phone can't open the video here, so I could only read the page.",
    live: "That's a live stream: I can't read it until it has ended.",
    consent: 'The video site asked for a cookie choice I could not answer, so I could not read it.',
    signin:
      'The video needs a sign-in (an age limit, members only or private), so I could not read it.',
    unavailable: 'The video is not available (removed, blocked here or private).',
    timeout: 'The video took too long to open, so I could not read it.',
  })[why];

export type PlayerNative = {
  videoPlayerStart?: (url: string, ua: string, script: string, ms: number) => Promise<boolean>;
  videoPlayerStep?: (name: string, args: string) => boolean;
  videoPlayerPoll?: () => Promise<string>;
  videoPlayerStop?: () => void;
};

export type PlayerDeps = {
  native: PlayerNative;
  userAgent: string;
  sleep: (ms: number) => Promise<void>;
  now: () => number;
  /** Writes bytes to a new cache file and returns its path. */
  save: (name: string, bytes: Uint8Array) => string | null;
};

export const canPlay = (n: PlayerNative = SidekickNative as PlayerNative) =>
  typeof n.videoPlayerStart === 'function' && typeof n.videoPlayerPoll === 'function';

const b64 = (s: string): Uint8Array => {
  const bin = atob(s);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
};

/** 16 kHz mono 16-bit PCM as a WAV file. */
export function wavOf(pcm: Uint8Array[]): Uint8Array {
  const n = pcm.reduce((a, p) => a + p.length, 0);
  const out = new Uint8Array(44 + n);
  const v = new DataView(out.buffer);
  const tag = (o: number, s: string) => [...s].forEach((c, i) => (out[o + i] = c.charCodeAt(0)));
  tag(0, 'RIFF');
  v.setUint32(4, 36 + n, true);
  tag(8, 'WAVEfmt ');
  v.setUint32(16, 16, true);
  v.setUint16(20, 1, true);
  v.setUint16(22, 1, true);
  v.setUint32(24, 16000, true);
  v.setUint32(28, 32000, true);
  v.setUint16(32, 2, true);
  v.setUint16(34, 16, true);
  tag(36, 'data');
  v.setUint32(40, n, true);
  let o = 44;
  for (const p of pcm) {
    out.set(p, o);
    o += p.length;
  }
  return out;
}

class Page {
  events: PlayerEvent[] = [];
  constructor(
    private d: PlayerDeps,
    private deadline: number,
    private cancelled: () => boolean = () => false,
  ) {}

  step(name: PlayerStep, args = ''): boolean {
    return this.d.native.videoPlayerStep?.(name, args) ?? false;
  }

  async pump(): Promise<void> {
    try {
      const got = JSON.parse((await this.d.native.videoPlayerPoll?.()) ?? '[]') as PlayerEvent[];
      if (Array.isArray(got)) this.events.push(...got);
    } catch {
      // A bad batch is nothing.
    }
  }

  /** The first not-yet-taken event of one of [kinds] within [ms], or null. */
  async next<K extends PlayerEvent['k']>(
    kinds: K | K[],
    ms: number,
  ): Promise<Extract<PlayerEvent, { k: K }> | null> {
    const want = (Array.isArray(kinds) ? kinds : [kinds]) as string[];
    const until = Math.min(this.d.now() + ms, this.deadline);
    for (;;) {
      const i = this.events.findIndex((e) => want.includes(e.k));
      if (i >= 0) return this.events.splice(i, 1)[0] as Extract<PlayerEvent, { k: K }>;
      if (this.d.now() >= until || this.cancelled()) return null;
      await this.pump();
      if (!this.events.some((e) => want.includes(e.k))) await this.d.sleep(400);
    }
  }
}

/**
 * Opens [url] in the player and reads its captions, pictures and (with none) sound. Always stops
 * the player. [onStatus] gets short plain lines for the chat.
 */
export async function readInPlayer(
  url: string,
  onStatus: (line: string) => void,
  d: PlayerDeps,
  want: {
    captions: boolean;
    frames: boolean;
    audio: boolean;
    /** True once the person pressed Stop on the row: every wait ends and the read gives up. */
    cancelled?: () => boolean;
    /** How far along the read is, 0 to 1, for the row under the camera. */
    onProgress?: (fraction: number) => void;
  } = {
    captions: true,
    frames: true,
    audio: true,
  },
): Promise<VideoRead> {
  const stopped = () => want.cancelled?.() ?? false;
  const t0 = d.now();
  const n = d.native;
  if (!canPlay(n)) return { ok: false, why: 'no-player' };
  try {
    onStatus('Opening the video…');
    const started = await n.videoPlayerStart!(
      url,
      d.userAgent,
      PLAYER_SCRIPT,
      PLAYER_LIMITS.totalMs,
    );
    console.log(`[video] player ${started ? 'open' : 'refused'} in ${d.now() - t0} ms`);
    if (!started) return { ok: false, why: 'no-player' };
    const page = new Page(d, t0 + PLAYER_LIMITS.totalMs, stopped);

    // Ready: the page's own details are in and the player exists (a consent page answered once).
    let meta: Extract<PlayerEvent, { k: 'meta' }> | null = null;
    let answered = false;
    while (d.now() - t0 < PLAYER_LIMITS.readyMs && !stopped()) {
      page.step('meta');
      const m = await page.next('meta', 2500);
      if (m?.consent && !answered) {
        answered = true;
        page.step('consent');
        await d.sleep(2500);
        continue;
      }
      if (m?.consent) return { ok: false, why: 'consent' };
      if (m && (m.ready || (m.status && m.status !== 'OK'))) {
        meta = m;
        break;
      }
      await d.sleep(600);
    }
    if (!meta) return { ok: false, why: 'timeout' };
    want.onProgress?.(0.1);
    if (meta.live) return { ok: false, why: 'live' };
    if (meta.status === 'LOGIN_REQUIRED') return { ok: false, why: 'signin' };
    if (meta.status && meta.status !== 'OK') return { ok: false, why: 'unavailable' };

    onStatus('Reading the captions…');
    const captions = await captionLadder(
      !want.captions
        ? []
        : [
            {
              name: 'player',
              run: async () => {
                page.step('captions');
                const c = await page.next('captions', PLAYER_LIMITS.captionMs);
                return c?.ok ? (c.body ?? '') : '';
              },
            },
            {
              name: 'transcript',
              run: async () => {
                page.step('transcript');
                const c = await page.next('transcript', 8000);
                return c?.ok ? (c.body ?? '') : '';
              },
            },
          ],
    );

    want.onProgress?.(0.3);
    if (stopped()) return { ok: false, why: 'timeout' };
    const frames: { t: number; path: string }[] = [];
    if (want.frames && meta.seconds > 0 && meta.seconds <= PLAYER_LIMITS.framesMaxSeconds) {
      const times = sampleTimes(
        meta.seconds * 1000,
        PLAYER_LIMITS.everyMs,
        PLAYER_LIMITS.maxFrames,
      ).map((ms) => Math.round(ms / 1000));
      const f0 = d.now();
      page.step('frames', JSON.stringify(times));
      while (d.now() - f0 < PLAYER_LIMITS.framesMs) {
        const f = await page.next(['frame', 'framesDone'], 9000);
        if (!f) break;
        if (f.k === 'framesDone') break;
        const saved = d.save(`v${d.now()}-${f.t}.jpg`, b64(f.jpg));
        if (saved) frames.push({ t: f.t, path: saved });
        onStatus(`Looking at the video (${frames.length} of ${times.length})…`);
        want.onProgress?.(0.3 + 0.5 * Math.min(1, frames.length / times.length));
        if (frames.length >= times.length || stopped()) break;
        // A picture the page could not draw ends the pass: the rest would fail the same way.
        if (page.events.some((e) => e.k === 'frameError')) break;
      }
      console.log(`[video] frames ${frames.length} in ${d.now() - f0} ms`);
    }

    let audio: { path: string; seconds: number } | undefined;
    if (stopped()) return { ok: false, why: 'timeout' };
    want.onProgress?.(0.8);
    if (
      want.audio &&
      want.captions &&
      !captions.cues.length &&
      meta.seconds > 0 &&
      meta.seconds <= PLAYER_LIMITS.audioMaxSeconds
    ) {
      audio = await captureAudio(page, meta.seconds, d, onStatus);
    }
    console.log(`[video] player done in ${d.now() - t0} ms`);
    return {
      ok: true,
      title: meta.title,
      author: meta.author,
      seconds: meta.seconds,
      captions,
      frames,
      audio,
    };
  } catch (e) {
    console.log(`[video] player failed: ${errorLabel(e)}`);
    return { ok: false, why: 'timeout' };
  } finally {
    try {
      n.videoPlayerStop?.();
    } catch {
      // Already gone.
    }
  }
}

/** The video's sound, played muted at twice the speed and caught as 16 kHz PCM, as a WAV file. */
async function captureAudio(
  page: Page,
  seconds: number,
  d: PlayerDeps,
  onStatus: (line: string) => void,
): Promise<{ path: string; seconds: number } | undefined> {
  const pcm: Uint8Array[] = [];
  let got = 0;
  const a0 = d.now();
  page.step('audio', '0');
  const limit = (seconds / 2) * 1000 + 30_000;
  while (d.now() - a0 < limit && got < seconds - 1) {
    const e = await page.next(['audio', 'audioError'], 6000);
    if (!e) break;
    if (e.k === 'audioError') break;
    const bytes = b64(e.pcm);
    pcm.push(bytes);
    got = e.at + bytes.length / 32000;
    onStatus(`Listening to the video (${Math.min(100, Math.round((got / seconds) * 100))}%)…`);
  }
  page.step('stopAudio');
  console.log(`[video] audio ${Math.round(got)} s in ${d.now() - a0} ms`);
  if (got < Math.min(5, seconds / 2)) return undefined;
  const path = d.save(`v${d.now()}.wav`, wavOf(pcm));
  return path ? { path, seconds: got } : undefined;
}

/** The player's dependencies on a phone. */
export async function phoneDeps(): Promise<PlayerDeps> {
  // Loaded when a video is read (the file API is not needed anywhere else here).
  const { Directory, File, Paths } =
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    require('expo-file-system') as typeof import('expo-file-system');
  const dir = new Directory(Paths.cache, 'video-player');
  return {
    native: SidekickNative as PlayerNative,
    userAgent: Platform.OS === 'ios' ? RENDER_USER_AGENT.ios : RENDER_USER_AGENT.android,
    sleep: (ms) => new Promise((r) => setTimeout(r, ms)),
    now: Date.now,
    save: (name, bytes) => {
      try {
        if (!dir.exists) dir.create({ intermediates: true });
        const f = new File(dir, name);
        f.create();
        f.writeSync(bytes);
        return f.uri.replace(/^file:\/\//, '');
      } catch {
        return null;
      }
    },
  };
}

export type { Cue };
