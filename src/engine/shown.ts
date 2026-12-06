/**
 * What the app showed the user in its own words (not the model's): notices, cards and their
 * outcomes, dialogs, failed answers, replies a tool or rule wrote. The model must be able to
 * answer "what's that banner?", "what did that card say?", "why did it fail?", so:
 *
 * - in context: the few newest lines not yet told, as compact one-liners ("[app] Updated to
 *   1.1.0 · see what's new") at the start of the next question ([ShownLog.takeContext]); they
 *   are kept with the turn, so they survive a restart of the model's chat;
 * - by a tool: the whole record (newest 40, with an error's details) is the `recent` part of the
 *   help tool ([ShownLog.recentLines]); the changelog is its `version` part.
 *
 * Pure state with an optional store; the app's single log is in shown-watch.ts. Tested in
 * __tests__/shown-test.ts.
 */
import { dismissLabel, type Notice } from './notices';

export type ShownType =
  /** A faint line in the chat: something changed by itself, or was done. */
  | 'notice'
  /** A card waiting for a tap (also an approval card): its words and buttons. */
  | 'card'
  /** What the user chose on a card. */
  | 'card-outcome'
  /** A dialog the app opened (title and message). */
  | 'dialog'
  /** An answer that failed: the plain reason, details behind it. */
  | 'error'
  /** A reply a tool or rule wrote (not the model): the model's chat never held it. */
  | 'reply'
  /** What sits under an answer besides its words: buttons, links, a source line. */
  | 'offer';

export const SHOWN_TYPES: readonly ShownType[] = [
  'notice',
  'card',
  'card-outcome',
  'dialog',
  'error',
  'reply',
  'offer',
];

export type ShownEntry = {
  /** Order of recording; the told mark is a number of this. */
  n: number;
  at: number;
  type: ShownType;
  /** One compact line, at most LINE_MAX characters. */
  text: string;
  /** More (an error's scrubbed details): only in the tool's answer, at most DETAIL_MAX. */
  detail?: string;
};

/** Entries kept. */
export const LOG_MAX = 40;
export const LINE_MAX = 140;
export const DETAIL_MAX = 400;
/** Lines one question may carry: the newest not told yet. */
export const CONTEXT_MAX_LINES = 3;
/** Notes older than this are not told to the model unasked (the tool still has them). */
export const CONTEXT_WINDOW_MS = 12 * 60 * 60_000;
/** The same line again within this long is not recorded twice (a notice posted again). */
const REPEAT_MS = 10 * 60_000;
/** Lines the tool's answer holds. */
export const RECENT_LINES = 12;

export const APP_TAG = '[app]';

const cut = (s: string, max: number) => {
  const t = s.replace(/\s+/g, ' ').trim();
  return t.length > max ? `${t.slice(0, max - 1).trimEnd()}…` : t;
};

/** A notice as one entry: its words, and for a card the buttons it offers. */
export function noticeEntry(n: Notice): { type: ShownType; text: string } {
  if (n.kind === 'info') return { type: 'notice', text: n.text };
  const buttons = [...(n.actions ?? []).map((a) => a.label), dismissLabel(n)].join(' / ');
  return {
    type: 'card',
    text: `${n.armAt !== undefined || n.expiresAt !== undefined ? 'Approval card' : 'Card'}: ${n.text} [${buttons}]`,
  };
}

/** What a tap on a card's button (or its dismiss) was, as an entry. */
export function outcomeEntry(
  n: Notice,
  actionId: string | null,
): { type: ShownType; text: string } {
  const label = actionId
    ? (n.actions?.find((a) => a.id === actionId)?.label ?? actionId)
    : dismissLabel(n);
  return { type: 'card-outcome', text: `Card "${cut(n.text, 70)}": the user chose ${label}` };
}

/** A dialog the app opened. */
export const dialogEntry = (title: string, message?: string) => ({
  type: 'dialog' as const,
  text: `Dialog: ${title}${message ? ` — ${message}` : ''}`,
});

/** A failed answer: the plain reason (an error label, no personal words) and its details. */
export const errorEntry = (reason: string, details?: string) => ({
  type: 'error' as const,
  text: `The last answer failed: ${reason}`,
  detail: details,
});

/** A reply a tool or rule wrote, with the request it answered. */
export const replyEntry = (question: string, reply: string) => ({
  type: 'reply' as const,
  text: `Replied to "${cut(question, 50)}" without the model: ${cut(reply, 90)}`,
});

/** The parts of a chat message that draw something under its words (a subset of ChatMessage). */
export type OfferFields = {
  lookupOffer?: boolean;
  webAsk?: { question: string };
  source?: { label: string };
  link?: { label: string };
  links?: { label: string }[];
  textResult?: boolean;
  picture?: unknown;
  draftId?: string;
};

/**
 * What the screen draws under an answer, in the words on screen: "Look it up online", the
 * browser link, the "From your memory" line, link buttons, the selection's buttons, a picture's
 * Report button. Nothing when there is none. (An action card is a notice, recorded by itself.)
 */
export function offersEntry(m: OfferFields): { type: ShownType; text: string } | null {
  const parts: string[] = [];
  if (m.lookupOffer) parts.push('button "Look it up online"');
  if (m.webAsk?.question) parts.push('link "Search the web in your browser"');
  if (m.source) parts.push(`line "From your memory · ${cut(m.source.label, 40)}" (opens the note)`);
  if (m.link) parts.push(`button "${cut(m.link.label, 40)}"`);
  for (const l of m.links ?? []) parts.push(`button "${cut(l.label, 40)}"`);
  if (m.textResult) parts.push('buttons "Replace in the app", Copy, Share');
  if (m.picture) parts.push('button "Report this picture"');
  if (!parts.length) return null;
  return { type: 'offer', text: `Under the last answer: ${cut(parts.join('; '), 120)}` };
}

export type ShownStore = { load: () => string | null; save: (raw: string) => void };

type Saved = { entries: ShownEntry[]; seq: number; told: number };

export class ShownLog {
  private entries: ShownEntry[] = [];
  private seq = 0;
  /** Entries up to this number were told to the model (or came before a New chat). */
  private told = 0;

  constructor(private store?: ShownStore) {
    try {
      const v = JSON.parse(store?.load() ?? '') as Partial<Saved>;
      if (Array.isArray(v.entries))
        this.entries = v.entries.filter(
          (e): e is ShownEntry =>
            !!e &&
            typeof e.n === 'number' &&
            typeof e.text === 'string' &&
            typeof e.at === 'number',
        );
      this.seq = Math.max(
        typeof v.seq === 'number' ? v.seq : 0,
        ...this.entries.map((e) => e.n),
        0,
      );
      this.told = typeof v.told === 'number' ? v.told : 0;
    } catch {
      // nothing kept yet
    }
  }

  get all(): readonly ShownEntry[] {
    return this.entries;
  }

  record(e: { type: ShownType; text: string; detail?: string }, at = Date.now()): void {
    const text = cut(e.text, LINE_MAX);
    if (!text) return;
    const same = this.entries.find(
      (x) => x.type === e.type && x.text === text && at - x.at < REPEAT_MS,
    );
    if (same) return;
    const entry: ShownEntry = { n: ++this.seq, at, type: e.type, text };
    if (e.detail) entry.detail = cut(e.detail, DETAIL_MAX);
    this.entries = [...this.entries, entry].slice(-LOG_MAX);
    this.save();
  }

  /**
   * The lines for the next question: the newest [CONTEXT_MAX_LINES] not told yet (and recent),
   * as "[app] …" lines with a newline each. Everything recorded so far counts as told then, so a
   * note is said once; the rest stays in the tool's record.
   */
  takeContext(now = Date.now()): string {
    const fresh = this.entries.filter((e) => e.n > this.told && now - e.at < CONTEXT_WINDOW_MS);
    if (this.told !== this.seq) {
      this.told = this.seq;
      this.save();
    }
    return fresh
      .slice(-CONTEXT_MAX_LINES)
      .map((e) => `${APP_TAG} ${e.text}\n`)
      .join('');
  }

  /** New chat: what came before is not told again (the record stays for the tool). */
  markAllTold(): void {
    this.told = this.seq;
    this.save();
  }

  /** The whole record for the help tool's `recent` part, newest last. */
  recentLines(now = Date.now()): string[] {
    const list = this.entries.slice(-RECENT_LINES);
    const lastError = [...list].reverse().find((e) => e.type === 'error' && e.detail);
    return list.map((e) => {
      const ago = ageText(now - e.at);
      const more = e === lastError ? ` (details: ${e.detail!.replace(/\n/g, ' | ')})` : '';
      return `${ago}: ${e.text}${more}`;
    });
  }

  clear(): void {
    this.entries = [];
    this.told = this.seq;
    this.save();
  }

  private save() {
    try {
      this.store?.save(JSON.stringify({ entries: this.entries, seq: this.seq, told: this.told }));
    } catch {
      // not kept
    }
  }
}

/** "just now", "5 min ago", "3 h ago", "2 days ago". */
export function ageText(ms: number): string {
  if (ms < 60_000) return 'just now';
  const min = Math.round(ms / 60_000);
  if (min < 60) return `${min} min ago`;
  const h = Math.round(min / 60);
  if (h < 48) return `${h} h ago`;
  return `${Math.round(h / 24)} days ago`;
}

/**
 * How the screen the user is on is told to the model: a plain line, never shown. [path] is the
 * router's path ("/settings/camera"); [pages] names the settings pages by their path part.
 */
export function screenLine(path: string | null | undefined, pages: Record<string, string>): string {
  const p = (path ?? '').replace(/\?.*$/, '').replace(/\/+$/, '');
  if (!p || p === '/' || p === '/index') return '';
  const parts = p.split('/').filter(Boolean);
  if (parts[0] === 'settings') {
    const name = parts[1] ? (pages[parts[1]] ?? cut(parts[1].replace(/[-_]/g, ' '), 40)) : '';
    return `The user is on the Settings${name ? ` › ${name}` : ''} screen.`;
  }
  const fixed: Record<string, string> = {
    memory: 'Memory',
    storage: 'Storage',
    'whats-new': "What's new",
    about: 'About Sidekick',
    notes: 'Notes',
    note: 'Notes',
    person: 'a person in Memory',
    interpret: 'the interpreter',
    erase: 'Delete all data',
    onboarding: 'the first-run pages',
  };
  const name = fixed[parts[0]];
  return name ? `The user is on the ${name} screen.` : '';
}
