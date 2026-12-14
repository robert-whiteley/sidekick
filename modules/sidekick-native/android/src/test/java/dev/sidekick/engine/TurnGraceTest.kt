package dev.sidekick.engine

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class TurnGraceTest {
  @Test fun finishedOrUnknownIsNotHeld() {
    assertEquals(0, TurnGrace.graceMs(null))
    assertEquals(0, TurnGrace.graceMs(0.5f))
    assertEquals(0, TurnGrace.graceMs(0.97f))
  }

  @Test fun theLessFinishedTheLongerTheGrace() {
    val a = TurnGrace.graceMs(0.4f)
    val b = TurnGrace.graceMs(0.1f)
    val c = TurnGrace.graceMs(0.0f)
    assertTrue(a >= TurnGrace.MIN_MS)
    assertTrue(b > a)
    assertEquals(TurnGrace.MAX_MS, c)
  }

  @Test fun aLineThatFollowsInTimeJoinsTheHeldOne() {
    val h = TurnHold()
    h.hold(floatArrayOf(1f, 2f), 100L, false, due = 5_000)
    assertNull(h.take(4_000))
    val joined = h.join(TurnHold.Held(floatArrayOf(3f), 900L, true))
    assertEquals(listOf(1f, 2f, 3f), joined.audio.toList())
    assertEquals(100L, joined.atMs)
    assertTrue(joined.ownerHeard)
    assertFalse(h.holding())
  }

  @Test fun nothingNewReleasesTheHeldLineWhenTheGraceEnds() {
    val h = TurnHold()
    h.hold(floatArrayOf(1f), 0L, false, due = 5_000)
    assertNull(h.take(4_999))
    assertEquals(1, h.take(5_000)?.audio?.size)
    assertNull(h.take(9_000))
  }

  @Test fun forceReleasesAtOnce() {
    val h = TurnHold()
    h.hold(floatArrayOf(1f), 0L, false, due = 5_000)
    assertEquals(1, h.take(0, force = true)?.audio?.size)
  }

  @Test fun aJoinedTurnStaysInTheRecognizersWindow() {
    val h = TurnHold(sampleRate = 10)
    h.hold(FloatArray(10 * 20), 0L, false, due = 1)
    assertTrue(h.fits(10 * 5))
    assertFalse(h.fits(10 * 6))
  }
}
