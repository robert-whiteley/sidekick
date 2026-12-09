/**
 * The first time Listen (the ear) is switched on, a notice above the chat says in plain words
 * what it does, how to ask something while it is on, and where what it hears goes. Shown once
 * (kept in the app's key-value store), and dismissible. The words follow the Listen settings.
 * Pure text; tested in __tests__/listen-intro-test.ts.
 */
import { t } from '@/i18n';
import SidekickNative from '../../../modules/sidekick-native';

const KEY = 'listen.intro.v1';

type Kv = { kvGet(key: string): string | null; kvSet(key: string, value: string | null): void };

/** True the first time only: the notice is due. */
export function takeListenIntro(kv: Kv = SidekickNative): boolean {
  try {
    if (kv.kvGet(KEY)) return false;
    kv.kvSet(KEY, 'shown');
    return true;
  } catch {
    return false;
  }
}

/** "hey sidekick" → "Hey Sidekick", as it is said. */
const spokenPhrase = (phrase: string) =>
  phrase
    .trim()
    .split(/\s+/)
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(' ');

/** What Listen does with the current settings, and how to ask something while it is on. */
export function listenIntroText(s: {
  wakePhrase: string;
  recordConversations: boolean;
  instructionsOnly: boolean;
}): string {
  const wake = `“${spokenPhrase(s.wakePhrase)}”`;
  const ask = `To ask me something, say ${wake} first, or use the mic or the keyboard.`;
  if (s.instructionsOnly)
    return `Listen is on with Instructions only: I wait for ${wake} and nothing else around you is written down or kept. ${ask}`;
  if (!s.recordConversations)
    return `Listen is on: what is said around you is shown here as it is heard, but not kept. ${ask} Anything else you say is not answered.`;
  return `Listen is on: I write down what is said around you and keep it, with short notes of each conversation, in Memory (the menu at the top left). ${ask} Anything else you say is kept, not answered.`;
}

/** Short hints under the two switches of the Listen bar. */
export const LISTEN_SWITCH_HINTS = {
  instructionsOnly: 'Only hear what I say to Sidekick',
  showConversation: 'Show what is heard, here',
};

/**
 * The first time voice chat (the button beside the mic) or the live camera (the video button at the
 * top) is used, a notice says what it is and how it differs from its neighbour, once each.
 */
export const MODE_INTRO = {
  voice: () =>
    t(
      'Voice chat: we talk back and forth. I listen, answer out loud, then listen again until you tap Stop. Context at the top is different: it is my hearing and seeing in the background.',
    ),
  live: () =>
    t(
      'Seeing is on: I keep looking through the camera and remember what I see, until you switch it off in Context. The camera at the bottom takes just one photo.',
    ),
};

/** True the first time `mode` is used only. */
export function takeModeIntro(mode: 'voice' | 'live', kv: Kv = SidekickNative): boolean {
  try {
    const key = mode === 'voice' ? 'voice.intro.v1' : 'live.intro.v1';
    if (kv.kvGet(key)) return false;
    kv.kvSet(key, 'shown');
    return true;
  } catch {
    return false;
  }
}
