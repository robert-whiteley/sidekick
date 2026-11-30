/**
 * Hand-offs to the phone's own apps that Sidekick does not rebuild: the Camera app in photo,
 * selfie or video mode (Android's standard camera requests). The user presses the shutter
 * there. iPhone gives apps no way to open the Camera app. Notes are kept in Sidekick, or handed
 * to the notes app chosen in "Where notes go" (engine/notes-tool.ts, note-apps.ts).
 */
import { Platform } from 'react-native';

import { integrationsNative } from './native';
import { isOn } from './prefs';
import type { PlannedAction } from './types';

export type CameraMode = 'photo' | 'selfie' | 'video';

const did = (ok: boolean, yes: string, no: string): PlannedAction => ({
  kind: 'reply',
  text: ok ? yes : no,
  done: ok,
});

const MODE_WORDS: Record<CameraMode, string> = {
  photo: 'to take a photo',
  selfie: 'for a selfie (if it opens on the back camera, switch it there)',
  video: 'to film a video',
};

/** Opens the phone's Camera app in [mode]; the user takes the picture there. */
export function openCameraApp(mode: CameraMode): PlannedAction {
  if (Platform.OS === 'ios')
    return did(
      false,
      '',
      'iPhone doesn’t let apps open the Camera app. Open Camera yourself, or use the camera button here to show me something.',
    );
  if (!isOn('phone', 'apps'))
    return did(false, '', 'Opening apps is off in Settings → Connections → Phone controls.');
  const native = integrationsNative();
  if (!native?.openCamera) return did(false, '', "That isn't possible on this phone yet.");
  return did(
    native.openCamera(mode),
    `Your Camera app is open ${MODE_WORDS[mode]}. Press the button there.`,
    'This phone has no camera app I can open.',
  );
}
