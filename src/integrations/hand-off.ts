/**
 * Hand-offs to the phone's own apps that Sidekick does not rebuild:
 * - a note for the notes app ("add to my notes: …"): Android asks the phone's note app to make
 *   it (the standard create-note request, e.g. Keep), and where no app takes that, the share
 *   sheet opens with the text so the user picks the notes app; iPhone opens the share sheet
 *   (Notes is on it). Sidekick keeps no notes list of its own and cannot read those apps.
 * - the Camera app in photo, selfie or video mode (Android's standard camera requests). The
 *   user presses the shutter there. iPhone gives apps no way to open the Camera app.
 */
import { Platform, Share } from 'react-native';

import { integrationsNative } from './native';
import { isOn } from './prefs';
import type { PlannedAction } from './types';

export type CameraMode = 'photo' | 'selfie' | 'video';

const did = (ok: boolean, yes: string, no: string): PlannedAction => ({
  kind: 'reply',
  text: ok ? yes : no,
  done: ok,
});

/** [text] (with [title], if one was said) goes to the notes app; the user saves it there. */
export async function handNote(text: string, title: string): Promise<PlannedAction> {
  const body = text.trim();
  if (!body) return { kind: 'reply', text: 'What should the note say?' };
  const native = Platform.OS === 'android' ? integrationsNative() : null;
  const how = native?.createNote?.(title.trim(), body);
  if (how === 2) return did(true, 'Your notes app is open with the note. Save it there.', '');
  if (how === 1)
    return did(true, 'Pick your notes app on the share sheet and save the note there.', '');
  try {
    // iPhone, and Android builds without the native request: the system share sheet.
    await Share.share(title.trim() ? { message: body, title: title.trim() } : { message: body });
    return did(true, 'Pick your notes app on the share sheet and save the note there.', '');
  } catch {
    return did(false, '', "I couldn't open the share sheet for the note.");
  }
}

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
