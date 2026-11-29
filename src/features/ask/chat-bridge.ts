/**
 * The one main chat, reachable from every other page. There are no side chats: a question asked
 * on Settings, Memory or any other page goes into the main chat (same thread, same queue, same
 * history), through the chat screen's own send path. The chat screen (AskScreen, which stays
 * mounted under the other pages) registers that path here and publishes its latest exchange; a
 * message sent while it is not mounted (a page opened by a link) waits and is delivered when it
 * is; the
 * docked "Ask Sidekick" bar (AskBar.tsx) shows that exchange and sends through it. Opening the
 * full chat shows the same messages. Pure state + listeners; tested in __tests__/ask-bar-test.tsx.
 */
import type { ChatMessage } from './chat-logic';

/** The end of the main chat, as the bar shows it: the last question and its answer so far. */
export type ChatTail = {
  question: ChatMessage | null;
  reply: ChatMessage | null;
  /** The answer being written has no words yet: what Sidekick is doing ("Thinking…"). */
  progress: string;
  /** Messages sent while answering, waiting their turn. */
  queued: number;
};

const EMPTY: ChatTail = { question: null, reply: null, progress: '', queued: 0 };

/** The last question and its answer (or the last answer alone, e.g. a read-out message). */
export function chatTail(msgs: ChatMessage[], progress = '', queued = 0): ChatTail {
  const last = msgs.at(-1);
  if (!last) return { ...EMPTY, queued };
  if (last.role === 'user') return { question: last, reply: null, progress, queued };
  const before = msgs.at(-2);
  return {
    question: before?.role === 'user' ? before : null,
    reply: last,
    progress: last.pending && !last.text ? progress : '',
    queued,
  };
}

/** What a message from the bar is about: a row's name and, for a setting, its registry id. */
export type Subject = { name: string; id?: string };

/**
 * A message about one thing on a page. A setting is named with its registry id, which is the
 * help tool's `setting` argument word for word (tools-logic.ts), so the answer is about that
 * setting: `About the “Online lookup” setting (online_lookup): What does this do?`. Anything else
 * by its name: `About “Storage”: what does this do?`.
 */
export function aboutMessage(subject: Subject | string | null, text: string): string {
  const t = text.trim();
  if (!subject) return t;
  const sub = typeof subject === 'string' ? { name: subject } : subject;
  const q = t || DEFAULT_ABOUT_QUESTION;
  return sub.id ? `About the “${sub.name}” setting (${sub.id}): ${q}` : `About “${sub.name}”: ${q}`;
}
export const DEFAULT_ABOUT_QUESTION = 'What does this do?';

type Sender = (text: string) => void;

export class ChatBridge {
  private sender: Sender | null = null;
  private current: ChatTail = EMPTY;
  private about: Subject | null = null;
  /** Sent while the chat screen was not there (a page opened by a link): delivered when it is. */
  private waiting: string[] = [];
  private listeners = new Set<() => void>();

  /**
   * The chat screen's send path (typed text: queued while answering, like any message). What
   * was sent before the chat was there is delivered once the screen has finished mounting.
   */
  setSender(s: Sender | null) {
    this.sender = s;
    if (s && this.waiting.length)
      void Promise.resolve().then(() => {
        if (this.sender !== s) return;
        const all = this.waiting;
        this.waiting = [];
        all.forEach((m) => s(m));
        this.emit();
      });
    this.emit();
  }

  /** The chat screen is mounted: a message goes straight in. */
  get available(): boolean {
    return this.sender !== null;
  }

  /** Messages waiting for the chat screen to open. */
  get undelivered(): number {
    return this.waiting.length;
  }

  get tail(): ChatTail {
    return this.current;
  }

  /** What the next message from the bar is about (a setting's name), or null. */
  get subject(): string | null {
    return this.about?.name ?? null;
  }

  /** "Ask about this" on a row: the bar opens with it as the subject ([id]: a registry setting). */
  askAbout(subject: string | null, id?: string) {
    this.about = subject ? { name: subject, id } : null;
    this.emit();
  }

  publish(tail: ChatTail) {
    this.current = tail;
    this.emit();
  }

  /**
   * Sends into the main chat; false when there is nothing to send. With the chat screen not
   * mounted the message waits here and goes in when it mounts ([available] says which).
   */
  send(text: string): boolean {
    const message = aboutMessage(this.about, text);
    if (!message) return false;
    this.about = null;
    if (this.sender) this.sender(message);
    else this.waiting.push(message);
    this.emit();
    return true;
  }

  subscribe = (l: () => void) => {
    this.listeners.add(l);
    return () => void this.listeners.delete(l);
  };

  private emit() {
    this.listeners.forEach((l) => l());
  }
}

/** The app's one bridge to its one chat. */
export const chatBridge = new ChatBridge();
