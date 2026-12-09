package dev.sidekick.engine

/**
 * Exact frames for the voice-activity detector. The VAD's model takes one fixed window (512
 * samples at 16 kHz) and fails ("Invalid input shape: {254}") on any other size, but a recorder
 * read may return fewer samples than asked (a different phone's audio chunking). [readExact]
 * keeps reading until the window is full, so only whole frames reach the VAD; a part left over
 * when the recorder stops or errors is dropped, never passed on short. The recorder is opened at
 * 16 kHz and the system resamples from the microphone's own rate, so the frames are 16 kHz.
 */
object FrameReader {
  /**
   * Fills [into] from [read] (offset, wanted count -> samples read, or a negative error code).
   * Returns [into].size when full; a negative error code if nothing was read yet; 0 when a part
   * was read and then the source gave out (the part is dropped).
   */
  fun readExact(into: FloatArray, read: (Int, Int) -> Int): Int {
    var n = 0
    while (n < into.size) {
      val r = read(n, into.size - n)
      if (r < 0) return if (n == 0) r else 0
      if (r == 0) return 0
      n += r
    }
    return n
  }
}

/**
 * Counts model failures in a row: one bad frame is skipped (the loop goes on), only [limit] in a
 * row stop listening. A good frame starts the count again.
 */
class FailureBudget(private val limit: Int = LIMIT) {
  private var run = 0

  /** Records a failure; true when listening should stop now. */
  fun failed(): Boolean = ++run >= limit

  fun ok() {
    run = 0
  }

  companion object {
    const val LIMIT = 20
  }
}

/** Runs [block]; a throw is a skipped frame ([fallback]) until the budget says to stop. */
inline fun <T> FailureBudget.guard(fallback: T, onSkip: (Throwable) -> Unit, block: () -> T): T =
  try {
    block().also { ok() }
  } catch (t: Throwable) {
    onSkip(t)
    if (failed()) throw IllegalStateException("Listening paused", t)
    fallback
  }
