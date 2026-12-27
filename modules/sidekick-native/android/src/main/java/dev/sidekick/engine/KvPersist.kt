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

  /**
   * Saved states of fixed side prompts kept at once: the sorter's, the reply pass's, the two
   * checks', the argument pass's and a few per-tool argument prompts (decide.ts, tools.ts). Each
   * is loaded lazily by the first pass that needs it after a start (the sorter's right after the
   * load, EarlyLoad), about a second for the sorter's instead of reading it again (48.6 s on a
   * Pixel 5, 15 Dec). With 3 for every prompt together, the small prompts saved after the sorter's
   * pushed its file out within one session and every restart read it again.
   * 96: four read in at the start, the checks (64 on the evening of 27 Dec, 38 that morning, when
   * this was 64: decide.ts CHECK_PROMPTS) and the argument prompts of the tools used last, under a size together ([MAX_SIDE_BYTES]).
   */
  const val MAX_SIDE_FILES = 96

  /**
   * And their size together. With 16 files and no more, the fixed prompts alone filled the limit
   * (the sorter's, the look's, the reply pass's, the pick check's and twelve narrow checks: about
   * 360 MB on a Pixel 5, 22 Dec, some 38 KB a token), so every tool's argument prompt saved after
   * them pushed one out, and the pass that needed it next read all of it again in front of the
   * answer (the crisis check 6.9 s before a first word; an argument prompt 10 s). At 768 MB the
   * same came back once there were 34 checks: every start read the last three of them again (4 to
   * 8 s each, a question waiting behind) and each pushed another out, with every tool's argument
   * prompt (Pixel 5, 27 Dec). 1,280 MB was too little the same evening, with 69 checks about to be
   * listed (some 1,435 MB, estimated). 1,536 MB was, too, with
   * five more for settings with an end (some 1,570 MB, estimated). The fixed prompts and a dozen tools' argument prompts must fit:
   * `__tests__/read-ahead-test.ts` fails when the list outgrows this. Past it the least
   * recently used go.
   */
  const val MAX_SIDE_BYTES = 1792L * 1024 * 1024

  /**
   * The part of the side prompts' room (one of so many) that the unnamed states used last keep, ahead
   * of the last of the named ones: a tool's argument prompt is read in front of the person each time
   * its tool is used. When the fixed prompts filled the room by themselves (62 files, 1.25 GB:
   * Pixel 5, 27 Dec), every tool's was deleted as the next one was saved, so a timer's and a sum's
   * were read and saved again at each use (`base read ... savedMemory=saved`, 1.4 s and more).
   */
  const val RECENT_SHARE = 16

  /**
   * Saved states of the chat's system prompt kept at once: it changes with the chat's summary, so
   * only the newest is worth keeping, and it never pushes a side prompt's file out.
   */
  const val MAX_CHAT_FILES = 1

  /** What a saved state is of: a side pass's fixed prompt, or the chat's system prompt. */
  enum class Kind(val prefix: String) {
    SIDE("kv-"),
    CHAT("kv-chat-"),
  }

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

  fun file(dir: File, key: String, kind: Kind = Kind.SIDE): File = File(dir, "${kind.prefix}$key.bin")

  /**
   * The note beside a saved state: its size and checksum when it was written. The library checks
   * that a file was made from the same text and settings, not that its bytes are still the ones it
   * wrote; memory read back with a damaged part would answer, wrongly, with nothing said.
   */
  fun note(f: File): File = File(f.path + NOTE)

  private const val NOTE = ".sum"

  /** Writes [f]'s note, whole or not at all. */
  fun seal(f: File) {
    val tmp = File(f.path + NOTE + ".tmp")
    tmp.writeText(sum(f))
    if (!tmp.renameTo(note(f))) tmp.delete()
  }

  /**
   * Whether [f] is what was saved: "ok", "mismatch" (never to be used), "unsealed" (from a build
   * before the notes: used on the library's own checks and sealed), or "none" (no file).
   */
  fun check(f: File): String {
    if (!f.isFile) return "none"
    val said = runCatching { note(f).takeIf { it.isFile }?.readText() }.getOrNull() ?: return "unsealed"
    return if (said == sum(f)) "ok" else "mismatch"
  }

  /** Deletes a saved state with its note. */
  fun discard(f: File) {
    note(f).delete()
    f.delete()
  }

  private fun sum(f: File): String {
    val crc = java.util.zip.CRC32()
    val buf = ByteArray(1 shl 18)
    var size = 0L
    f.inputStream().use { s ->
      while (true) {
        val n = s.read(buf)
        if (n < 0) break
        crc.update(buf, 0, n)
        size += n
      }
    }
    return "$size ${java.lang.Long.toHexString(crc.value)}"
  }

  /** The kind of a saved state, from its file's name; null for a file that is not one. */
  fun kindOf(f: File): Kind? =
    when {
      !f.name.endsWith(".bin") -> null
      f.name.startsWith(Kind.CHAT.prefix) -> Kind.CHAT
      f.name.startsWith(Kind.SIDE.prefix) -> Kind.SIDE
      else -> null
    }

  /**
   * Marks [f] used now, so [prune] keeps the states used last (least recently used out), not the
   * ones written last: a state loaded at every start was never written again and went first.
   */
  fun touch(f: File, now: Long = System.currentTimeMillis()) {
    if (f.isFile) f.setLastModified(now)
  }

  /**
   * What happened to [f] during one read-in: "restored" (it was there before and the library did
   * not write it again: loaded instead of read), "saved" (written now), or "none" (no file).
   */
  fun outcome(existedBefore: Boolean, modifiedBefore: Long, f: File?): String =
    when {
      f == null || !f.isFile -> "none"
      existedBefore && f.lastModified() == modifiedBefore -> "restored"
      else -> "saved"
    }

  /**
   * How much the side prompts' saved states may take together on this phone now: a quarter of
   * the room they and the free space make up, and never more than [MAX_SIDE_BYTES]. On a phone
   * with plenty free that is the whole limit; on a nearly full one it shrinks, down to the first
   * of the prompts named to [prune] (the sorter's, the risk check's, the ones every answer asks),
   * and the per-tool ones are read when their tool is next used.
   */
  fun budget(freeBytes: Long, usedBytes: Long): Long =
    minOf(MAX_SIDE_BYTES, maxOf(0L, freeBytes + usedBytes) / 4)

  /** The side prompts' saved states' size together. */
  fun sideBytes(dir: File): Long = (dir.listFiles() ?: emptyArray()).filter { it.isFile && kindOf(it) == Kind.SIDE }.sumOf { it.length() }

  /** Everything kept in [dir] (states of both kinds and their notes), for the storage figure. */
  fun dirBytes(dir: File): Long = (dir.listFiles() ?: emptyArray()).filter { it.isFile }.sumOf { it.length() }

  /**
   * Deletes the saved states that are stale: of each kind, any but [keep] past that kind's limit
   * ([MAX_SIDE_FILES], [MAX_CHAT_FILES]) or the side prompts' size together ([maxSideBytes]);
   * and leftovers of an interrupted save or other files. Of the side prompts' the ones not named
   * in [first] go before any that is, least recently used first (a tool's argument prompt, a
   * prompt of an older version of the app), but for the few used last ([RECENT_SHARE]); of those named, the last named goes first, so the
   * first of them (the sorter's, the risk check's) stay longest. App data only. Returns what it
   * deleted, for the log.
   */
  fun prune(dir: File, keep: File?, maxSideBytes: Long = MAX_SIDE_BYTES, first: List<String> = emptyList()): List<String> {
    val all = dir.listFiles() ?: return emptyList()
    val gone = mutableListOf<String>()
    for (f in all) {
      val sealed = f.name.endsWith(NOTE) && kindOf(File(f.path.removeSuffix(NOTE))) != null
      if (f.isFile && kindOf(f) == null && !sealed) {
        if (f.delete()) gone += f.name
      }
    }
    // The unnamed ones used last, as many as fit their share of the room.
    var recentBytes = 0L
    val recent = all.filter { it.isFile && kindOf(it) == Kind.SIDE && it.name !in first }
      .sortedByDescending { it.lastModified() }
      .takeWhile { recentBytes += it.length(); recentBytes <= maxSideBytes / RECENT_SHARE }
      .mapTo(HashSet()) { it.name }
    // The order they go in: not named first (least recently used first), then the last named; those
    // used last after them.
    val order = compareBy<File>({ if (it.name in recent) 2 else if (first.indexOf(it.name) < 0) 0 else 1 }, { -first.indexOf(it.name) }, { it.lastModified() })
    for ((kind, max) in listOf(Kind.SIDE to MAX_SIDE_FILES, Kind.CHAT to MAX_CHAT_FILES)) {
      val states = all.filter { it.isFile && it.exists() && kindOf(it) == kind }
      val excess = states.size - max
      if (excess > 0) {
        states.filter { it != keep }.sortedWith(order).take(excess).forEach { if (it.delete()) gone += it.name }
      }
    }
    // The side prompts' size together: never [keep].
    var bytes = all.filter { it.isFile && it.exists() && kindOf(it) == Kind.SIDE }.sumOf { it.length() }
    if (bytes > maxSideBytes) {
      for (f in all.filter { it.isFile && it.exists() && kindOf(it) == Kind.SIDE && it != keep }.sortedWith(order)) {
        if (bytes <= maxSideBytes) break
        val size = f.length()
        if (f.delete()) {
          gone += f.name
          bytes -= size
        }
      }
    }
    // A note goes with its state.
    for (f in all) if (f.name.endsWith(NOTE) && !File(f.path.removeSuffix(NOTE)).isFile) f.delete()
    return gone
  }
}
