import { Platform } from 'react-native';

import SidekickNative from '../../modules/sidekick-native';
import { startFocusWatches } from './focus-watch';
import { applySpeechRate } from './quick-commands';
import { errorLabel } from './log';

/**
 * Start-up for camera watches (saved ones carry on), the speech speed and the long-press app icon
 * shortcuts (Ask, Listen, Camera, Remember this). Returns a stop function (nothing to stop).
 */
export function startWave2(): () => void {
  if (Platform.OS === 'web') return () => {};
  try {
    startFocusWatches();
    if (Platform.OS !== 'android') return () => {};
    applySpeechRate();
    SidekickNative.setAppShortcuts?.();
  } catch (e) {
    console.log(`[start] watches/shortcuts: ${errorLabel(e)}`);
  }
  return () => {};
}
