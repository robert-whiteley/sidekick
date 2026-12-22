package dev.sidekick.engine.camera

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class EmbedBudgetTest {
  @Test fun oneCoreOverFourThreadsAllowsFifteenSecondsBusyPerMinute() {
    assertEquals(15_000L, EmbedBudget().busyMsPerMinute)
  }

  @Test fun stopsStartingWhenTheMinuteIsFullAndResumesAfterItPasses() {
    val b = EmbedBudget(coreBudget = 1f, modelThreads = 4, maxFramesPerMinute = 100)
    var t = 0L
    // 6.5 s per frame (the measured slow case): two fit in 15 s, the third does not.
    repeat(2) { assertTrue(b.mayStart(t, 6_500)); t += 6_500; b.record(t, 6_500) }
    assertFalse(b.mayStart(t, 6_500))
    assertTrue(b.waitMs(t) >= 1_000)
    assertTrue(b.mayStart(t + 61_000, 6_500))
  }

  @Test fun aFrameDearerThanTheWholeBudgetStillRunsOnceAMinute() {
    // The emulator's CPU: about 16 s a frame, more than the 15 s a minute allows on its own.
    val b = EmbedBudget(coreBudget = 1f, modelThreads = 4, maxFramesPerMinute = 12)
    assertTrue(b.mayStart(0, 16_000))
    b.record(16_000, 16_000)
    assertFalse(b.mayStart(16_000, 16_000))
    assertTrue(b.waitMs(16_000) >= 1_000)
    assertTrue(b.mayStart(76_000, 16_000))
  }

  @Test fun capsFramesPerMinuteEvenWhenFast() {
    val b = EmbedBudget(coreBudget = 4f, modelThreads = 4, maxFramesPerMinute = 3)
    repeat(3) { b.record(1_000L * it, 100) }
    assertFalse(b.mayStart(5_000, 100))
  }

  @Test fun everyMinuteStaysUnderTheCoreBudget() {
    val b = EmbedBudget(coreBudget = 1f, modelThreads = 4, maxFramesPerMinute = 100)
    var t = 0L
    var embedded = 0
    // Ten minutes of a frame waiting every 500 ms, 2 s to embed each.
    while (t < 600_000) {
      if (b.mayStart(t, 2_000)) { t += 2_000; b.record(t, 2_000); embedded++ } else t += 500
    }
    assertTrue("avg cores ${b.coresUsed(t)}", b.coresUsed(t) <= 1.05f)
    // 7 frames a minute at most (15 s / 2 s), not the 120 that would flood the CPU.
    assertTrue(embedded <= 75)
  }

  @Test fun spreadCoversTheBacklogAndKeepsTheNewest() {
    assertEquals(listOf(0, 1, 2), EmbedBudget.spread(3, 5))
    assertEquals(listOf(9), EmbedBudget.spread(10, 1))
    assertEquals(listOf(0, 5, 9), EmbedBudget.spread(10, 3))
    val s = EmbedBudget.spread(100, 4)
    assertEquals(0, s.first())
    assertEquals(99, s.last())
    assertEquals(4, s.size)
    assertTrue(EmbedBudget.spread(0, 3).isEmpty())
  }
}
