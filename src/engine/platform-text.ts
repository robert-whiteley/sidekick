import { Platform } from 'react-native';

import { tx } from '@/i18n';

/**
 * Texts that differ between Android and iPhone, in one place. The iPhone app has no background
 * listening, wake word, live camera, routines, notification reading or Google sign-in (ADR 0006
 * "iPhone"), and uses Apple's names (Face ID, passcode, Photos, App Store). Screens and replies
 * take their wording from here instead of repeating `Platform.OS` checks around strings.
 * __tests__/ios-wording-test.tsx checks every iPhone text here, the iPhone settings screens, the
 * iPhone prompt and replies for Android-only words (ANDROID_ONLY_WORDS).
 */

export type Os = 'android' | 'ios';

export const currentOs = (): Os => (Platform.OS === 'ios' ? 'ios' : 'android');
export const onIphone = (): boolean => Platform.OS === 'ios';

/** Words that mean nothing (or the wrong thing) to someone using the iPhone app. */
export const ANDROID_ONLY_WORDS =
  /\b(android|google play|play store|pixel|quick settings|tiles?|notification shade|notification access|google assistant|fingerprint|PIN|foreground service|wake word|hey sidekick|home button|usb)\b|pictures\/|downloads\/|movies\//i;

type Pair = { android: string; ios: string };

const TEXTS = {
  // The camera view's Live switch (AskScreen). iPhone: it sees only while the app is open.
  liveSwitch: { android: 'Live memory', ios: 'Live' },
  liveSwitchHint: {
    android: 'Remembers what the camera sees.',
    ios: 'Sees and remembers while Sidekick is open.',
  },
  // Privacy → App lock
  appLockUnavailable: {
    android:
      'Not possible on this phone: it has no screen lock. Set one in the phone’s Settings → Security first.',
    ios: 'Not possible on this iPhone: it has no passcode. Set one in Settings → Face ID & Passcode first.',
  },
  appLockSetUpFirst: {
    android: 'Set a screen lock on the phone first (Settings → Security).',
    ios: 'Set a passcode on the iPhone first (Settings → Face ID & Passcode).',
  },
  appLockFeature: {
    android: 'App lock (fingerprint, face or PIN)',
    ios: 'App lock (Face ID or passcode)',
  },

  // Privacy → Location, and location answers
  locationNotRecorded: {
    android:
      "I don't know: your location is only remembered while Sidekick is listening or open, with location allowed.",
    ios: "I don't know: on iPhone your location is only remembered while Sidekick is open, with location allowed.",
  },
  parkingUnknown: {
    android:
      "I don't know where you parked. I mark the spot when your car's Bluetooth disconnects while Sidekick is listening.",
    ios: "I don't know where you parked: on iPhone I only note where you are while Sidekick is open.",
  },

  // Privacy → Your data
  deleteAllBody: {
    android:
      'All memories, people, facts, photos, video, settings and downloaded models are permanently deleted, as if Sidekick was uninstalled. The app then closes.',
    ios: 'All memories, people, facts, photos, settings and downloaded models are permanently deleted, as if Sidekick was uninstalled. The app then starts again.',
  },

  // Phone features
  listenFeature: {
    android: 'Listen in the background for your wake word',
    ios: 'Listen in the background',
  },
  translateFeature: {
    android: 'Translate, including the text in the camera view',
    ios: 'Translate, including the text in photos',
  },

  // Chat replies
  scanNeedsPhoto: {
    android: 'Point the camera at the code, then say "scan this".',
    ios: 'Tap the camera button, point it at the code, then ask "scan this".',
  },
  translateNeedsPhoto: {
    android:
      'Point the camera at the text (or show it on screen and hold the home button), then say "translate this".',
    ios: 'Tap the camera button, point it at the text, then say "translate this".',
  },

  // First run
  introText: {
    android:
      "Hi, I'm ready. I run entirely on this phone, so nothing you show me or say leaves it. " +
      'Point the camera at something and ask, or tell me something to remember.',
    ios:
      "Hi, I'm ready. I run entirely on this phone, so nothing you show me or say leaves it. " +
      'Tap the camera button to take a photo and ask about it, or tell me something to remember.',
  },
  explainerWhat: {
    android: tx(
      'An assistant that sees and hears what you do, remembers it, and answers questions about it.',
    ),
    ios: tx(
      'An assistant you ask by voice or text. Show it a photo or tell it something, and it remembers and answers questions about it.',
    ),
  },
  explainerGoodAt: {
    android: tx(
      "Remembering what you saw and heard, reminders, drafting messages and emails, and telling you about what's in front of you.",
    ),
    ios: tx(
      "Remembering what you told it and showed it, reminders, calendar events, and telling you about what's in your photos.",
    ),
  },
} satisfies Record<string, Pair>;

export type TextKey = keyof typeof TEXTS;

/** The wording for this phone; `{name}` placeholders are filled from vars. */
export function platformText(
  key: TextKey,
  vars: Record<string, string> = {},
  os: Os = currentOs(),
): string {
  return TEXTS[key][os].replace(/\{(\w+)\}/g, (m, k: string) => vars[k] ?? m);
}

/** Replies only the iPhone gives: what it can't do there, and what to do instead. */
export const IPHONE = {
  liveCameraSettings: tx(
    'On iPhone the live camera works while Sidekick is open: switch Seeing on in Context (top right), then ask what it sees or ask it to watch for something. iPhone apps can’t film in the background, so nothing is recorded while it is closed and there is no video; what the camera saw while open is kept as pictures in your memory (not while Off the record). A photo you take is kept if Remember photos is on.',
  ),
  liveCameraOn: 'Camera on. It sees and remembers while Sidekick is open; no video is recorded.',
  watchWhileOpen: 'On iPhone I can only watch while Sidekick is open on the screen.',
  watchNeedsMemory: tx(
    'This iPhone has too little memory to watch with the camera while I answer. Ask what I see instead, with Seeing on in Context.',
  ),
  cameraSettings:
    'There are no camera settings to change on iPhone. Tap the camera button to take a photo instead.',
  listen: 'iPhone apps can’t listen in the background. Hold the mic button to ask.',
  routines:
    'Routines aren’t possible on iPhone: apps can’t run by themselves at a set time or when something happens. Reminders still work, e.g. "remind me at 6pm to call Sam".',
  takePhotoFirst: 'Tap the camera button to take a photo, then ask.',
  cameraOpened:
    'The camera is open. Point it at what you want to know about and tap the round button; the photo waits with your question until you tap send.',
  saveToPhotos: 'Save to Photos',
  savedToPhotos: 'Saved to Photos',
  googleNotSetUp: 'Not on iPhone yet: Google sign-in isn’t set up for iPhone',
} as const;

/** Every iPhone text above, for the wording test. */
export function allIphoneTexts(): string[] {
  return [...Object.values(TEXTS).map((t) => t.ios), ...Object.values(IPHONE)];
}
