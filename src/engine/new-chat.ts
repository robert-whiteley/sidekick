/**
 * "Clear the chat", asked in the chat (the new_chat tool): a card with one button, New chat,
 * which does what the header menu's New chat does. The conversation on screen is cleared and the
 * model starts a fresh context; nothing saved in memory is deleted (assistant.ts startNewChat),
 * so there is no DELETE sheet. A card rather than at once, because the reply to the request
 * would vanish with the chat it clears, and it can't be undone.
 */
import { notices } from './notices';

const listeners = new Set<() => void>();
let seq = 0;

/** The chat screen clears itself and starts the new chat (AskScreen.tsx newChat). */
export function onNewChatRequest(l: () => void): () => void {
  listeners.add(l);
  return () => listeners.delete(l);
}

export const NEW_CHAT_CARD =
  'Start a new chat? This conversation leaves the screen. Nothing saved in memory is deleted.';

/** Posts the card; returns the line to say. */
export function offerNewChat(now = Date.now()): string {
  notices.post(
    {
      key: `new-chat:${now}:${seq++}`,
      kind: 'decision',
      text: NEW_CHAT_CARD,
      actions: [{ label: 'New chat', id: 'new' }],
      at: now,
    },
    (a) => {
      if (a !== 'new') return;
      if (listeners.size) listeners.forEach((l) => l());
      else {
        // No chat screen is listening (it is always mounted with the card): start it directly.
        // eslint-disable-next-line @typescript-eslint/no-require-imports
        (require('./assistant') as typeof import('./assistant')).startNewChat();
      }
    },
  );
  return 'Tap New chat below to clear this conversation from the screen. Nothing saved in memory is deleted; to delete saved things, ask for that.';
}
