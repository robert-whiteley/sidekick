/**
 * A request that was refused because a setting is off, kept for a short while: when that setting
 * is switched on in time (its Approve card, or the Settings screen), the request is asked again
 * by itself. Before this, "when will it next rain" pointed at Settings, the owner approved
 * "turn on online lookup", and then nothing happened (phone, 1.0.1).
 *
 * State only, no phrases: what is kept is the request as it was asked and the id of the setting
 * (settings-registry.ts) that blocked it. One request at a time (the latest); it is dropped when
 * taken, when another replaces it, or when the window has passed. Never saved to disk.
 * Pure; tested in __tests__/pending-request-test.ts. Wired in app-settings.ts (offerBlockedSetting).
 */

/** How long after the refusal the setting may be switched on for the request to run again. */
export const PENDING_WINDOW_MS = 5 * 60_000;

export type PendingRequest = { question: string; setting: string; at: number };

export class PendingRequests {
  private item: PendingRequest | null = null;
  private listeners = new Set<(question: string) => void>();

  /** Keeps [question], blocked by [setting] being off. */
  remember(question: string, setting: string, now = Date.now()) {
    const q = question.trim();
    this.item = q ? { question: q, setting, at: now } : null;
  }

  /** The waiting request, if still in its window. */
  waiting(now = Date.now()): PendingRequest | null {
    if (this.item && now - this.item.at > PENDING_WINDOW_MS) this.item = null;
    return this.item;
  }

  /**
   * [setting] has just been switched on: the request it blocked, taken out (null: none, another
   * setting's, or too late).
   */
  take(setting: string, now = Date.now()): string | null {
    const p = this.waiting(now);
    if (!p || p.setting !== setting) return null;
    this.item = null;
    return p.question;
  }

  clear() {
    this.item = null;
  }

  /** The chat screen asks the request again (AskScreen.tsx). */
  onRun(l: (question: string) => void): () => void {
    this.listeners.add(l);
    return () => this.listeners.delete(l);
  }

  /**
   * [setting] is on now: its blocked request is handed to the chat. False when nothing waited or
   * no chat is open to ask it (then it stays, for a chat that opens in time).
   */
  settingOn(setting: string, now = Date.now()): boolean {
    if (!this.listeners.size) return false;
    const q = this.take(setting, now);
    if (q === null) return false;
    this.listeners.forEach((l) => l(q));
    return true;
  }
}

/** The one for this app session. */
export const pendingRequests = new PendingRequests();
