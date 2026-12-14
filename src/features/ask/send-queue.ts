/**
 * Messages sent while Sidekick is still answering: they wait in order (shown as queued bubbles,
 * editable and removable until they start) and are answered in turn. "Send now" stops the
 * answer and puts the message first. Pure logic; tested in __tests__/send-queue-test.ts.
 */
import { tx } from '@/i18n';
import type { Heard } from '@/engine/decide-logic';
import type { ChatInput } from '@/engine/many-inputs-logic';

import type { ComposerPhoto, SentFile } from './composer-attachments';

export type QueuedMessage = {
  id: string;
  text: string;
  at: number;
  /** Said, not typed (its answer is spoken). */
  spoken: boolean;
  /** A spoken follow-up in a conversation. */
  followUp: boolean;
  /** Sent Off the record: dropped with the rest of it when the mode is left. */
  offRecord: boolean;
  /** A photo sent with it from the composer: asked about when its turn comes. */
  photo?: ComposerPhoto;
  /** A file sent with it from the composer (it is the chat's attachment by then): its chip. */
  file?: SentFile;
  /** Several photos and files sent with it from the composer: read as one when its turn comes. */
  inputs?: ChatInput[];
  /** Shown in the chat instead of [text] (chat-bridge.ts Outgoing). */
  label?: string;
  /** Where it was asked from, for the answer only. */
  where?: string;
  /** The registry setting it is about (chat-bridge.ts Outgoing). */
  setting?: string;
  /** Heard with Sidekick's name (the wake word): the whole line and whose voice, for the sorter. */
  heard?: Heard;
  /** An action (a send, call, event, alarm…) started while it was being asked: never asked again. */
  acted?: boolean;
};

/** Adds a message at the end; empty text is not queued, unless a photo goes with it. */
export function enqueue(queue: QueuedMessage[], m: QueuedMessage): QueuedMessage[] {
  return m.text.trim() || m.photo || m.inputs?.length
    ? [...queue, { ...m, text: m.text.trim() }]
    : queue;
}

/** Takes a queued message out (Remove, or it started). */
export const withoutQueued = (queue: QueuedMessage[], id: string) =>
  queue.filter((m) => m.id !== id);

/** New text for a queued message, kept in its place; emptied (and no photo), it is removed. */
export function editQueued(queue: QueuedMessage[], id: string, text: string): QueuedMessage[] {
  const t = text.trim();
  if (!t && !queue.find((m) => m.id === id)?.photo) return withoutQueued(queue, id);
  // Edited: the words typed are what is asked and shown (a label goes; where it was asked stays).
  return queue.map((m) => (m.id === id ? { ...m, text: t, label: undefined } : m));
}

/**
 * What the box holds when Edit is pressed on a queued message: its words, with whatever was
 * already typed in the box kept after them (never replaced: the draft is not lost).
 */
export function editBoxText(draft: string, queued: string): string {
  const d = draft.trim();
  return !d || d === queued.trim() ? queued : `${queued}\n${d}`;
}

/**
 * Send now on the message being edited: the box's words are its text, but an emptied box keeps
 * the message as it was (the box being empty must not delete a message that was asked to go now).
 */
export function sendNowEdit(queue: QueuedMessage[], id: string, box: string): QueuedMessage[] {
  return box.trim() ? editQueued(queue, id, box) : queue;
}

/** Send now: the message goes first (the others keep their order). */
export function toFront(queue: QueuedMessage[], id: string): QueuedMessage[] {
  const m = queue.find((x) => x.id === id);
  return m ? [m, ...withoutQueued(queue, id)] : queue;
}

/** The message to answer next, and the queue without it. One being edited (`held`) waits. */
export function takeNext(
  queue: QueuedMessage[],
  held: string | null = null,
): { next: QueuedMessage | null; rest: QueuedMessage[] } {
  const next = queue.find((m) => m.id !== held) ?? null;
  return { next, rest: next ? withoutQueued(queue, next.id) : queue };
}

/** How the answer that just ended was stopped: Stop, or Send now on another message. */
export type StopReason = 'stop' | 'now' | null;

/**
 * The questions still owed an answer after one ends. Send now on a question that got no words
 * yet: it is carried to the next answer, which answers both. Plain Stop means "not that one".
 */
export function unansweredAfter(
  owed: string[],
  ended: { question: string; text: string; stopped: StopReason; failed?: boolean },
): string[] {
  if (ended.stopped === 'now' && !ended.text.trim()) return [...owed, ended.question];
  // An answer that failed on its own (no Stop, no Send now) took the owed questions it carried
  // down with it: they are asked again with the next one, never dropped.
  if (ended.failed && !ended.stopped) return [...owed];
  return [];
}

/** What the model is asked: the questions still owed an answer, then the new one. */
export const withOwed = (owed: string[], question: string) => [...owed, question].join('\n\n');

/**
 * How long a message that never started is kept for a chat that opens again: the app left by
 * Back, or closed by the phone while behind another app, before the model was ready for it.
 * Past this it is no longer asked by itself (asked much later it would surprise).
 */
export const WAITING_KEPT_MS = 10 * 60_000;

/** What is kept of the composer: words typed and not sent when the app went behind another. */
export type KeptDraft = { text: string; at: number };

/**
 * The waiting messages as kept for the next open (JSON), or null when none are. Off the record
 * is never written anywhere. A message being answered is not in the queue any more, so a tool
 * never runs twice for it.
 */
export function waitingToKeep(queue: QueuedMessage[]): string | null {
  const keep = queue.filter((m) => !m.offRecord && !m.file);
  return keep.length ? JSON.stringify(keep) : null;
}

/**
 * What is kept for the next open: the message being asked until its answer begins, then the
 * waiting ones. A kill while the model was still getting ready lost the first (the queue no
 * longer held it), so it was neither asked on reopen nor in the chat.
 */
export const withInflight = (inflight: QueuedMessage | null, queue: QueuedMessage[]) =>
  inflight ? [inflight, ...withoutQueued(queue, inflight.id)] : queue;

const isQueued = (m: unknown): m is QueuedMessage =>
  !!m &&
  typeof (m as QueuedMessage).id === 'string' &&
  typeof (m as QueuedMessage).text === 'string' &&
  typeof (m as QueuedMessage).at === 'number';

/** Kept messages whose action already started: not asked again, the chat says so instead. */
export const interruptedOf = (kept: QueuedMessage[]) => kept.filter((m) => m.acted);
export const askAgainOf = (kept: QueuedMessage[]) => kept.filter((m) => !m.acted);
export const INTERRUPTED_TEXT = tx('Interrupted — check before trying again.');

/**
 * The kept messages a chat opens with, in the order they were sent: those sent in the last
 * [WAITING_KEPT_MS]. A photo that is gone ([exists]) is left out, and its message with it unless
 * words were sent too. A message about a file is not kept: the file was the chat's attachment,
 * which a new open doesn't have, and asked without it the answer would be about nothing.
 */
export function waitingFromKept(
  raw: string | null,
  now: number,
  exists: (path: string) => boolean = () => true,
): QueuedMessage[] {
  let v: unknown;
  try {
    v = JSON.parse(raw ?? '');
  } catch {
    return [];
  }
  if (!Array.isArray(v)) return [];
  const out: QueuedMessage[] = [];
  for (const m of v) {
    if (!isQueued(m) || m.offRecord || m.file) continue;
    if (now - m.at > WAITING_KEPT_MS || m.at - now > 60_000) continue;
    const photo = m.photo && exists(m.photo.path) ? m.photo : undefined;
    if (!m.text.trim() && !photo) continue;
    out.push({
      ...m,
      spoken: !!m.spoken,
      followUp: !!m.followUp,
      offRecord: false,
      photo,
    });
  }
  return out;
}

/** The kept composer words, if they were left in the last [WAITING_KEPT_MS]. */
export function draftFromKept(raw: string | null, now: number): string {
  try {
    const v = JSON.parse(raw ?? '') as Partial<KeptDraft>;
    if (typeof v.text !== 'string' || typeof v.at !== 'number') return '';
    return now - v.at > WAITING_KEPT_MS || v.at - now > 60_000 ? '' : v.text;
  } catch {
    return '';
  }
}
