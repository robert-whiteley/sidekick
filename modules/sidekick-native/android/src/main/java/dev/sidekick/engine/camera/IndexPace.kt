package dev.sidekick.engine.camera

/**
 * Index rate = processing rate: a sampled frame is encoded on arrival and written to the journal
 * at once, so it is searchable within a second, with no queue, no hold during an answer and no
 * catch-up later (the live timeline and yesterday's are one index). Pure decisions, no Android types, unit-tested on the JVM.
 *
 * The picture vector of a kept frame (TinyCLIP, a fraction of a second) is what makes it findable.
 * So frames are kept only as fast as they can be vectored: the sampler's window widens to what the
 * measured cost and the share of the CPU allowed (heat, battery, a question being answered) can
 * carry (sampling by scene change, never a backlog). EmbeddingGemma's picture vector (seconds a
 * frame) is never in that path: it is made only when nothing waits and the phone is charging.
 */
object IndexPace {
  /** The widest sampler window the pace may ask for: a frame is kept at least this often. */
  const val MAX_WINDOW_MS = 30_000L

  /**
   * The share of wall time (0..1) the picture embedder may be busy. Charging and cool: a third;
   * on battery a fifth, a tenth under 30 %, a twentieth under 15 %; half of that when the phone is
   * warm; none when hot.
   */
  fun share(thermalStatus: Int, batteryPct: Int, charging: Boolean): Float {
    if (thermalStatus >= 3) return 0f
    var s =
      when {
        charging -> 0.33f
        batteryPct < 15 -> 0.05f
        batteryPct < 30 -> 0.10f
        else -> 0.20f
      }
    if (thermalStatus >= 2) s /= 2f
    return s
  }

  /** Frames per second the embedder can index for good: its share of the time over what a frame costs. */
  fun sustainableFps(avgEmbedMs: Long, share: Float): Float =
    if (avgEmbedMs <= 0 || share <= 0f) 0f else share * 1000f / avgEmbedMs

  /**
   * The sampler's window: the base window, or longer when the sustainable rate is below one frame
   * a window. No share at all: the widest window (frames are still kept now and then).
   */
  fun windowMs(baseMs: Long, avgEmbedMs: Long, share: Float): Long {
    if (share <= 0f) return MAX_WINDOW_MS
    val needed = Math.ceil(avgEmbedMs / share.toDouble()).toLong()
    return needed.coerceIn(baseMs, maxOf(baseMs, MAX_WINDOW_MS))
  }

  /**
   * The last vector is reused for a frame of the same scene for this long. A still scene gives a
   * frame every 8 s or more ([FrameDedupe.DEFAULT_GAP_MS], up to [MAX_WINDOW_MS]), so 10 s let at
   * most every other one through. The scene is compared with the frame that was encoded, so
   * slow changes cannot add up unseen however long this is.
   */
  const val REUSE_MS = 45_000L

  /**
   * Whether the picture encoder's last vector stands for this frame: it shows the same scene as
   * the frame the vector was made from ([SceneCells.same]) and the vector is recent. Never for a wake-word frame, which is
   * encoded fresh. The encoding is skipped, the frame is still written to the journal at once.
   */
  fun reuseVector(sameScene: Boolean, sinceLastEncodeMs: Long, pinned: Boolean): Boolean =
    !pinned && sameScene && sinceLastEncodeMs in 0..REUSE_MS

  /** Whether EmbeddingGemma's picture vector may be made now: charging, nothing waiting, no question. */
  fun bigVectorAllowed(waiting: Int, charging: Boolean, questionHeld: Boolean): Boolean =
    charging && waiting == 0 && !questionHeld

  /** Capture-to-searchable times, for the log (the newest [MAX] kept). */
  class Lag(private val max: Int = 200) {
    private val ms = ArrayDeque<Long>()
    fun record(lagMs: Long) {
      ms.addLast(lagMs)
      while (ms.size > max) ms.removeFirst()
    }

    fun percentile(p: Float): Long {
      if (ms.isEmpty()) return 0
      val s = ms.sorted()
      return s[((s.size - 1) * p).toInt().coerceIn(0, s.size - 1)]
    }
  }
}
