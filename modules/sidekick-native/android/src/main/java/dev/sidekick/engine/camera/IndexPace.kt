package dev.sidekick.engine.camera

/**
 * Index rate = processing rate (live frames must be searchable within seconds, on battery, with no
 * catch-up later). Pure decisions, no Android types, unit-tested on the JVM.
 *
 * The picture vector of a kept frame (TinyCLIP, a fraction of a second) is what makes it findable.
 * So frames are kept only as fast as they can be vectored: the sampler's window widens to what the
 * measured cost and the share of the CPU allowed (heat, battery, a question being answered) can
 * carry, and if frames still pile up the queue drops the one most like its neighbour, never the
 * wake-word frame, instead of becoming a backlog. EmbeddingGemma's picture vector (seconds a
 * frame) is never in that path: it is made only when nothing waits and the phone is charging.
 */
object IndexPace {
  /** The widest sampler window the pace may ask for: a frame is kept at least this often. */
  const val MAX_WINDOW_MS = 30_000L

  /** Frames waiting for a vector before the queue drops the most alike. */
  const val MAX_QUEUE = 4

  /**
   * The share of wall time (0..1) the picture embedder may be busy. Charging and cool: a third;
   * on battery a fifth, a tenth under 30 %, a twentieth under 15 %; half of that when the phone is
   * warm; none when hot or while a question is being answered (it needs the CPU).
   */
  fun share(thermalStatus: Int, batteryPct: Int, charging: Boolean, questionHeld: Boolean): Float {
    if (questionHeld || thermalStatus >= 3) return 0f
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

  /** One waiting frame: its time, how much it changed from the frame before it (0..1), and whether the wake word pinned it. */
  data class Queued(val at: Long, val motion: Float, val pinned: Boolean)

  /**
   * Which waiting frames to drop so at most [cap] stay: always the one most like the frame before
   * it (the least motion), never a pinned one and never the newest (what just happened must be
   * searchable). Returns indexes into [queue] (oldest first), in the order dropped.
   */
  fun drops(queue: List<Queued>, cap: Int = MAX_QUEUE): List<Int> {
    val live = queue.indices.toMutableList()
    val out = ArrayList<Int>()
    while (live.size > cap) {
      val candidates = live.filter { !queue[it].pinned && it != queue.lastIndex }
      val victim = candidates.minByOrNull { queue[it].motion } ?: break
      live.remove(victim)
      out.add(victim)
    }
    return out
  }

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
