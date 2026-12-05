package dev.sidekick.engine.camera

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class FrameQualityTest {
  private val w = 40
  private val h = 30

  /** Black and white stripes: a sharp image. */
  private fun sharp() = IntArray(w * h) { if ((it % w) % 2 == 0) 220 else 40 }

  /** A smooth ramp: what a fully defocused scene looks like at this grid size. */
  private fun blurred(@Suppress("UNUSED_PARAMETER") src: IntArray): IntArray = IntArray(w * h) { 60 + (it % w) * 3 }

  @Test fun sharpImageScoresHigherThanItsBlur() {
    val s = sharp()
    assertTrue(FrameQuality.sharpness(s, w, h) > FrameQuality.sharpness(blurred(s), w, h) * 10)
    assertFalse(FrameQuality.tags(s, w, h).blurred)
    assertTrue(FrameQuality.tags(blurred(s), w, h).blurred)
  }

  @Test fun coveredLensIsDarkAndFlatNotBlurred() {
    val t = FrameQuality.tags(IntArray(w * h) { 8 }, w, h)
    assertTrue(t.covered)
    assertFalse(t.blurred)
    assertTrue(t.dark > 0.9f)
  }

  @Test fun brightFlatWallIsBlurredButNotCovered() {
    val t = FrameQuality.tags(IntArray(w * h) { 200 }, w, h)
    assertFalse(t.covered)
    assertTrue(t.blurred)
  }

  @Test fun tinyGridAndEmptyAreSafe() {
    assertEquals(0f, FrameQuality.sharpness(IntArray(4), 2, 2), 0f)
    assertEquals(-1, FrameQuality.sharpestIndex(emptyList()))
    assertEquals(1, FrameQuality.sharpestIndex(listOf(1f, 5f, 5f)))
  }
}
