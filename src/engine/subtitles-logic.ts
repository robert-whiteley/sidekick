/**
 * Subtitles for what the phone is playing (subtitles.ts): the parts that are plain code. Which
 * lines wait for the translation, what the screen says when it can't start, and what the phone
 * can't do. Pure; tested in __tests__/subtitles-test.ts.
 */
import type { InterpretLanguage } from './interpreter-logic';

/** What the subtitles are of: the room through the microphone, or what the phone plays. */
export type CaptionSource = { kind: 'mic' } | { kind: 'playing'; language: InterpretLanguage };

/**
 * Lines that wait for the translation at most. The model translates one line at a time and talk
 * can be faster than it: older waiting lines are let go so the subtitles stay with the sound.
 */
export const MAX_WAITING_LINES = 2;

/** A queue of heard lines for one translator: newest kept, oldest let go. Counts what it drops. */
export class LineQueue<T> {
  private items: T[] = [];
  dropped = 0;

  push(x: T) {
    this.items.push(x);
    while (this.items.length > MAX_WAITING_LINES) {
      this.items.shift();
      this.dropped++;
    }
  }

  next(): T | undefined {
    return this.items.shift();
  }

  clear() {
    this.items = [];
  }

  get size() {
    return this.items.length;
  }
}

/** Why the capture did not start (PlaybackCapture.start's result), in plain words. */
export function startProblem(result: string): string | null {
  switch (result) {
    case 'started':
      return null;
    case 'denied':
      return 'Android asks before Sidekick may read what the phone is playing. You said no, so subtitles are off. Tap Start to be asked again.';
    case 'unsupported':
      return 'Subtitles for playing audio need Android 10 or later.';
    case 'no_mic_permission':
      return 'Android gives the phone’s playing sound only to apps with the microphone permission. Allow the microphone for Sidekick, then tap Start.';
    default:
      return 'Subtitles could not start. Tap Start to try again.';
  }
}

/**
 * Subtitles of what the phone plays need Android's mediaProjection foreground service, which
 * Google Play only allows with a demo video. Off until that video exists: the manifest has no
 * service entry and no FOREGROUND_SERVICE_MEDIA_PROJECTION, and the UI hides the source.
 * To turn it back on, see docs/store/permissions.md ("Turning phone audio back on").
 */
export const PHONE_AUDIO_SUBTITLES = false;

/** Said while PHONE_AUDIO_SUBTITLES is off (the model relays it for "subtitle my video"). */
export const NO_PLAYBACK_DISABLED =
  'Subtitles of what the phone is playing aren’t available in this version. Live captions can ' +
  'show what the microphone hears, so play it out loud next to the phone.';

/** Said on an iPhone, and on Android before 10: what the phone does not allow. */
export const NO_PLAYBACK_IOS =
  'An iPhone doesn’t let an app read the sound of another app or of a call, so I can’t subtitle ' +
  'what the phone is playing. Live captions can show what the microphone hears, so play it ' +
  'out loud next to the phone.';
export const NO_PLAYBACK_OLD_ANDROID =
  'Subtitles for what the phone is playing need Android 10 or later. Live captions can show ' +
  'what the microphone hears instead.';

/** Under the subtitles: what Android lets through, said once, plainly. */
export const PLAYING_NOTE =
  'Reads what this phone plays, on the phone; nothing is saved unless you tap Keep. Calls, and ' +
  'apps that block capture (most paid video and music apps), stay silent here. Use split ' +
  'screen to watch while you read.';

/** The screen's title ("Subtitles: German → English", or "Subtitles: English"). */
export const subtitlesTitle = (from: InterpretLanguage, mine: InterpretLanguage) =>
  from.code === mine.code ? `Subtitles: ${mine.name}` : `Subtitles: ${from.name} → ${mine.name}`;
