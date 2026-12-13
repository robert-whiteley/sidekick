/**
 * The note tool: notes are kept in Sidekick by default (memory/notes.ts), where they can be
 * read, searched, added to, changed and deleted by asking (deleting after a card that says
 * exactly what and how many); memory_search finds them with everything else. The "Where notes
 * go" setting (notes_app) can name a notes app on the phone instead: a new note is then handed
 * to that app and kept there, not here. Which note a request means is the model's pick from the
 * real list (data-answer.ts), never a guess in code.
 */
import { screenLink } from '@/integrations/open-item';
import { handToNotesApp, installedNoteApps } from '@/integrations/note-apps';
import { asksForAccount, IN_SIDEKICK, noteAppLabel } from '@/integrations/note-apps-logic';
import type { AttachContext } from '@/integrations/share';
import type { ItemLink, PlannedAction } from '@/integrations/types';
import {
  appendTo,
  changeNote,
  deleteAsk,
  deleteCard,
  deletedLine,
  type Note,
  noteHref,
  noteLine,
  noteName,
  splitNote,
} from '@/memory/notes-logic';
import { deleteNotes, getNote, listNotes, saveNote, searchNotes, updateNote } from '@/memory/notes';

import { record } from './activity';
import { continueAfter } from './continue-request';
import { answerFromData, pickFromList, type Ask } from './data-answer';
import { errorLabel } from './log';
import { notices } from './notices';
import { getSettings } from './settings';

type Reply = Extract<PlannedAction, { kind: 'reply' }>;
const reply = (text: string, links?: ItemLink[], done?: boolean): Reply => ({
  kind: 'reply',
  text,
  ...(links?.length ? { links } : {}),
  ...(done === undefined ? {} : { done }),
});

/** The Notes tab of Memory. */
export const NOTES_LINK = screenLink('Open notes', '/memory?tab=notes');
const openLink = (n: Pick<Note, 'id' | 'text'>): ItemLink =>
  screenLink(`Open “${noteName(n.text, 24)}”`, noteHref(n.id));

/** How many notes are read for a request (newest, or those with its words). */
const CANDIDATES = 40;

export type NoteCall = { do: string; text: string; title: string; about: string; of?: string };

/** The notes app chosen in "Where notes go", or null for Sidekick. */
export function chosenNotesApp(): string | null {
  const v = getSettings().notesIn;
  return v && v !== IN_SIDEKICK ? v : null;
}

/** A new note: kept in Sidekick, or handed to the chosen notes app. */
async function addNote(a: NoteCall, offRecord: boolean): Promise<Reply> {
  const body = a.text.trim();
  const title = a.title.trim();
  if (!body && !title) return reply('What should the note say?');
  const pkg = chosenNotesApp();
  if (pkg) {
    const apps = installedNoteApps();
    const name = noteAppLabel(pkg, apps);
    if (apps.some((x) => x.pkg === pkg)) {
      const how = await handToNotesApp(pkg, title, body || title);
      if (how === 'app')
        return reply(
          `I handed the note to ${name}. Save it there` +
            (asksForAccount(pkg) ? ' (it may ask which account first).' : '.'),
          undefined,
          true,
        );
      if (how === 'sheet')
        return reply(`Pick ${name} on the share sheet and save the note there.`, undefined, true);
    }
    // Not on the phone any more, or it wouldn't take it: kept here, and said.
    if (offRecord)
      return reply(`${name} didn’t open, and you’re off the record, so nothing was saved.`);
    const id = await saveNote(title, body);
    return reply(
      `${name} didn’t open, so I saved the note in Sidekick instead.`,
      id ? [openLink({ id, text: title || body })] : undefined,
      id !== null,
    );
  }
  if (offRecord)
    return reply(
      "You're off the record, so I won't keep that. Leave Off the record and say it again.",
    );
  const id = await saveNote(title, body);
  if (id === null) return reply('What should the note say?');
  return reply(
    `Saved your note “${noteName(title || body)}”.`,
    [openLink({ id, text: title || body })],
    true,
  );
}

/** The notes a request is about: those with its words, else the newest. */
async function candidates(a: NoteCall, what: string): Promise<Note[]> {
  // Finding: the words may come as text ("Find my note about the boiler" → text "boiler").
  const words = a.about.trim() || a.title.trim() || (what === 'show' ? a.text.trim() : '');
  const found = words ? await searchNotes(words, CANDIDATES) : [];
  return found.length ? found : listNotes(CANDIDATES);
}

/** The catalog's choices (tools-logic.ts NOTE_DOS) → what is done; earlier words still work. */
const DOES: Record<string, string> = { new: 'add', find: 'show' };

/** The note tool: a new note (default), find, add to, change or delete. */
export async function notesTool(
  a: NoteCall,
  question: string,
  ask: Ask,
  now: Date,
  opts: { offRecord?: boolean; attach?: AttachContext } = {},
): Promise<PlannedAction> {
  const what = DOES[a.do] ?? (a.do || 'add');
  // Something sent, shared or copied is kept in the capture inbox (capture-tool.ts), not as a note.
  if (what === 'keep') {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { keepThis } = require('./capture-tool') as typeof import('./capture-tool');
    return keepThis(a, opts.attach, !!opts.offRecord);
  }
  if (what === 'add') return addNote(a, !!opts.offRecord);
  let notes: Note[];
  try {
    notes = await candidates(a, what);
  } catch (e) {
    console.log(`[notes] list failed: ${errorLabel(e)}`);
    return reply('I couldn’t read your notes.');
  }
  const app = chosenNotesApp();
  const elsewhere = app
    ? ` Notes handed to ${noteAppLabel(app, installedNoteApps())} are kept there; I can’t read them.`
    : '';
  if (!notes.length) return reply(`You have no notes in Sidekick.${elsewhere}`, [NOTES_LINK]);
  const lines = notes.map((n) => noteLine(n));
  if (what === 'show') {
    const said = await answerFromData(
      ask,
      question,
      "The user's notes kept in Sidekick, newest or best matching first",
      lines.join('\n'),
      now,
      300,
    );
    const links = notes.length === 1 ? [openLink(notes[0]), NOTES_LINK] : [NOTES_LINK];
    return reply(said ?? lines.slice(0, 8).join('\n'), links);
  }
  const picked = await pickFromList(ask, question, "The user's notes", lines);
  const chosen = (picked ?? []).map((i) => notes[i]);
  if (!chosen.length)
    return reply(
      `I couldn’t tell which note you mean. Your notes: ${notes
        .slice(0, 8)
        .map((n) => `“${noteName(n.text)}”`)
        .join('; ')}.`,
      [NOTES_LINK],
    );
  if (what === 'append' || what === 'change') {
    if (chosen.length !== 1)
      return reply(
        `That could be ${chosen.map((n) => `“${noteName(n.text)}”`).join(' or ')}. Which one?`,
      );
    const n = chosen[0];
    if (!a.text.trim() && !(what === 'change' && a.title.trim()))
      return reply(
        what === 'append'
          ? `What should I add to “${noteName(n.text)}”?`
          : `What should “${noteName(n.text)}” say now?`,
      );
    const next =
      what === 'append'
        ? appendTo(n.text, a.text)
        : changeNote(n.text, { title: a.title, body: a.text });
    if (!(await updateNote(n.id, next))) return reply('That note is gone.', [NOTES_LINK]);
    return reply(
      what === 'append'
        ? `Added to your note “${noteName(next)}”.`
        : `Changed your note “${noteName(next)}”.`,
      [openLink({ id: n.id, text: next })],
      true,
    );
  }
  // Delete: nothing goes until the card is tapped; it says exactly what and how many.
  const card = deleteCard(chosen);
  continueAfter({
    key: 'notes-delete',
    text: card.card,
    label: card.button,
    approval: true,
    noRerun: true,
    byVoice: true,
    run: async () => {
      let n = 0;
      try {
        n = await deleteNotes(chosen.map((x) => x.id));
      } catch (e) {
        console.log(`[notes] delete failed: ${errorLabel(e)}`);
      }
      const text = deletedLine(n);
      record({
        tool: 'note',
        kind: 'note',
        app: 'Sidekick',
        item: chosen.map((x) => noteName(x.text)).join(', '),
        open: null,
        status: n > 0 ? 'done' : 'failed',
        note: text,
        by: 'sidekick',
      });
      notices.post({ key: `notes-deleted:${Date.now()}`, kind: 'info', text });
      return true;
    },
  });
  return reply(deleteAsk(chosen), [NOTES_LINK]);
}

/** "Open in <app>" on a note's page: the note handed to [pkg] (or the share sheet). */
export async function openNoteIn(id: number, pkg: string | null): Promise<string> {
  const n = await getNote(id);
  if (!n) return 'This note was deleted.';
  const { title, body } = splitNote(n.text);
  const how = await handToNotesApp(pkg, title, body || title);
  if (how === 'none') return 'That app didn’t open.';
  return '';
}
