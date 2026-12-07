package dev.sidekick.engine

/**
 * When React Native's per-frame callbacks may stop and when they must start again ([IdleFrames]).
 * Plain state on the UI thread, no Android, so it is unit tested (IdleFramesLogicTest).
 *
 * While the app is in front, a watcher runs once a frame. Each frame it is told whether React
 * Native has work pending (mount items, view commands, animations). After [quietNanos] with no work
 * it parks: React Native's callbacks are stopped and the watcher stops too, so an idle app gets no
 * frames at all. Any new work unparks at once and the watcher runs again. Going to the back resets
 * everything: React Native stops its callbacks itself there and starts them on the way back, and
 * the watcher starts with it.
 */
class IdleFramesLogic(private val quietNanos: Long) {
  enum class Frame { WATCH, PARK, STOP }

  data class Wake(val unpark: Boolean, val watch: Boolean)

  var resumed = false
    private set
  var parked = false
    private set
  var watching = false
    private set
  private var lastBusy = 0L

  /** The app came to the front; React Native has started its callbacks. True: start the watcher. */
  fun hostResumed(now: Long): Boolean {
    resumed = true
    parked = false
    lastBusy = now
    val start = !watching
    watching = true
    return start
  }

  /** The app went to the back; React Native has stopped its callbacks. */
  fun hostPaused() {
    resumed = false
    parked = false
    watching = false
  }

  /** New work was queued. Says whether to start React Native's callbacks again and the watcher. */
  fun work(now: Long): Wake {
    if (!resumed) return Wake(unpark = false, watch = false)
    lastBusy = now
    val unpark = parked
    parked = false
    val watch = !watching
    watching = true
    return Wake(unpark, watch)
  }

  /**
   * One frame of the watcher. [busy]: React Native has work pending now. [lastWork]: when work was
   * last queued from another thread (System.nanoTime, 0 for never).
   */
  fun frame(now: Long, busy: Boolean, lastWork: Long): Frame {
    if (!resumed) {
      watching = false
      return Frame.STOP
    }
    if (busy) lastBusy = now
    if (lastWork > lastBusy) lastBusy = lastWork
    if (now - lastBusy < quietNanos) return Frame.WATCH
    parked = true
    watching = false
    return Frame.PARK
  }

  companion object {
    /**
     * How long to wait (ms) before resuming React Native's timer callback for the next timer, due at
     * [dueMs] (null: no timer, nothing to wait for); 0 when it is already due.
     */
    fun timerDelay(dueMs: Long?, nowMs: Long): Long? = dueMs?.let { maxOf(0L, it - nowMs) }
  }
}
