package dev.sidekick.engine.camera

/*
 * Pure decisions and counters for the camera pipeline's cost (no Android types, unit-tested on the
 * JVM): which of the frames picked for a question are the same scene (only one of each reaches the
 * model), and the once-a-minute line a phone run reads the pipeline's rates from (frames per second
 * at each stage, how busy the picture encoder and the video encoder are, and the process's CPU).
 */

/**
 * Whether two frames show the same thing, from block averages of the small brightness image. The
 * 32×18 grid ([FrameDedupe.signature]) reads a few pixels a cell, so the camera's own noise made a
 * still wall differ by about 2 grey levels a cell from one frame to the next: over the line for
 * "unchanged", which was 1 level (Pixel 5, 27 Dec: 0.00 fps skipped in three minutes on a still
 * wall). A block averages 64 pixels, so noise is well under a level, and one block that changed is
 * enough to say the scene did: a small thing put down is never taken for "nothing changed".
 */
object SceneCells {
  /** Pixels along a block's side, on the 160 px brightness image. */
  const val BLOCK = 8

  /** The most any block may differ (0..1 brightness) in the same scene: 6 of 255 grey levels. */
  const val SAME_BELOW = 6f / 255f

  /**
   * The mean brightness of each whole [BLOCK]×[BLOCK] block of a [w]×[h] image, scaled to 0..1,
   * with the picture's own mean removed (the exposure drifts on a still scene). Empty when the
   * image is smaller than one block.
   */
  fun of(luma: IntArray, w: Int, h: Int): FloatArray {
    val cols = w / BLOCK
    val rows = h / BLOCK
    if (cols < 1 || rows < 1 || luma.size < w * h) return FloatArray(0)
    val out = FloatArray(cols * rows)
    for (y in 0 until rows * BLOCK) for (x in 0 until cols * BLOCK) {
      out[y / BLOCK * cols + x / BLOCK] += luma[y * w + x].toFloat()
    }
    for (i in out.indices) out[i] /= BLOCK * BLOCK * 255f
    val mean = out.average().toFloat()
    for (i in out.indices) out[i] -= mean
    return out
  }

  /** No block of [b] differs from [a]'s by [SAME_BELOW] or more. Nothing to compare: not the same. */
  fun same(a: FloatArray?, b: FloatArray?): Boolean =
    a != null && b != null && a.isNotEmpty() && a.size == b.size &&
      a.indices.all { Math.abs(a[it] - b[it]) < SAME_BELOW }
}

/** Frames of one scene: the model is shown one of them, not each. */
object SceneSkip {
  /**
   * [frames] (oldest first) with each run of the same scene cut to its sharpest frame: a frame is
   * the same scene as the run's first when no part of it changed ([SceneCells.same]). A frame
   * with no cells is always kept. Oldest first.
   */
  fun <T> distinct(
    frames: List<T>,
    cellsOf: (T) -> FloatArray?,
    sharpOf: (T) -> Float,
  ): List<T> {
    val out = ArrayList<T>()
    var runFirst: FloatArray? = null
    for (f in frames) {
      val cells = cellsOf(f)
      if (SceneCells.same(runFirst, cells)) {
        // Same scene as the run: the sharper of the two stands for it.
        if (sharpOf(f) > sharpOf(out.last())) out[out.size - 1] = f
      } else {
        out.add(f)
        runFirst = cells
      }
    }
    return out
  }
}

/**
 * Counts what the camera pipeline did since the last line, and makes the line once [periodMs] has
 * passed. Fed from the frame, index and encoder paths as they run; nothing runs on its own (no
 * timer: no frames, no line). Thread-safe.
 */
class PipelineMeter(private val periodMs: Long = 60_000) {
  private var startAt = -1L
  private var cpuAtStart = -1L
  private var seen = 0
  private var kept = 0
  private var encoded = 0
  private var encodeMs = 0L
  private var reused = 0
  private var askedForModel = 0
  private var skippedForModel = 0
  private var videoFrames = 0
  private var videoBytes = 0L

  /** A camera frame reached the pipeline at [at]. Starts the period at the first one. */
  @Synchronized
  fun frameSeen(at: Long, cpuMs: Long) {
    if (startAt < 0) {
      startAt = at
      cpuAtStart = cpuMs
    }
    seen++
  }

  /** The sampler kept a frame as a memory. */
  @Synchronized fun frameKept() { kept++ }

  /** The picture encoder made a vector in [ms]. */
  @Synchronized
  fun encoded(ms: Long) {
    encoded++
    encodeMs += ms.coerceAtLeast(0)
  }

  /** A kept frame was the same scene: the last vector stood for it, nothing was encoded. */
  @Synchronized fun reused() { reused++ }

  /** A question asked for [asked] frames; [skipped] of them were the same scene and not shown. */
  @Synchronized
  fun forModel(asked: Int, skipped: Int) {
    askedForModel += asked
    skippedForModel += skipped
  }

  /** The video encoder wrote one frame of [bytes]. */
  @Synchronized
  fun videoFrame(bytes: Int) {
    videoFrames++
    videoBytes += bytes
  }

  /**
   * The line for the period once [periodMs] has passed since its first frame (then a new period
   * starts), else null. [cpuMs]: the process's CPU time so far; [videoFps]: the encoder's target
   * (0: no video).
   */
  @Synchronized
  fun lineIfDue(now: Long, cpuMs: Long, videoFps: Int): String? {
    if (startAt < 0 || now - startAt < periodMs) return null
    val line = line(now - startAt, cpuMs - cpuAtStart, videoFps)
    startAt = -1
    seen = 0
    kept = 0
    encoded = 0
    encodeMs = 0
    reused = 0
    askedForModel = 0
    skippedForModel = 0
    videoFrames = 0
    videoBytes = 0
    return line
  }

  private fun line(wallMs: Long, cpuMs: Long, videoFps: Int): String {
    val s = wallMs / 1000.0
    fun fps(n: Int) = "%.2f".format(n / s)
    val busy = if (wallMs > 0) 100.0 * encodeMs / wallMs else 0.0
    val avg = if (encoded > 0) encodeMs / encoded else 0
    val video =
      if (videoFps <= 0) "video off"
      else "video ${fps(videoFrames)}/$videoFps fps ${"%.0f".format(videoBytes * 8 / 1000.0 / s)} kbit/s"
    val cpu = if (cpuMs >= 0 && wallMs > 0) "%.0f".format(100.0 * cpuMs / wallMs) else "?"
    return "[camera-meter] ${"%.0f".format(s)} s: camera ${fps(seen)} fps, kept ${fps(kept)} fps, " +
      "picture encoder ${fps(encoded)} fps busy ${"%.1f".format(busy)}% avg $avg ms, " +
      "unchanged not encoded ${fps(reused)} fps, question frames $askedForModel asked " +
      "$skippedForModel same scene skipped, $video, cpu $cpu% of a core"
  }
}
