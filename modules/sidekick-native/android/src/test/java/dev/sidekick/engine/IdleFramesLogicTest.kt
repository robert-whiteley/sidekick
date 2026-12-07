package dev.sidekick.engine

import dev.sidekick.engine.IdleFramesLogic.Frame
import dev.sidekick.engine.IdleFramesLogic.Wake
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class IdleFramesLogicTest {
  private val ms = 1_000_000L
  private val frame = 16 * ms

  private fun resumed(): IdleFramesLogic = IdleFramesLogic(400 * ms).also { assertTrue(it.hostResumed(0)) }

  @Test
  fun parksAfterTheQuietTimeAndNotBefore() {
    val l = resumed()
    var t = 0L
    while (t + frame < 400 * ms) {
      t += frame
      assertEquals(Frame.WATCH, l.frame(t, busy = false, lastWork = 0))
    }
    assertEquals(Frame.PARK, l.frame(400 * ms, busy = false, lastWork = 0))
    assertTrue(l.parked)
    assertFalse(l.watching)
  }

  @Test
  fun pendingWorkKeepsTheCallbacksRunning() {
    val l = resumed()
    for (i in 1..200) assertEquals(Frame.WATCH, l.frame(i * frame, busy = true, lastWork = 0))
    // Quiet from the last busy frame on, not from the start.
    val last = 200 * frame
    assertEquals(Frame.WATCH, l.frame(last + 399 * ms, busy = false, lastWork = 0))
    assertEquals(Frame.PARK, l.frame(last + 400 * ms, busy = false, lastWork = 0))
  }

  @Test
  fun workQueuedFromAnotherThreadCountsAsBusy() {
    val l = resumed()
    assertEquals(Frame.WATCH, l.frame(390 * ms, busy = false, lastWork = 300 * ms))
    assertEquals(Frame.WATCH, l.frame(690 * ms, busy = false, lastWork = 300 * ms))
    assertEquals(Frame.PARK, l.frame(700 * ms, busy = false, lastWork = 300 * ms))
  }

  @Test
  fun newWorkUnparksAndWatchesAgain() {
    val l = resumed()
    assertEquals(Frame.PARK, l.frame(500 * ms, busy = false, lastWork = 0))
    assertEquals(Wake(unpark = true, watch = true), l.work(600 * ms))
    assertFalse(l.parked)
    // More work while running changes nothing but the quiet time.
    assertEquals(Wake(unpark = false, watch = false), l.work(700 * ms))
    assertEquals(Frame.WATCH, l.frame(1000 * ms, busy = false, lastWork = 0))
    assertEquals(Frame.PARK, l.frame(1100 * ms, busy = false, lastWork = 0))
  }

  @Test
  fun inTheBackNothingRunsAndWorkWakesNothing() {
    val l = resumed()
    l.hostPaused()
    assertEquals(Frame.STOP, l.frame(16 * ms, busy = true, lastWork = 0))
    assertEquals(Wake(unpark = false, watch = false), l.work(20 * ms))
    assertFalse(l.parked)
  }

  @Test
  fun comingBackToTheFrontStartsOver() {
    val l = resumed()
    assertEquals(Frame.PARK, l.frame(500 * ms, busy = false, lastWork = 0))
    l.hostPaused()
    // React Native resumed its callbacks itself: not parked, watching from now.
    assertTrue(l.hostResumed(10_000 * ms))
    assertFalse(l.parked)
    assertEquals(Frame.WATCH, l.frame(10_100 * ms, busy = false, lastWork = 0))
    assertEquals(Frame.PARK, l.frame(10_400 * ms, busy = false, lastWork = 0))
    // A second resume while watching starts no second watcher.
    assertTrue(l.hostResumed(11_000 * ms))
    assertFalse(l.hostResumed(11_001 * ms))
  }

  @Test
  fun timersResumeWhenTheNextIsDue() {
    // No timer: nothing to wait for, the timers' callback stays paused.
    assertEquals(null, IdleFramesLogic.timerDelay(null, 1_000))
    // A timer in 30 s: resumed in 30 s, not before.
    assertEquals(30_000L, IdleFramesLogic.timerDelay(31_000, 1_000))
    // Due already (or overdue): at once.
    assertEquals(0L, IdleFramesLogic.timerDelay(1_000, 1_000))
    assertEquals(0L, IdleFramesLogic.timerDelay(500, 1_000))
  }
}
