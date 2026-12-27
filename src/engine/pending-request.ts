/**
 * A request that was refused because a setting is off, kept for a short while: when that setting
 * is switched on in time (its Approve card, or the Settings screen), the request is asked again
 * by itself. Before this, "when will it next rain" pointed at Settings, the owner approved
 * "turn on online lookup", and then nothing happened (phone, 1.0.1).
 *
 * State only, no phrases: what is kept is the request as it was asked and the id of the setting
 * (settings-registry.ts) that blocked it. One request for each thing that blocks (the latest): a
 * request that held several things can leave two parts waiting, each for its own permission
 * (multi-run.ts). A request is dropped when taken, when another waiting for the same thing
 * replaces it, or when the window has passed. Never saved to disk.
 * Pure; tested in __tests__/pending-request-test.ts. Wired in app-settings.ts (offerBlockedSetting).
 */

/** How long after the refusal the setting may be switched on for the request to run again. */
export const PENDING_WINDOW_MS = 5 * 60_000;

/**
 * Settings that wait longer than the default: the picture model is a 0.7 GB download, which on a
 * slow connection outlasts five minutes (picture.ts).
 */
export const LONG_WAITS: Record<string, number> = { 'picture-model': 60 * 60_000 };
const windowOf = (setting: string) => LONG_WAITS[setting] ?? PENDING_WINDOW_MS;

export type PendingRequest = {
  question: string;
  setting: string;
  at: number;
  /**
   * The words the tool router already wrote for it ("what's the weather in Leeds tomorrow"):
   * asked again, it goes straight to that tool's handler, without sorting and filling it a
   * second time (two model passes, several seconds on a phone).
   */
  routed?: string;
  /** The routed words' reading is the ground of advice, not the answer (forecast-advice.ts). */
  advice?: boolean;
};

export class PendingRequests {
  /** By what blocks them, oldest first. */
  private items = new Map<string, PendingRequest>();
  private listeners = new Set<(question: string) => void>();
  /** Taken and handed to the chat: its routed words, until the chat asks it (routedFor). */
  private handed: { question: string; routed: string; at: number; advice?: boolean } | null = null;

  /** Keeps [question], blocked by [setting] being off; [routed]: the router's words for it. */
  remember(question: string, setting: string, now = Date.now(), routed?: string, advice = false) {
    const q = question.trim();
    this.items.delete(setting);
    if (q)
      this.items.set(setting, {
        question: q,
        setting,
        at: now,
        routed: routed?.trim() || undefined,
        ...(advice ? { advice } : {}),
      });
  }

  /**
   * The router's words for [question] when it is the request just handed back to the chat
   * (settingOn), taken out; null for any other question, or once asked.
   */
  routedFor(question: string, now = Date.now()): string | null {
    const h = this.handed;
    if (!h || h.question !== question.trim() || now - h.at > PENDING_WINDOW_MS) return null;
    this.handed = null;
    return h.routed;
  }

  /** Whether [question], handed back and not yet taken by routedFor, asked for advice. */
  adviceFor(question: string): boolean {
    return this.handed?.question === question.trim() && !!this.handed.advice;
  }

  /** The latest waiting request still in its window. */
  waiting(now = Date.now()): PendingRequest | null {
    for (const [k, p] of this.items) if (now - p.at > windowOf(k)) this.items.delete(k);
    return [...this.items.values()].at(-1) ?? null;
  }

  /**
   * [setting] has just been switched on: the request it blocked, taken out (null: none, another
   * setting's, or too late).
   */
  take(setting: string, now = Date.now()): string | null {
    this.waiting(now);
    const p = this.items.get(setting);
    if (!p) return null;
    this.items.delete(setting);
    this.handed = p.routed
      ? { question: p.question, routed: p.routed, at: now, ...(p.advice ? { advice: true } : {}) }
      : null;
    return p.question;
  }

  clear() {
    this.items.clear();
    this.handed = null;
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
