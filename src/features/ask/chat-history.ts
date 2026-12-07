import { loadChatStart } from '@/memory/chat-state';
import { getDb } from '@/memory/db';
import { type ChatMessage, HISTORY_EXCHANGES, historyToMessages } from './chat-logic';

/**
 * Saved exchanges (typed, spoken and photo questions), oldest first, for the chat: the last
 * [exchanges], or the ones before [before] when the chat is scrolled to its top. Only those since
 * the last New chat (memory keeps the rest). Empty: there is nothing older.
 */
export async function loadChatHistory(
  exchanges = HISTORY_EXCHANGES,
  before?: number,
): Promise<ChatMessage[]> {
  const db = await getDb();
  const since = loadChatStart();
  const r = await db.execute(
    "SELECT id, at, kind, text, photo_path, card FROM moments WHERE kind IN ('answer', 'photo', 'picture') AND text LIKE 'Q: %' AND at >= ? AND at < ? ORDER BY at DESC LIMIT ?",
    [since, before ?? Number.MAX_SAFE_INTEGER, exchanges],
  );
  return historyToMessages(
    r.rows.map((row) => ({
      id: row.id as number,
      at: row.at as number,
      kind: row.kind as string,
      text: row.text as string,
      photoPath: (row.photo_path as string | null) ?? null,
      card: (row.card as string | null) ?? null,
    })),
  );
}
