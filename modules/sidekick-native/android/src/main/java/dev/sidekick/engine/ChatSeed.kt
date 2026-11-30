package dev.sidekick.engine

/** One earlier turn of a chat: who said it ([ChatSeed.USER] or [ChatSeed.MODEL]) and its text. */
data class ChatTurn(val role: String, val text: String)

/**
 * The earlier turns a chat is started again with (after the model was loaded again, a compaction
 * or Try again): they go into the new conversation as real user and model messages (LiteRT-LM's
 * initial messages), not as text in the system prompt. Written into the prompt, the model took
 * them as a pattern to copy: asked for a new story it gave the last one again with the name
 * changed (docs/BENCH.md, "Chat context"). Pure, for tests (ChatSeedTest).
 */
object ChatSeed {
  const val USER = "user"
  const val MODEL = "model"

  /**
   * [turns] as whole exchanges: a user turn followed by the model's answer, both with text.
   * Anything else is left out (a question with no answer, two turns by the same side, an unknown
   * role), since the chat template wants the sides to alternate and the next message is the user's.
   */
  fun exchanges(turns: List<ChatTurn>): List<ChatTurn> {
    val out = ArrayList<ChatTurn>(turns.size)
    var i = 0
    while (i + 1 < turns.size) {
      val q = turns[i]
      val a = turns[i + 1]
      if (q.role == USER && a.role == MODEL && q.text.isNotBlank() && a.text.isNotBlank()) {
        out += q
        out += a
        i += 2
      } else {
        i++
      }
    }
    return out
  }

  /**
   * What tells one prefilled start of a chat from another: the system prompt and the turns after
   * it. With no turns it is the system prompt itself (as the side passes' kept prompts are keyed).
   */
  fun key(system: String?, turns: List<ChatTurn>): String {
    if (turns.isEmpty()) return system.orEmpty()
    val s = StringBuilder(system.orEmpty())
    for (t in turns) s.append('\u0001').append(if (t.role == MODEL) 'm' else 'u').append('\u0002').append(t.text)
    return s.toString()
  }
}
