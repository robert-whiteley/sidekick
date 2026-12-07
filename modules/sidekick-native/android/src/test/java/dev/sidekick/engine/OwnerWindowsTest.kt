package dev.sidekick.engine

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class OwnerWindowsTest {
  @Test
  fun shortLinesHaveNoWindows() {
    assertTrue(OwnerWindows.ranges(16_000 * 19 / 10).isEmpty())
  }

  @Test
  fun windowsCoverTheLineEveryHalfSecond() {
    val r = OwnerWindows.ranges(16_000 * 3)
    // 0, 0.5, 1.0, 1.5 s starts, 1.5 s each.
    assertEquals(listOf(0, 8_000, 16_000, 24_000), r.map { it.first })
    assertTrue(r.all { it.last - it.first + 1 == 24_000 })
    assertTrue(r.last().last < 16_000 * 3)
  }

  @Test
  fun longLinesAreSpreadOverAtMostTwelveWindows() {
    val n = 16_000 * 25
    val r = OwnerWindows.ranges(n)
    assertEquals(OwnerWindows.MAX_WINDOWS, r.size)
    assertEquals(0, r.first().first)
    assertEquals(n - 24_000, r.last().first)
  }

  @Test
  fun theBestWindowWins() {
    // A "voiceprint" that is the window's mean level: the owner's part is the loud half.
    val audio = FloatArray(16_000 * 4) { i -> if (i >= 16_000 * 2) 1f else 0f }
    val owner = floatArrayOf(1f, 0f)
    val best = OwnerWindows.best(audio, owner) { w -> floatArrayOf(w.average().toFloat(), 1f - w.average().toFloat()) }
    assertEquals(1f, best!!, 1e-4f)
  }

  @Test
  fun noVoiceprintNoAnswer() {
    assertNull(OwnerWindows.best(FloatArray(16_000 * 3), floatArrayOf(1f)) { null })
  }
}
