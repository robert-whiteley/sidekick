package dev.sidekick.engine.camera

import java.io.File

/**
 * Glances: one small picture a second while the camera is live, kept for a rolling window (an hour),
 * for counting ("How many cars crossed?"). The kept frames ([FrameDedupe], one per scene) miss
 * things that pass by in a few seconds; a glance a second does not, and costs a few KB.
 *
 * File names carry the time and how much the picture changed since the glance before it
 * (`<at>_<change×1000>.jpg`, [FrameDedupe.difference] of the brightness grids), so a count can tell
 * a held view (the same things again) from a moving one (new things coming in) without a model.
 * Pure file logic; the picture is encoded by the caller.
 */
class GlanceStore(
  private val dir: File,
  private val everyMs: Long = EVERY_MS,
  private val keepMs: Long = KEEP_MS,
) {
  private var lastAt = 0L
  private var lastSig: FloatArray? = null
  private var lastPruneAt = 0L

  /** Glances written since the camera started, their bytes and encode time (for the cost log). */
  var written = 0L
    private set
  var bytes = 0L
    private set
  var encodeMs = 0L
    private set

  /** Is a glance due at [at]? (One a second; the sampler sees two.) */
  fun due(at: Long): Boolean = at - lastAt >= everyMs

  /** Stores [jpeg] seen at [at] with brightness grid [sig]; [ms] is what encoding it took. */
  fun add(at: Long, sig: FloatArray, jpeg: ByteArray, ms: Long) {
    val prev = lastSig
    val change = if (prev == null || prev.size != sig.size) 1f else FrameDedupe.difference(prev, sig)
    lastAt = at
    lastSig = sig
    dir.mkdirs()
    val f = File(dir, "${at}_${(change * 1000).toInt().coerceIn(0, 1000)}.jpg")
    val tmp = File(dir, f.name + ".tmp")
    tmp.writeBytes(jpeg)
    tmp.renameTo(f)
    written++
    bytes += jpeg.size
    encodeMs += ms
    if (at - lastPruneAt >= 60_000L) {
      lastPruneAt = at
      prune(at)
    }
  }

  /** Removes glances older than the window. */
  fun prune(now: Long) {
    dir.listFiles()?.forEach { f -> parse(f.name)?.let { if (it.at < now - keepMs) f.delete() } ?: run { if (f.name.endsWith(".tmp")) f.delete() } }
  }

  /** The glances between two times, oldest first. */
  fun between(fromMs: Long, toMs: Long): List<Glance> =
    (dir.listFiles() ?: emptyArray()).mapNotNull { f -> parse(f.name)?.takeIf { it.at in fromMs..toMs }?.copy(path = f.absolutePath) }.sortedBy { it.at }

  /** A new camera session: the next glance compares with nothing. */
  fun restart() {
    lastSig = null
    lastAt = 0L
  }

  /** What the window holds now: count and bytes on disk. */
  fun usage(): Pair<Int, Long> {
    val files = dir.listFiles()?.filter { it.name.endsWith(".jpg") } ?: emptyList()
    return files.size to files.sumOf { it.length() }
  }

  data class Glance(val at: Long, val change: Float, val path: String = "")

  companion object {
    const val EVERY_MS = 1_000L
    const val KEEP_MS = 60 * 60_000L
    /** Longest edge: big enough for Gemma to count a dozen sheep, small enough for ~20 KB. */
    const val EDGE = 384
    const val QUALITY = 60

    fun parse(name: String): Glance? {
      val m = Regex("""^(\d+)_(\d+)\.jpg$""").find(name) ?: return null
      return Glance(m.groupValues[1].toLong(), m.groupValues[2].toInt() / 1000f)
    }
  }
}
