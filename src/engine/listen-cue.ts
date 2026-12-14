import { Platform } from 'react-native';

import SidekickNative from '../../modules/sidekick-native';
import { getSettings } from './settings';

/**
 * The short "listening" cue: a quiet sound when listening starts or stops and, in voice chat, when
 * it is the user's turn again. A buzz instead of a sound on silent or Do Not Disturb (decided
 * natively); nothing at all when Vibrate is off in Settings (the cue shares that switch: a
 * switch of its own would change the setting list the sorter reads). Android only: the iPhone
 * has its own system cue for its microphone.
 */
export function listenCue(kind: 'start' | 'stop' | 'turn') {
  if (Platform.OS !== 'android') return;
  try {
    SidekickNative.playListenCue?.(kind, getSettings().haptics ?? true);
  } catch {
    // a cue is never worth an error
  }
}
