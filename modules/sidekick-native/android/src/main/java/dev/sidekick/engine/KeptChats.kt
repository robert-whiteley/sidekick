package dev.sidekick.engine

/**
 * One start of a conversation kept read in (one of LlmEngine's kept bases): a system prompt and
 * the whole exchanges after it (none for a side pass's prompt).
 */
data class KeptStart(val system: String?, val turns: List<ChatTurn>) {
  val key: String = ChatSeed.key(system, turns)
}

/**
 * Which kept start a chat's history grows from, and which kept starts make room, for LlmEngine's
 * kept bases. A chat that starts again (after a reload, Try again, a stopped answer) used to read
 * its whole history in afresh, keyed by the system prompt and every turn: 26-30 s for 10-12 turns
 * on a Pixel 5. Now its newest start kept read in is cloned and only the turns after it are read
 * (LiteRT-LM Conversation.appendMessages, third_party/litertlm patch 0003). Pure, for tests
 * (KeptChatsTest).
 */
object KeptChats {
  /**
   * The kept start [want] can grow from: the same system prompt, and turns that [want]'s turns
   * begin with, ending at a whole exchange; the one with the most turns (fewest left to read).
   * The system prompt alone counts (nothing of the history read yet). Null when none fits, or when
   * [want] is itself kept (nothing to read) or has no turns (a side pass's prompt is read whole).
   */
  fun growFrom(kept: Collection<KeptStart>, want: KeptStart): KeptStart? {
    if (want.turns.isEmpty()) return null
    var best: KeptStart? = null
    for (k in kept) {
      if (k.system != want.system) continue
      if (k.turns.size >= want.turns.size || k.turns.size % 2 != 0) continue
      if (want.turns.subList(0, k.turns.size) != k.turns) continue
      if (best == null || k.turns.size > best.turns.size) best = k
    }
    return best
  }

  /**
   * The turns of [want] still to read after [from] (a start [growFrom] gave).
   */
  fun toRead(from: KeptStart, want: KeptStart): List<ChatTurn> = want.turns.subList(from.turns.size, want.turns.size)

  /**
   * Whether [a] and [b] are starts of one conversation: the same system prompt, with turns, one
   * the other's beginning. A side pass's prompt (no turns) belongs to no conversation: it is kept
   * for every request, and a chat's history may grow from it.
   */
  fun sameChat(a: KeptStart, b: KeptStart): Boolean {
    if (a.turns.isEmpty() || b.turns.isEmpty() || a.system != b.system) return false
    val (short, long) = if (a.turns.size <= b.turns.size) a to b else b to a
    return long.turns.subList(0, short.turns.size) == short.turns
  }

  /**
   * The kept starts to drop so that one more fits in [max]: least recently used first ([lru],
   * oldest first, as the engine's access-ordered map lists them). A conversation goes whole (every
   * kept start of that chat at once, so no orphaned part of one stays), never one in [protect]
   * (the start a history is growing from right now, or the one being read). [freed]: starts that
   * will go anyway once the new one is in (the shorter start of the same chat it replaces).
   */
  fun toDrop(lru: List<KeptStart>, max: Int, protect: Set<String>, freed: Int = 0): List<KeptStart> {
    val out = LinkedHashSet<KeptStart>()
    val left = lru.toMutableList()
    for (k in lru) {
      if (left.size - freed < max) break
      if (k.key in protect || k in out) continue
      val whole = left.filter { it == k || (sameChat(it, k) && it.key !in protect) }
      out += whole
      left.removeAll(whole.toSet())
    }
    return out.toList()
  }
}
