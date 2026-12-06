package dev.sidekick.engine.camera.replay

/**
 * The clock and the request of the replay camera, with no Android in it (so a plain JVM test runs
 * it). Debug builds only: this folder is the debug source set, which a release build never compiles.
 */
data class ReplayRequest(
  /** A path, or a name inside the app's replay folder. */
  val file: String,
  val loop: Boolean = true,
  /** 1 = real time. */
  val speed: Float = 1f,
  /** Where in the video (seconds) the replay is at the moment it starts. */
  val startSec: Float = 0f,
  /** Stop replaying and go back to the real camera. */
  val stop: Boolean = false,
)

object ReplayLogic {
  const val ACTION = "dev.sidekick.debug.REPLAY"

  /** Reads the intent's extras (file, loop, speed, start, stop); null when there is nothing to do. */
  fun parse(file: String?, loop: Boolean?, speed: Float?, startSec: Float?, stop: Boolean?): ReplayRequest? {
    if (stop == true) return ReplayRequest(file ?: "", stop = true)
    val f = file?.trim().orEmpty()
    if (f.isEmpty()) return null
    return ReplayRequest(f, loop ?: true, (speed ?: 1f).coerceIn(0.25f, 4f), (startSec ?: 0f).coerceAtLeast(0f))
  }

  /**
   * The file to open: an absolute path as given, or a plain name inside [dir]. A name that tries to
   * leave [dir] ("../x") is refused.
   */
  fun resolve(file: String, dir: String): String? {
    if (file.startsWith("/")) return file
    if (file.contains("..") || file.contains("\\")) return null
    return "${dir.trimEnd('/')}/$file"
  }

  /** Where the session began on the wall clock, so that at [nowMs] the video is at [startSec]. */
  fun sessionStart(nowMs: Long, startSec: Float, speed: Float): Long = nowMs - (startSec * 1000f / speed).toLong()

  /** How far into the replay (video milliseconds, counting every loop) it is at [nowMs]. */
  fun elapsedVideoMs(nowMs: Long, sessionStartMs: Long, speed: Float): Long =
    ((nowMs - sessionStartMs).coerceAtLeast(0) * speed).toLong()

  /** (loop number, position in the file in ms) at [nowMs]; null once a replay without loop has ended. */
  fun position(nowMs: Long, sessionStartMs: Long, durationMs: Long, speed: Float, loop: Boolean): Pair<Int, Long>? {
    if (durationMs <= 0) return null
    val total = elapsedVideoMs(nowMs, sessionStartMs, speed)
    val n = (total / durationMs).toInt()
    if (!loop && n >= 1) return null
    return n to total % durationMs
  }

  /** The wall-clock time at which frame [ptsMs] of loop [loopIndex] is due. */
  fun wallFor(sessionStartMs: Long, loopIndex: Int, ptsMs: Long, durationMs: Long, speed: Float): Long =
    sessionStartMs + ((loopIndex.toLong() * durationMs + ptsMs) / speed).toLong()

  /** Which second of the video a frame stamped [atMs] shows (what the log line carries). */
  fun videoSecond(atMs: Long, sessionStartMs: Long, durationMs: Long, speed: Float): Double {
    val total = elapsedVideoMs(atMs, sessionStartMs, speed)
    val pos = if (durationMs > 0) total % durationMs else total
    return pos / 1000.0
  }

  /** A frame is due when [intervalMs] has passed since the last one (the first one always is). */
  fun due(lastAtMs: Long, nowMs: Long, intervalMs: Long): Boolean = lastAtMs == 0L || nowMs - lastAtMs >= intervalMs
}
