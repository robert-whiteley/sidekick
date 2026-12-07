/**
 * Short spoken/typed commands answered without the model: speech speed, "repeat that",
 * listening and camera on/off, camera watches ("tell me when you see my bus"), and "scan this"
 * (QR / barcode). "What can you do?" is answered by the model from the app guide (app-guide.ts).
 * Pure parsing; tested in __tests__/quick-commands-test.ts.
 */

import type { CameraAsk, ShotAsk } from './ask-camera-logic';
import type { CameraChange } from './camera-settings-logic';

export type VoiceCommand =
  | { type: 'speed'; rate: number | 'faster' | 'slower' | 'normal' }
  | { type: 'repeat' }
  | { type: 'listening'; on: boolean }
  | { type: 'camera'; on: boolean; pause?: boolean }
  | { type: 'watch'; what: string; every: boolean }
  | { type: 'unwatch'; what: string | null }
  | { type: 'watchList' }
  | { type: 'scan' }
  /** Frame rate, phone lens, image detail (picked by the tool router, no fixed phrases). */
  | { type: 'cameraSetting'; change: CameraChange; ask?: CameraAsk }
  /** A photo or short video taken with Sidekick's own camera. */
  | { type: 'shot'; ask: ShotAsk };

/** Speech speed limits (1 = normal). */
export const MIN_RATE = 0.5;
export const MAX_RATE = 2;
/** One "faster" / "slower" step. */
export const RATE_STEP = 0.15;

export const clampRate = (r: number) =>
  Math.round(Math.min(MAX_RATE, Math.max(MIN_RATE, r)) * 100) / 100;

/** The next speed after a "faster" / "slower" / "normal" / number command. */
export function nextRate(current: number, cmd: number | 'faster' | 'slower' | 'normal'): number {
  if (cmd === 'normal') return 1;
  if (typeof cmd === 'number') return clampRate(cmd);
  return clampRate(current + (cmd === 'faster' ? RATE_STEP : -RATE_STEP));
}

/** "Speaking at 115%." etc. */
export function rateReply(rate: number): string {
  if (rate === 1) return 'Back to normal speed.';
  if (rate <= MIN_RATE) return 'This is the slowest I can speak.';
  if (rate >= MAX_RATE) return 'This is the fastest I can speak.';
  return `OK, speaking at ${Math.round(rate * 100)}% speed.`;
}
