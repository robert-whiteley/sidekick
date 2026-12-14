/**
 * The first time Listen (the ear) is switched on, a notice above the chat says in plain words
 * what it does, how to ask something while it is on, and where what it hears goes. Shown once
 * (kept in the app's key-value store), and dismissible. The words follow the Listen settings.
 * Pure text; tested in __tests__/listen-intro-test.ts.
 */
import { t, tx } from '@/i18n';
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
  const ask = t('To ask me something, say {wake} first, or use the mic or the keyboard.', { wake });
  if (s.instructionsOnly)
    return t(
      'Listen is on with Instructions only: I wait for {wake} and nothing else around you is written down or kept. {ask}',
      { wake, ask },
    );
  if (!s.recordConversations)
    return t(
      'Listen is on: what is said around you is shown here as it is heard, but not kept. {ask} Anything else you say is not answered.',
      { ask },
    );
  return t(
    'Listen is on: I write down what is said around you and keep it, with short notes of each conversation, in Memory (the menu at the top left). {ask} Anything else you say is kept, not answered.',
    { ask },
  );
}

/** Short hints under the two switches of the Listen bar. */
export const LISTEN_SWITCH_HINTS = {
  instructionsOnly: tx('Only hear what I say to Sidekick'),
  showConversation: tx('Show what is heard, here'),
};

/**
 * The first time the live camera (the video button at the top) is used, a notice says what it is,
 * once. Voice chat has none: its button turns to Stop and its status line says what it is doing.
 */
export const MODE_INTRO = {
  live: () =>
    t(
      'Seeing is on: I keep looking through the camera and remember what I see, until you switch it off in Context. The camera at the bottom takes just one photo.',
    ),
};

/** True the first time `mode` is used only. */
export function takeModeIntro(mode: 'live', kv: Kv = SidekickNative): boolean {
  try {
    const key = mode === 'live' ? 'live.intro.v1' : 'live.intro.v1';
    if (kv.kvGet(key)) return false;
    kv.kvSet(key, 'shown');
    return true;
  } catch {
    return false;
  }
}
