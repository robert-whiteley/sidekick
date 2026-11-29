/**
 * The app's state now, for a question about the app itself (app-guide.ts has the guide and the
 * prompt part; this reads what is switched on and installed). Each reading is guarded: a part of
 * the app that can't be read counts as off.
 */
import { aboutAppPart, type GuideState } from './app-guide';
import { isListening } from './listen';
import { liveCameraOn } from './live-camera';
import { locationMemoryOn } from './location-track';
import { phoneSearchOn } from './phone-search';
import { pictureFilesReady } from './picture';
import { currentOs } from './platform-text';
import { getSettings } from './settings';
import { isOn } from '@/integrations/prefs';

function safe(f: () => boolean): boolean {
  try {
    return !!f();
  } catch {
    return false;
  }
}

export function guideState(): GuideState {
  return {
    os: currentOs(),
    online: safe(() => getSettings().webLookup),
    listening: safe(isListening),
    liveCamera: safe(liveCameraOn),
    pictureModel: safe(pictureFilesReady),
    phoneSearch: safe(phoneSearchOn),
    locationMemory: safe(locationMemoryOn),
    speakAnswers: safe(() => getSettings().speakAnswers),
    calendar: safe(() => isOn('calendar', 'read')),
    messages: safe(() => isOn('messages', 'read')),
    email: safe(() => isOn('email', 'send')),
  };
}

/** The prompt part for a question about the app, from the guide and the state now. */
export const aboutAppNow = (): string => aboutAppPart(guideState());
