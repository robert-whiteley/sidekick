package dev.sidekick.engine.camera

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class IndexPaceTest {
  @Test fun shareFallsWithBatteryAndHeat() {
    assertEquals(0.33f, IndexPace.share(0, 80, true), 0.001f)
    assertEquals(0.20f, IndexPace.share(0, 80, false), 0.001f)
    assertEquals(0.10f, IndexPace.share(0, 20, false), 0.001f)
    assertEquals(0.05f, IndexPace.share(0, 10, false), 0.001f)
    assertEquals(0.10f, IndexPace.share(2, 80, false), 0.001f)
    assertEquals(0f, IndexPace.share(3, 80, true), 0f)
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

  @Test fun aFrameOfTheSameSceneReusesTheLastVectorButNeverAWakeFrame() {
    assertTrue(IndexPace.reuseVector(0.005f, 2_000, false))
    assertFalse(IndexPace.reuseVector(0.30f, 2_000, false)) // the scene changed
    assertFalse(IndexPace.reuseVector(0.005f, 60_000, false)) // too old
    assertFalse(IndexPace.reuseVector(0.005f, 2_000, true)) // wake word frame: encoded fresh
    assertFalse(IndexPace.reuseVector(0.005f, -1, false))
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
