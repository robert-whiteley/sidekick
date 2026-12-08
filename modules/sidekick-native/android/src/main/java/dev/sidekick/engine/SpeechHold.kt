package dev.sidekick.engine

/**
 * Holds audio focus and the PLAYING media-session state for as long as speech is pending, plus a
 * short grace period so the gap between two sentences of one answer doesn't release and re-take
 * them. [stop] releases at once. [acquire] and [release] are called only on transitions, so focus
 * can't be taken twice, and every path that stops speaking ends in [update] (false) or [stop].
 *
 * [schedule] runs a task after a delay and returns a function that cancels it.
 */
class SpeechHold(
  private val graceMs: Long,
  private val schedule: (Long, () -> Unit) -> (() -> Unit),
  private val acquire: () -> Unit,
  private val release: () -> Unit,
) {
  private var held = false
  private var epoch = 0
  private var cancelRelease: (() -> Unit)? = null

  val isHeld: Boolean @Synchronized get() = held

  /** Call whenever speech starts, finishes or fails; [speaking] is whether any is pending. */
  @Synchronized
  fun update(speaking: Boolean) {
    if (speaking) {
      epoch++
      cancelRelease?.invoke()
      cancelRelease = null
      if (!held) {
        held = true
        acquire()
      }
    } else if (held && cancelRelease == null) {
      val my = ++epoch
      cancelRelease = schedule(graceMs) { releaseIfIdle(my) }
    }
  }

  /** Released now, with no grace (stop button, barge-in, error). */
  @Synchronized
  fun stop() {
    epoch++
    cancelRelease?.invoke()
    cancelRelease = null
    releaseNow()
  }

  @Synchronized
  private fun releaseIfIdle(my: Int) {
    if (cancelRelease == null || my != epoch) return // cancelled or superseded meanwhile
    cancelRelease = null
    releaseNow()
  }

  private fun releaseNow() {
    if (!held) return
    held = false
    release()
  }
}
