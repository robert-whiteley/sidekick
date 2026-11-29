/**
 * The one main chat, reachable from every other page. There are no side chats: a question asked
 * on Settings, Memory or any other page goes into the main chat (same thread, same queue, same
 * history), through the chat screen's own send path. The chat screen (AskScreen, which stays
 * mounted under the other pages) registers that path here and publishes its latest exchange; the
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

/** A message about one thing on a page: `About “Online lookup”: what does this do?`. */
export function aboutMessage(subject: string | null, text: string): string {
  const t = text.trim();
  if (!subject) return t;
  return `About “${subject}”: ${t || DEFAULT_ABOUT_QUESTION}`;
}
export const DEFAULT_ABOUT_QUESTION = 'What does this do?';

type Sender = (text: string) => void;

export class ChatBridge {
  private sender: Sender | null = null;
  private current: ChatTail = EMPTY;
  private about: string | null = null;
  private listeners = new Set<() => void>();

  /** The chat screen's send path (typed text: queued while answering, like any message). */
  setSender(s: Sender | null) {
    this.sender = s;
    this.emit();
  }

  /** The main chat is there to take a message. */
  get available(): boolean {
    return this.sender !== null;
  }

  get tail(): ChatTail {
    return this.current;
  }

  /** What the next message from the bar is about (a setting's name), or null. */
  get subject(): string | null {
    return this.about;
  }

  /** "Ask about this" on a setting: the bar opens with it as the subject. */
  askAbout(subject: string | null) {
    this.about = subject;
    this.emit();
  }

  publish(tail: ChatTail) {
    this.current = tail;
    this.emit();
  }

  /** Sends into the main chat; false when the chat isn't there or there is nothing to send. */
  send(text: string): boolean {
    const message = aboutMessage(this.about, text);
    if (!this.sender || !message) return false;
    this.about = null;
    this.sender(message);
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
