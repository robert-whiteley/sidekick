package dev.sidekick.engine.integrations

import org.junit.Assert.assertEquals
import org.junit.Test

class MediaLogicTest {
  @Test
  fun focusFollowsWhatTheAppPlays() {
    assertEquals("vnd.android.cursor.item/audio", MediaLogic.focusType("audio"))
    assertEquals("vnd.android.cursor.item/video", MediaLogic.focusType("video"))
    assertEquals("vnd.android.cursor.item/*", MediaLogic.focusType("anything"))
  }

  @Test
  fun seekingStaysInsideTheItem() {
    assertEquals(40_000L, MediaLogic.seekTarget(10_000, 30_000, 200_000))
    assertEquals(0L, MediaLogic.seekTarget(10_000, -30_000, 200_000))
    assertEquals(200_000L, MediaLogic.seekTarget(190_000, 30_000, 200_000))
    assertEquals(70_000L, MediaLogic.seekTarget(40_000, 30_000, -1))
  }
}
