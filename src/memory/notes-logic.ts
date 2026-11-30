/**
 * Notes kept in Sidekick (moments of kind 'note'): a note's first line is its title when it has
 * more than one line, the rest its words. Pure; tested.
 */

export type Note = { id: number; at: number; text: string };

/** The stored text for a note with [title] (may be empty) and [body]. */
export function noteText(title: string, body: string): string {
  const t = title.replace(/\s+/g, ' ').trim();
  const b = body.trim();
  if (!t) return b;
  if (!b) return t;
  return `${t}\n${b}`;
}

/** A note's title and words: its first line is the title when more lines follow. */
export function splitNote(text: string): { title: string; body: string } {
  const t = text.trim();
  const at = t.indexOf('\n');
  if (at < 0) return { title: '', body: t };
  return { title: t.slice(0, at).trim(), body: t.slice(at + 1).trim() };
}

const clip = (t: string, max: number) => {
  const s = t.replace(/\s+/g, ' ').trim();
  return s.length > max ? `${s.slice(0, max - 1)}…` : s;
};

/** What a note is called in a reply or a list: its title, else its first words. */
export function noteName(text: string, max = 40): string {
  const { title, body } = splitNote(text);
  return clip(title || body, max);
}

/** [more] added to the end of the note's words, on a new line. */
export function appendTo(text: string, more: string): string {
  const m = more.trim();
  if (!m) return text;
  return text.trim() ? `${text.trim()}\n${m}` : m;
}

/** The note with its words, its title, or both replaced (empty keeps what it was). */
export function changeNote(text: string, patch: { title?: string; body?: string }): string {
  const cur = splitNote(text);
  return noteText(patch.title?.trim() || cur.title, patch.body?.trim() || cur.body);
}

const day = (at: number) =>
  new Date(at).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });

/** One line per note for the model: its date, title and words (clipped). */
export function noteLine(n: Note, max = 400): string {
  const { title, body } = splitNote(n.text);
  return `${day(n.at)}: ${title ? `“${clip(title, 80)}”: ` : ''}${clip(body, max)}`;
}

const plural = (n: number) => (n === 1 ? '1 note' : `${n} notes`);
const quoted = (notes: Note[], max = 8) => {
  const names = notes.slice(0, max).map((n) => `“${noteName(n.text)}”`);
  const more = notes.length - names.length;
  return `${names.join(', ')}${more > 0 ? ` and ${more} more` : ''}`;
};

/** The confirmation card for deleting [notes]: exactly what and how many. */
export function deleteCard(notes: Note[]): { card: string; button: string } {
  return {
    card: `Delete ${plural(notes.length)} from Sidekick: ${quoted(notes)}? This can’t be undone.`,
    button: notes.length === 1 ? 'Delete' : `Delete ${notes.length}`,
  };
}

export function deleteAsk(notes: Note[]): string {
  return `That is ${plural(notes.length)} in Sidekick: ${quoted(notes)}. Tap Delete below to remove ${notes.length === 1 ? 'it' : 'them'}.`;
}

export function deletedLine(deleted: number): string {
  return deleted ? `Deleted ${plural(deleted)} from Sidekick.` : 'Nothing was deleted.';
}

/** The in-app page of one note. */
export const noteHref = (id: number) => `/notes/${id}`;
