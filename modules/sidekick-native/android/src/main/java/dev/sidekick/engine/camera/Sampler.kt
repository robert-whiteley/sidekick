package dev.sidekick.engine.camera

import kotlin.math.abs
import kotlin.math.max

/*
 * Pure decisions for choosing which sampled frames become memories and which recent frames a
 * question is shown (no Android types, unit-tested on the JVM): sharpness and quality numbers,
 * the sampler that keeps the sharpest frame of each short window, and the ring of the last
 * seconds of frames that a wake-time question draws from.
 */

/** Cheap picture numbers, all from a small (about 160 px) brightness image. */
object Quality {
  /**
   * Variance of the Laplacian (4-neighbour) of a [w]×[h] brightness image: high for a sharp
   * picture, low for a blurred, flat or covered one. Only comparable between frames of the
   * same camera and size.
   */
  fun sharpness(luma: IntArray, w: Int, h: Int): Float {
    if (w < 3 || h < 3 || luma.size < w * h) return 0f
    var sum = 0.0
    var sumSq = 0.0
    var n = 0
    for (y in 1 until h - 1) {
      val row = y * w
      for (x in 1 until w - 1) {
        val i = row + x
        val lap = 4 * luma[i] - luma[i - 1] - luma[i + 1] - luma[i - w] - luma[i + w]
        sum += lap
        sumSq += lap.toDouble() * lap
        n++
      }
    }
    if (n == 0) return 0f
    val mean = sum / n
    return max(0.0, sumSq / n - mean * mean).toFloat()
  }

  /** 0 (bright) to 1 (black): how dark the picture is, from its mean brightness. */
  fun dark(luma: IntArray): Float {
    if (luma.isEmpty()) return 1f
    return (1f - (luma.average().toFloat() / 255f)).coerceIn(0f, 1f)
  }

  /**
   * 0 (nothing moved) to 1: how much the picture changed since the previous sample, from two
   * brightness signatures ([FrameDedupe.signature]). The difference is small in practice, so it
   * is scaled up; 0.2 of the grid changing is "everything moved".
   */
  fun motion(prev: FloatArray?, cur: FloatArray): Float {
    if (prev == null || prev.size != cur.size) return 0f
    return (FrameDedupe.difference(prev, cur) * 5f).coerceIn(0f, 1f)
  }
}

/**
 * The two capture profiles (live-video plan 2.1 #6): Standard, and Low power for long walks on one
 * charge, which analyses a smaller picture (640×480 instead of 1280×960: a quarter of the pixels
 * to convert, dedupe and scale) and keeps one frame per longer window. The video's own size and
 * bit rate come from JS ([CaptureConfig.videoHeight], [CaptureConfig.videoBitrate]).
 */
object CaptureProfile {
  const val STANDARD_WINDOW_MS = 2_000L
  const val LOW_POWER_WINDOW_MS = 4_000L

  /** Width and height asked of the analysis stream (4:3, the sensor's whole view). */
  fun analysisSize(lowPower: Boolean): Pair<Int, Int> = if (lowPower) 640 to 480 else 1280 to 960

  /** The sampler's window: the sharpest frame of each window is the one kept. */
  fun windowMs(lowPower: Boolean): Long = if (lowPower) LOW_POWER_WINDOW_MS else STANDARD_WINDOW_MS
}

/** One sampled frame the [FrameSampler] holds or hands back; [payload] is whatever the caller keeps (a bitmap). */
class Sample<T>(
  val at: Long,
  val sharp: Float,
  val dark: Float,
  val motion: Float,
  val signature: FloatArray,
  val payload: T,
  /** The wake word was heard about now: this window always gives a frame. */
  var pinned: Boolean = false,
  /** Its block averages ([SceneCells.of]), to tell whether it shows what the last encoded frame did. */
  val cells: FloatArray? = null,
)

/** What [FrameSampler] decided about a frame it was offered. */
class SamplerStep<T>(
  /** A frame to keep as a memory now (its window closed). */
  val keep: Sample<T>?,
  /** Frames that will not be kept (hand back to the caller to free). */
  val dropped: List<Sample<T>>,
  /** Why the offered frame itself was dropped: "repeat" (nothing new) or "blurred" (a sharper one is in the window), else null. */
  val reason: String?,
)

/**
 * Chooses the frames kept as memories. Works in short windows ([windowMs]): the first frame that
 * is new enough (as [FrameDedupe]: scene changed, or [FrameDedupe.maxGapMs] passed) opens a
 * window; later frames of the same scene inside it replace it only if they are sharper by
 * [sharpGain] (so a blurred frame from walking never wins when a sharp one is near); a frame of
 * a different scene closes the window and opens the next. A window closes when [windowMs] have
 * passed (see [flushDue], called by a timer too, so the last frame is never stuck) and gives its
 * one frame. A wake mark ([pin]) makes the window around it give a frame even for a repeat.
 */
class FrameSampler<T>(
  val dedupe: FrameDedupe = FrameDedupe(),
  var windowMs: Long = 2_000,
  var sharpGain: Float = 1.2f,
  /** A pin covers frames this close to the wake time. */
  var pinReachMs: Long = 1_000,
) {
  private var cand: Sample<T>? = null
  /** When the open window began (a sharper frame taking its place does not restart it). */
  private var openedAt = 0L
  private var pinAt = Long.MIN_VALUE

  /** Frames kept so far / dropped, by reason (for the log). */
  var kept = 0
    private set
  var droppedRepeat = 0
    private set
  var droppedBlurred = 0
    private set

  @Synchronized
  fun offer(s: Sample<T>): SamplerStep<T> {
    val pinnedNow = abs(s.at - pinAt) <= pinReachMs
    if (pinnedNow) s.pinned = true
    val open = cand
    if (open == null) return open(s, null)
    if (s.at - openedAt >= windowMs) {
      val closed = close()
      return open(s, closed)
    }
    // Inside the window.
    if (s.pinned) open.pinned = true
    if (FrameDedupe.difference(open.signature, s.signature) >= dedupe.threshold && !s.pinned) {
      // A different scene: the window ends here and this frame opens the next (dedupe decides it).
      val closed = close()
      return open(s, closed)
    }
    return if (s.sharp > open.sharp * sharpGain) {
      // Same scene, sharper: it takes the window's place.
      s.pinned = open.pinned
      cand = s
      droppedBlurred++
      SamplerStep(null, listOf(open), "blurred")
    } else {
      droppedRepeat++
      SamplerStep(null, listOf(s), "repeat")
    }
  }

  /** The window closed by time: its frame, or null while it is still open. Call from a timer as well. */
  @Synchronized
  fun flushDue(now: Long): Sample<T>? {
    val open = cand ?: return null
    return if (now - openedAt >= windowMs) close() else null
  }

  /** Closes the open window now (camera stopping): its frame, or null. */
  @Synchronized
  fun flushAll(): Sample<T>? = close()

  /** The wake word was heard at [at]: the window around it gives a frame, and so does the next one if none is open. */
  @Synchronized
  fun pin(at: Long) {
    pinAt = at
    cand?.let { if (abs(it.at - at) <= pinReachMs || at - it.at in 0..windowMs) it.pinned = true }
  }

  @Synchronized
  fun reset() {
    cand = null
    pinAt = Long.MIN_VALUE
    dedupe.reset()
  }

  private fun close(): Sample<T>? {
    val c = cand ?: return null
    cand = null
    kept++
    return c
  }

  /** Opens a window with [s] if it is new enough (or pinned); [closed] is the window it just ended. */
  private fun open(s: Sample<T>, closed: Sample<T>?): SamplerStep<T> {
    val keep = dedupe.keepSignature(s.signature, s.at) || s.pinned
    return if (keep) {
      // A pinned repeat is kept too; the dedupe remembers it as the last kept frame either way.
      if (s.pinned) dedupe.remember(s.signature, s.at)
      cand = s
      openedAt = s.at
      SamplerStep(closed, emptyList(), null)
    } else {
      droppedRepeat++
      SamplerStep(closed, listOf(s), "repeat")
    }
  }
}

/** Frames of the last seconds, bounded in time and in bytes (RAM): what a question is shown. */
class FrameRing<T>(val windowMs: Long = 30_000, val maxBytes: Long = 8L * 1024 * 1024) {
  /** [cells]: the frame's block averages ([SceneCells.of]), so the same scene can be told. */
  class Entry<T>(
    val at: Long,
    val bytes: Int,
    val sharp: Float,
    val payload: T,
    val cells: FloatArray? = null,
    /** 0 (bright) to 1 (black), [Quality.dark]; null when it was not measured. */
    val dark: Float? = null,
  )

  private val items = ArrayDeque<Entry<T>>()
  private var total = 0L

  /** Adds a frame; returns the entries that fell out (too old, or over the byte cap). */
  @Synchronized
  fun add(at: Long, bytes: Int, sharp: Float, payload: T, cells: FloatArray? = null, dark: Float? = null): List<Entry<T>> {
    items.addLast(Entry(at, bytes, sharp, payload, cells, dark))
    total += bytes
    val out = ArrayList<Entry<T>>()
    while (items.size > 1 && (at - items.first().at > windowMs || total > maxBytes)) {
      val e = items.removeFirst()
      total -= e.bytes
      out.add(e)
    }
    return out
  }

  @Synchronized fun size() = items.size

  @Synchronized fun totalBytes() = total

  @Synchronized fun snapshot(): List<Entry<T>> = items.toList()

  @Synchronized
  fun clear(): List<Entry<T>> {
    val all = items.toList()
    items.clear()
    total = 0
    return all
  }

  /** The newest [n] frames, oldest first. */
  @Synchronized
  fun latest(n: Int): List<Entry<T>> = items.toList().takeLast(max(0, n))

  /**
   * The [n] sharpest frames of the last [withinMs] before [nowMs] (a live look: a frame blurred
   * by a moving hand is never shown to the model when a sharp one is a second older), oldest
   * first. Fewer frames in the window than asked: the newest ones fill up.
   */
  @Synchronized
  fun sharpest(n: Int, nowMs: Long, withinMs: Long = 5_000): List<Entry<T>> {
    if (n <= 0 || items.isEmpty()) return emptyList()
    val recent = items.filter { it.at in (nowMs - withinMs)..nowMs }
    val best = recent.sortedByDescending { it.sharp }.take(n).toMutableList()
    if (best.size < n) items.reversed().filter { it !in best }.take(n - best.size).forEach { best.add(it) }
    return best.sortedBy { it.at }
  }

  /** Frames in [fromMs, toMs], oldest first. */
  @Synchronized
  fun between(fromMs: Long, toMs: Long): List<Entry<T>> = items.filter { it.at in fromMs..toMs }

  /**
   * [n] frames for a question asked at [atMs] (when the wake word was heard): from [beforeMs]
   * before it to [afterMs] after it, which is where the thing asked about was in view while the
   * question was spoken. More than [n] there: the window is cut into [n] equal parts and the
   * sharpest frame of each wins, so the picks are spread and not blurred. Fewer: the nearest
   * others fill up. Oldest first.
   */
  @Synchronized
  fun around(atMs: Long, n: Int, beforeMs: Long = 1_500, afterMs: Long = 6_000): List<Entry<T>> {
    if (n <= 0 || items.isEmpty()) return emptyList()
    val from = atMs - beforeMs
    val to = atMs + afterMs
    val inside = items.filter { it.at in from..to }
    val picked = LinkedHashSet<Entry<T>>()
    if (inside.size <= n) {
      picked.addAll(inside)
    } else {
      val span = (to - from).toDouble() / n
      for (i in 0 until n) {
        val lo = from + (i * span).toLong()
        val hi = from + ((i + 1) * span).toLong()
        val part = inside.filter { it.at >= lo && (it.at < hi || (i == n - 1 && it.at <= hi)) }
        part.maxByOrNull { it.sharp }?.let { picked.add(it) }
      }
    }
    if (picked.size < n) {
      items.filter { it !in picked }.sortedBy { abs(it.at - atMs) }.take(n - picked.size).forEach { picked.add(it) }
    }
    return picked.sortedBy { it.at }
  }
}
