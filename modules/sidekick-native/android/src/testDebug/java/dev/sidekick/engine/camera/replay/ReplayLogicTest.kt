package dev.sidekick.engine.camera.replay

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class ReplayLogicTest {
  @Test
  fun parsesAndClamps() {
    assertNull(ReplayLogic.parse(null, null, null, null, null))
    assertNull(ReplayLogic.parse("  ", null, null, null, null))
    val r = ReplayLogic.parse("a.mp4", null, 9f, -3f, null)!!
    assertEquals(ReplayRequest("a.mp4", true, 4f, 0f, false), r)
    assertTrue(ReplayLogic.parse(null, null, null, null, true)!!.stop)
    assertEquals(0.25f, ReplayLogic.parse("a.mp4", false, 0.01f, null, null)!!.speed, 0f)
  }

  @Test
  fun resolvesNamesInsideTheFolderOnly() {
    assertEquals("/x/replay/a.mp4", ReplayLogic.resolve("a.mp4", "/x/replay/"))
    assertEquals("/sdcard/a.mp4", ReplayLogic.resolve("/sdcard/a.mp4", "/x/replay"))
    assertNull(ReplayLogic.resolve("../a.mp4", "/x/replay"))
    assertNull(ReplayLogic.resolve("sub\\..\\a.mp4", "/x/replay"))
  }

  @Test
  fun positionFollowsTheWallClockAcrossRestarts() {
    val dur = 90_000L
    val start = ReplayLogic.sessionStart(1_000_000, 10f, 1f) // the video is at 10 s when it starts
    assertEquals(0 to 10_000L, ReplayLogic.position(1_000_000, start, dur, 1f, true))
    // 85 s later the first loop has ended: loop 1, 5 s in. A camera restart gets the same answer.
    assertEquals(1 to 5_000L, ReplayLogic.position(1_085_000, start, dur, 1f, true))
    assertNull(ReplayLogic.position(1_085_000, start, dur, 1f, false))
    assertEquals(0 to 50_000L, ReplayLogic.position(1_015_000, start, dur, 2f, true)) // double speed: 25 s on the clock, 50 s of video
  }

  @Test
  fun frameTimesMapBothWays() {
    val start = 5_000L
    // the frame 12.5 s into loop 2 of a 90 s file at 1x is due 192.5 s after the start
    assertEquals(start + 192_500, ReplayLogic.wallFor(start, 2, 12_500, 90_000, 1f))
    assertEquals(start + 96_250, ReplayLogic.wallFor(start, 2, 12_500, 90_000, 2f))
    assertEquals(12.5, ReplayLogic.videoSecond(start + 192_500, start, 90_000, 1f), 0.001)
  }

  @Test
  fun sampling() {
    assertTrue(ReplayLogic.due(0, 100, 500))
    assertTrue(!ReplayLogic.due(1000, 1400, 500))
    assertTrue(ReplayLogic.due(1000, 1500, 500))
  }
}
