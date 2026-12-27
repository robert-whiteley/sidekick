import { drafts, heldDraft } from '@/engine/actions';
import { sourceOf } from '@/engine/answer-source';
import { t } from '@/i18n';
import type { Draft } from '@/integrations/types';
import { loadChatStart } from '@/memory/chat-state';
import { getDb } from '@/memory/db';
import { pending } from '@/memory/outbox';
import { ftsQuery } from '@/memory/search-logic';
import { factOf, momentOf } from '@/memory/store';
import {
  type ChatMessage,
  type NoteRef,
  HISTORY_EXCHANGES,
  historyToMessages,
  parseShown,
  restoredDraft,
} from './chat-logic';
import { type ChatHit, chatHitOf } from './fresh-view';

/**
 * Saved exchanges (typed, spoken and photo questions), oldest first, for the chat: the last
 * [exchanges], or the ones before [before] when the chat is scrolled to its top. Only those since
 * the last New chat (memory keeps the rest). Empty: there is nothing older.
 */
export async function loadChatHistory(
  exchanges = HISTORY_EXCHANGES,
  before?: number,
  /** A jump to a recalled exchange reaches back past the last New chat too. */
  opts: { all?: boolean } = {},
): Promise<ChatMessage[]> {
  const db = await getDb();
  const since = opts.all ? 0 : loadChatStart();
  const r = await db.execute(
    "SELECT id, at, kind, text, photo_path, card, shown FROM moments WHERE kind IN ('answer', 'photo', 'picture') AND text LIKE 'Q: %' AND at >= ? AND at < ? ORDER BY at DESC LIMIT ?",
    [since, before ?? Number.MAX_SAFE_INTEGER, exchanges],
  );
  const rows = r.rows.map((row) => ({
    id: row.id as number,
    at: row.at as number,
    kind: row.kind as string,
    text: row.text as string,
    photoPath: (row.photo_path as string | null) ?? null,
    card: (row.card as string | null) ?? null,
    shown: (row.shown as string | null) ?? null,
  }));
  // A draft card saved with a reply is drawn from the live drafts: put back as it last was (one
  // still alive in this run wins).
  for (const row of rows) {
    const d = parseShown(row.shown)?.draft;
    if (d && !drafts.get(d.id)) drafts.put(restoredDraft(d));
  }
  return historyToMessages(
    await Promise.all(
      rows.map(async (row) => {
        const ref = parseShown(row.shown)?.source;
        return ref ? { ...row, source: await noteOf(ref) } : row;
      }),
    ),
  );
}

/** The note as a source line, read afresh: its day is counted from now, and a deleted one is gone. */
async function noteOf(ref: NoteRef) {
  try {
    if ('moment' in ref) {
      const moment = await momentOf(ref.moment);
      return moment ? sourceOf({ moment }) : undefined;
    }
    const fact = await factOf(ref.fact);
    return fact ? sourceOf({ fact }) : undefined;
  } catch {
    return undefined;
  }
}

/**
 * Messages that were waiting to send when a backup was made and came back with it, for the end of
 * the chat: each with its card, unless the exchange it belongs to is on screen ([shown]). Nothing
 * sends one but a tap on its card, so it is shown at every open until it is sent or cancelled.
 */
export async function heldMessages(
  shown: readonly ChatMessage[],
  now = Date.now(),
): Promise<ChatMessage[]> {
  const out: ChatMessage[] = [];
  for (const row of await pending()) {
    let d: Draft;
    try {
      d = JSON.parse(row.draft) as Draft;
    } catch {
      continue;
    }
    if (!d.held) continue;
    if (!drafts.get(d.id)) drafts.put(heldDraft(d, now));
    if (shown.some((m) => m.draftId === d.id)) continue;
    out.push({
      id: `held-${d.id}`,
      role: 'assistant',
      text: t('This was waiting to send when your backup was made. It has not been sent.'),
      at: now,
      draftId: d.id,
    });
  }
  return out;
}

/**
 * Search the saved exchanges by the words typed (the chat's search): newest first, each with its
 * id so a tap can jump to it. Plain words, like any search box; what the model recalls for a
 * question goes through memory search instead.
 */
export async function searchChatHistory(query: string, limit = 25): Promise<ChatHit[]> {
  const fq = ftsQuery(query);
  if (!fq) return [];
  const db = await getDb();
  const r = await db.execute(
    "SELECT m.id, m.at, m.text FROM moments_fts f JOIN moments m ON m.id = f.rowid WHERE moments_fts MATCH ? AND m.kind IN ('answer', 'photo', 'picture') AND m.text LIKE 'Q: %' ORDER BY m.at DESC LIMIT ?",
    [fq, limit],
  );
  return r.rows
    .map((row) =>
      chatHitOf({ id: row.id as number, at: row.at as number, text: row.text as string }),
    )
    .filter((h): h is ChatHit => !!h);
}
