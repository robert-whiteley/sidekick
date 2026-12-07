/**
 * Where an answer from memory came from: after the answer is shown, the model says in a short
 * throwaway check which of the notes it was given the answer is drawn from, if any (a number, as
 * the heard-line check in speech-clip.ts did for recordings alone). The chat then shows that note
 * under the answer as a source line the user can open; a heard line with its recording kept also
 * gets its play button. Nothing is shown when the answer used none of them.
 */
import type { Moment } from '@/memory/store';

import { dayLabel } from '@/features/memory/timeline-logic';
import { quoteOf } from '@/features/ask/fresh-view';

import { noteLabel } from './prompt-budget';

/** A note that was in the answer's prompt: a saved fact, or a moment from memory. */
export type GivenNote = { fact: string } | { moment: Moment };

/** The source line under an answer: what kind of note and when, and its words when opened. */
export type AnswerSource = {
  label: string;
  text: string;
  /** A saved fact: the line can open the Memory page where it is kept (and can be changed). */
  fact?: boolean;
  /**
   * An earlier exchange of this chat: its saved id, a short quote of what was said then and its
   * day. The line shows the quote and a tap opens that place in the chat (SourceLine.tsx).
   */
  chat?: { momentId: number; quote: string; day: string };
};

const NOTE_CHARS = 160;
const SHOWN_CHARS = 600;

const textOf = (n: GivenNote) => ('fact' in n ? n.fact : n.moment.text);

/** The notes as they were given to the answer: facts first, then the moments (best first). */
export function givenNotes(facts: string[], moments: Moment[]): GivenNote[] {
  return [...facts.map((fact) => ({ fact })), ...moments.map((moment) => ({ moment }))];
}

export const USED_NOTE_SYSTEM =
  'You check where an answer came from. Reply with one number only: the note the answer is ' +
  'drawn from, or 0 if it is drawn from none of them.';

export function usedNotePrompt(question: string, answer: string, notes: GivenNote[]): string {
  const list = notes
    .map((n, i) => `${i + 1}. ${textOf(n).replace(/\s+/g, ' ').slice(0, NOTE_CHARS)}`)
    .join('\n');
  return `Notes:\n${list}\n\nQuestion: ${question.slice(0, 300)}\nAnswer: ${answer.slice(0, 500)}\n\nNote number:`;
}

/** The model's number → that note (1-based), or none. */
export function parseUsedNote(reply: string, notes: GivenNote[]): GivenNote | undefined {
  const n = Number(/\d+/.exec(reply)?.[0] ?? 0);
  return n >= 1 && n <= notes.length ? notes[n - 1] : undefined;
}

/** The note as a source line. */
export function sourceOf(n: GivenNote, now: Date = new Date()): AnswerSource {
  const text = textOf(n).trim();
  if ('moment' in n) {
    // An exchange of this chat ("Q: …\nA: …"): quoted with its day, and it opens in the chat.
    const qa = /^Q: ([\s\S]*?)\nA: ([\s\S]*)$/.exec(text);
    if (n.moment.kind === 'answer' && qa)
      return {
        label: 'Earlier in this chat',
        text,
        chat: {
          momentId: n.moment.id,
          quote: quoteOf(qa[2]),
          day: dayLabel(n.moment.at, now),
        },
      };
  }
  const shown = text.length > SHOWN_CHARS ? `${text.slice(0, SHOWN_CHARS)}…` : text;
  return 'fact' in n
    ? { label: 'Saved fact', text: shown, fact: true }
    : { label: noteLabel(n.moment), text: shown };
}

/**
 * The note the answer was drawn from, by the model's own word; none when it used none, no notes
 * were given or there is no answer (then nothing is asked).
 */
export async function usedNote(
  question: string,
  answer: string,
  notes: GivenNote[],
  ask: (prompt: string, system: string) => Promise<string>,
): Promise<GivenNote | undefined> {
  if (!notes.length || !answer.trim()) return undefined;
  const reply = await ask(usedNotePrompt(question, answer, notes), USED_NOTE_SYSTEM).catch(
    () => '',
  );
  return parseUsedNote(reply, notes);
}
