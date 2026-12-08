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
  /** The last glance given a picture vector: its time and brightness grid. */
  private var lastVecAt = 0L
  private var lastVecSig: FloatArray? = null
  /** Glances due a picture vector, not made yet (times, oldest first). */
  private val wanted = java.util.concurrent.ConcurrentLinkedDeque<Long>()

  /** Picture vectors written since the camera started. */
  var vectors = 0L
    private set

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

  /** Removes glances (and their vectors) older than the window. */
  fun prune(now: Long) {
    dir.listFiles()?.forEach { f ->
      val at = parse(f.name)?.at ?: parseVec(f.name)
      if (at != null) { if (at < now - keepMs) f.delete() } else if (f.name.endsWith(".tmp")) f.delete()
    }
    while ((wanted.peekFirst() ?: Long.MAX_VALUE) < now - keepMs) wanted.pollFirst()
  }

  /**
   * Should the glance at [at] (brightness grid [sig]) get a picture vector, for searching the
   * glances by what they show? A new view does: changed from the last glance given one by
   * [VEC_CHANGE] or more (a held view looks the same in its vector), at most one per [VEC_EVERY_MS].
   * Marks it wanted when so.
   */
  fun wantVector(at: Long, sig: FloatArray): Boolean {
    val prev = lastVecSig
    val changed = prev == null || prev.size != sig.size || FrameDedupe.difference(prev, sig) > VEC_CHANGE
    if (!changed || (prev != null && at - lastVecAt < VEC_EVERY_MS)) return false
    lastVecAt = at
    lastVecSig = sig
    wanted.addLast(at)
    return true
  }

  /** The oldest glance waiting for its vector, at or after [fromMs] and up to [toMs], taken off the list. */
  fun nextWanted(fromMs: Long = 0, toMs: Long = Long.MAX_VALUE): Glance? {
    val it = wanted.iterator()
    while (it.hasNext()) {
      val at = it.next()
      if (at < fromMs || at > toMs) continue
      it.remove()
      return between(at, at).firstOrNull() ?: continue
    }
    return null
  }

  /** How many glances wait for a vector. */
  fun waiting(): Int = wanted.size

  /** Stores the picture vector [v] (int8 numbers) of the glance at [at]. */
  fun putVector(at: Long, v: IntArray) {
    dir.mkdirs()
    val f = File(dir, "$at.v2")
    val tmp = File(dir, f.name + ".tmp")
    tmp.writeBytes(ByteArray(v.size) { v[it].coerceIn(-127, 127).toByte() })
    tmp.renameTo(f)
    vectors++
  }

  /**
   * The glances between two times with a vector, most like [q] first (cosine), at most [k]:
   * (glance, similarity).
   */
  fun nearest(q: FloatArray, fromMs: Long, toMs: Long, k: Int): List<Pair<Glance, Float>> {
    val qn = kotlin.math.sqrt(q.fold(0.0) { a, x -> a + x * x }).toFloat()
    if (qn == 0f) return emptyList()
    val pics = between(fromMs, toMs).associateBy { it.at }
    return (dir.listFiles() ?: emptyArray())
      .mapNotNull { f ->
        val at = parseVec(f.name) ?: return@mapNotNull null
        val g = pics[at] ?: return@mapNotNull null
        val b = runCatching { f.readBytes() }.getOrNull()?.takeIf { it.size == q.size } ?: return@mapNotNull null
        var dot = 0.0
        var n = 0.0
        for (i in b.indices) {
          dot += b[i] * q[i]
          n += b[i] * b[i]
        }
        if (n == 0.0) null else g to (dot / (kotlin.math.sqrt(n) * qn)).toFloat()
      }
      .sortedByDescending { it.second }
      .take(k)
  }

  /** The glances between two times, oldest first. */
  fun between(fromMs: Long, toMs: Long): List<Glance> =
    (dir.listFiles() ?: emptyArray()).mapNotNull { f -> parse(f.name)?.takeIf { it.at in fromMs..toMs }?.copy(path = f.absolutePath) }.sortedBy { it.at }

  /** A new camera session: the next glance compares with nothing. */
  fun restart() {
    lastSig = null
    lastAt = 0L
    lastVecSig = null
    lastVecAt = 0L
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
    /**
     * A glance this changed from the last one with a vector gets one: anything moved at all. At
     * 0.02 (a new view) a desk filmed from one place had 7 vectors in 90 s and the keys walk 20 in
     * 2 minutes, fewer than its kept frames, and at 0.003 still 19 and 25 (video flows, 8 Dec
     * 2026): a hand moving keys on a desk changes little of the brightness grid. Only a view where
     * nothing changed at all is skipped.
     */
    const val VEC_CHANGE = 0f
    /** At most one glance vector this often (TinyCLIP, a fraction of a second each on a phone). */
    const val VEC_EVERY_MS = 2_000L

    fun parseVec(name: String): Long? = Regex("""^(\d+)\.v2$""").find(name)?.groupValues?.get(1)?.toLong()

    fun parse(name: String): Glance? {
      val m = Regex("""^(\d+)_(\d+)\.jpg$""").find(name) ?: return null
      return Glance(m.groupValues[1].toLong(), m.groupValues[2].toInt() / 1000f)
    }
  }
}
