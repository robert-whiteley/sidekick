package dev.sidekick.engine.camera

/*
 * Pure decisions and counters for the camera pipeline's cost (no Android types, unit-tested on the
 * JVM): which of the frames picked for a question are the same scene (only one of each reaches the
 * model), and the once-a-minute line a phone run reads the pipeline's rates from (frames per second
 * at each stage, how busy the picture encoder and the video encoder are, and the process's CPU).
 */

/** Frames of one scene: the model is shown one of them, not each. */
object SceneSkip {
  /**
   * [frames] (oldest first) with each run of the same scene cut to its sharpest frame: a frame is
   * the same scene as the run's first when it changed less than [IndexPace.SAME_SCENE] (as
   * [Quality.motion]). A frame with no signature is always kept. Oldest first.
   */
  fun <T> distinct(
    frames: List<T>,
    sigOf: (T) -> FloatArray?,
    sharpOf: (T) -> Float,
    sameScene: Float = IndexPace.SAME_SCENE,
  ): List<T> {
    val out = ArrayList<T>()
    var runFirst: FloatArray? = null
    for (f in frames) {
      val sig = sigOf(f)
      val same = sig != null && runFirst != null && Quality.motion(runFirst, sig) < sameScene
      if (same) {
        // Same scene as the run: the sharper of the two stands for it.
        if (sharpOf(f) > sharpOf(out.last())) out[out.size - 1] = f
      } else {
        out.add(f)
        runFirst = sig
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
