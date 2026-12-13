package dev.sidekick.engine

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class PreRollTest {
  @Test
  fun keepsTheLastFractionOfASecondOldestFirst() {
    val r = PreRollRing(keepMs = 100, rate = 1000) // 100 samples
    r.add(FloatArray(60) { it.toFloat() })
    r.add(FloatArray(60) { 100f + it })
    val s = r.snapshot()
    assertEquals(100, s.size)
    assertEquals(20f, s.first(), 0f) // 120 heard, the oldest 20 are gone
    assertEquals(159f, s.last(), 0f)
    r.clear()
    assertEquals(0, r.snapshot().size)
  }

  @Test
  fun aShortStartIsKeptWhole() {
    val r = PreRollRing(keepMs = 100, rate = 1000)
    r.add(floatArrayOf(1f, 2f, 3f))
    assertEquals(listOf(1f, 2f, 3f), r.snapshot().toList())
  }

  @Test
  fun theLevelRisesFastFallsSlowlyAndIsDueTwelveTimesASecond() {
    val m = MicLevel(everyMs = 80)
    val loud = FloatArray(512) { if (it % 2 == 0) 0.2f else -0.2f }
    val quiet = FloatArray(512)
    val a = m.feed(loud, 0)
    assertNotNull(a)
    assertTrue(a!! > 0.9f)
    assertNull(m.feed(loud, 30)) // not due yet
    val b = m.feed(quiet, 100)
    assertNotNull(b)
    assertTrue(b!! in 0.1f..0.9f) // eased down, not dropped at once
  }
}
