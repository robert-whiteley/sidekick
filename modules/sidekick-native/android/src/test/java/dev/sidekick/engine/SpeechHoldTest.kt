package dev.sidekick.engine

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class SpeechHoldTest {
  private var acquired = 0
  private var released = 0
  private val tasks = mutableListOf<Pair<() -> Unit, BooleanArray>>()
  private val hold =
    SpeechHold(
      graceMs = 300,
      schedule = { _, task ->
        val cancelled = booleanArrayOf(false)
        tasks.add(task to cancelled)
        ({ cancelled[0] = true })
      },
      acquire = { acquired++ },
      release = { released++ },
    )

  /** Fires every scheduled task that was not cancelled (the grace period elapsed). */
  private fun elapse() {
    val due = tasks.toList()
    tasks.clear()
    due.forEach { (t, c) -> if (!c[0]) t() }
  }

  @Test fun heldWhileSpeakingAndReleasedAfterGrace() {
    hold.update(true)
    hold.update(true)
    assertEquals(1, acquired)
    hold.update(false)
    assertTrue(hold.isHeld)
    assertEquals(0, released)
    elapse()
    assertFalse(hold.isHeld)
    assertEquals(1, released)
  }

  @Test fun nextSentenceWithinGraceKeepsFocus() {
    hold.update(true)
    hold.update(false)
    hold.update(true)
    elapse()
    assertTrue(hold.isHeld)
    assertEquals(1, acquired)
    assertEquals(0, released)
  }

  @Test fun staleReleaseCannotCutALaterHold() {
    hold.update(true)
    hold.update(false)
    val stale = tasks.toList()
    hold.update(true)
    hold.update(false)
    stale.forEach { it.first() } // a cancelled task that was already running
    assertTrue(hold.isHeld)
    assertEquals(0, released)
  }

  @Test fun stopReleasesAtOnceAndOnlyOnce() {
    hold.update(true)
    hold.stop()
    assertFalse(hold.isHeld)
    assertEquals(1, released)
    hold.stop()
    hold.update(false)
    elapse()
    assertEquals(1, released)
  }

  @Test fun errorPathEndingIdleStillReleases() {
    hold.update(true)
    hold.update(false) // speak failed: queue drained
    elapse()
    assertEquals(acquired, released)
  }
}
