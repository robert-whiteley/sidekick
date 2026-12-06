package dev.sidekick.engine.camera

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class ClipPlanTest {
  /** One minute of 3 s segments from t = 100 s. */
  private val segs = (0 until 20).map { Segment("s$it.mp4", 100_000L + it * 3_000, 100_000L + (it + 1) * 3_000) }

  @Test fun theClipStartsWithAnyLeadInAndEndsAfterTheEvent() {
    // The permit sign was in view from 118 s to 124 s.
    val p = Clips.plan(segs, 118_000, 124_000, padBeforeMs = 4_000, padAfterMs = 2_000)!!
    // Wanted 114 s to 126 s; segments cover 112 s (the one holding 114) to 126 s.
    assertEquals(112_000L, p.fileStartMs)
    assertEquals(2_000L, p.offsetMs)
    assertEquals(12_000L, p.playMs)
    assertEquals(114_000L, p.coveredFromMs)
    assertEquals(126_000L, p.coveredToMs)
    assertFalse(p.partial)
    // Whole segments only: the file starts at most one segment before the wanted start.
    assertTrue(p.fileStartMs <= 114_000 && 114_000 - p.fileStartMs < 3_000)
    assertEquals(5, p.segments.size)
    assertEquals(p.segments.sortedBy { it.startMs }, p.segments)
  }

  @Test fun noVideoMeansNoClip() {
    assertNull(Clips.plan(segs, 500_000, 510_000))
    assertNull(Clips.plan(emptyList(), 0, 1000))
    assertNull(Clips.plan(segs, 0, 50_000))
  }

  @Test fun expiredStartGivesWhatIsLeftAndSaysSo() {
    // Asked for 80 s to 110 s; the video begins at 100 s.
    val p = Clips.plan(segs, 84_000, 108_000, padBeforeMs = 4_000, padAfterMs = 2_000)!!
    assertEquals(100_000L, p.fileStartMs)
    assertEquals(0L, p.offsetMs)
    assertEquals(100_000L, p.coveredFromMs)
    assertEquals(110_000L, p.coveredToMs)
    assertTrue(p.partial)
  }

  @Test fun theEndIsCutWhereTheVideoEnds() {
    val p = Clips.plan(segs, 150_000, 170_000)!!
    assertEquals(160_000L, p.coveredToMs)
    assertTrue(p.partial)
  }

  @Test fun aClipIsNeverLongerThanTheCap() {
    val long = (0 until 400).map { Segment("l$it", it * 3_000L, (it + 1) * 3_000L) }
    val p = Clips.plan(long, 0, 1_000_000, padBeforeMs = 0, maxMs = 60_000)!!
    assertEquals(60_000L, p.playMs)
    assertTrue(p.segments.size <= 21)
  }

  @Test fun anEventPointAsksForAClipAroundIt() {
    // from == to: a moment, not a span: the lead-in and the tail make the clip.
    val p = Clips.plan(segs, 130_000, 130_000, padBeforeMs = 5_000, padAfterMs = 5_000)!!
    assertEquals(125_000L, p.coveredFromMs)
    assertEquals(135_000L, p.coveredToMs)
    assertNotNull(p.segments.find { it.startMs <= 125_000 && it.endMs > 125_000 })
  }

  @Test fun gapsStayGapsAndTimeNeverGoesBack() {
    assertEquals(0L, Clips.baseUs(1_000, 1_000, -1))
    assertEquals(3_000_000L, Clips.baseUs(4_000, 1_000, 2_900_000))
    // Overlapping or out-of-order: pushed just past the last time written.
    assertEquals(3_000_001L, Clips.baseUs(3_000, 1_000, 3_000_000))
  }
}
