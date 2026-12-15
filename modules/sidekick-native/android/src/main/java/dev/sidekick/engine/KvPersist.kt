package dev.sidekick.engine

import java.io.File
import java.security.MessageDigest

/**
 * The model's memory of a prompt it has read in (its KV cache) kept in a file, so a cold open loads
 * it in about a second instead of reading the sorter's 11 kB prompt again (32-35 s on a Pixel 5,
 * 52 s on the emulator). The saving and loading are in our patched LiteRT-LM (third_party/litertlm,
 * [prefillCachePath][com.google.ai.edge.litertlm.ConversationConfig]); this decides the file's name
 * and which files stay. Pure, for tests (KvPersistTest).
 *
 * The name is a hash of everything the saved memory depends on: the model file (name, size, date),
 * the backend, the context size, the prompt text and the library build. The library also checks the
 * prompt text and settings inside the file, and any problem with a file means reading the prompt as
 * before, so a wrong guess here costs only time.
 */
object KvPersist {
  /**
   * The patched library's saved-memory format (third_party/litertlm/VERSION): another format,
   * another file. 0.20.0-sk2 (patch 0003, appending turns) saves and loads as sk1 did, so the files
   * phones already keep stay usable.
   */
  const val LIBRARY = "0.20.0-sk1"

  /** Saved states kept at once: the sorter's, the reply pass's and the chat's (see MAX_BASES). */
  const val MAX_FILES = 3

  /** The only backend whose memory the library can save (the others return "not implemented"). */
  const val BACKEND = "cpu"

  fun key(
    modelName: String,
    modelBytes: Long,
    modelModifiedMs: Long,
    backend: String,
    maxTokens: Int?,
    system: String,
  ): String {
    val d = MessageDigest.getInstance("SHA-256")
    for (part in listOf(LIBRARY, modelName, modelBytes.toString(), (modelModifiedMs / 1000).toString(), backend, (maxTokens ?: 0).toString(), system)) {
      d.update(part.toByteArray(Charsets.UTF_8))
      d.update(0)
    }
    return d.digest().joinToString("") { "%02x".format(it) }.take(32)
  }

  fun file(dir: File, key: String): File = File(dir, "kv-$key.bin")

  /**
   * Deletes the saved states that are stale: any that is not [keep]'s name once there are more than
   * [MAX_FILES] (oldest first), and leftovers of an interrupted save. App data only. Returns what it
   * deleted, for the log.
   */
  fun prune(dir: File, keep: File?): List<String> {
    val all = dir.listFiles() ?: return emptyList()
    val gone = mutableListOf<String>()
    for (f in all) {
      if (f.name.endsWith(".tmp") || !f.name.startsWith("kv-")) {
        if (f.delete()) gone += f.name
      }
    }
    val states = all.filter { it.isFile && it.name.startsWith("kv-") && it.name.endsWith(".bin") && it.exists() }
    val excess = states.size - MAX_FILES
    if (excess > 0) {
      states.filter { it != keep }.sortedBy { it.lastModified() }.take(excess).forEach { if (it.delete()) gone += it.name }
    }
    return gone
  }
}
