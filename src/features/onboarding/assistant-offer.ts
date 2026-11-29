/**
 * The one thing a new user is offered after setup (Android): "Make Sidekick your phone's
 * assistant", as a dismissible card in the chat once it is ready. Android cannot give this role
 * from a dialog: it is chosen on the phone's own Default apps screen, which the card's button
 * opens (the same call as the Settings button). Not offered again once the button was used, the
 * card was dismissed, or Sidekick already is the assistant. Nothing else is asked at install;
 * other permissions are asked when first needed. iPhone has no such role: no card.
 * Tested in __tests__/assistant-offer-test.ts.
 */
import { type Notice, notices as appNotices } from '@/engine/notices';

export const ASSISTANT_OFFER = 'assistant-offer';
const KEY = 'onboarding.assistantOffer.v1';

export const ASSISTANT_OFFER_TEXT =
  'Make Sidekick your phone’s assistant. The phone’s assistant gesture (a long press on the power or home button, or a swipe up from a bottom corner) then opens Sidekick, and it can read your texts and call history on the phone when you ask. Unlike your phone’s built-in assistant, Sidekick runs on your phone: it works offline, needs no account, and what you ask stays with you unless you turn on Online lookup. You choose it on the phone’s own settings screen.';
export const ASSISTANT_OFFER_BUTTON = 'Choose in phone settings';

type Native = {
  kvGet(key: string): string | null;
  kvSet(key: string, value: string | null): void;
  assistantIsDefault?: () => boolean;
  openAssistantSettings?: () => boolean;
};
type NoticeList = {
  all: Notice[];
  post(n: Omit<Notice, 'at'>, onAction?: (id: string) => void): boolean;
  subscribe(l: (n: Notice[]) => void): () => void;
};

/** Whether the card is due: Android with the assistant role, not chosen yet, not offered before. */
export function assistantOfferDue(platform: string, native: Native): boolean {
  if (platform !== 'android') return false;
  if (typeof native.assistantIsDefault !== 'function') return false;
  try {
    return !native.kvGet(KEY) && !native.assistantIsDefault();
  } catch {
    return false;
  }
}

/**
 * Posts the card if it is due. It counts as answered (never shown again) when its button is used
 * or it is dismissed; closing the app with the card still there leaves it for next time.
 */
export function offerAssistant(platform: string, native: Native, list: NoticeList = appNotices) {
  if (!assistantOfferDue(platform, native)) return false;
  const done = () => {
    try {
      native.kvSet(KEY, 'done');
    } catch {
      // Older native build: the card may come once more.
    }
  };
  const posted = list.post(
    {
      key: ASSISTANT_OFFER,
      kind: 'decision',
      text: ASSISTANT_OFFER_TEXT,
      actions: [{ label: ASSISTANT_OFFER_BUTTON, id: 'open' }],
    },
    () => {
      done();
      native.openAssistantSettings?.();
    },
  );
  if (!posted) return false;
  const stop = list.subscribe((all) => {
    if (all.some((n) => n.key === ASSISTANT_OFFER)) return;
    done();
    stop();
  });
  return true;
}
