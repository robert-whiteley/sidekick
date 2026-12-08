package dev.sidekick.engine.camera

import dev.sidekick.engine.camera.IndexPace.Queued
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class IndexPaceTest {
  @Test fun shareFallsWithBatteryAndHeatAndIsNoneForAQuestion() {
    assertEquals(0.33f, IndexPace.share(0, 80, true, false), 0.001f)
    assertEquals(0.20f, IndexPace.share(0, 80, false, false), 0.001f)
    assertEquals(0.10f, IndexPace.share(0, 20, false, false), 0.001f)
    assertEquals(0.05f, IndexPace.share(0, 10, false, false), 0.001f)
    assertEquals(0.10f, IndexPace.share(2, 80, false, false), 0.001f)
    assertEquals(0f, IndexPace.share(3, 80, true, false), 0f)
    assertEquals(0f, IndexPace.share(0, 80, true, true), 0f)
  }

  @Test fun theSamplerWindowIsAsWideAsTheCostNeeds() {
    // 300 ms a frame at a fifth of the time: one every 1.5 s, inside the 2 s base window.
    assertEquals(2_000L, IndexPace.windowMs(2_000, 300, 0.2f))
    // 3 s a frame (a hot phone) at a tenth: one every 30 s at most.
    assertEquals(30_000L, IndexPace.windowMs(2_000, 3_000, 0.1f))
    assertEquals(10_000L, IndexPace.windowMs(2_000, 2_000, 0.2f))
    assertEquals(IndexPace.MAX_WINDOW_MS, IndexPace.windowMs(2_000, 300, 0f))
    // The low-power base window is never made narrower.
    assertEquals(4_000L, IndexPace.windowMs(4_000, 300, 0.2f))
  }

  @Test fun sustainableRateIsShareOverCost() {
    assertEquals(0.67f, IndexPace.sustainableFps(300, 0.2f), 0.01f)
    assertEquals(0f, IndexPace.sustainableFps(300, 0f), 0f)
  }

  @Test fun theQueueDropsTheFrameMostLikeItsNeighbourAndKeepsPinnedAndNewest() {
    val q = listOf(
      Queued(1, 0.5f, false),
      Queued(2, 0.01f, false),
      Queued(3, 0.0f, true),
      Queued(4, 0.2f, false),
      Queued(5, 0.0f, false),
      Queued(6, 0.4f, false),
    )
    // Six wait, four may: the two most like their neighbours go (index 4, then 1); the pinned frame
    // (0.0 motion too) and the newest stay.
    assertEquals(listOf(4, 1), IndexPace.drops(q, 4))
    assertTrue(IndexPace.drops(q.take(3), 4).isEmpty())
  }

  @Test fun theQueueNeverDropsWhatCannotBeDropped() {
    val q = listOf(Queued(1, 0f, true), Queued(2, 0f, true), Queued(3, 0f, false))
    assertTrue(IndexPace.drops(q, 1).isEmpty())
  }

  @Test fun theBigVectorOnlyWhenChargingAndNothingWaits() {
    assertTrue(IndexPace.bigVectorAllowed(0, true, false))
    assertFalse(IndexPace.bigVectorAllowed(1, true, false))
    assertFalse(IndexPace.bigVectorAllowed(0, false, false))
    assertFalse(IndexPace.bigVectorAllowed(0, true, true))
  }

  @Test fun lagPercentiles() {
    val l = IndexPace.Lag()
    (1..100).forEach { l.record(it * 10L) }
    assertTrue(Math.abs(l.percentile(0.5f) - 500L) <= 20L)
    assertTrue(Math.abs(l.percentile(0.95f) - 950L) <= 20L)
  }
}
