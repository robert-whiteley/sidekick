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
  /**
   * The answer being written has no words yet: what Sidekick is doing ("Thinking…").
   * Undefined while nothing is being answered, so the bar's dot stays still (ReplyState.tsx).
   */
  progress?: string;
  /** Messages sent while answering, waiting their turn. */
  queued: number;
};

const EMPTY: ChatTail = { question: null, reply: null, progress: undefined, queued: 0 };

/**
 * The last question and its answer (or the last answer alone, e.g. a read-out message).
 * [progress] is undefined while nothing is being answered.
 */
export function chatTail(msgs: ChatMessage[], progress?: string, queued = 0): ChatTail {
  const last = msgs.at(-1);
  if (!last) return { ...EMPTY, queued };
  if (last.role === 'user') return { question: last, reply: null, progress, queued };
  const before = msgs.at(-2);
  return {
    question: before?.role === 'user' ? before : null,
    reply: last,
    progress: last.pending && !last.text ? progress : undefined,
    queued,
  };
}

/**
 * What a message from the bar is about: a row's name, for a setting its registry id, the page it
 * is on ("Camera & audio"), and what the row's sheet says about it (for a row that is not a
 * registry setting, whose facts the answer has no other way to get: "Storage").
 */
export type Subject = { name: string; id?: string; page?: string; desc?: string };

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

/**
 * The same message as the user sees it in the chat: the setting by its name only, never its id
 * (`About “Keep video for”: What does this do?`).
 */
export function aboutLabel(subject: Subject | string | null, text: string): string {
  const t = text.trim();
  if (!subject) return t;
  const name = typeof subject === 'string' ? subject : subject.name;
  return `About “${name}”: ${t || DEFAULT_ABOUT_QUESTION}`;
}

/**
 * Where it was asked, for the answer only (so it doesn't say "open Settings" to someone who is
 * there): `The user asked this in Settings › Camera & audio, where the “Keep video for” setting
 * is on screen.` A row that is not a registry setting adds what its sheet says: the answer has
 * nothing else to go on, and without it "About “Storage”: What does this do?" was answered with
 * a guess (phone, vc16). A registry setting's facts come from the app guide (assistant.ts).
 */
export function aboutWhere(subject: Subject | null): string | undefined {
  if (!subject) return undefined;
  const what = subject.id ? `the “${subject.name}” setting` : `“${subject.name}”`;
  const page = subject.page === 'Settings' ? 'Settings' : `Settings › ${subject.page}`;
  const place = subject.page ? `The user asked this in ${page}, where ${what} is on screen.` : '';
  const desc = subject.desc?.trim();
  const says = !subject.id && desc ? `What the app says about “${subject.name}”: ${desc}` : '';
  return [place, says].filter(Boolean).join(' ') || undefined;
}

/** A message for the chat: the words the model gets, and what the chat shows and adds. */
export type Outgoing = {
  text: string;
  /** Shown in the chat instead of [text] (the setting's id stays out of sight). */
  label?: string;
  /** Where it was asked, for the answer only. */
  where?: string;
  /**
   * The registry setting it is about ("Ask about this" on a setting): its facts go into the
   * answer whatever the sorter chose, so a typed question keeps the setting (assistant.ts).
   */
  setting?: string;
};

type Sender = (text: string, extra?: Omit<Outgoing, 'text'>) => void;

export class ChatBridge {
  private sender: Sender | null = null;
  private current: ChatTail = EMPTY;
  private about: Subject | null = null;
  /** The screen the user is on, as a line for the answer only (shown.ts screenLine). */
  private screen = '';
  /** Sent while the chat screen was not there (a page opened by a link): delivered when it is. */
  private waiting: Outgoing[] = [];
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
        all.forEach(({ text, ...extra }) => s(text, extra));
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

  /**
   * "Ask about this" on a row: the bar opens with it as the subject ([id]: a registry setting;
   * [page]: the page it is on; [desc]: what the row's sheet says).
   */
  askAbout(subject: string | null, id?: string, page?: string, desc?: string) {
    this.about = subject ? { name: subject, id, page, desc } : null;
    this.emit();
  }

  /** The line telling the model which screen a message from the bar was sent from. */
  setScreen(line: string) {
    this.screen = line;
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
    const extra = this.about
      ? {
          label: aboutLabel(this.about, text),
          where: aboutWhere(this.about),
          ...(this.about.id ? { setting: this.about.id } : {}),
        }
      : this.screen
        ? { where: this.screen }
        : {};
    this.about = null;
    if (this.sender) this.sender(message, extra);
    else this.waiting.push({ text: message, ...extra });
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
