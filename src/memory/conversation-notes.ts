/** Storage for live conversation notes (moments of kind 'conversation_note'). */
import { getDb } from './db';
import { type HeardLine, type LiveNote, relabelText } from './conversation-note-logic';
import { isDuplicate, type ProposedFollowup } from './followup-logic';
import { notifyFollowupsChanged, suggestFollowups } from './followups';
import { speakerLabel } from './people-logic';
import { errorLabel } from '@/engine/log';

export const NOTE_KIND = 'conversation_note';
const UNTIL_KEY = 'conversationNotes.until';
const LIVE_KEY = 'conversationNotes.live';
/** Older lines are not read (turning notes on doesn't write up last month). */
const LOOKBACK_MS = 2 * 86_400_000;

/** Up to when conversations have been handled (ms). */
export async function notesUntil(): Promise<number> {
  const db = await getDb();
  const r = await db.execute('SELECT value FROM meta WHERE key = ?', [UNTIL_KEY]);
  return Number(r.rows[0]?.value ?? 0);
}

export async function setNotesUntil(at: number) {
  const db = await getDb();
  await db.execute('INSERT OR REPLACE INTO meta (key, value) VALUES (?, ?)', [
    UNTIL_KEY,
    String(at),
  ]);
}

/** The conversation being written up right now, if any. */
export async function loadLive(): Promise<LiveNote | null> {
  const db = await getDb();
  const r = await db.execute('SELECT value FROM meta WHERE key = ?', [LIVE_KEY]);
  try {
    return r.rows[0] ? (JSON.parse(r.rows[0].value as string) as LiveNote) : null;
  } catch {
    return null;
  }
}

export async function saveLive(live: LiveNote | null) {
  const db = await getDb();
  if (!live) await db.execute('DELETE FROM meta WHERE key = ?', [LIVE_KEY]);
  else
    await db.execute('INSERT OR REPLACE INTO meta (key, value) VALUES (?, ?)', [
      LIVE_KEY,
      JSON.stringify(live),
    ]);
}

const toLine = (x: Record<string, unknown>): HeardLine => {
  const id = x.speaker_id as number | null;
  const isOwner = x.is_owner === 1;
  return {
    id: x.id as number,
    at: x.at as number,
    text: x.text as string,
    isOwner,
    speakerId: id,
    broadcast: x.heard_as === 'broadcast',
    named: !isOwner && !!(x.name as string | null),
    who: isOwner
      ? 'Me'
      : id == null
        ? 'Someone'
        : speakerLabel({
            id,
            name: (x.name as string | null) ?? null,
            isOwner: false,
            labelNo: (x.label_no as number | null) ?? null,
            description: (x.description as string | null) ?? null,
            descriptionNo: (x.description_no as number | null) ?? null,
            broadcast: x.heard_as === 'broadcast',
          }),
  };
};

const LINE_SELECT = `SELECT m.id, m.at, m.text, m.speaker_id, s.name, s.is_owner, s.label_no, s.description, s.description_no, s.heard_as
  FROM moments m LEFT JOIN speakers s ON s.id = m.speaker_id
  WHERE m.kind = 'speech' AND length(m.text) > 0`;

/** Kept speech after [after], oldest first (only kept lines: consent rules already applied). */
export async function heardLinesSince(after: number, now = Date.now()): Promise<HeardLine[]> {
  const db = await getDb();
  const r = await db.execute(`${LINE_SELECT} AND m.at > ? ORDER BY m.at LIMIT 2000`, [
    Math.max(after, now - LOOKBACK_MS),
  ]);
  return r.rows.map(toLine);
}

export async function saveNote(from: number, to: number, text: string): Promise<number> {
  const db = await getDb();
  const r = await db.execute('INSERT INTO moments (kind, at, text, from_at) VALUES (?, ?, ?, ?)', [
    NOTE_KIND,
    to,
    text,
    from,
  ]);
  return r.insertId!;
}

/** Rewrites a note as its conversation goes on (searchable again: re-embedded). */
export async function updateNote(
  id: number,
  from: number,
  to: number,
  text: string,
): Promise<boolean> {
  const db = await getDb();
  const r = await db.execute(
    'UPDATE moments SET text = ?, at = ?, from_at = ?, embedded = 0 WHERE id = ? AND kind = ?',
    [text, to, from, id, NOTE_KIND],
  );
  return (r.rowsAffected ?? 0) > 0;
}

/** A note that turned out to be of a broadcast: removed, with its suggestions not yet approved. */
export async function removeNote(id: number) {
  const db = await getDb();
  const r = await db.execute(
    "DELETE FROM followups WHERE source_moment_id = ? AND status = 'suggested'",
    [id],
  );
  await db.execute('DELETE FROM moments_vec WHERE id = ?', [id]);
  await db.execute('DELETE FROM moments WHERE id = ? AND kind = ?', [id, NOTE_KIND]);
  if (r.rowsAffected) notifyFollowupsChanged();
}

const idList = (ids: number[]) => ids.map(() => '?').join(',');

/**
 * Records what voices turned out to be (conversation-note-logic.ts voicesHeardAs). A broadcast
 * voice stops being a person: it leaves the People list, loses a name or name guess the app
 * gave it and the facts suggested from what it said, and its lines show as "TV or radio". Never
 * a voice the owner met, named, wrote notes about, or that agreed to notes. Returns the voices
 * now marked as broadcast.
 */
export async function markHeardAs(broadcast: number[], met: number[]): Promise<number[]> {
  const db = await getDb();
  if (met.length)
    await db.execute(
      `UPDATE speakers SET heard_as = 'met' WHERE is_owner = 0 AND id IN (${idList(met)})`,
      met,
    );
  if (!broadcast.length) return [];
  await db.execute(
    `UPDATE speakers SET heard_as = 'broadcast', name = NULL, name_auto = 0, suggested_name = NULL, suggested_count = 0
     WHERE id IN (${idList(broadcast)}) AND is_owner = 0 AND heard_as IS NULL AND consented_at IS NULL
       AND notes = '' AND (name IS NULL OR name_auto = 1)`,
    broadcast,
  );
  const r = await db.execute(
    `SELECT id FROM speakers WHERE heard_as = 'broadcast' AND id IN (${idList(broadcast)})`,
    broadcast,
  );
  const marked = r.rows.map((x) => x.id as number);
  if (marked.length)
    await db.execute(
      `DELETE FROM facts WHERE status = 'suggested' AND speaker_id IN (${idList(marked)})`,
      marked,
    );
  return marked;
}

/**
 * A note's action items as follow-ups: one still awaiting approval that changed ("by Friday" →
 * "by Monday") is updated rather than suggested again; one said to be done is withdrawn; new ones
 * are suggested. Approved ones are left to the user.
 */
export async function syncNoteFollowups(
  noteId: number,
  proposed: ProposedFollowup[],
  done: string[],
) {
  const db = await getDb();
  const mine = (
    await db.execute(
      "SELECT id, title, due_at, when_text FROM followups WHERE source_moment_id = ? AND status = 'suggested'",
      [noteId],
    )
  ).rows.map((r) => ({
    id: r.id as number,
    title: r.title as string,
    dueAt: (r.due_at as number | null) ?? null,
    whenText: (r.when_text as string | null) ?? '',
  }));
  const like = (a: string, b: string) =>
    isDuplicate({ title: a, dueAt: null }, { title: b, dueAt: null });
  const fresh: ProposedFollowup[] = [];
  let touched = false;
  for (const p of proposed) {
    const m = mine.find((x) => like(x.title, p.title));
    if (!m) fresh.push(p);
    else if (m.dueAt !== p.dueAt || m.title !== p.title) {
      touched = true;
      await db.execute(
        'UPDATE followups SET title = ?, due_at = ?, all_day = ?, when_text = ? WHERE id = ?',
        [p.title, p.dueAt, p.allDay ? 1 : 0, p.whenText, m.id],
      );
    }
  }
  for (const d of done) {
    const m = mine.find((x) => like(x.title, d));
    if (!m) continue;
    touched = true;
    await db.execute("UPDATE followups SET status = 'dismissed' WHERE id = ?", [m.id]);
  }
  if (touched) notifyFollowupsChanged();
  if (fresh.length) await suggestFollowups(fresh);
}

export type StoredNote = { id: number; from: number; to: number; text: string };

export async function getNote(id: number): Promise<StoredNote | null> {
  const db = await getDb();
  const r = await db.execute(
    'SELECT id, at, from_at, text FROM moments WHERE id = ? AND kind = ?',
    [id, NOTE_KIND],
  );
  const x = r.rows[0];
  if (!x) return null;
  return {
    id,
    from: (x.from_at as number | null) ?? (x.at as number),
    to: x.at as number,
    text: x.text as string,
  };
}

/** The note of the conversation that started at [from] (its first line), if one was written. */
export async function noteStartedAt(from: number): Promise<StoredNote | null> {
  const db = await getDb();
  const r = await db.execute(
    'SELECT id, at, from_at, text FROM moments WHERE kind = ? AND from_at = ? ORDER BY id DESC LIMIT 1',
    [NOTE_KIND, from],
  );
  const x = r.rows[0];
  return x ? { id: x.id as number, from, to: x.at as number, text: x.text as string } : null;
}

/** Notes that ended between [from] and [to], oldest first. */
export async function notesBetween(from: number, to: number): Promise<StoredNote[]> {
  const db = await getDb();
  const r = await db.execute(
    'SELECT id, at, from_at, text FROM moments WHERE kind = ? AND at >= ? AND at < ? ORDER BY at',
    [NOTE_KIND, from, to],
  );
  return r.rows.map((x) => ({
    id: x.id as number,
    from: (x.from_at as number | null) ?? (x.at as number),
    to: x.at as number,
    text: x.text as string,
  }));
}

/** What was said during a note's conversation (for its page). */
export async function noteLines(n: StoredNote): Promise<HeardLine[]> {
  const db = await getDb();
  const r = await db.execute(`${LINE_SELECT} AND m.at >= ? AND m.at <= ? ORDER BY m.at LIMIT 500`, [
    n.from,
    n.to,
  ]);
  return r.rows.map(toLine);
}

/**
 * A voice's label changed (described or named after its conversation's note was written): the
 * recent notes call it as the transcript now does. Returns how many notes changed.
 */
export async function relabelNotes(from: string, to: string, now = Date.now()): Promise<number> {
  if (!from || from === to || from === 'Someone') return 0;
  const db = await getDb();
  const r = await db.execute('SELECT id, text FROM moments WHERE kind = ? AND at > ?', [
    NOTE_KIND,
    now - LOOKBACK_MS,
  ]);
  let n = 0;
  for (const x of r.rows) {
    const text = x.text as string;
    const next = relabelText(text, from, to);
    if (next === text) continue;
    await db.execute('UPDATE moments SET text = ?, embedded = 0 WHERE id = ? AND kind = ?', [
      next,
      x.id as number,
      NOTE_KIND,
    ]);
    n++;
  }
  return n;
}

/** What a stored voice is called now (speakerLabel), or null when there is no such voice. */
export async function labelOfSpeaker(id: number): Promise<string | null> {
  const db = await getDb();
  const r = await db.execute(
    'SELECT id, name, is_owner, label_no, description, description_no, heard_as FROM speakers WHERE id = ?',
    [id],
  );
  const x = r.rows[0];
  if (!x) return null;
  return speakerLabel({
    id,
    name: (x.name as string | null) ?? null,
    isOwner: x.is_owner === 1,
    labelNo: (x.label_no as number | null) ?? null,
    description: (x.description as string | null) ?? null,
    descriptionNo: (x.description_no as number | null) ?? null,
    broadcast: x.heard_as === 'broadcast',
  });
}

/** Conversation notes written under a voice's old label call it by its new one (vc13). */
export async function notesFollowLabel(id: number, before: string | null) {
  if (!before) return;
  try {
    const after = await labelOfSpeaker(id);
    if (after && after !== before) await relabelNotes(before, after);
  } catch (e) {
    console.log(`[notes] relabel failed: ${errorLabel(e)}`);
  }
}
