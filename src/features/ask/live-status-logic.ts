/**
 * The small status under the live camera view: watching, paused or slowed down, which camera,
 * and whether a link video is being read. Pure; tested in __tests__/live-status-test.ts.
 */
import { t, tx } from '@/i18n';
import type { CameraStatus } from '../../../modules/sidekick-native/src/SidekickNative.types';

export type LiveState = 'watching' | 'paused' | 'slowed' | 'off';

export type LiveStatus = { state: LiveState; text: string };

type Input = Pick<
  CameraStatus,
  'running' | 'paused' | 'userPaused' | 'lockPaused' | 'reason' | 'videoBlockedForSpace'
> & { activeSource?: CameraStatus['activeSource'] };

/** Which camera the picture comes from, in words. */
export function cameraName(
  source: CameraStatus['activeSource'] | undefined,
  lens: 'front' | 'back' | string | undefined,
): string {
  if (source === 'usb') return t('USB camera');
  if (lens === 'front') return t('Front camera');
  if (lens && lens !== 'back')
    return t('{lens} camera', { lens: `${lens[0].toUpperCase()}${lens.slice(1)}` });
  return t('Back camera');
}

const SLOWED: Record<NonNullable<CameraStatus['reason']>, string> = {
  heat: tx('Slowed down: the phone is warm'),
  battery: tx('Slowed down to save battery'),
  memory: tx('Slowed down: the phone is short of memory'),
};

/** One line saying what the camera is doing, and a state for colouring the dot. */
export function liveStatus(s: Input, lens?: string): LiveStatus {
  if (!s.running) return { state: 'off', text: t('Camera memory is off') };
  const cam = cameraName(s.activeSource, lens);
  if (s.userPaused) return { state: 'paused', text: t('Paused. {cam} is not filming', { cam }) };
  if (s.lockPaused) return { state: 'paused', text: t('Paused while the phone is locked') };
  if (s.paused) return { state: 'paused', text: t('Paused. {cam} is not filming', { cam }) };
  if (s.reason)
    return { state: 'slowed', text: t('{reason}. {cam}', { reason: t(SLOWED[s.reason]), cam }) };
  if (s.videoBlockedForSpace)
    return { state: 'slowed', text: t('Not keeping video: storage is low. {cam}', { cam }) };
  return { state: 'watching', text: t('Watching. {cam}', { cam }) };
}

/** A link video being read: what the row under the camera says. */
export type ReadingVideo = { id: number; title?: string; progress?: number };

export function readingText(v: ReadingVideo): string {
  const name = v.title?.trim() ? `“${v.title.trim().slice(0, 48)}”` : t('a video link');
  if (v.progress == null) return t('Reading {name}…', { name });
  return t('Reading {name}… {pct}%', {
    name,
    pct: Math.round(Math.max(0, Math.min(1, v.progress)) * 100),
  });
}
