import SidekickNative from '../../modules/sidekick-native';
import { backgroundPassAllowed, heldBack } from './background-budget';
import { askLlmInBackground, cancelLlm } from './llm';
import { notices } from './notices';
import { getSettings } from './settings';
import {
  actionFollowups,
  type Conversation,
  conversationEnded,
  freshLive,
  joinNames,
  kindPrompt,
  type LiveNote,
  markBroadcast,
  mergeNotes,
  notePassDue,
  notePrompt,
  noticeWanted,
  noteText,
  parseKind,
  parseNote,
  parseNoteText,
  type ConversationNote,
  splitConversations,
  voicesHeardAs,
  withPeopleNow,
  withSomeone,
} from '@/memory/conversation-note-logic';
import {
  heardLinesSince,
  loadLive,
  markHeardAs,
  notesUntil,
  noteStartedAt,
  removeNote,
  saveLive,
  saveNote,
  setNotesUntil,
  syncNoteFollowups,
  updateNote,
} from '@/memory/conversation-notes';
import { errorLabel } from './log';

let running: Promise<void> | null = null;
let cancelled = false;

/**
 * The model's reading of what [c] is, applied to its voices: broadcast voices stop being people
 * and people who took turns with the owner are confirmed (voicesHeardAs). Returns [c] as it now
 * stands; when nobody is left in it, it was a TV or radio playing and gets no note.
 */
async function applyKind(c: Conversation, reply: string): Promise<Conversation> {
  const kind = parseKind(reply);
  if (!kind) return c;
  const v = voicesHeardAs(c, kind);
  const marked = await markHeardAs(v.broadcast, v.met);
  if (marked.length) console.log(`[notes] ${marked.length} voice(s) are a broadcast, not people`);
  return markBroadcast(c, marked);
}

/** Notes off: only asks what the talk is, once it is over, so a TV still makes no people. */
async function kindPass(c: Conversation, live: LiveNote, now: number): Promise<LiveNote | null> {
  const { text } = await askLlmInBackground(kindPrompt(c), null, { maxTokens: 8 }, 'kind');
  if (cancelled) return null;
  await applyKind(c, text);
  return { ...live, handled: c.lines.length, passAt: now };
}

/** How a pass asks the model: in the background by itself, or at once when the user asked. */
type AskNote = (prompt: string) => Promise<{ text: string }>;
const inBackground: AskNote = (prompt) =>
  askLlmInBackground(prompt, null, { maxTokens: 240 }, 'notes');

/**
 * One model pass over [c]: writes or rewrites its note. Null if cancelled (try again later).
 * [asked]: the user asked for the notes now (meeting-notes.ts), so no chat line is posted.
 */
async function notePass(
  heard: Conversation,
  live: LiveNote,
  ended: boolean,
  now: number,
  ask: AskNote = inBackground,
  asked = false,
) {
  const { text } = await ask(notePrompt(heard, live.note, live.handled));
  if (cancelled && !asked) return null;
  const c = await applyKind(heard, text);
  if (!withSomeone(c)) {
    // A broadcast: no note of it (one begun before that was clear is removed). A voice heard
    // later in it that is not yet known as a broadcast voice gets a fresh pass.
    if (live.noteId != null) {
      await removeNote(live.noteId);
      notices.dismiss(`conversation-note-${live.noteId}`);
    }
    return { ...freshLive(c.from), handled: c.lines.length, passAt: now };
  }
  const parsed = parseNote(text, c);
  const next: LiveNote = { ...live, handled: c.lines.length, passAt: now };
  if (!parsed) return next; // nothing useful yet: the next pass reads the whole conversation again
  const note = mergeNotes(live.note, parsed);
  next.note = note;
  if (next.noteId == null) next.noteId = await saveNote(c.from, c.to, noteText(note));
  else if (!(await updateNote(next.noteId, c.from, c.to, noteText(note))))
    return { ...next, deleted: true }; // deleted on its page while it went on
  await syncNoteFollowups(next.noteId, actionFollowups(note.actions, c.to, next.noteId), note.done);
  next.postedAt ??= now;
  // One faint line per conversation, updated in place (same key, same position); none for
  // conversations long over (first run after an update reads the day's backlog).
  if (!asked && noticeWanted(c, now))
    notices.post({
      key: `conversation-note-${next.noteId}`,
      kind: 'info',
      text: `${ended ? 'Notes from' : 'Live notes:'} your chat with ${joinNames(note.people)}`,
      href: `/note/${next.noteId}`,
      at: next.postedAt,
    });
  return next;
}

/**
 * Who was there as the transcript now calls them, written into the note without a model pass:
 * a voice described or named since the note was written ("Person 3" → "Person (asked for
 * bread)"), or a short line given to a known voice, no longer leaves it saying "Someone".
 */
async function peopleNow(c: Conversation, state: LiveNote, now: number): Promise<LiveNote> {
  if (state.noteId == null || !state.note || state.deleted) return state;
  const note = withPeopleNow(state.note, c);
  if (!note) return state;
  if (!(await updateNote(state.noteId, c.from, c.to, noteText(note))))
    return { ...state, deleted: true };
  const next = { ...state, note };
  await saveLive(next);
  if (noticeWanted(c, now))
    notices.post({
      key: `conversation-note-${state.noteId}`,
      kind: 'info',
      text: `Live notes: your chat with ${joinNames(note.people)}`,
      href: `/note/${state.noteId}`,
      at: state.postedAt ?? now,
    });
  return next;
}

/**
 * Live notes of conversations heard with Listen on: a note as soon as someone else is in the
 * conversation and something useful was said, updated every few lines or at a pause while it
 * goes on. Like the other background passes it runs only when the model is already loaded,
 * after any answer, in a scratch chat; a question cancels it. Off the record: nothing is written.
 * Each pass also says whether the talk is people or a broadcast (TV, radio, a video); with notes
 * off, that one question is still asked once per conversation.
 */
export function updateConversationNotes(now = Date.now()): Promise<void> {
  if (running) return running;
  const notesOn = (getSettings().conversationNotes ?? 'auto') !== 'off';
  cancelled = false;
  running = (async () => {
    const convs = splitConversations(await heardLinesSince(await notesUntil(), now));
    if (!convs.length) return;
    if (getSettings().offTheRecord) {
      await setNotesUntil(convs[convs.length - 1].to);
      await saveLive(null);
      return;
    }
    const listening = SidekickNative.listenActive();
    let live = await loadLive();
    for (let i = 0; i < convs.length; i++) {
      const c = convs[i];
      const ended = conversationEnded(c, i === convs.length - 1, now, listening);
      let state = live?.from === c.from ? live : freshLive(c.from);
      state = await peopleNow(c, state, now);
      const due = notesOn
        ? notePassDue(c, state, now, ended)
        : ended && withSomeone(c) && state.handled < c.lines.length;
      if (due) {
        if (!SidekickNative.llmIsLoaded()) return; // written when the model is next loaded
        // Over the background budget, or the phone is hot: written on a later tick.
        if (!backgroundPassAllowed(notesOn ? 'notes' : 'kind')) return;
        const next = notesOn ? await notePass(c, state, ended, now) : await kindPass(c, state, now);
        if (!next) return;
        state = next;
        live = next;
        await saveLive(next);
      }
      // A note deleted on its page gets no more passes: its conversation counts as finished.
      const finished = !withSomeone(c) || !!state.deleted || state.handled >= c.lines.length;
      if (!ended || !finished) return;
      if (state.noteId != null && state.note && !state.deleted && noticeWanted(c, now)) {
        // The line says "Notes from…" once the conversation is over.
        notices.post({
          key: `conversation-note-${state.noteId}`,
          kind: 'info',
          text: `Notes from your chat with ${joinNames(state.note.people)}`,
          href: `/note/${state.noteId}`,
          at: state.postedAt ?? now,
        });
      }
      await setNotesUntil(c.to);
      live = null;
      await saveLive(null);
    }
  })()
    .catch((e) => {
      // Held back (a question, or the phone hot): tried again on a later tick.
      if (!cancelled && !heldBack(e))
        console.log(`[notes] conversation note failed: ${errorLabel(e)}`);
    })
    .finally(() => {
      running = null;
    });
  return running;
}

/** Stops a running pass so a question gets the model at once. */
export async function stopConversationNotes() {
  if (!running) return;
  cancelled = true;
  cancelLlm();
  await running;
}

/**
 * The notes of [c] written or brought up to date now, because the user asked for them
 * (meeting-notes.ts): the same pass, prompt and storage as the live notes, run at once in the
 * foreground. With notes switched off or off the record the pass reads the conversation and
 * nothing is saved. Null when it was a broadcast or nothing useful was said.
 */
export async function noteNow(
  c: Conversation,
  ask: AskNote,
  now = Date.now(),
): Promise<{ note: ConversationNote; noteId: number | null } | null> {
  await stopConversationNotes();
  // The live notes wait while this runs (one pass at a time: never two notes of one talk).
  const work = (async () => {
    const keep =
      (getSettings().conversationNotes ?? 'auto') !== 'off' && !getSettings().offTheRecord;
    if (!keep) {
      const { text } = await ask(notePrompt(c));
      const note = parseNote(text, c);
      return note && parseKind(text) !== 'broadcast' ? { note, noteId: null } : null;
    }
    const live = await loadLive();
    const mine = live?.from === c.from && !live.deleted;
    const stored = mine ? null : await noteStartedAt(c.from);
    const state: LiveNote = mine
      ? live
      : stored
        ? { ...freshLive(c.from), noteId: stored.id, note: parseNoteText(stored.text) }
        : freshLive(c.from);
    // A note written before reads only what was said since; one read back from storage has no
    // count of lines, so the whole conversation is read again and merged.
    const next = await notePass(c, state, true, now, ask, true);
    if (!next?.note || next.deleted) return null;
    // Still the conversation the live notes are on: they carry on from here.
    if (mine || c.to > (await notesUntil())) await saveLive(next);
    return { note: next.note, noteId: next.noteId };
  })();
  running = work
    .then(
      () => {},
      () => {},
    )
    .finally(() => {
      running = null;
    });
  return work;
}
