package dev.sidekick.engine.integrations

/** The small rules of media control that need no Android classes (tested in MediaLogicTest). */
object MediaLogic {
  /** The content type a play-from-search names for [focus] ("audio", "video", else anything). */
  fun focusType(focus: String): String =
    when (focus) {
      "audio" -> "vnd.android.cursor.item/audio"
      "video" -> "vnd.android.cursor.item/video"
      else -> "vnd.android.cursor.item/*"
    }

  /** The seek target [deltaMs] from [pos], kept inside the item ([durationMs] <= 0: no upper limit). */
  fun seekTarget(pos: Long, deltaMs: Long, durationMs: Long): Long {
    val t = (pos + deltaMs).coerceAtLeast(0L)
    return if (durationMs > 0) t.coerceAtMost(durationMs) else t
  }
}
