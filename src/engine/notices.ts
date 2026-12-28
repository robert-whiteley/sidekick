/**
 * System notices in the chat. Two kinds, by design (docs/PLAN-v2.md "System notices"):
 * - 'info': something changed by itself (frame rate lowered for heat, camera unplugged). Shown
 *   as one faint, small line; tapping opens `href` (the matching setting, with an override).
 *   Same `key` again replaces the earlier line instead of adding one (no spam).
 * - 'decision': needs the user (storage will run out). Shown as a chat card with `actions`.
 *   At most once a day per key unless `severity` rises.
 * Pure state + listeners; the chat screen renders them. Tested.
 */

import { noteOffer } from '@/engine/offered';
import type { ApprovalRequest } from './approval-logic';
import type { ChatMedia } from '@/features/media/answer-media';

export type NoticeAction = { label: string; id: string };

export type Notice = {
  key: string;
  kind: 'info' | 'decision';
  text: string;
  /** Expo Router path of the setting to open, e.g. '/settings/camera#fps'. */
  href?: string;
  /** An item in another app the line is about, opened on a tap (open-item.ts target). */
  open?: string;
  actions?: NoticeAction[];
  severity?: number;
  /**
   * An approval card (a critical settings change, settings-registry.ts): its buttons work only
   * from armAt (a short delay, so a tap meant for something else can't approve it) until
   * expiresAt, when the card goes away by itself.
   */
  armAt?: number;
  expiresAt?: number;
  /**
   * About the app or the phone (storage, a model update, a device), not about the chat: kept by
   * New chat. Every other notice (an Allow or Approve card, "Deleted 1 reminder", a Listen note
   * line) belongs to the chat it came in and leaves with it.
   */
  app?: boolean;
  /**
   * A one-time offer, nothing waiting on a tap that a page could need: it stays in the chat and is
   * never docked over the page the person is on (it took a third of every settings page).
   */
  offer?: boolean;
  /**
   * A tool call waiting for the user's tap (approvals.ts): what it reaches, who it goes to, the
   * exact text and the attachments, drawn with a thumbnail each.
   */
  approval?: ApprovalRequest;
  /**
   * A draft of an approval card: the tool is picked and its arguments are still being worked out.
   * Drawn like the card with the fields known so far and the rest pending, and no buttons; the
   * real card (same `group`) replaces it.
   */
  draft?: boolean;
  /** A moment the card is about, drawn on it (a camera watch's clip of what it saw). */
  media?: ChatMedia;
  /**
   * A line that goes by itself after this many ms (a self-evident action's "Online lookup off",
   * the "Looked up online once" line): small and transient, nothing to dismiss.
   */
  fadeMs?: number;
  /** One card per group: posting another of the same group replaces it (an Approve card per setting). */
  group?: string;
  at: number;
};

/** How long an approval card waits before its button works, and how long it stays. */
export const APPROVE_ARM_MS = 1500;
export const APPROVE_EXPIRES_MS = 2 * 60_000;

/** Whether a tap on a card's button counts now (approval cards: armed and not expired). */
export function actionable(n: Pick<Notice, 'armAt' | 'expiresAt'>, now: number): boolean {
  if (n.armAt !== undefined && now < n.armAt) return false;
  if (n.expiresAt !== undefined && now >= n.expiresAt) return false;
  return true;
}

/**
 * The label of the button that closes a decision card without acting (NoticeLines): Cancel on an
 * approval card, Not now on another. Also what the card pass offers as the card's B (decide.ts).
 */
export function dismissLabel(n: Pick<Notice, 'armAt' | 'expiresAt'>): string {
  return n.armAt !== undefined || n.expiresAt !== undefined ? 'Cancel' : 'Not now';
}

const DECISION_REPEAT_MS = 24 * 60 * 60_000;

export class Notices {
  private items: Notice[] = [];
  private lastDecision = new Map<string, { at: number; severity: number }>();
  private listeners = new Set<(n: Notice[]) => void>();
  private handlers = new Map<string, (actionId: string) => void>();
  private chosen = new Set<(n: Notice, actionId: string | null) => void>();

  get all(): Notice[] {
    return this.items;
  }

  /** Adds or replaces (same key) a notice; returns false when a decision was held back. */
  post(n: Omit<Notice, 'at'> & { at?: number }, onAction?: (actionId: string) => void): boolean {
    const at = n.at ?? Date.now();
    if (n.kind === 'decision') {
      const prev = this.lastDecision.get(n.key);
      const sev = n.severity ?? 0;
      if (prev && at - prev.at < DECISION_REPEAT_MS && sev <= prev.severity) return false;
      this.lastDecision.set(n.key, { at, severity: sev });
    }
    if (onAction) this.handlers.set(n.key, onAction);
    // A new card of the chat's own: a yes in words no longer means anything older (offered.ts).
    if (
      n.kind === 'decision' &&
      !n.app &&
      !n.draft &&
      !this.items.some((x) => x.key === n.key && !x.draft)
    )
      noteOffer();
    const replaced = (x: Notice) => x.key === n.key || (!!n.group && x.group === n.group);
    this.items = [...this.items.filter((x) => !replaced(x)), { ...n, at }];
    if (n.fadeMs) {
      // Only if it is still the same line when the time is up (a newer one has its own timer).
      setTimeout(() => {
        if (this.items.some((x) => x.key === n.key && x.at === at)) this.dismiss(n.key);
      }, n.fadeMs);
    }
    this.emit();
    return true;
  }

  /** The status line that goes by itself posted last, while it is still shown. */
  fading(): string | undefined {
    return this.items.filter((x) => x.kind === 'info' && !!x.fadeMs).at(-1)?.key;
  }

  /** A tap on a card's button; false when the card isn't armed yet (it stays) or has expired. */
  act(key: string, actionId: string, now = Date.now()): boolean {
    const n = this.items.find((x) => x.key === key);
    if (n && !actionable(n, now)) {
      if (n.expiresAt !== undefined && now >= n.expiresAt) this.dismiss(key);
      return false;
    }
    if (n) this.chosen.forEach((l) => l(n, actionId));
    this.handlers.get(key)?.(actionId);
    this.dismiss(key);
    return true;
  }

  /** The user closed a card with its Cancel / Not now button (nothing it offered was done). */
  decline(key: string) {
    const n = this.items.find((x) => x.key === key);
    if (n) this.chosen.forEach((l) => l(n, null));
    this.dismiss(key);
  }

  /** Taps on a card's buttons ([actionId] null: closed without acting), for the chat's record. */
  onChoice(l: (n: Notice, actionId: string | null) => void): () => void {
    this.chosen.add(l);
    return () => this.chosen.delete(l);
  }

  /** Drops approval cards whose time is up. */
  expire(now = Date.now()) {
    const left = this.items.filter((x) => x.expiresAt === undefined || now < x.expiresAt);
    if (left.length === this.items.length) return;
    this.items = left;
    this.emit();
  }

  dismiss(key: string) {
    // Nothing to remove: no emit, so the chat isn't drawn again for nothing (idle use, 30 Nov).
    if (!this.items.some((x) => x.key === key)) return;
    this.items = this.items.filter((x) => x.key !== key);
    this.emit();
  }

  /**
   * New chat: the chat's own notices go (cards waiting for a tap, lines about what was done);
   * the app's stay. A card's button can't be tapped afterwards, so nothing it would do happens.
   */
  newChat() {
    const left = this.items.filter((x) => x.app);
    for (const x of this.items) if (!x.app) this.handlers.delete(x.key);
    if (left.length === this.items.length) return;
    this.items = left;
    this.emit();
  }

  subscribe(l: (n: Notice[]) => void): () => void {
    this.listeners.add(l);
    return () => this.listeners.delete(l);
  }

  private emit() {
    this.listeners.forEach((l) => l(this.items));
  }
}

/** The one notice list for this app session. */
export const notices = new Notices();
