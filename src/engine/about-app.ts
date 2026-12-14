/**
 * The app's state now, for a question about the app itself (app-guide.ts has the guide and the
 * prompt part; this reads what is switched on and installed). Each reading is guarded: a part of
 * the app that can't be read counts as off.
 */
import {
  aboutAppPart,
  feedbackPart,
  GUIDE_TOPICS,
  type GuideState,
  type GuideTopic,
} from './app-guide';
import { supportEmail } from './feedback';
import { isListening } from './listen';
import { liveCameraOn } from './live-camera';
import { locationMemoryOn } from './location-track';
import { phoneSearchOn } from './phone-search';
import { pictureFilesReady } from './picture';
import { currentOs } from './platform-text';
import { getSettings } from './settings';
import { healthOffered } from '@/integrations/health';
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
    smartHome: safe(() => getSettings().smartHome),
    mail: safe(() => getSettings().mail),
    health: safe(healthOffered),
    messages: safe(() => isOn('messages', 'read')),
    email: safe(() => isOn('email', 'send')),
  };
}

/**
 * The prompt part for a question about the app, from the guide and the state now. [topic]: the
 * help tool's choice of what the question is about (anything else: abilities and controls);
 * [setting] / [section]: for settings, the one setting or the part of Settings meant.
 */
export function aboutAppNow(topic?: string, section?: string, setting?: string): string {
  const t = GUIDE_TOPICS.includes(topic as GuideTopic) ? (topic as GuideTopic) : 'both';
  if (t !== 'settings') return aboutAppPart(guideState(), t);
  // Loaded on use: it reaches every part of the app the settings touch.
  /* eslint-disable @typescript-eslint/no-require-imports */
  const { settingsGuide } = require('./app-settings') as typeof import('./app-settings');
  /* eslint-enable @typescript-eslint/no-require-imports */
  return aboutAppPart(guideState(), t, settingsGuide(section, setting));
}

/** The prompt for feedback about the app (send: whether a feedback address is set up). */
export const feedbackNow = (): string => feedbackPart(!!supportEmail());
