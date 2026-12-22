package dev.sidekick.engine.camera

/**
 * A CPU budget for live-frame embedding. The embedder runs its model on several CPU threads at
 * once, so the cost of a frame is wall time times those threads. On the test phone (Pixel 5, one
 * embed worker) four model threads ran flat out, 4 to 5 cores a minute, and the phone throttled
 * within 5 minutes. The budget caps how much of each minute the embedder may be busy, and how many
 * frames, so a long scene gets a few spread-out vectors instead of a vector for every frame.
 * Frames over budget wait in the camera's queue.
 */
class EmbedBudget(
  /** Average cores the embedder may use (busy wall time share times [modelThreads]). */
  private val coreBudget: Float = DEFAULT_CORES,
  private val modelThreads: Int = MODEL_THREADS,
  private val maxFramesPerMinute: Int = DEFAULT_FRAMES_PER_MIN,
) {
  private data class Run(val atMs: Long, val busyMs: Long)

  private val runs = ArrayDeque<Run>()

  /** Busy wall time allowed per minute: budget cores spread over the model's threads. */
  val busyMsPerMinute: Long get() = (WINDOW_MS * coreBudget / modelThreads).toLong()

  private fun trim(now: Long) {
    while (runs.isNotEmpty() && now - runs.first().atMs >= WINDOW_MS) runs.removeFirst()
  }

  /** Records a finished embed that took [busyMs] of wall time ending at [now]. */
  fun record(now: Long, busyMs: Long) {
    runs.addLast(Run(now, busyMs))
    trim(now)
  }

  /**
   * May another frame start at [now]? [estimateMs] is the expected time for it (recent average).
   * With nothing run in the last minute one frame always may, even when it alone costs more than
   * the minute's budget: on a slow CPU (the emulator, about 16 s a frame) the estimate never fit,
   * no frame was ever embedded, and the camera's embed loop asked again at once, hundreds of
   * times a second, for as long as the camera ran. After such a frame the next waits a minute.
   */
  fun mayStart(now: Long, estimateMs: Long): Boolean {
    trim(now)
    if (runs.isEmpty()) return maxFramesPerMinute > 0
    return runs.size < maxFramesPerMinute && runs.sumOf { it.busyMs } + estimateMs <= busyMsPerMinute
  }

  /** Milliseconds until the oldest run leaves the window, so the next try is not a busy loop. */
  fun waitMs(now: Long): Long {
    trim(now)
    val first = runs.firstOrNull() ?: return 0
    return (first.atMs + WINDOW_MS - now).coerceAtLeast(1_000)
  }

  /** Measured average cores over the last minute, for the log line. */
  fun coresUsed(now: Long): Float {
    trim(now)
    return runs.sumOf { it.busyMs }.toFloat() * modelThreads / WINDOW_MS
  }

  companion object {
    const val WINDOW_MS = 60_000L
    /** One core on average: the phone stays cool enough to keep filming at full rate. */
    const val DEFAULT_CORES = 1.0f
    /** The LiteRT CPU backend's thread count seen on the phone (four "sidekick-embed" threads). */
    const val MODEL_THREADS = 4
    const val DEFAULT_FRAMES_PER_MIN = 12
    /** Waiting frames beyond this many are saved without a vector; the newest keep theirs. */
    const val MAX_BACKLOG = 4

    /**
     * Which waiting frames to embed now when more wait than the budget allows: spread evenly across
     * the backlog and always including the newest, so a long scene is covered and what just
     * happened is searchable. Returns indexes into the oldest-first backlog.
     */
    fun spread(backlog: Int, allowed: Int): List<Int> {
      if (backlog <= 0 || allowed <= 0) return emptyList()
      if (allowed >= backlog) return (0 until backlog).toList()
      if (allowed == 1) return listOf(backlog - 1)
      return (0 until allowed).map { Math.round(it * (backlog - 1).toFloat() / (allowed - 1)) }.distinct()
    }
  }
}
